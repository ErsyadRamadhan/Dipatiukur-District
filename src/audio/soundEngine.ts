import { useLabStore } from '../store/useLabStore';

export type CarCrashClipKey = 'heavy_glass' | 'real_ext' | 'short' | 'metal_dent';

/** Verified CC0 1.0 Public Domain car crash recordings (see public/audio/sfx/CREDITS.txt). */
export const CAR_CRASH_AUDIO_URLS: Readonly<Record<CarCrashClipKey, string>> = {
  heavy_glass: '/audio/sfx/car_crash_heavy_glass.mp3',
  real_ext: '/audio/sfx/car_crash_real_ext.mp3',
  short: '/audio/sfx/car_crash_short.mp3',
  metal_dent: '/audio/sfx/car_crash_metal_dent.mp3',
};

export const WASTED_SOUND_URL = '/audio/sfx/gta_wasted.mp3';

export type VehicleEngineClipKey = 'car_idle' | 'car_rev' | 'bike_idle' | 'bike_rev';

/** Verified CC0 1.0 Public Domain real car & motorcycle engine loops (see public/audio/sfx/CREDITS.txt). */
export const VEHICLE_ENGINE_AUDIO_URLS: Readonly<Record<VehicleEngineClipKey, string>> = {
  car_idle: '/audio/sfx/car_engine_idle.mp3',
  car_rev: '/audio/sfx/car_engine_rev.mp3',
  bike_idle: '/audio/sfx/bike_engine_idle.mp3',
  bike_rev: '/audio/sfx/bike_engine_rev.mp3',
};

/** Exact periodic loop specs baked with 0.18s wrap padding on both ends so Web Audio loops with 0ms MP3 gap. */
const VEHICLE_ENGINE_LOOP_SPEC: Readonly<
  Record<VehicleEngineClipKey, { padSec: number; periodSec: number }>
> = {
  car_idle: { padSec: 0.18, periodSec: 2.4 },
  car_rev: { padSec: 0.18, periodSec: 2.1 },
  bike_idle: { padSec: 0.18, periodSec: 2.4 },
  bike_rev: { padSec: 0.18, periodSec: 2.4 },
};

/**
 * Scans PCM samples to locate the first real impact transient above `max(threshold, peak * 0.25)`,
 * backing up by `preRollSec` so field recordings with quiet lead-in play with 0ms lag on collision.
 * If the clip already hits within 30ms of the start, returns 0 for instant attack.
 */
export function findAudioBufferOnsetSec(
  channelData: Float32Array,
  sampleRate: number,
  threshold = 0.04,
  preRollSec = 0.01
): number {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0 || channelData.length === 0) return 0;
  let peak = 0;
  for (let i = 0; i < channelData.length; i += 1) {
    const a = Math.abs(channelData[i]);
    if (a > peak) peak = a;
  }
  const effectiveThreshold = Math.max(threshold, peak * 0.25);
  if (effectiveThreshold <= 0) return 0;
  for (let i = 0; i < channelData.length; i += 1) {
    if (Math.abs(channelData[i]) >= effectiveThreshold) {
      const hitSec = i / sampleRate;
      if (hitSec <= 0.03) return 0;
      return Math.max(0, hitSec - preRollSec);
    }
  }
  return 0;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private lastKeyAt = 0;
  private lastPoolHit = -Infinity;
  private fanOsc: OscillatorNode | null = null;
  private fanGain: GainNode | null = null;
  private acNoiseSource: AudioBufferSourceNode | null = null;
  private acNoiseGain: GainNode | null = null;
  private foleyNoiseBuffer: AudioBuffer | null = null;
  private bikeEngineOsc: OscillatorNode | null = null;
  private bikeEngineSubOsc: OscillatorNode | null = null;
  private bikeEngineFilter: BiquadFilterNode | null = null;
  private bikeEngineGain: GainNode | null = null;
  private remoteBikeOsc: OscillatorNode | null = null;
  private remoteBikeSubOsc: OscillatorNode | null = null;
  private remoteBikeFilter: BiquadFilterNode | null = null;
  private remoteBikeGain: GainNode | null = null;
  private lastHornAt = 0;
  private carCrashSamples: Partial<Record<CarCrashClipKey, { buffer: AudioBuffer; onsetSec: number }>> = {};
  private carCrashPreloadStarted = false;
  private carCrashCursor = 0;
  private wastedSample: { buffer: AudioBuffer; onsetSec: number } | null = null;
  private wastedPreloadStarted = false;
  private engineSamples: Partial<Record<VehicleEngineClipKey, AudioBuffer>> = {};
  private enginePreloadStarted = false;
  private engineSampleMode: 'car' | 'bike' | null = null;
  private engineIdleSrc: AudioBufferSourceNode | null = null;
  private engineRevSrc: AudioBufferSourceNode | null = null;
  private engineIdleGain: GainNode | null = null;
  private engineRevGain: GainNode | null = null;
  private engineMasterFilter: BiquadFilterNode | null = null;
  private engineMasterGain: GainNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private masterLimiterCtx: AudioContext | null = null;

  /**
   * Master headroom safety limiter (-2 dB threshold, 12:1 ratio) preventing
   * summed engine + crash + horn + foley channels from clipping past 0 dBFS.
   * Gracefully falls back to `ctx.destination` in headless mocks without compressor support.
   */
  private getMasterOutput(ctx: AudioContext): AudioNode {
    if (this.masterLimiter && this.masterLimiterCtx === ctx) {
      return this.masterLimiter;
    }
    if (typeof ctx.createDynamicsCompressor !== 'function') {
      return ctx.destination;
    }
    try {
      const comp = ctx.createDynamicsCompressor();
      const now = ctx.currentTime;
      comp.threshold.setValueAtTime(-2, now);
      comp.knee.setValueAtTime(6, now);
      comp.ratio.setValueAtTime(12, now);
      comp.attack.setValueAtTime(0.003, now);
      comp.release.setValueAtTime(0.15, now);
      comp.connect(ctx.destination);
      this.masterLimiter = comp;
      this.masterLimiterCtx = ctx;
      return comp;
    } catch {
      return ctx.destination;
    }
  }

  private getVolume(): number {
    const { audioMuted, audioVolume } = useLabStore.getState();
    if (audioMuted || audioVolume <= 0) return 0;
    return Math.min(1, Math.max(0, audioVolume));
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const vol = this.getVolume();
    if (vol <= 0) return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.wastedPreloadStarted) {
      this.preloadWastedSound(this.ctx);
    }
    if (!this.carCrashPreloadStarted) {
      this.preloadCarCrashSamples(this.ctx);
    }
    if (!this.enginePreloadStarted) {
      this.preloadVehicleEngineSamples(this.ctx);
    }

    return this.ctx;
  }

  playPowerClick(turningOn: boolean): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(turningOn ? 240 : 180, now);
    osc.frequency.exponentialRampToValueAtTime(turningOn ? 90 : 65, now + 0.05);

    gain.gain.setValueAtTime(0.18 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);

    if (turningOn) {
      // Subtle brief fan spin-up whoosh
      const spinOsc = ctx.createOscillator();
      const spinGain = ctx.createGain();
      spinOsc.type = 'sine';
      spinOsc.frequency.setValueAtTime(95, now + 0.04);
      spinOsc.frequency.exponentialRampToValueAtTime(165, now + 0.35);

      spinGain.gain.setValueAtTime(0.001, now + 0.04);
      spinGain.gain.linearRampToValueAtTime(0.045 * vol, now + 0.16);
      spinGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

      spinOsc.connect(spinGain);
      spinGain.connect(ctx.destination);
      spinOsc.start(now + 0.04);
      spinOsc.stop(now + 0.44);
    }
  }

  playPostBeep(): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(950, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.065 * vol, now + 0.008);
    gain.gain.setValueAtTime(0.065 * vol, now + 0.082);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playPoolHit(speed: number, pocket: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || this.getVolume() <= 0 || (!pocket && ctx.currentTime - this.lastPoolHit < .032)) return;
    const now = this.lastPoolHit = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const duration = pocket ? .15 : .045;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pocket ? 240 : 1350 + 80 * speed, now);
    osc.frequency.exponentialRampToValueAtTime(pocket ? 64 : 450, now + duration);
    gain.gain.setValueAtTime(this.getVolume() * Math.min(.32, speed * .12), now);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playKeyPress(): void {
    const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (perfNow - this.lastKeyAt < 35) return;
    this.lastKeyAt = perfNow;

    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.015);

    gain.gain.setValueAtTime(0.055 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.016);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.018);
  }

  playMouseClick(): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.011);

    gain.gain.setValueAtTime(0.045 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.012);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.014);
  }

  playUsbAction(inserted: boolean): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(inserted ? 380 : 520, now);
    osc.frequency.linearRampToValueAtTime(inserted ? 620 : 320, now + 0.075);

    gain.gain.setValueAtTime(0.08 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playRestartRelay(): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.035);

    gain.gain.setValueAtTime(0.1 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  playLightSwitchClick(turningOn: boolean): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(turningOn ? 1050 : 840, now);
    osc.frequency.exponentialRampToValueAtTime(turningOn ? 310 : 230, now + 0.025);

    gain.gain.setValueAtTime(0.15 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  updateAmbientFan(active: boolean): void {
    const vol = this.getVolume();
    if (!active || vol <= 0) {
      if (this.fanGain && this.ctx) {
        try {
          this.fanGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
        } catch {
          // ignore
        }
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.fanOsc || !this.fanGain) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.value = 160;

      filter.type = 'lowpass';
      filter.frequency.value = 260;

      gain.gain.value = 0.0001;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();

      this.fanOsc = osc;
      this.fanGain = gain;
    }

    try {
      this.fanGain.gain.setTargetAtTime(0.012 * vol, ctx.currentTime, 0.15);
    } catch {
      // ignore
    }
  }

  playLiftChime(): void {
    const ctx=this.ensureContext(), vol=this.getVolume();
    if (!ctx || vol<=0) return;
    const now=ctx.currentTime;
    for (const [hz,level,decay] of [[824,.056,.86],[1662,.016,.45],[2184,.006,.21]]) {
      const bell=ctx.createOscillator(), envelope=ctx.createGain();
      bell.frequency.value=hz;
      envelope.gain.setValueAtTime(.0001,now);
      envelope.gain.linearRampToValueAtTime(level*vol,now+.009);
      envelope.gain.exponentialRampToValueAtTime(.0001,now+decay);
      bell.connect(envelope).connect(ctx.destination);
      bell.start(now); bell.stop(now+decay+.01);
    }
  }

  playLiftDoors(): void {
    const ctx=this.ensureContext(), vol=this.getVolume();
    if (!ctx || vol<=0) return;
    const now=ctx.currentTime;
    const roller=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain();
    roller.buffer=this.getFoleyNoiseBuffer(ctx);
    roller.loop=true;
    filter.type='lowpass';
    filter.frequency.setValueAtTime(320,now);
    filter.frequency.linearRampToValueAtTime(1300,now+.44);
    filter.frequency.linearRampToValueAtTime(310,now+1.02);
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(.095*vol,now+.33);
    gain.gain.linearRampToValueAtTime(0,now+1.02);
    roller.connect(filter).connect(gain).connect(ctx.destination);
    roller.start(now); roller.stop(now+1.04);
    this.playFilteredNoiseBurst(ctx,now+1.015,.105,'lowpass',450,112,1,.18*vol);
  }

  playAcBeep(): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(2100, now);

    gain.gain.setValueAtTime(0.08 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  updateAmbientAc(active: boolean): void {
    const vol = this.getVolume();
    if (!active || vol <= 0) {
      if (this.acNoiseGain && this.ctx) {
        try {
          this.acNoiseGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.12);
        } catch {
          // ignore
        }
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.acNoiseSource || !this.acNoiseGain) {
      try {
        const bufferSize = ctx.sampleRate * 2;
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i += 1) {
          output[i] = Math.random() * 2 - 1;
        }
        const source = ctx.createBufferSource();
        source.buffer = noiseBuffer;
        source.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 380;

        const gain = ctx.createGain();
        gain.gain.value = 0.0001;

        source.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        source.start();

        this.acNoiseSource = source;
        this.acNoiseGain = gain;
      } catch {
        return;
      }
    }

    try {
      this.acNoiseGain.gain.setTargetAtTime(0.015 * vol, ctx.currentTime, 0.18);
    } catch {
      // ignore
    }
  }

  private getFoleyNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.foleyNoiseBuffer && this.foleyNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.foleyNoiseBuffer;
    }
    const len = Math.max(1, Math.floor(ctx.sampleRate * 0.6));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.foleyNoiseBuffer = buf;
    return buf;
  }

  private playFilteredNoiseBurst(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q: number,
    peakGain: number
  ): void {
    if (peakGain <= 0.0001) return;
    const src = ctx.createBufferSource();
    src.buffer = this.getFoleyNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);
    }
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    const attack = Math.min(0.015, duration * 0.25);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startTime);
    src.stop(startTime + duration + 0.015);
  }

  playCableTool(action: 'strip' | 'cut' | 'crimp' | 'snap'): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;
    const t = ctx.currentTime;
    const [length, hz] = { strip: [0.14, 3500], cut: [0.046, 5250], crimp: [0.075, 1150], snap: [0.023, 2350] }[action];
    this.playFilteredNoiseBurst(ctx, t, length, 'bandpass', hz, hz * .56, 1.8, .19 * vol);
    if (action === 'crimp' || action === 'cut') {
      this.playFilteredNoiseBurst(ctx, t + length * .68, .04, 'bandpass', 3900, 900, 2, .24 * vol);
    }
  }

  playDoorAction(opening: boolean): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;

    if (opening) {
      // 1. Crisp latch / handle release click
      this.playFilteredNoiseBurst(ctx, now, 0.022, 'bandpass', 2400, 2100, 2.2, 0.11 * vol);
      const springOsc = ctx.createOscillator();
      const springGain = ctx.createGain();
      springOsc.type = 'triangle';
      springOsc.frequency.setValueAtTime(1420, now);
      springOsc.frequency.exponentialRampToValueAtTime(960, now + 0.026);
      springGain.gain.setValueAtTime(0.032 * vol, now);
      springGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
      springOsc.connect(springGain);
      springGain.connect(ctx.destination);
      springOsc.start(now);
      springOsc.stop(now + 0.032);

      // 2. Smooth door swing whoosh + subtle wooden/aluminum frame resonance
      const swingStart = now + 0.045;
      const swingSrc = ctx.createBufferSource();
      swingSrc.buffer = this.getFoleyNoiseBuffer(ctx);
      const swingFilter = ctx.createBiquadFilter();
      swingFilter.type = 'bandpass';
      swingFilter.frequency.setValueAtTime(300, swingStart);
      swingFilter.frequency.linearRampToValueAtTime(580, swingStart + 0.09);
      swingFilter.frequency.exponentialRampToValueAtTime(260, swingStart + 0.22);
      swingFilter.Q.setValueAtTime(1.2, swingStart);
      const swingGain = ctx.createGain();
      swingGain.gain.setValueAtTime(0.0001, swingStart);
      swingGain.gain.linearRampToValueAtTime(0.055 * vol, swingStart + 0.06);
      swingGain.gain.exponentialRampToValueAtTime(0.0001, swingStart + 0.22);
      swingSrc.connect(swingFilter);
      swingFilter.connect(swingGain);
      swingGain.connect(ctx.destination);
      swingSrc.start(swingStart);
      swingSrc.stop(swingStart + 0.24);

      const bodyOsc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      bodyOsc.type = 'sine';
      bodyOsc.frequency.setValueAtTime(165, swingStart);
      bodyOsc.frequency.exponentialRampToValueAtTime(125, swingStart + 0.11);
      bodyGain.gain.setValueAtTime(0.025 * vol, swingStart);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, swingStart + 0.115);
      bodyOsc.connect(bodyGain);
      bodyGain.connect(ctx.destination);
      bodyOsc.start(swingStart);
      bodyOsc.stop(swingStart + 0.125);
      return;
    }

    // Closing door: 1. Brief closing air sweep
    this.playFilteredNoiseBurst(ctx, now, 0.085, 'bandpass', 460, 210, 1.1, 0.038 * vol);

    // 2. Solid damped door frame thud
    const thudAt = now + 0.075;
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'triangle';
    thudOsc.frequency.setValueAtTime(112, thudAt);
    thudOsc.frequency.exponentialRampToValueAtTime(42, thudAt + 0.105);
    thudGain.gain.setValueAtTime(0.15 * vol, thudAt);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, thudAt + 0.11);
    thudOsc.connect(thudGain);
    thudGain.connect(ctx.destination);
    thudOsc.start(thudAt);
    thudOsc.stop(thudAt + 0.12);
    this.playFilteredNoiseBurst(ctx, thudAt, 0.055, 'lowpass', 340, 220, 0.9, 0.095 * vol);

    // 3. Crisp latch catch click
    const latchAt = now + 0.092;
    this.playFilteredNoiseBurst(ctx, latchAt, 0.018, 'bandpass', 2150, 1950, 2.5, 0.09 * vol);
    const latchOsc = ctx.createOscillator();
    const latchGain = ctx.createGain();
    latchOsc.type = 'triangle';
    latchOsc.frequency.setValueAtTime(1150, latchAt);
    latchOsc.frequency.exponentialRampToValueAtTime(820, latchAt + 0.022);
    latchGain.gain.setValueAtTime(0.028 * vol, latchAt);
    latchGain.gain.exponentialRampToValueAtTime(0.0001, latchAt + 0.024);
    latchOsc.connect(latchGain);
    latchGain.connect(ctx.destination);
    latchOsc.start(latchAt);
    latchOsc.stop(latchAt + 0.028);
  }

  playDoorLocked(): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    for (const offset of [0, 0.095]) {
      const start = now + offset;
      this.playFilteredNoiseBurst(ctx, start, 0.02, 'bandpass', 1750, 1600, 2.8, 0.09 * vol);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, start);
      osc.frequency.exponentialRampToValueAtTime(88, start + 0.042);
      gain.gain.setValueAtTime(0.065 * vol, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.045);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.05);
    }
  }

  playCabinetDoor(opening: boolean): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    if (opening) {
      this.playFilteredNoiseBurst(ctx, now, 0.016, 'bandpass', 1900, 1750, 2.2, 0.075 * vol);
      this.playFilteredNoiseBurst(ctx, now + 0.02, 0.095, 'bandpass', 520, 300, 1.1, 0.032 * vol);
      return;
    }

    const tapOsc = ctx.createOscillator();
    const tapGain = ctx.createGain();
    tapOsc.type = 'triangle';
    tapOsc.frequency.setValueAtTime(175, now);
    tapOsc.frequency.exponentialRampToValueAtTime(78, now + 0.055);
    tapGain.gain.setValueAtTime(0.085 * vol, now);
    tapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.058);
    tapOsc.connect(tapGain);
    tapGain.connect(ctx.destination);
    tapOsc.start(now);
    tapOsc.stop(now + 0.062);

    this.playFilteredNoiseBurst(ctx, now + 0.006, 0.015, 'bandpass', 2300, 2100, 2.4, 0.08 * vol);
  }

  playMcbBreaker(turningOn: boolean): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(turningOn ? 180 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(turningOn ? 85 : 48, now + 0.11);

    gain.gain.setValueAtTime(0.2 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playRouterSwitch(turningOn: boolean): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(turningOn ? 620 : 480, now);
    osc.frequency.linearRampToValueAtTime(turningOn ? 1180 : 210, now + 0.06);

    gain.gain.setValueAtTime(0.09 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playAnnouncementChime(): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    [659.25, 830.61].forEach((freq, idx) => {
      const start = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.09 * vol, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  playChatSend(): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(740, now + 0.055);
    gain.gain.setValueAtTime(0.05 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playChatReceive(): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      const start = now + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.055 * vol, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  playPortalWarp(): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;

    // 1. Sub-bass gravitational pulse
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(84, now);
    subOsc.frequency.exponentialRampToValueAtTime(36, now + 0.36);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.18 * vol, now + 0.045);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    subOsc.connect(subGain);
    subGain.connect(ctx.destination);
    subOsc.start(now);
    subOsc.stop(now + 0.44);

    // 2. Bandpass-filtered dimensional air/plasma rush whoosh
    const noiseLen = Math.max(1, Math.floor(ctx.sampleRate * 0.46));
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(3.2, now);
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.16);
    filter.frequency.exponentialRampToValueAtTime(480, now + 0.44);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.14 * vol, now + 0.08);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    noiseSrc.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noiseSrc.start(now);
    noiseSrc.stop(now + 0.46);

    // 3. Dual detuned resonant harmonic shimmer sweep
    const osc = ctx.createOscillator();
    const oscHarm = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    oscHarm.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.28);
    oscHarm.frequency.setValueAtTime(332, now);
    oscHarm.frequency.exponentialRampToValueAtTime(994, now + 0.28);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.095 * vol, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    oscHarm.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    oscHarm.start(now);
    osc.stop(now + 0.4);
    oscHarm.stop(now + 0.4);

    // 4. Crisp crystalline emergence chime
    const chime = ctx.createOscillator();
    const chimeGain = ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(880, now + 0.14);
    chime.frequency.exponentialRampToValueAtTime(1174.66, now + 0.42);
    chimeGain.gain.setValueAtTime(0.0001, now + 0.14);
    chimeGain.gain.linearRampToValueAtTime(0.055 * vol, now + 0.19);
    chimeGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.5);
    chime.connect(chimeGain);
    chimeGain.connect(ctx.destination);
    chime.start(now + 0.14);
    chime.stop(now + 0.52);
  }

  /** Warmindo Betuah cashier order bell ("ting-ting!") */
  playCashierOrder(): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    const tones = [1046.5, 1318.5];
    tones.forEach((freq, idx) => {
      const start = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11 * vol, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }

  /** Subtle slurp/sip or warmindo noodle bite cue */
  playEatSip(isDrink: boolean): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isDrink ? 'sine' : 'triangle';
    if (isDrink) {
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.14);
    } else {
      osc.frequency.setValueAtTime(290, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.09);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085 * vol, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /** Light whoosh when tossing a bowl or glass */
  playFoodToss(): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.15);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08 * vol, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /** Chilled beverage fridge latch open + cool bottle pop */
  playFridgeOpen(): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.09);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09 * vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  private stopBikeEngineNodes(): void {
    if (this.bikeEngineOsc) {
      try {
        this.bikeEngineOsc.stop();
        this.bikeEngineOsc.disconnect();
      } catch {
        // ignore
      }
      this.bikeEngineOsc = null;
    }
    if (this.bikeEngineSubOsc) {
      try {
        this.bikeEngineSubOsc.stop();
        this.bikeEngineSubOsc.disconnect();
      } catch {
        // ignore
      }
      this.bikeEngineSubOsc = null;
    }
    if (this.bikeEngineFilter) {
      try {
        this.bikeEngineFilter.disconnect();
      } catch {
        // ignore
      }
      this.bikeEngineFilter = null;
    }
    if (this.bikeEngineGain) {
      try {
        this.bikeEngineGain.disconnect();
      } catch {
        // ignore
      }
      this.bikeEngineGain = null;
    }
    this.stopEngineSampleNodes();
  }

  private stopEngineSampleNodes(): void {
    const stopSrc = (src: AudioBufferSourceNode | null) => {
      if (!src) return;
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    };
    stopSrc(this.engineIdleSrc);
    stopSrc(this.engineRevSrc);
    this.engineIdleSrc = null;
    this.engineRevSrc = null;

    for (const node of [
      this.engineIdleGain,
      this.engineRevGain,
      this.engineMasterFilter,
      this.engineMasterGain,
    ]) {
      if (!node) continue;
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.engineIdleGain = null;
    this.engineRevGain = null;
    this.engineMasterFilter = null;
    this.engineMasterGain = null;
    this.engineSampleMode = null;
  }

  /** Preloads & decodes open-source CC0 real car & motorcycle engine loops into RAM for 0-gap playback. */
  preloadVehicleEngineSamples(existingCtx?: AudioContext): void {
    if (this.enginePreloadStarted) return;
    if (
      typeof window === 'undefined' ||
      typeof fetch !== 'function' ||
      /jsdom/i.test(window.navigator?.userAgent ?? '')
    ) {
      return;
    }
    const ctx = existingCtx ?? this.ctx;
    if (!ctx) return;
    this.enginePreloadStarted = true;

    const entries = Object.entries(VEHICLE_ENGINE_AUDIO_URLS) as Array<[VehicleEngineClipKey, string]>;
    for (const [key, url] of entries) {
      void fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((arr) => (arr && this.ctx ? this.ctx.decodeAudioData(arr) : null))
        .then((decoded) => {
          if (!decoded) return;
          this.engineSamples[key] = decoded;
        })
        .catch(() => {
          // Graceful fallback to synthesized Web Audio oscillators if offline
        });
    }
  }

  /**
   * Dual-layer crossfaded real-recording RPM engine (CC0 idle + rev loops with dynamic lowpass filter
   * and smooth multi-gear pitch cadence). Returns true when real open-source samples are active.
   */
  private updateSampledVehicleEngine(
    mode: 'car' | 'bike',
    ctx: AudioContext,
    vol: number,
    speedRatio: number,
    boosting: boolean
  ): boolean {
    const idleKey: VehicleEngineClipKey = mode === 'car' ? 'car_idle' : 'bike_idle';
    const revKey: VehicleEngineClipKey = mode === 'car' ? 'car_rev' : 'bike_rev';
    const idleBuf = this.engineSamples[idleKey];
    const revBuf = this.engineSamples[revKey];
    if (!idleBuf || !revBuf) return false;

    // Tear down any legacy fallback oscillator nodes once real open-source samples are ready
    if (this.bikeEngineOsc || this.bikeEngineSubOsc) {
      try {
        this.bikeEngineOsc?.stop();
        this.bikeEngineOsc?.disconnect();
        this.bikeEngineSubOsc?.stop();
        this.bikeEngineSubOsc?.disconnect();
        this.bikeEngineFilter?.disconnect();
        this.bikeEngineGain?.disconnect();
      } catch {
        // ignore
      }
      this.bikeEngineOsc = null;
      this.bikeEngineSubOsc = null;
      this.bikeEngineFilter = null;
      this.bikeEngineGain = null;
    }

    const now = ctx.currentTime;
    if (
      this.engineSampleMode !== mode ||
      !this.engineIdleSrc ||
      !this.engineRevSrc ||
      !this.engineIdleGain ||
      !this.engineRevGain ||
      !this.engineMasterFilter ||
      !this.engineMasterGain
    ) {
      this.stopEngineSampleNodes();

      const idleSpec = VEHICLE_ENGINE_LOOP_SPEC[idleKey];
      const revSpec = VEHICLE_ENGINE_LOOP_SPEC[revKey];

      const idleSrc = ctx.createBufferSource();
      idleSrc.buffer = idleBuf;
      idleSrc.loop = true;
      idleSrc.loopStart = Math.min(idleSpec.padSec, Math.max(0, idleBuf.duration * 0.1));
      idleSrc.loopEnd = Math.min(
        Math.max(idleSrc.loopStart + 0.2, idleBuf.duration - 0.02),
        idleSrc.loopStart + idleSpec.periodSec
      );

      const revSrc = ctx.createBufferSource();
      revSrc.buffer = revBuf;
      revSrc.loop = true;
      revSrc.loopStart = Math.min(revSpec.padSec, Math.max(0, revBuf.duration * 0.1));
      revSrc.loopEnd = Math.min(
        Math.max(revSrc.loopStart + 0.2, revBuf.duration - 0.02),
        revSrc.loopStart + revSpec.periodSec
      );

      const idleGain = ctx.createGain();
      const revGain = ctx.createGain();
      const masterFilter = ctx.createBiquadFilter();
      const masterGain = ctx.createGain();

      masterFilter.type = 'lowpass';
      masterFilter.frequency.setValueAtTime(mode === 'car' ? 1200 : 1500, now);
      masterFilter.Q.setValueAtTime(0.85, now);

      idleGain.gain.setValueAtTime(0.9, now);
      revGain.gain.setValueAtTime(0.001, now);
      masterGain.gain.setValueAtTime(0.001, now);

      idleSrc.connect(idleGain);
      revSrc.connect(revGain);
      idleGain.connect(masterFilter);
      revGain.connect(masterFilter);
      masterFilter.connect(masterGain);
      masterGain.connect(this.getMasterOutput(ctx));

      idleSrc.start(now, idleSrc.loopStart);
      revSrc.start(now, revSrc.loopStart);

      this.engineIdleSrc = idleSrc;
      this.engineRevSrc = revSrc;
      this.engineIdleGain = idleGain;
      this.engineRevGain = revGain;
      this.engineMasterFilter = masterFilter;
      this.engineMasterGain = masterGain;
      this.engineSampleMode = mode;
    }

    const clampedRatio = Math.min(1, Math.max(0, speedRatio));
    // Subtle multi-gear cadence on cars so acceleration breathes realistically across gears
    let rpm = clampedRatio;
    if (mode === 'car' && clampedRatio > 0.06) {
      const gearBand = (clampedRatio * 3.1) % 1;
      rpm = Math.min(1, clampedRatio * 0.72 + gearBand * 0.28 + (boosting ? 0.14 : 0));
    } else if (boosting) {
      rpm = Math.min(1, clampedRatio * 0.92 + 0.18);
    }

    const revMix = Math.min(1, Math.max(0, (rpm - (mode === 'car' ? 0.08 : 0.06)) / 0.72));
    const idleWeight = Math.cos(revMix * Math.PI * 0.5) * 0.92 + 0.15;
    const revWeight = Math.sin(revMix * Math.PI * 0.5) * (boosting ? 1.18 : 0.96);

    const idleRate =
      mode === 'car'
        ? 0.9 + rpm * (boosting ? 0.54 : 0.42)
        : 0.92 + rpm * (boosting ? 0.62 : 0.48);
    const revRate =
      mode === 'car'
        ? 0.74 + rpm * (boosting ? 0.9 : 0.7)
        : 0.8 + rpm * (boosting ? 0.96 : 0.76);
    const filterFreq =
      mode === 'car'
        ? 1150 + rpm * (boosting ? 4600 : 3200)
        : 1450 + rpm * (boosting ? 5200 : 3800);
    const targetMasterGain =
      (mode === 'car'
        ? 0.14 + rpm * (boosting ? 0.14 : 0.1)
        : 0.15 + rpm * (boosting ? 0.15 : 0.11)) * vol;

    this.engineIdleSrc.playbackRate.setTargetAtTime(idleRate, now, 0.065);
    this.engineRevSrc.playbackRate.setTargetAtTime(revRate, now, 0.065);
    this.engineIdleGain.gain.setTargetAtTime(idleWeight, now, 0.07);
    this.engineRevGain.gain.setTargetAtTime(revWeight, now, 0.07);
    this.engineMasterFilter.frequency.setTargetAtTime(filterFreq, now, 0.08);
    this.engineMasterGain.gain.setTargetAtTime(targetMasterGain, now, 0.07);
    return true;
  }

  updateBikeEngine(active: boolean, speedRatio: number, boosting: boolean): void {
    const vol = this.getVolume();
    if (!active || vol <= 0) {
      this.stopBikeEngineNodes();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      this.stopBikeEngineNodes();
      return;
    }

    if (this.updateSampledVehicleEngine('bike', ctx, vol, speedRatio, boosting)) {
      return;
    }

    const now = ctx.currentTime;
    const clampedRatio = Math.min(1, Math.max(0, speedRatio));
    if (!this.bikeEngineOsc || !this.bikeEngineSubOsc || !this.bikeEngineFilter || !this.bikeEngineGain) {
      const osc = ctx.createOscillator();
      const subOsc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      subOsc.type = 'triangle';
      osc.frequency.setValueAtTime(46, now);
      subOsc.frequency.setValueAtTime(23, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(240, now);
      filter.Q.setValueAtTime(1.8, now);

      gain.gain.setValueAtTime(0.001, now);

      osc.connect(filter);
      subOsc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      subOsc.start(now);

      this.bikeEngineOsc = osc;
      this.bikeEngineSubOsc = subOsc;
      this.bikeEngineFilter = filter;
      this.bikeEngineGain = gain;
      this.preloadCarCrashSamples();
    }

    const targetFreq = 44 + clampedRatio * (boosting ? 110 : 86);
    const targetFilter = 220 + clampedRatio * (boosting ? 440 : 320);
    const targetGain = (0.02 + clampedRatio * (boosting ? 0.038 : 0.028)) * vol;

    this.bikeEngineOsc.frequency.setTargetAtTime(targetFreq, now, 0.06);
    this.bikeEngineSubOsc.frequency.setTargetAtTime(targetFreq * 0.5, now, 0.06);
    this.bikeEngineFilter.frequency.setTargetAtTime(targetFilter, now, 0.08);
    this.bikeEngineGain.gain.setTargetAtTime(targetGain, now, 0.07);
  }

  /** Smooth, deep 4-cylinder/V6 automotive engine purr + turbo load for drivable cars. */
  updateCarEngine(active: boolean, speedRatio: number, boosting: boolean): void {
    const vol = this.getVolume();
    if (!active || vol <= 0) {
      this.stopBikeEngineNodes();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      this.stopBikeEngineNodes();
      return;
    }

    if (this.updateSampledVehicleEngine('car', ctx, vol, speedRatio, boosting)) {
      return;
    }

    const now = ctx.currentTime;
    const clampedRatio = Math.min(1, Math.max(0, speedRatio));
    if (!this.bikeEngineOsc || !this.bikeEngineSubOsc || !this.bikeEngineFilter || !this.bikeEngineGain) {
      const osc = ctx.createOscillator();
      const subOsc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      subOsc.type = 'triangle';
      osc.frequency.setValueAtTime(34, now);
      subOsc.frequency.setValueAtTime(68, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(175, now);
      filter.Q.setValueAtTime(1.4, now);

      gain.gain.setValueAtTime(0.001, now);

      osc.connect(filter);
      subOsc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      subOsc.start(now);

      this.bikeEngineOsc = osc;
      this.bikeEngineSubOsc = subOsc;
      this.bikeEngineFilter = filter;
      this.bikeEngineGain = gain;
      this.preloadCarCrashSamples();
    }

    const targetFreq = 32 + clampedRatio * (boosting ? 72 : 52);
    const targetFilter = 165 + clampedRatio * (boosting ? 360 : 230);
    const targetGain = (0.022 + clampedRatio * (boosting ? 0.042 : 0.03)) * vol;

    this.bikeEngineOsc.frequency.setTargetAtTime(targetFreq, now, 0.08);
    this.bikeEngineSubOsc.frequency.setTargetAtTime(targetFreq * 2.0, now, 0.08);
    this.bikeEngineFilter.frequency.setTargetAtTime(targetFilter, now, 0.09);
    this.bikeEngineGain.gain.setTargetAtTime(targetGain, now, 0.09);
  }

  /** Classic dual-tone automotive car horn (410Hz + 515Hz). */
  playCarHorn(): void {
    const vol = this.getVolume();
    if (vol <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = 0.28;
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 920;
    filter.Q.value = 0.9;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11 * vol, now + 0.018);
    gain.gain.setValueAtTime(0.1 * vol, now + dur - 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    for (const freq of [410, 515]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    filter.connect(gain);
    gain.connect(ctx.destination);
  }

  /** Crisp solid car door shut thud when entering or exiting a drivable car. */
  playCarDoor(entering: boolean): void {
    if (entering) {
      this.preloadCarCrashSamples();
    }
    const vol = this.getVolume();
    if (vol <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(entering ? 128 : 112, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.12);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18 * vol, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Preloads & decodes open-source CC0 car crash MP3 recordings into RAM for 0ms impact playback. */
  preloadCarCrashSamples(existingCtx?: AudioContext): void {
    if (this.carCrashPreloadStarted) return;
    if (
      typeof window === 'undefined' ||
      typeof fetch !== 'function' ||
      /jsdom/i.test(window.navigator?.userAgent ?? '')
    ) {
      return;
    }
    const ctx = existingCtx ?? this.ctx;
    if (!ctx) return;
    this.carCrashPreloadStarted = true;

    const entries = Object.entries(CAR_CRASH_AUDIO_URLS) as Array<[CarCrashClipKey, string]>;
    for (const [key, url] of entries) {
      void fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((arr) => (arr && this.ctx ? this.ctx.decodeAudioData(arr) : null))
        .then((decoded) => {
          if (!decoded) return;
          const onsetSec = findAudioBufferOnsetSec(
            decoded.getChannelData(0),
            decoded.sampleRate
          );
          this.carCrashSamples[key] = { buffer: decoded, onsetSec };
        })
        .catch(() => {
          // Graceful fallback to synthesized metallic crunch if offline
        });
    }
  }

  /**
   * Realistic CC0 open-source recorded car crash SFX (metal crunch, real car-on-car exterior
   * impact, shattering glass) tiered by intensity, with automatic onset trimming, subtle pitch
   * randomization, low-end chassis punch, and seamless Web Audio synth fallback.
   */
  playCarCrashCrunch(intensity: number): void {
    const vol = this.getVolume();
    if (vol <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.preloadCarCrashSamples();

    const clamped = Math.max(0.15, Math.min(1, Number.isFinite(intensity) ? intensity : 0.45));
    const now = ctx.currentTime;

    const tierKeys: readonly CarCrashClipKey[] =
      clamped >= 0.72
        ? ['heavy_glass', 'real_ext']
        : clamped >= 0.42
          ? ['real_ext', 'short', 'metal_dent']
          : ['metal_dent', 'short'];

    this.carCrashCursor += 1;
    const preferredKey = tierKeys[this.carCrashCursor % tierKeys.length];
    const sample =
      this.carCrashSamples[preferredKey] ??
      tierKeys.map((k) => this.carCrashSamples[k]).find((s) => Boolean(s)) ??
      Object.values(this.carCrashSamples).find((s) => Boolean(s));

    if (sample) {
      const src = ctx.createBufferSource();
      src.buffer = sample.buffer;
      // Subtle pitch variation so consecutive crashes feel organic and never robotic
      const jitter = ((this.carCrashCursor * 37) % 100) / 100 - 0.5;
      src.playbackRate.value = Math.max(0.88, Math.min(1.12, 1.0 + jitter * 0.14 - (clamped - 0.5) * 0.06));

      const availableDur = Math.max(0.25, sample.buffer.duration - sample.onsetSec);
      const maxDur = clamped >= 0.72 ? 2.4 : clamped >= 0.42 ? 1.65 : 1.05;
      const playDur = Math.min(availableDur, maxDur);
      const targetGain = Math.min(1.15, 0.55 + clamped * 0.55) * vol;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(targetGain, now);
      if (playDur > 0.3) {
        gain.gain.setValueAtTime(targetGain, now + playDur - 0.24);
      }
      gain.gain.exponentialRampToValueAtTime(0.001, now + playDur);

      src.connect(gain);
      gain.connect(this.getMasterOutput(ctx));
      src.start(now, sample.onsetSec, playDur + 0.03);

      // Subtle low-end chassis weight punch on medium/heavy crashes
      if (clamped >= 0.45) {
        const subOsc = ctx.createOscillator();
        const subGain = ctx.createGain();
        subOsc.type = 'triangle';
        subOsc.frequency.setValueAtTime(86, now);
        subOsc.frequency.exponentialRampToValueAtTime(28, now + 0.16);
        subGain.gain.setValueAtTime(0.001, now);
        subGain.gain.linearRampToValueAtTime(0.14 * clamped * vol, now + 0.008);
        subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        subOsc.connect(subGain);
        subGain.connect(this.getMasterOutput(ctx));
        subOsc.start(now);
        subOsc.stop(now + 0.22);
      }
      return;
    }

    // Fallback synthesized metallic crunch + glass crackle while samples decode or offline
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'triangle';
    thudOsc.frequency.setValueAtTime(95 + clamped * 22, now);
    thudOsc.frequency.exponentialRampToValueAtTime(28, now + 0.18);
    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime((0.18 + clamped * 0.2) * vol, now + 0.008);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    thudOsc.connect(thudGain);
    thudGain.connect(ctx.destination);
    thudOsc.start(now);
    thudOsc.stop(now + 0.26);

    const crunchDur = 0.22;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * crunchDur));
    const crunchBuf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = crunchBuf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.pow(1 - i / sampleCount, 1.35);
      const grit = Math.sin(i * 0.17) * 0.35 + (Math.random() * 2 - 1);
      data[i] = grit * env;
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = crunchBuf;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(1180 + clamped * 450, now);
    band.frequency.exponentialRampToValueAtTime(420, now + crunchDur);
    band.Q.value = 1.4;
    const crunchGain = ctx.createGain();
    crunchGain.gain.setValueAtTime((0.16 + clamped * 0.18) * vol, now);
    crunchGain.gain.exponentialRampToValueAtTime(0.001, now + crunchDur);
    noiseSrc.connect(band);
    band.connect(crunchGain);
    crunchGain.connect(ctx.destination);
    noiseSrc.start(now);

    if (clamped >= 0.55) {
      const glassDur = 0.18;
      const gSamples = Math.max(1, Math.floor(ctx.sampleRate * glassDur));
      const glassBuf = ctx.createBuffer(1, gSamples, ctx.sampleRate);
      const gData = glassBuf.getChannelData(0);
      for (let i = 0; i < gSamples; i++) {
        const spark = Math.random() > 0.82 ? (Math.random() * 2 - 1) : 0;
        gData[i] = spark * Math.pow(1 - i / gSamples, 1.1);
      }
      const glassSrc = ctx.createBufferSource();
      glassSrc.buffer = glassBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 3400;
      const glassGain = ctx.createGain();
      glassGain.gain.setValueAtTime(0.18 * clamped * vol, now + 0.015);
      glassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.015 + glassDur);
      glassSrc.connect(hp);
      hp.connect(glassGain);
      glassGain.connect(ctx.destination);
      glassSrc.start(now + 0.015);
    }
  }

  /** Crisp double metallic ratchet/wrench chime when repairing a damaged car. */
  playCarRepair(): void {
    const vol = this.getVolume();
    if (vol <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [
      { t: 0, freq: 720 },
      { t: 0.09, freq: 1040 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.t);
      osc.frequency.exponentialRampToValueAtTime(n.freq * 1.18, now + n.t + 0.075);
      gain.gain.setValueAtTime(0.001, now + n.t);
      gain.gain.linearRampToValueAtTime(0.14 * vol, now + n.t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + 0.12);
    }
  }

  private stopRemoteBikeEngineNodes(): void {
    if (this.remoteBikeOsc) {
      try {
        this.remoteBikeOsc.stop();
        this.remoteBikeOsc.disconnect();
      } catch {
        // ignore
      }
      this.remoteBikeOsc = null;
    }
    if (this.remoteBikeSubOsc) {
      try {
        this.remoteBikeSubOsc.stop();
        this.remoteBikeSubOsc.disconnect();
      } catch {
        // ignore
      }
      this.remoteBikeSubOsc = null;
    }
    if (this.remoteBikeFilter) {
      try {
        this.remoteBikeFilter.disconnect();
      } catch {
        // ignore
      }
      this.remoteBikeFilter = null;
    }
    if (this.remoteBikeGain) {
      try {
        this.remoteBikeGain.disconnect();
      } catch {
        // ignore
      }
      this.remoteBikeGain = null;
    }
  }

  updateRemoteBikeEngine(
    active: boolean,
    speedRatio: number,
    boosting: boolean,
    distanceMeters: number
  ): void {
    const vol = this.getVolume();
    if (!active || vol <= 0 || !Number.isFinite(distanceMeters) || distanceMeters >= 28) {
      this.stopRemoteBikeEngineNodes();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      this.stopRemoteBikeEngineNodes();
      return;
    }

    const now = ctx.currentTime;
    const clampedRatio = Math.min(1, Math.max(0, speedRatio));
    const clampedDist = Math.max(0, distanceMeters);
    const atten = Math.pow(1 - clampedDist / 28, 1.6) * 0.85;
    if (atten <= 0.01) {
      this.stopRemoteBikeEngineNodes();
      return;
    }

    if (
      !this.remoteBikeOsc ||
      !this.remoteBikeSubOsc ||
      !this.remoteBikeFilter ||
      !this.remoteBikeGain
    ) {
      const osc = ctx.createOscillator();
      const subOsc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      subOsc.type = 'triangle';
      osc.frequency.setValueAtTime(48, now);
      subOsc.frequency.setValueAtTime(24, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(220, now);
      filter.Q.setValueAtTime(1.6, now);

      gain.gain.setValueAtTime(0.001, now);

      osc.connect(filter);
      subOsc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      subOsc.start(now);

      this.remoteBikeOsc = osc;
      this.remoteBikeSubOsc = subOsc;
      this.remoteBikeFilter = filter;
      this.remoteBikeGain = gain;
    }

    const targetFreq = 46 + clampedRatio * (boosting ? 112 : 88);
    const targetFilter = 200 + clampedRatio * (boosting ? 420 : 300);
    const targetGain = (0.018 + clampedRatio * (boosting ? 0.036 : 0.026)) * vol * atten;

    this.remoteBikeOsc.frequency.setTargetAtTime(targetFreq, now, 0.07);
    this.remoteBikeSubOsc.frequency.setTargetAtTime(targetFreq * 0.5, now, 0.07);
    this.remoteBikeFilter.frequency.setTargetAtTime(targetFilter, now, 0.08);
    this.remoteBikeGain.gain.setTargetAtTime(targetGain, now, 0.08);
  }

  playBikeHorn(distanceMeters = 0): void {
    const isLocal = distanceMeters <= 0;
    if (isLocal) {
      const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (perfNow - this.lastHornAt < 220) return;
      this.lastHornAt = perfNow;
    }
    const atten = isLocal ? 1 : Math.pow(Math.max(0, 1 - distanceMeters / 38), 1.4);
    if (atten <= 0.01) return;

    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.Q.setValueAtTime(1.4, now);

    const peak = 0.085 * vol * atten;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.setValueAtTime(peak, now + 0.125);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.165);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(440, now);
    osc2.frequency.setValueAtTime(554.37, now);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.getMasterOutput(ctx));

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.175);
    osc2.stop(now + 0.175);
  }

  playBikeMount(mounting: boolean, distanceMeters = 0): void {
    const atten =
      distanceMeters <= 0 ? 1 : Math.pow(Math.max(0, 1 - distanceMeters / 18), 1.4);
    if (atten <= 0.01) return;

    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (mounting) {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(58, now);
      osc.frequency.exponentialRampToValueAtTime(118, now + 0.11);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.24);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(380, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.065 * vol * atten, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.075);
      gain.gain.setValueAtTime(0.09 * vol * atten, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    }
  }

  playBikeCrash(distanceMeters = 0): void {
    const atten =
      distanceMeters <= 0 ? 1 : Math.pow(Math.max(0, 1 - distanceMeters / 36), 1.4);
    if (atten <= 0.01) return;

    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    // Low thud
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'triangle';
    thudOsc.frequency.setValueAtTime(135, now);
    thudOsc.frequency.exponentialRampToValueAtTime(38, now + 0.22);
    thudGain.gain.setValueAtTime(0.18 * vol * atten, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    thudOsc.connect(thudGain);
    thudGain.connect(ctx.destination);
    thudOsc.start(now);
    thudOsc.stop(now + 0.25);

    // Metallic scrape noise burst
    const buf = this.getFoleyNoiseBuffer(ctx);
    if (buf) {
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, now);
      bp.Q.setValueAtTime(0.9, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.14 * vol * atten, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.34);
    }
  }

  playNpcTalkBlip(pitchHint: 'male' | 'female' | 'satpam' | 'cat' = 'male'): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime;
    if (pitchHint === 'cat') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(790, now + 0.1);
      osc.frequency.exponentialRampToValueAtTime(430, now + 0.28);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.085 * vol, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.31);
      return;
    }

    const [f1, f2] =
      pitchHint === 'satpam'
        ? [210, 255]
        : pitchHint === 'female'
          ? [390, 465]
          : [265, 320];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.setValueAtTime(f2, now + 0.055);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055 * vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playPunchWhoosh(combo: number, distanceMeters = 0): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const atten = Math.max(0, 1 - Math.max(0, distanceMeters) / 18);
    if (atten <= 0.02) return;

    const now = ctx.currentTime;
    const dur = combo === 2 ? 0.17 : 0.12;
    const bufferSize = Math.max(256, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(combo === 2 ? 520 : 780, now);
    filter.frequency.exponentialRampToValueAtTime(combo === 2 ? 190 : 280, now + dur);
    filter.Q.setValueAtTime(1.4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime((combo === 2 ? 0.18 : 0.13) * vol * atten, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  playPunchImpact(heavy: boolean, distanceMeters = 0): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;

    const atten = Math.max(0, 1 - Math.max(0, distanceMeters) / 20);
    if (atten <= 0.02) return;

    const now = ctx.currentTime;

    // 1. Sub-bass body thump
    const thumpOsc = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thumpOsc.type = 'sine';
    thumpOsc.frequency.setValueAtTime(heavy ? 165 : 145, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(heavy ? 42 : 54, now + (heavy ? 0.14 : 0.095));

    thumpGain.gain.setValueAtTime(0.001, now);
    thumpGain.gain.linearRampToValueAtTime((heavy ? 0.34 : 0.24) * vol * atten, now + 0.008);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.16 : 0.11));

    thumpOsc.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thumpOsc.start(now);
    thumpOsc.stop(now + (heavy ? 0.18 : 0.12));

    // 2. Crisp slap crack burst
    const crackDur = heavy ? 0.075 : 0.05;
    const bufferSize = Math.max(128, Math.floor(ctx.sampleRate * crackDur));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(heavy ? 950 : 1250, now);
    bp.Q.setValueAtTime(0.9, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime((heavy ? 0.22 : 0.15) * vol * atten, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + crackDur);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + crackDur + 0.01);
  }

  /** Preloads & decodes the GTA V Wasted death SFX MP3 into RAM for 0ms playback on death. */
  preloadWastedSound(existingCtx?: AudioContext): void {
    if (this.wastedPreloadStarted) return;
    if (
      typeof window === 'undefined' ||
      typeof fetch !== 'function' ||
      /jsdom/i.test(window.navigator?.userAgent ?? '')
    ) {
      return;
    }
    const ctx = existingCtx ?? this.ctx;
    if (!ctx) return;
    this.wastedPreloadStarted = true;

    void fetch(WASTED_SOUND_URL)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr && this.ctx ? this.ctx.decodeAudioData(arr) : null))
      .then((decoded) => {
        if (!decoded) return;
        const onsetSec = findAudioBufferOnsetSec(decoded.getChannelData(0), decoded.sampleRate, 0.025, 0.015);
        this.wastedSample = { buffer: decoded, onsetSec };
      })
      .catch(() => {
        // Fallback handled in playWastedSound
      });
  }

  playWastedSound(): void {
    const ctx = this.ensureContext();
    const vol = this.getVolume();
    if (!ctx || vol <= 0) return;
    this.preloadWastedSound();

    const now = ctx.currentTime;

    if (this.wastedSample) {
      const src = ctx.createBufferSource();
      src.buffer = this.wastedSample.buffer;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(Math.min(1, 0.88 * vol), now);
      src.connect(gain);
      gain.connect(this.getMasterOutput(ctx));
      src.start(now, this.wastedSample.onsetSec);
      return;
    }

    // Immediate HTMLAudio fallback in browser if Web Audio buffer is still decoding
    const isJsdom = typeof window !== 'undefined' && /jsdom/i.test(window.navigator?.userAgent ?? '');
    if (!isJsdom && typeof Audio === 'function') {
      try {
        const el = new Audio(WASTED_SOUND_URL);
        el.volume = Math.min(1, 0.88 * vol);
        void el.play().catch(() => {});
        return;
      } catch {
        // Fall through to synthesized drone
      }
    }

    // Fallback: Classic GTA-style low sub-bass impact drop (110Hz -> 36Hz)
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(110, now);
    subOsc.frequency.exponentialRampToValueAtTime(36, now + 0.55);
    subOsc.frequency.exponentialRampToValueAtTime(28, now + 1.65);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.28 * vol, now + 0.035);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.7);

    subOsc.connect(subGain);
    subGain.connect(ctx.destination);
    subOsc.start(now);
    subOsc.stop(now + 1.75);

    // 2. Dark low-passed minor drone chord (D2 + F2) for dramatic slow-mo resonance
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(95, now + 1.6);
    filter.Q.setValueAtTime(1.2, now);

    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.001, now);
    droneGain.gain.linearRampToValueAtTime(0.095 * vol, now + 0.12);
    droneGain.gain.exponentialRampToValueAtTime(0.001, now + 1.65);

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscB.type = 'sawtooth';
    oscA.frequency.setValueAtTime(73.42, now);
    oscA.frequency.exponentialRampToValueAtTime(65.41, now + 1.6);
    oscB.frequency.setValueAtTime(87.31, now);
    oscB.frequency.exponentialRampToValueAtTime(77.78, now + 1.6);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(droneGain);
    droneGain.connect(ctx.destination);

    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + 1.7);
    oscB.stop(now + 1.7);
  }

  dispose(): void {
    this.stopBikeEngineNodes();
    this.stopRemoteBikeEngineNodes();
    if (this.acNoiseSource) {
      try {
        this.acNoiseSource.stop();
        this.acNoiseSource.disconnect();
      } catch {
        // ignore
      }
      this.acNoiseSource = null;
    }
    if (this.acNoiseGain) {
      try {
        this.acNoiseGain.disconnect();
      } catch {
        // ignore
      }
      this.acNoiseGain = null;
    }
    if (this.fanOsc) {
      try {
        this.fanOsc.stop();
        this.fanOsc.disconnect();
      } catch {
        // ignore
      }
      this.fanOsc = null;
    }
    if (this.fanGain) {
      try {
        this.fanGain.disconnect();
      } catch {
        // ignore
      }
      this.fanGain = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.foleyNoiseBuffer = null;
  }
}

export const soundEngine = new SoundEngine();
