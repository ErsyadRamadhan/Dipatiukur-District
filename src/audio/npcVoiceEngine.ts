import type { NpcVoicePitch } from '../lab3d/NpcInteractionSystem';

export interface SpatialVoicePos {
  x: number;
  y: number;
  z: number;
}

export interface PlayNpcVoiceOptions {
  npcId: string;
  clipId: string;
  voicePitch: NpcVoicePitch;
  fallbackText?: string;
  npcPos: SpatialVoicePos;
  playerPos: SpatialVoicePos;
  playerYaw: number;
  volume: number;
  muted: boolean;
  priority?: 'direct' | 'ambient';
}

type VoicePriority = 'direct' | 'ambient';

interface PendingVoice {
  clipId: string;
  priority: VoicePriority;
}

interface ActiveVoiceHandle {
  npcId: string;
  clipId: string;
  priority: VoicePriority;
  npcPos: SpatialVoicePos;
  source: AudioBufferSourceNode;
  gainNode: GainNode;
  pannerNode: StereoPannerNode | null;
  stop: (immediate?: boolean) => void;
}

const MAX_AMBIENT_DIST = 14.0;
const MAX_DIRECT_DIST = 18.0;
const FULL_CLARITY_DIST = 3.0;
const AMBIENT_REPEAT_GAP_MS = 8_000;
const MAX_AMBIENT_HISTORY = 64;
const VOICE_FADE_IN_S = 0.025;
const VOICE_FADE_OUT_S = 0.045;

function isRuntimeAudioAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    !/jsdom/i.test(navigator.userAgent || '') &&
    (typeof window.AudioContext !== 'undefined' ||
      typeof (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext !==
        'undefined')
  );
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function computeSpatialMix(
  npcPos: SpatialVoicePos,
  playerPos: SpatialVoicePos,
  playerYaw: number,
  maxDist: number
): { gain: number; pan: number; dist: number } {
  const dx = npcPos.x - playerPos.x;
  const dz = npcPos.z - playerPos.z;
  const dist = Math.hypot(dx, dz);
  if (dist >= maxDist) {
    return { gain: 0, pan: 0, dist };
  }
  const rightX = Math.cos(playerYaw);
  const rightZ = -Math.sin(playerYaw);
  const pan = clamp((dx * rightX + dz * rightZ) / Math.max(dist, 0.8), -0.88, 0.88);
  const atten =
    dist <= FULL_CLARITY_DIST
      ? 1.0
      : Math.max(0, (1 / (1 + (dist - FULL_CLARITY_DIST) * 0.24)) * (1 - dist / maxDist) * 1.15);
  return { gain: clamp(atten, 0, 1), pan, dist };
}

function stripStageDirections(text: string): string {
  return text
    .replace(/\*[^*]+\*/g, '')
    .replace(/\(\+\d+\s*HP\)/gi, '')
    .replace(/[♥~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

class NpcVoiceEngine {
  private ctx: AudioContext | null = null;
  private readonly bufferCache = new Map<string, AudioBuffer>();
  private readonly inflightLoads = new Map<string, Promise<AudioBuffer | null>>();
  private readonly activeByNpc = new Map<string, ActiveVoiceHandle>();
  private readonly pendingByNpc = new Map<string, PendingVoice>();
  private readonly lastAmbientStartByClip = new Map<string, number>();
  private fallbackUtterance: SpeechSynthesisUtterance | null = null;
  private lastListenerPos: SpatialVoicePos = { x: 0, y: 1.66, z: 0 };
  private lastListenerYaw = 0;
  private lastVolume = 0.8;
  private lastMuted = false;

  private ensureContext(): AudioContext | null {
    if (!isRuntimeAudioAvailable()) return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private async loadClipBuffer(clipId: string): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(clipId);
    if (cached) return cached;

    const existing = this.inflightLoads.get(clipId);
    if (existing) return existing;

    const ctx = this.ensureContext();
    if (!ctx) return null;

    const promise = (async (): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch(`/audio/npc/${clipId}.mp3`);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr.slice(0));
        this.bufferCache.set(clipId, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.inflightLoads.delete(clipId);
      }
    })();

    this.inflightLoads.set(clipId, promise);
    return promise;
  }

  private canStartAmbient(npcId: string, clipId: string): boolean {
    if (this.fallbackUtterance || this.activeByNpc.has(npcId) || this.pendingByNpc.has(npcId)) return false;
    if (this.activeByNpc.size + this.pendingByNpc.size >= 2) return false;
    for (const voice of this.activeByNpc.values()) {
      if (voice.priority === 'direct' || voice.clipId === clipId) return false;
    }
    for (const voice of this.pendingByNpc.values()) {
      if (voice.priority === 'direct' || voice.clipId === clipId) return false;
    }
    const lastStarted = this.lastAmbientStartByClip.get(clipId);
    return lastStarted === undefined || performance.now() - lastStarted >= AMBIENT_REPEAT_GAP_MS;
  }

  private noteAmbientStart(clipId: string): void {
    this.lastAmbientStartByClip.delete(clipId);
    this.lastAmbientStartByClip.set(clipId, performance.now());
    if (this.lastAmbientStartByClip.size > MAX_AMBIENT_HISTORY) {
      const oldest = this.lastAmbientStartByClip.keys().next().value;
      if (oldest !== undefined) this.lastAmbientStartByClip.delete(oldest);
    }
  }

  private stopFallbackTts(): void {
    if (!this.fallbackUtterance) return;
    this.fallbackUtterance = null;
    window.speechSynthesis.cancel();
  }

  private speakFallbackTts(text: string, voicePitch: NpcVoicePitch, gainScale: number): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const clean = stripStageDirections(text);
    if (!clean) return;
    try {
      const utt = new SpeechSynthesisUtterance(clean);
      utt.lang = 'id-ID';
      utt.volume = clamp(gainScale, 0, 1);
      utt.pitch = voicePitch === 'female' ? 1.18 : voicePitch === 'satpam' ? 0.86 : 1.0;
      utt.rate = voicePitch === 'satpam' ? 0.96 : 1.04;
      this.stopFallbackTts();
      const clear = () => {
        if (this.fallbackUtterance === utt) this.fallbackUtterance = null;
      };
      utt.onend = clear;
      utt.onerror = clear;
      this.fallbackUtterance = utt;
      window.speechSynthesis.speak(utt);
    } catch {
      this.fallbackUtterance = null;
      // Ignore speechSynthesis errors on unsupported browsers
    }
  }

  private playCatMeow(
    kind: 'happy' | 'calm' | 'startled',
    npcPos: SpatialVoicePos,
    playerPos: SpatialVoicePos,
    playerYaw: number,
    volume: number,
    muted: boolean
  ): void {
    if (muted || volume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const mix = computeSpatialMix(npcPos, playerPos, playerYaw, MAX_DIRECT_DIST);
    if (mix.gain <= 0.02) return;

    const now = ctx.currentTime;
    const dur = kind === 'startled' ? 0.34 : kind === 'happy' ? 0.62 : 0.48;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const formant = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;

    osc1.type = 'triangle';
    osc2.type = 'sawtooth';
    formant.type = 'bandpass';
    formant.Q.value = 3.2;

    if (kind === 'startled') {
      osc1.frequency.setValueAtTime(640, now);
      osc1.frequency.exponentialRampToValueAtTime(1080, now + 0.11);
      osc1.frequency.exponentialRampToValueAtTime(560, now + dur);
      formant.frequency.setValueAtTime(1450, now);
    } else if (kind === 'happy') {
      osc1.frequency.setValueAtTime(480, now);
      osc1.frequency.exponentialRampToValueAtTime(790, now + 0.18);
      osc1.frequency.exponentialRampToValueAtTime(540, now + 0.42);
      osc1.frequency.exponentialRampToValueAtTime(430, now + dur);
      formant.frequency.setValueAtTime(1150, now);
      formant.frequency.exponentialRampToValueAtTime(1520, now + 0.22);
      formant.frequency.exponentialRampToValueAtTime(920, now + dur);
    } else {
      osc1.frequency.setValueAtTime(510, now);
      osc1.frequency.exponentialRampToValueAtTime(740, now + 0.16);
      osc1.frequency.exponentialRampToValueAtTime(420, now + dur);
      formant.frequency.setValueAtTime(1100, now);
    }

    osc2.frequency.setValueAtTime(osc1.frequency.value * 2.01, now);
    osc2.frequency.exponentialRampToValueAtTime(
      (kind === 'startled' ? 560 : 420) * 2.0,
      now + dur
    );

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.22;

    const peak = clamp(volume * mix.gain * 0.28, 0.01, 0.38);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(peak * 0.72, now + dur * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc1.connect(formant);
    osc2.connect(osc2Gain);
    osc2Gain.connect(formant);
    formant.connect(gain);

    if (panner) {
      panner.pan.value = mix.pan;
      gain.connect(panner);
      panner.connect(ctx.destination);
    } else {
      gain.connect(ctx.destination);
    }

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.04);
    osc2.stop(now + dur + 0.04);
  }

  public playNpcVoice(opts: PlayNpcVoiceOptions): void {
    if (!isRuntimeAudioAvailable() || opts.muted || opts.volume <= 0.01) return;

    this.lastListenerPos = opts.playerPos;
    this.lastListenerYaw = opts.playerYaw;
    this.lastVolume = opts.volume;
    this.lastMuted = opts.muted;

    const priority = opts.priority ?? 'direct';
    const maxDist = priority === 'ambient' ? MAX_AMBIENT_DIST : MAX_DIRECT_DIST;
    const mix = computeSpatialMix(opts.npcPos, opts.playerPos, opts.playerYaw, maxDist);
    if (mix.gain <= 0.02) return;

    // Realistic cat meow/purr synthesis (never TTS)
    if (opts.voicePitch === 'cat' || opts.clipId.startsWith('cat_')) {
      const catKind: 'happy' | 'calm' | 'startled' =
        opts.clipId.includes('startled')
          ? 'startled'
          : opts.clipId.includes('happy') || opts.clipId.includes('heal')
            ? 'happy'
            : 'calm';
      this.playCatMeow(catKind, opts.npcPos, opts.playerPos, opts.playerYaw, opts.volume, opts.muted);
      return;
    }

    if (priority === 'ambient' && !this.canStartAmbient(opts.npcId, opts.clipId)) return;

    // A slower, superseded decode must never interrupt the newer line for this NPC.
    const request: PendingVoice = { clipId: opts.clipId, priority };
    this.pendingByNpc.set(opts.npcId, request);
    void this.loadClipBuffer(opts.clipId).then((buffer) => {
      if (this.pendingByNpc.get(opts.npcId) !== request) return;
      this.pendingByNpc.delete(opts.npcId);
      if (this.lastMuted || this.lastVolume <= 0.01) return;
      if (priority === 'ambient' && !this.canStartAmbient(opts.npcId, opts.clipId)) return;

      const liveMix = computeSpatialMix(
        opts.npcPos,
        this.lastListenerPos,
        this.lastListenerYaw,
        maxDist
      );
      if (liveMix.gain <= 0.02) return;
      const ctx = this.ensureContext();
      if (!ctx || (!buffer && (priority !== 'direct' || !opts.fallbackText))) return;

      this.activeByNpc.get(opts.npcId)?.stop();
      if (priority === 'direct') {
        for (const active of this.activeByNpc.values()) {
          if (active.priority === 'ambient') active.stop();
        }
        this.stopFallbackTts();
      }

      if (!buffer) {
        if (opts.fallbackText) {
          this.speakFallbackTts(opts.fallbackText, opts.voicePitch, this.lastVolume * liveMix.gain);
        }
        return;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const gainNode = ctx.createGain();
      const targetGain = clamp(this.lastVolume * liveMix.gain * (priority === 'ambient' ? 0.72 : 0.96), 0, 1);
      gainNode.gain.setValueAtTime(targetGain, ctx.currentTime);

      const pannerNode =
        typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;

      const envelope = ctx.createGain();
      const startedAt = ctx.currentTime;
      envelope.gain.setValueAtTime(0, startedAt);
      envelope.gain.linearRampToValueAtTime(1, startedAt + VOICE_FADE_IN_S);
      source.connect(envelope);
      envelope.connect(gainNode);
      if (pannerNode) {
        pannerNode.pan.setValueAtTime(liveMix.pan, ctx.currentTime);
        gainNode.connect(pannerNode);
        pannerNode.connect(ctx.destination);
      } else {
        gainNode.connect(ctx.destination);
      }

      let stopping = false;
      const cleanup = () => {
        if (this.activeByNpc.get(opts.npcId) === handle) this.activeByNpc.delete(opts.npcId);
        source.onended = null;
        source.disconnect();
        envelope.disconnect();
        gainNode.disconnect();
        pannerNode?.disconnect();
      };
      const handle: ActiveVoiceHandle = {
        npcId: opts.npcId,
        clipId: opts.clipId,
        priority,
        npcPos: { ...opts.npcPos },
        source,
        gainNode,
        pannerNode,
        stop: (immediate = false) => {
          if (stopping) return;
          stopping = true;
          if (this.activeByNpc.get(opts.npcId) === handle) this.activeByNpc.delete(opts.npcId);
          const now = ctx.currentTime;
          try {
            if (immediate) {
              source.stop();
              cleanup();
            } else {
              const level = clamp((now - startedAt) / VOICE_FADE_IN_S, 0, 1);
              envelope.gain.cancelScheduledValues(now);
              envelope.gain.setValueAtTime(level, now);
              envelope.gain.linearRampToValueAtTime(0, now + VOICE_FADE_OUT_S);
              source.stop(now + VOICE_FADE_OUT_S);
            }
          } catch {
            cleanup();
          }
        },
      };

      source.onended = cleanup;
      this.activeByNpc.set(opts.npcId, handle);
      source.start();
      if (priority === 'ambient') this.noteAmbientStart(opts.clipId);
    });
  }

  public updateListener(
    playerPos: SpatialVoicePos,
    playerYaw: number,
    volume: number,
    muted: boolean
  ): void {
    this.lastListenerPos = playerPos;
    this.lastListenerYaw = playerYaw;
    this.lastVolume = volume;
    this.lastMuted = muted;

    if (muted || volume <= 0.01) {
      this.pendingByNpc.clear();
      this.stopFallbackTts();
    }
    if (!this.ctx || this.activeByNpc.size === 0) return;
    const now = this.ctx.currentTime;

    for (const active of this.activeByNpc.values()) {
      const maxDist = active.priority === 'ambient' ? MAX_AMBIENT_DIST : MAX_DIRECT_DIST;
      const mix = computeSpatialMix(active.npcPos, playerPos, playerYaw, maxDist);
      const targetGain =
        muted || volume <= 0.01
          ? 0
          : clamp(volume * mix.gain * (active.priority === 'ambient' ? 0.72 : 0.96), 0, 1);
      active.gainNode.gain.setTargetAtTime(targetGain, now, 0.06);
      if (active.pannerNode) {
        active.pannerNode.pan.setTargetAtTime(mix.pan, now, 0.06);
      }
    }
  }

  public stopAll(): void {
    this.pendingByNpc.clear();
    this.lastAmbientStartByClip.clear();
    this.stopFallbackTts();
    for (const active of Array.from(this.activeByNpc.values())) {
      active.stop(true);
    }
    this.activeByNpc.clear();
  }
}

export const npcVoiceEngine = new NpcVoiceEngine();
