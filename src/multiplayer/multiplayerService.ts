import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabaseClient, getSupabaseConfig } from './supabaseClient';
import { PLAYER_EYE_HEIGHT } from '../lab3d/labLayout';
import { getLocalPlayerSpawnPose } from '../lab3d/worldSpawn';
import {
  sanitizeChatMessage,
  sanitizeChatText,
  useMultiplayerStore,
} from './useMultiplayerStore';
import {
  mergeWorldBikeRecord,
  releaseBikesForDepartedPeer,
  sanitizeWorldBikeRecord,
} from './bikeSync';
import {
  mergeWorldCarRecord,
  releaseCarsForDepartedPeer,
  sanitizeCarImpactList,
  sanitizeRemoteCarRideState,
  sanitizeWorldCarRecord,
} from './carSync';
import type {
  AnimationState,
  BikeHornBroadcastPayload,
  BroadcastEnvelope,
  GlobalPlayerRecord,
  GlobalWorldSnapshotRpcResult,
  GlobalWorldStateRecord,
  PlayerBikeHitBroadcastPayload,
  PlayerJoinedBroadcastPayload,
  PlayerLeftBroadcastPayload,
  PlayerEmoteId,
  PlayerPosition,
  PlayerPunchBroadcastPayload,
  PlayerRotation,
  PlayerStateBroadcastPayload,
  RideImpact,
  PresenceMeta,
  RemoteBikeRideState,
  RemoteCarRideState,
  RemoteWorkstationStatePayload,
  ChatReplyReference,
  SharedChatMessage,
  SharedClassAnnouncement,
  SharedPartitionChallengeBroadcast,
  SharedProjectorState,
  SharedRoomEnvironmentState,
  SharedRoomLightsState,
  SharedWhiteboardState,
  SharedWorldBikeRecord,
  SharedWorldCarRecord,
  VoiceAnswerPayload,
  VoiceIcePayload,
  VoiceOfferPayload,
  VoiceStateBroadcastPayload,
  WhiteboardBroadcastPayload,
  WorldBikeEventAction,
  WorldBikeEventPayload,
  WorldCarEventAction,
  WorldCarEventPayload,
} from './types';
import type { WorkstationId } from '../store/workstationRegistry';
import type { VehicleFuelState } from './types';
import { TrafficSync, type TrafficPacket } from './trafficSync';
import { poolTables, type Shot, type TableId } from '../lab3d/forklikPool';
import { acceptsPoolInput, poolMatch } from './poolMatch';
import { atDoor, ForklikLift, type LiftCommand } from '../lab3d/ForklikLift';
import { validFuelMl } from '../lab3d/vehicleFuel';
import { getDesk, type CableState } from '../lab3d/utp/desk';

export const GLOBAL_CHANNEL_NAME = 'global-lab-world';

export interface ChatSendResult {
  ok: boolean;
  message?: SharedChatMessage;
  error?: 'EMPTY_MESSAGE' | 'RATE_LIMITED';
  retryAfterMs?: number;
}

export interface MultiplayerHandlers {
  onRemoteProjector?: (state: SharedProjectorState) => void;
  onRemoteRoomLights?: (state: SharedRoomLightsState) => void;
  onRemoteRoomEnvironment?: (state: SharedRoomEnvironmentState) => void;
  onRemoteAnnouncement?: (announcement: SharedClassAnnouncement) => void;
  onRemotePartitionChallenge?: (challenge: SharedPartitionChallengeBroadcast) => void;
  onRemoteWhiteboardBroadcast?: (payload: WhiteboardBroadcastPayload) => void;
  onRemoteWhiteboardSync?: (state: SharedWhiteboardState) => void;
  onRemoteWorkstation?: (payload: RemoteWorkstationStatePayload, claiming?: boolean) => void;
  onCablePreview?: (id: WorkstationId, stamp: number, cable: CableState) => void;
  onRemoteChatMessage?: (message: SharedChatMessage) => void;
  onRemoteVoiceState?: (payload: VoiceStateBroadcastPayload) => void;
  onRemoteVoiceOffer?: (senderId: string, payload: VoiceOfferPayload) => void;
  onRemoteVoiceAnswer?: (senderId: string, payload: VoiceAnswerPayload) => void;
  onRemoteVoiceIce?: (senderId: string, payload: VoiceIcePayload) => void;
  onRemotePunch?: (payload: PlayerPunchBroadcastPayload) => void;
  onRemoteWorldBikeEvent?: (payload: WorldBikeEventPayload) => void;
  onRemoteWorldBikeSnapshot?: (bikes: SharedWorldBikeRecord[]) => void;
  onRemoteWorldCarEvent?: (payload: WorldCarEventPayload) => void;
  onRemoteWorldCarSnapshot?: (cars: SharedWorldCarRecord[]) => void;
  onRemoteBikeHorn?: (payload: BikeHornBroadcastPayload) => void;
  onRemoteBikeHit?: (payload: PlayerBikeHitBroadcastPayload) => void;
  onPeerJoined?: (playerId: string) => void;
  onPeerLeft?: (playerId: string) => void;
}

function makeEventId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

class MultiplayerService {
  private channel: RealtimeChannel | null = null;
  private poolSeat?: TableId;
  private poolJoinedAt?: number;
  readonly lift = new ForklikLift();
  private lastLiftPacket = 0;
  private lastLiftSent = 0;
  private liftOwner() {
    const {playerId, onlinePlayerIds} = useMultiplayerStore.getState();
    return onlinePlayerIds.reduce((owner, id) => id<owner ? id : owner,playerId);
  }

  private shareLift(now:number) {
    const {playerId,connectionState} = useMultiplayerStore.getState();
    if (!this.channel || connectionState!=='connected' || playerId!==this.liftOwner()) return;
    this.lastLiftSent=now;
    void this.channel.send({type:'broadcast', event:'forklik_lift',
      payload:{from:playerId, time:now, state:{...this.lift.state, queue:[...this.lift.state.queue]}}});
  }

  pressLift(command:LiftCommand) {
    const now = this.getSyncedNowMs();
    if (!this.lift.press(command,now)) return false;
    const {playerId,connectionState} = useMultiplayerStore.getState();
    if (this.channel && connectionState==='connected') {
      if (playerId===this.liftOwner()) this.shareLift(now);
      else void this.channel.send({type:'broadcast',event:'forklik_lift',
        payload:{from:playerId,time:now,command}});
    }
    return true;
  }

  // Only the elected peer orders simultaneous calls. Followers integrate
  // the same door and cabin curves locally instead of streaming mesh poses.
  tickLift(player:PlayerStateBroadcastPayload['position']) {
    const lift=this.lift;
    const previous=lift.state.phase;
    if (previous==='idle') return;
    const now=this.getSyncedNowMs();
    let blocked=false;
    if (previous==='open' || previous==='closing' || previous==='opening') {
      blocked=atDoor(player,lift.floor);
      if (!blocked) {
        const state=useMultiplayerStore.getState();
        for (const id of state.onlinePlayerIds) {
          const peer=state.remoteStates[id];
          if (peer?.position && Date.now()-peer.sent_at<4500 && atDoor(peer.position,lift.floor)) {
            blocked=true; break;
          }
        }
      }
    }
    lift.advance(now,blocked);
    if (previous!==lift.state.phase || now-this.lastLiftSent>1250) this.shareLift(now);
  }

  private poolCue?: PlayerStateBroadcastPayload['poolCue'];
  private passenger?: PlayerStateBroadcastPayload['passenger'];
  private seatVehicle?: string;
  private passengers: string[] = [];

  setRideSeats(request: PlayerStateBroadcastPayload['passenger'], vehicle: string | undefined, seats: string[]) {
    if (this.passenger === request && this.seatVehicle === vehicle && this.passengers === seats) return;
    this.passenger = request;
    this.seatVehicle = vehicle;
    this.passengers = seats;
    this.lastBroadcastKey = '';
  }

  poolMatch(id: TableId) {
    return poolMatch(poolTables[id - 1], useMultiplayerStore.getState(), this.poolSeat, this.poolJoinedAt);
  }

  setPoolSeat(table?: TableId) {
    if (table === this.poolSeat) return true;
    const match = table && this.poolMatch(table);
    if (match?.full) return false;
    this.poolJoinedAt = match ? Math.max(this.getSyncedNowMs(), (match.seats[0]?.joined ?? 0) + 1) : undefined;
    this.poolSeat = table;
    this.poolCue = undefined;
    this.lastBroadcastKey = '';
    this.sendCurrentPlayerStateImmediate();
    return true;
  }

  // Piggyback the stance on ordinary throttled position packets (no extra channel).
  setPoolCue(cue?: PlayerStateBroadcastPayload['poolCue']) {
    const prev = this.poolCue;
    if (prev === cue || (prev && cue && prev.revision === cue.revision &&
        prev.angle === cue.angle && prev.pull === cue.pull && prev.top === cue.top &&
        prev.side === cue.side && prev.x === cue.x && prev.y === cue.y)) return;
    this.poolCue = cue;
    this.lastBroadcastKey = '';
  }

  private pendingImpact?: { hit: RideImpact; received: number };
  takeRideImpact() {
    const pending = this.pendingImpact;
    this.pendingImpact = undefined;
    return pending && Date.now() - pending.received < 350 ? pending.hit : undefined;
  }
  readonly sendRideImpact = (hit: RideImpact) => {
    if (this.channel && useMultiplayerStore.getState().connectionState === 'connected') {
      void this.channel.send({type:'broadcast', event:'ride_impact', payload:{...hit,eventId:makeEventId('impact')}});
    }
  };

  sendPoolShot(shot: Shot, elapsed = 0, to?: string) {
    const store = useMultiplayerStore.getState();
    if (this.channel && store.connectionState === 'connected') {
      void this.channel.send({ type:'broadcast', event:'forklik_pool',
        payload:{from:store.playerId, to, shot, elapsed, sentAt:this.getSyncedNowMs()} });
    }
  }
  readonly traffic = new TrafficSync();
  readonly sendTraffic = (payload: TrafficPacket) => {
    if (this.channel && useMultiplayerStore.getState().connectionState === 'connected')
      void this.channel.send({type:'broadcast',event:'city_traffic',payload});
  };
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private pruneTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private snapshotDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private networkBound = false;
  private reconnectAttempt = 0;
  private isDisconnecting = false;
  private handlers: MultiplayerHandlers = {};

  private readonly seenEvents = new Set<string>();
  private readonly seenEventQueue: string[] = [];
  private readonly recentlyLeftAt = new Map<string, number>();
  private lastStateBroadcastAt = 0;
  private lastBroadcastKey = '';
  private readonly workstationThrottleMap = new Map<WorkstationId, number>();
  private seatRequest = Promise.resolve();
  private confirmedSeat: WorkstationId | null = null;
  private workstationWrites = Promise.resolve();
  private lastAppliedProjectorUpdatedAt = 0;
  private lastAppliedProjectorSig = '';
  private latestProjectorState: SharedProjectorState | null = null;
  private pendingProjectorBroadcast: SharedProjectorState | null = null;
  private projectorPersistTimer: ReturnType<typeof setTimeout> | null = null;
  private lastAppliedRoomLightsUpdatedAt = 0;
  private latestRoomLightsState: SharedRoomLightsState | null = null;
  private pendingRoomLightsBroadcast: SharedRoomLightsState | null = null;
  private lastAppliedRoomEnvUpdatedAt = 0;
  private latestRoomEnvironmentState: SharedRoomEnvironmentState | null = null;
  private pendingRoomEnvBroadcast: SharedRoomEnvironmentState | null = null;
  private latestPartitionChallenge: SharedPartitionChallengeBroadcast | null = null;
  private recentChatHistory: SharedChatMessage[] = [];
  private chatSendTimestamps: number[] = [];
  private serverClockOffsetMs = 0;

  private latestPosition: PlayerPosition = (() => {
    const p = getLocalPlayerSpawnPose();
    return { x: p.x, y: p.y, z: p.z };
  })();
  private latestRotation: PlayerRotation = (() => {
    const p = getLocalPlayerSpawnPose();
    return { yaw: p.yaw, pitch: p.pitch };
  })();
  private latestAnimation: AnimationState = 'idle';
  private latestSeatedPcId: WorkstationId | null = null;
  private latestEmote: PlayerEmoteId | null = null;
  private latestBike: RemoteBikeRideState | null = null;
  private latestCar: RemoteCarRideState | null = null;
  private latestFuel?: VehicleFuelState;

  public setRideFuel(fuel?: VehicleFuelState) {
    this.latestFuel = fuel;
  }

  private updateRideTank(state: PlayerStateBroadcastPayload) {
    const fuel = state.fuel;
    if (!fuel || !Number.isInteger(fuel.ml)) return;
    const car = state.car?.worldCarId === fuel.id && this.worldCars.get(fuel.id);
    const bike = state.bike?.worldBikeId === fuel.id && this.worldBikes.get(fuel.id);
    if (car && car.driverId === state.player_id && validFuelMl(car.variant,fuel.ml) === fuel.ml)
      car.fuelMl = fuel.ml;
    if (bike && bike.riderId === state.player_id && validFuelMl(bike.variant,fuel.ml) === fuel.ml)
      bike.fuelMl = fuel.ml;
  }
  private latestHp = 100;
  private latestWasted = false;
  private latestRagdoll = false;
  private readonly worldBikes = new Map<string, SharedWorldBikeRecord>();
  private readonly worldCars = new Map<string, SharedWorldCarRecord>();

  public setHandlers(handlers: MultiplayerHandlers): void {
    this.handlers = handlers;
  }

  public getSyncedNowMs(): number {
    return Date.now() + this.serverClockOffsetMs;
  }

  private updateServerClockOffset(
    reqStartMs: number,
    reqEndMs: number,
    players: GlobalPlayerRecord[] | undefined,
    selfId: string
  ): void {
    const rttMs = reqEndMs - reqStartMs;
    if (!players || rttMs < 0 || rttMs > 4000) return;
    const selfRec = players.find((p) => p.player_id === selfId);
    if (!selfRec?.last_seen) return;
    const serverMs = Date.parse(selfRec.last_seen);
    if (!Number.isFinite(serverMs)) return;
    const localMidMs = (reqStartMs + reqEndMs) / 2;
    const sampleOffset = serverMs - localMidMs;
    this.serverClockOffsetMs =
      this.serverClockOffsetMs === 0
        ? sampleOffset
        : this.serverClockOffsetMs * 0.7 + sampleOffset * 0.3;
  }

  private recordEventId(eventId: string): boolean {
    if (!eventId) return true;
    if (this.seenEvents.has(eventId)) return false;
    this.seenEvents.add(eventId);
    this.seenEventQueue.push(eventId);
    if (this.seenEventQueue.length > 600) {
      const stale = this.seenEventQueue.splice(0, 120);
      for (const id of stale) {
        this.seenEvents.delete(id);
      }
    }
    return true;
  }

  private clearTimers(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.pruneTimer) {
      clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.snapshotDebounceTimer) {
      clearTimeout(this.snapshotDebounceTimer);
      this.snapshotDebounceTimer = null;
    }
    if (this.projectorPersistTimer) {
      clearTimeout(this.projectorPersistTimer);
      this.projectorPersistTimer = null;
    }
  }

  private onBrowserOffline = (): void => {
    const store = useMultiplayerStore.getState();
    if (store.sessionToken && !this.isDisconnecting) {
      store.setConnectionState('reconnecting');
    }
  };

  private onBrowserOnline = (): void => {
    const store = useMultiplayerStore.getState();
    if (store.username && !this.isDisconnecting && store.connectionState !== 'connected') {
      void this.connect(store.username);
    }
  };

  private bindNetworkEvents(): void {
    if (this.networkBound || typeof window === 'undefined') return;
    window.addEventListener('offline', this.onBrowserOffline);
    window.addEventListener('online', this.onBrowserOnline);
    this.networkBound = true;
  }

  private unbindNetworkEvents(): void {
    if (!this.networkBound || typeof window === 'undefined') return;
    window.removeEventListener('offline', this.onBrowserOffline);
    window.removeEventListener('online', this.onBrowserOnline);
    this.networkBound = false;
  }

  private async teardownChannelOnly(): Promise<void> {
    this.traffic.reset();
    const client = getSupabaseClient();
    const active = this.channel;
    this.channel = null;
    if (client && active) {
      try {
        await client.removeChannel(active);
      } catch {
        // Ignore teardown errors
      }
    }
  }

  public async disconnect(notifyServer = true): Promise<void> {
    this.confirmedSeat = null;
    this.isDisconnecting = true;
    this.clearTimers();
    this.unbindNetworkEvents();

    const store = useMultiplayerStore.getState();
    if (notifyServer && store.sessionToken) {
      if (this.channel && store.connectionState === 'connected') {
        try {
          await this.channel.send({
            type: 'broadcast',
            event: 'player_left',
            payload: {
              eventId: makeEventId('left'),
              player_id: store.playerId,
              sent_at: Date.now(),
            } satisfies PlayerLeftBroadcastPayload,
          });
        } catch {
          // Ignore broadcast error on leave
        }
      }

      const client = getSupabaseClient();
      if (client) {
        try {
          await client.rpc('global_player_leave', {
            p_player_id: store.playerId,
            p_session_token: store.sessionToken,
          });
        } catch {
          // Best-effort leave
        }
      }
    }

    await this.teardownChannelOnly();
    this.lastAppliedProjectorUpdatedAt = 0;
    this.lastAppliedProjectorSig = '';
    this.latestProjectorState = null;
    this.pendingProjectorBroadcast = null;
    this.lastAppliedRoomLightsUpdatedAt = 0;
    this.latestRoomLightsState = null;
    this.pendingRoomLightsBroadcast = null;
    this.lastAppliedRoomEnvUpdatedAt = 0;
    this.latestRoomEnvironmentState = null;
    this.pendingRoomEnvBroadcast = null;
    this.latestPartitionChallenge = null;
    this.recentChatHistory = [];
    this.chatSendTimestamps = [];
    this.latestEmote = null;
    this.latestBike = null;
    this.latestCar = null;
    this.latestFuel = undefined;
    this.poolSeat = undefined;
    this.poolJoinedAt = undefined;
    this.poolCue = undefined;
    this.lastLiftPacket=this.lastLiftSent=0;
    this.setRideSeats(undefined, undefined, []);
    this.pendingImpact = undefined;
    this.latestHp = 100;
    this.latestWasted = false;
    this.latestRagdoll = false;
    this.worldBikes.clear();
    this.worldCars.clear();
    this.serverClockOffsetMs = 0;
    store.resetSessionState();
    this.isDisconnecting = false;
  }

  /** Reliable unload disconnect surviving tab close via fetch keepalive. */
  public disconnectOnUnload(): void {
    const store = useMultiplayerStore.getState();
    const cfg = getSupabaseConfig();
    if (!cfg || !store.sessionToken) return;

    if (this.channel && store.connectionState === 'connected') {
      void this.channel.send({
        type: 'broadcast',
        event: 'player_left',
        payload: {
          eventId: makeEventId('left'),
          player_id: store.playerId,
          sent_at: Date.now(),
        } satisfies PlayerLeftBroadcastPayload,
      });
    }

    try {
      void fetch(`${cfg.url}/rest/v1/rpc/global_player_leave`, {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
        },
        body: JSON.stringify({
          p_player_id: store.playerId,
          p_session_token: store.sessionToken,
        }),
      });
    } catch {
      // Best-effort unload request
    }
  }

  private buildProjectorSig(proj: SharedProjectorState): string {
    return `${proj.poweredOn ? 1 : 0}|${proj.videoId ?? ''}|${proj.youtubeUrl ?? ''}|${Number(
      proj.brightness ?? 0.95
    ).toFixed(2)}|${proj.startedAt ?? ''}`;
  }

  private applyRemoteProjector(
    proj: SharedProjectorState | undefined | null,
    ignoreSelf = true
  ): void {
    if (!proj) return;
    const myId = useMultiplayerStore.getState().playerId;
    if (ignoreSelf && proj.updatedBy && proj.updatedBy === myId) return;

    const incomingUpdatedAt =
      typeof proj.updatedAt === 'number' && Number.isFinite(proj.updatedAt) ? proj.updatedAt : 0;
    const sameSender =
      Boolean(proj.updatedBy) &&
      Boolean(this.latestProjectorState?.updatedBy) &&
      proj.updatedBy === this.latestProjectorState?.updatedBy;
    if (
      ignoreSelf &&
      this.lastAppliedProjectorUpdatedAt > 0 &&
      (incomingUpdatedAt === 0 ||
        (sameSender && incomingUpdatedAt < this.lastAppliedProjectorUpdatedAt))
    ) {
      return;
    }

    const sig = this.buildProjectorSig(proj);
    if (sig === this.lastAppliedProjectorSig) return;

    this.lastAppliedProjectorSig = sig;
    this.lastAppliedProjectorUpdatedAt = Math.max(
      this.lastAppliedProjectorUpdatedAt,
      incomingUpdatedAt
    );
    this.latestProjectorState = proj;
    this.handlers.onRemoteProjector?.(proj);
  }

  private applyRemoteRoomLights(
    state: SharedRoomLightsState | undefined | null,
    ignoreSelf = true
  ): void {
    if (!state || typeof state.lightsOn !== 'boolean') return;
    const myId = useMultiplayerStore.getState().playerId;
    if (ignoreSelf && state.updatedBy && state.updatedBy === myId) return;

    const incomingUpdatedAt =
      typeof state.updatedAt === 'number' && Number.isFinite(state.updatedAt) ? state.updatedAt : 0;
    const sameSender =
      Boolean(state.updatedBy) &&
      Boolean(this.latestRoomLightsState?.updatedBy) &&
      state.updatedBy === this.latestRoomLightsState?.updatedBy;
    if (
      ignoreSelf &&
      this.lastAppliedRoomLightsUpdatedAt > 0 &&
      sameSender &&
      incomingUpdatedAt < this.lastAppliedRoomLightsUpdatedAt
    ) {
      return;
    }

    if (
      this.latestRoomLightsState &&
      this.latestRoomLightsState.lightsOn === state.lightsOn &&
      incomingUpdatedAt <= this.lastAppliedRoomLightsUpdatedAt
    ) {
      return;
    }

    this.lastAppliedRoomLightsUpdatedAt = Math.max(
      this.lastAppliedRoomLightsUpdatedAt,
      incomingUpdatedAt
    );
    this.latestRoomLightsState = state;
    this.handlers.onRemoteRoomLights?.(state);
  }

  private applyRemoteRoomEnvironment(
    state: SharedRoomEnvironmentState | undefined | null,
    ignoreSelf = true
  ): void {
    if (!state || typeof state.mainPowerOn !== 'boolean') return;
    const myId = useMultiplayerStore.getState().playerId;
    if (ignoreSelf && state.updatedBy && state.updatedBy === myId) return;

    const incomingUpdatedAt =
      typeof state.updatedAt === 'number' && Number.isFinite(state.updatedAt) ? state.updatedAt : 0;
    const sameSender =
      Boolean(state.updatedBy) &&
      Boolean(this.latestRoomEnvironmentState?.updatedBy) &&
      state.updatedBy === this.latestRoomEnvironmentState?.updatedBy;
    if (
      ignoreSelf &&
      this.lastAppliedRoomEnvUpdatedAt > 0 &&
      sameSender &&
      incomingUpdatedAt < this.lastAppliedRoomEnvUpdatedAt
    ) {
      return;
    }

    this.lastAppliedRoomEnvUpdatedAt = Math.max(
      this.lastAppliedRoomEnvUpdatedAt,
      incomingUpdatedAt
    );
    this.latestRoomEnvironmentState = state;
    this.handlers.onRemoteRoomEnvironment?.(state);
  }

  private applyWorldHydration(world: GlobalWorldStateRecord | undefined | null): void {
    if (!world) return;
    if (world.projector) {
      this.applyRemoteProjector(world.projector, false);
    }
    if (world.whiteboard) {
      this.handlers.onRemoteWhiteboardSync?.(world.whiteboard);
    }
    if (world.workstations) {
      for (const ws of Object.values(world.workstations)) {
        if (ws) {
          this.handlers.onRemoteWorkstation?.(ws);
        }
      }
    }
  }

  private filterRecentlyLeft(snap: GlobalWorldSnapshotRpcResult): GlobalWorldSnapshotRpcResult {
    if (!snap.ok || !snap.players) return snap;
    const now = Date.now();
    for (const [id, leftTs] of this.recentlyLeftAt.entries()) {
      if (now - leftTs > 40000) {
        this.recentlyLeftAt.delete(id);
      }
    }
    const filtered = snap.players.filter((p) => {
      const leftTs = this.recentlyLeftAt.get(p.player_id);
      if (!leftTs) return true;
      const lastSeenMs = Date.parse(p.last_seen || '');
      if (Number.isFinite(lastSeenMs) && lastSeenMs > leftTs + 500) {
        this.recentlyLeftAt.delete(p.player_id);
        return true;
      }
      return false;
    });
    return { ...snap, players: filtered };
  }

  private async refreshSnapshot(): Promise<void> {
    const client = getSupabaseClient();
    if (!client) return;
    const { data, error } = await client.rpc('global_world_snapshot');
    if (error || !data) return;
    const res = this.filterRecentlyLeft(data as GlobalWorldSnapshotRpcResult);
    if (res.ok) {
      useMultiplayerStore.getState().applyWorldSnapshot(res);
      if (res.world?.projector) {
        this.applyRemoteProjector(res.world.projector, true);
      }
    }
  }

  private scheduleRefreshSnapshot(): void {
    if (this.snapshotDebounceTimer) {
      clearTimeout(this.snapshotDebounceTimer);
    }
    this.snapshotDebounceTimer = setTimeout(() => {
      this.snapshotDebounceTimer = null;
      void this.refreshSnapshot();
    }, 80);
  }

  private scheduleReconnect(): void {
    if (this.isDisconnecting || this.reconnectTimer) return;
    const store = useMultiplayerStore.getState();
    if (!store.username) return;

    store.setConnectionState('reconnecting');
    const delayMs = Math.min(15000, 1000 * Math.pow(2, this.reconnectAttempt));
    this.reconnectAttempt = Math.min(this.reconnectAttempt + 1, 4);

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      const latest = useMultiplayerStore.getState();
      if (!this.isDisconnecting && latest.username) {
        void this.connect(latest.username);
      }
    }, delayMs);
  }

  private startIntervals(): void {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.pruneTimer) clearInterval(this.pruneTimer);

    this.heartbeatTimer = setInterval(() => {
      void this.sendHeartbeat();
    }, 10000);

    this.pruneTimer = setInterval(() => {
      useMultiplayerStore.getState().pruneRemoteStates(30000);
    }, 5000);
  }

  private async sendHeartbeat(): Promise<void> {
    const client = getSupabaseClient();
    const store = useMultiplayerStore.getState();
    if (!client || !store.sessionToken) return;

    try {
      const reqStartMs = Date.now();
      const { data, error } = await client.rpc('global_player_heartbeat', {
        p_player_id: store.playerId,
        p_session_token: store.sessionToken,
        p_pos_x: Number(this.latestPosition.x.toFixed(3)),
        p_pos_y: Number(this.latestPosition.y.toFixed(3)),
        p_pos_z: Number(this.latestPosition.z.toFixed(3)),
        p_rot_yaw: Number(this.latestRotation.yaw.toFixed(3)),
        p_rot_pitch: Number(this.latestRotation.pitch.toFixed(3)),
        p_animation_state: this.latestAnimation,
        p_timeout_sec: 35,
      });
      const reqEndMs = Date.now();

      if (error) {
        this.scheduleReconnect();
        return;
      }

      const res = data as GlobalWorldSnapshotRpcResult | null;
      if (!res || !res.ok) {
        if (res?.error === 'UNAUTHORIZED' && store.username) {
          this.scheduleReconnect();
        }
        return;
      }

      this.updateServerClockOffset(reqStartMs, reqEndMs, res.players, store.playerId);
      store.setLastHeartbeatAt(Date.now());
      store.applyWorldSnapshot(this.filterRecentlyLeft(res));
      // A missed final broadcast (including a desk left empty) heals on heartbeat.
      for (const ws of Object.values(res.world?.workstations ?? {})) {
        if (ws?.mode) this.handlers.onRemoteWorkstation?.(ws);
      }
      if (res.world?.projector) {
        this.applyRemoteProjector(res.world.projector, true);
      }
    } catch {
      this.scheduleReconnect();
    }
  }

  private sendCurrentPlayerStateImmediate(): void {
    const channel = this.channel;
    const store = useMultiplayerStore.getState();
    if (!channel || store.connectionState !== 'connected') return;

    const payload: PlayerStateBroadcastPayload = {
      eventId: makeEventId('state'),
      player_id: store.playerId,
      username: store.username,
      avatar_color: store.avatarColor,
      position: {
        x: Number(this.latestPosition.x.toFixed(3)),
        y: Number(this.latestPosition.y.toFixed(3)),
        z: Number(this.latestPosition.z.toFixed(3)),
      },
      rotation: {
        yaw: Number(this.latestRotation.yaw.toFixed(3)),
        pitch: Number(this.latestRotation.pitch.toFixed(3)),
      },
      animation_state: this.latestAnimation,
      seated_pc_id: this.latestSeatedPcId,
      emote: this.latestEmote,
      bike: this.latestBike,
      car: this.latestCar,
      poolSeat: this.poolSeat,
      poolJoinedAt: this.poolJoinedAt,
      poolCue: this.poolCue,
      passenger: !this.latestCar && !this.latestBike ? this.passenger : undefined,
      passengers: this.seatVehicle && this.seatVehicle ===
        (this.latestCar?.worldCarId ?? this.latestBike?.worldBikeId) ? this.passengers : undefined,
      fuel: this.latestFuel && (this.latestFuel.id === this.latestCar?.worldCarId ||
        this.latestFuel.id === this.latestBike?.worldBikeId) ? this.latestFuel : undefined,
      hp: this.latestHp,
      wasted: this.latestWasted,
      ragdoll: this.latestRagdoll,
      sent_at: Date.now(),
    };

    this.updateRideTank(payload);
    void channel.send({
      type: 'broadcast',
      event: 'player_state',
      payload,
    });
  }

  private async connectGlobalChannel(): Promise<void> {
    const client = getSupabaseClient();
    const store = useMultiplayerStore.getState();
    if (!client) return;

    await this.teardownChannelOnly();
    this.clearTimers();
    this.bindNetworkEvents();

    const channel = client.channel(GLOBAL_CHANNEL_NAME, {
      config: {
        broadcast: { self: false, ack: false },
        presence: { key: store.playerId },
      },
    });

    channel.on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState<PresenceMeta>();
      useMultiplayerStore.getState().setOnlinePlayerIds(Object.keys(state));
    });

    channel.on('presence', { event: 'join' }, ({ key }) => {
      if (key && key !== useMultiplayerStore.getState().playerId) {
        this.recentlyLeftAt.delete(key);
        this.scheduleRefreshSnapshot();
        // Immediately share our live pose & active room environment so newcomers sync without waiting
        this.sendCurrentPlayerStateImmediate();
        this.handlers.onPeerJoined?.(key);
        // A newcomer may itself become the next owner, so share the last
        // landing even if there are no current calls.
        if (this.lift.state.at) {
          void channel.send({type:'broadcast', event:'forklik_lift',
            payload:{from:store.playerId, time:this.getSyncedNowMs(), to:key, state:this.lift.state}});
        }
        for (const table of poolTables) {
          if (table.last) this.sendPoolShot(table.last, table.elapsed, key);
        }
        const mpNow = useMultiplayerStore.getState();
        if (this.latestRoomEnvironmentState !== null && mpNow.connectionState === 'connected') {
          void channel.send({
            type: 'broadcast',
            event: 'room_environment',
            payload: {
              eventId: makeEventId('env-presence'),
              sender_id: mpNow.playerId,
              sent_at: Date.now(),
              payload: this.latestRoomEnvironmentState,
            } satisfies BroadcastEnvelope<SharedRoomEnvironmentState>,
          });
        }
        if (this.worldBikes.size > 0 && mpNow.connectionState === 'connected') {
          void channel.send({
            type: 'broadcast',
            event: 'world_bike_snapshot',
            payload: {
              eventId: makeEventId('bike-snap-presence'),
              sender_id: mpNow.playerId,
              sent_at: Date.now(),
              payload: Array.from(this.worldBikes.values()),
            } satisfies BroadcastEnvelope<SharedWorldBikeRecord[]>,
          });
        }
        if (this.worldCars.size > 0 && mpNow.connectionState === 'connected') {
          void channel.send({
            type: 'broadcast',
            event: 'world_car_snapshot',
            payload: {
              eventId: makeEventId('car-snap-presence'),
              sender_id: mpNow.playerId,
              sent_at: Date.now(),
              payload: Array.from(this.worldCars.values()),
            } satisfies BroadcastEnvelope<SharedWorldCarRecord[]>,
          });
        }
      }
    });

    channel.on('presence', { event: 'leave' }, ({ key }) => {
      if (key && key !== useMultiplayerStore.getState().playerId) {
        const lastRemote = useMultiplayerStore.getState().remoteStates[key];
        const fallbackPose = lastRemote
          ? {
              x: lastRemote.position.x,
              y: Math.max(-0.5, lastRemote.position.y - PLAYER_EYE_HEIGHT),
              z: lastRemote.position.z,
              yaw: lastRemote.rotation.yaw,
            }
          : null;
        this.releaseWorldBikesForPeer(key, fallbackPose);
        this.releaseWorldCarsForPeer(key, fallbackPose);
        this.recentlyLeftAt.set(key, Date.now());
        useMultiplayerStore.getState().removeRemotePlayer(key);
        this.handlers.onPeerLeft?.(key);
        this.scheduleRefreshSnapshot();
      }
    });

    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'global_players' },
      () => {
        this.scheduleRefreshSnapshot();
      }
    );

    channel.on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'global_world_state',
        filter: 'world_key=eq.main',
      },
      (payload) => {
        const nextWorld = payload.new as GlobalWorldStateRecord | undefined;
        if (!nextWorld) return;
        useMultiplayerStore.getState().setWorldState(nextWorld);
        if (nextWorld.projector) {
          this.applyRemoteProjector(nextWorld.projector, true);
        }
      }
    );

    channel.on('broadcast', { event: 'player_joined' }, ({ payload }) => {
      const joined = payload as PlayerJoinedBroadcastPayload | undefined;
      if (!joined || joined.player_id === useMultiplayerStore.getState().playerId) return;
      if (!this.recordEventId(joined.eventId)) return;
      this.recentlyLeftAt.delete(joined.player_id);

      useMultiplayerStore.getState().upsertRemoteState({
        eventId: joined.eventId,
        player_id: joined.player_id,
        username: joined.username,
        avatar_color: joined.avatar_color,
        position: joined.position,
        rotation: joined.rotation,
        animation_state: joined.animation_state,
        seated_pc_id: null,
        // Stamp with receiver's local clock so cross-device clock skew never prunes live peers
        sent_at: Date.now(),
      });
      this.scheduleRefreshSnapshot();
      // Share our own current state so newcomers immediately sync stationary avatars
      this.sendCurrentPlayerStateImmediate();
      this.handlers.onPeerJoined?.(joined.player_id);
      // Immediately share active projector state over Realtime even if DB write is still flushing
      const mpNow = useMultiplayerStore.getState();
      if (
        this.latestProjectorState &&
        (this.latestProjectorState.videoId || !this.latestProjectorState.poweredOn) &&
        mpNow.connectionState === 'connected'
      ) {
        void channel.send({
          type: 'broadcast',
          event: 'projector',
          payload: {
            eventId: makeEventId('proj-welcome'),
            sender_id: mpNow.playerId,
            sent_at: Date.now(),
            payload: this.latestProjectorState,
          } satisfies BroadcastEnvelope<SharedProjectorState>,
        });
      }
      if (this.latestRoomLightsState !== null && mpNow.connectionState === 'connected') {
        void channel.send({
          type: 'broadcast',
          event: 'room_lights',
          payload: {
            eventId: makeEventId('lights-welcome'),
            sender_id: mpNow.playerId,
            sent_at: Date.now(),
            payload: this.latestRoomLightsState,
          } satisfies BroadcastEnvelope<SharedRoomLightsState>,
        });
      }
      if (this.latestRoomEnvironmentState !== null && mpNow.connectionState === 'connected') {
        void channel.send({
          type: 'broadcast',
          event: 'room_environment',
          payload: {
            eventId: makeEventId('env-welcome'),
            sender_id: mpNow.playerId,
            sent_at: Date.now(),
            payload: this.latestRoomEnvironmentState,
          } satisfies BroadcastEnvelope<SharedRoomEnvironmentState>,
        });
      }
      if (this.latestPartitionChallenge !== null && mpNow.connectionState === 'connected') {
        void channel.send({
          type: 'broadcast',
          event: 'class_partition_challenge',
          payload: {
            eventId: makeEventId('chal-welcome'),
            sender_id: mpNow.playerId,
            sent_at: Date.now(),
            payload: this.latestPartitionChallenge,
          } satisfies BroadcastEnvelope<SharedPartitionChallengeBroadcast>,
        });
      }
      if (this.recentChatHistory.length > 0 && mpNow.connectionState === 'connected') {
        void channel.send({
          type: 'broadcast',
          event: 'chat_history',
          payload: {
            eventId: makeEventId('chat-hist'),
            sender_id: mpNow.playerId,
            sent_at: Date.now(),
            payload: this.recentChatHistory.slice(-25),
          } satisfies BroadcastEnvelope<SharedChatMessage[]>,
        });
      }
      if (this.worldBikes.size > 0 && mpNow.connectionState === 'connected') {
        void channel.send({
          type: 'broadcast',
          event: 'world_bike_snapshot',
          payload: {
            eventId: makeEventId('bike-snap-welcome'),
            sender_id: mpNow.playerId,
            sent_at: Date.now(),
            payload: Array.from(this.worldBikes.values()),
          } satisfies BroadcastEnvelope<SharedWorldBikeRecord[]>,
        });
      }
      if (this.worldCars.size > 0 && mpNow.connectionState === 'connected') {
        void channel.send({
          type: 'broadcast',
          event: 'world_car_snapshot',
          payload: {
            eventId: makeEventId('car-snap-welcome'),
            sender_id: mpNow.playerId,
            sent_at: Date.now(),
            payload: Array.from(this.worldCars.values()),
          } satisfies BroadcastEnvelope<SharedWorldCarRecord[]>,
        });
      }
      const cleanJoinName = sanitizeChatText(joined.username || '').slice(0, 24);
      if (cleanJoinName) {
        useMultiplayerStore.getState().addChatMessage(
          {
            id: `sys-join-${joined.eventId}`,
            sender_id: 'system',
            username: 'Sistem',
            avatar_color: '#0046A8',
            text: `${cleanJoinName} bergabung ke lab.`,
            kind: 'system',
            sent_at: Date.now(),
          },
          { incrementUnread: false }
        );
      }
    });

    channel.on('broadcast', {event:'forklik_lift'}, ({payload}) => {
      const {playerId,onlinePlayerIds}=useMultiplayerStore.getState();
      const now=this.getSyncedNowMs();
      if (!payload || payload.from===playerId || !onlinePlayerIds.includes(payload.from) ||
          !Number.isFinite(payload.time) || Math.abs(payload.time-now)>8000) return;
      if (payload.command && playerId===this.liftOwner()) {
        this.lift.press(payload.command,now);
        this.shareLift(now);
      } else if (payload.state && payload.time>=this.lastLiftPacket &&
          (payload.to ? payload.to===playerId && !this.lastLiftPacket : payload.from===this.liftOwner())) {
        if (this.lift.restore(payload.state,now,atDoor(this.latestPosition,payload.state.floor)))
          this.lastLiftPacket=payload.time;
      }
    });

    channel.on('broadcast', { event: 'forklik_pool' }, ({payload}) => {
      const store = useMultiplayerStore.getState();
      if (!payload?.shot || payload.from === store.playerId ||
          (!store.onlinePlayerIds.includes(payload.from) && !store.remoteStates[payload.from]) ||
          !Number.isFinite(payload.elapsed) || payload.elapsed < 0 || payload.elapsed > 16) return;
      const table = poolTables.find(t => t.id === payload.shot.table);
      if (!table || (payload.to && payload.to !== store.playerId)) return;
      // Only the snapshot sent to a new arrival may relay someone else's shot.
      if (!payload.to && !acceptsPoolInput(table, this.poolMatch(table.id), payload.from, payload.shot)) return;
      const lag = Number.isFinite(payload.sentAt)
        ? Math.max(0, Math.min(.5, (this.getSyncedNowMs() - payload.sentAt) / 1000)) : 0;
      table.apply(payload.shot, payload.elapsed + lag);
    });

    channel.on('broadcast', { event: 'city_traffic' }, ({payload}) => {
      const store = useMultiplayerStore.getState();
      if (payload && store.onlinePlayerIds.includes(payload.from))
        this.traffic.receive(payload,performance.now(),store.remoteStates[payload.from]);
    });

    channel.on('broadcast', {event:'ride_impact'}, ({payload}) => {
      const mp = useMultiplayerStore.getState();
      const source = mp.remoteStates[payload?.from];
      if (!source || payload.to !== mp.playerId || !payload.eventId ||
          payload.source !== (source.car?.worldCarId ?? source.bike?.worldBikeId) ||
          payload.target !== (this.latestCar?.worldCarId ?? this.latestBike?.worldBikeId) ||
          !this.recordEventId(payload.eventId)) return;
      this.pendingImpact = {hit:payload, received:Date.now()};
    });

    channel.on('broadcast', { event: 'player_state' }, ({ payload }) => {
      const state = payload as PlayerStateBroadcastPayload | undefined;
      if (!state || state.player_id === useMultiplayerStore.getState().playerId) return;
      if (!this.recordEventId(state.eventId)) return;
      this.updateRideTank(state);
      // Stamp with receiver's local clock so cross-device clock skew never prunes live peers
      useMultiplayerStore.getState().upsertRemoteState({
        ...state,
        sent_at: Date.now(),
      });
    });

    channel.on('broadcast', { event: 'player_left' }, ({ payload }) => {
      const left = payload as PlayerLeftBroadcastPayload | undefined;
      if (!left || left.player_id === useMultiplayerStore.getState().playerId) return;
      if (!this.recordEventId(left.eventId)) return;
      const mpState = useMultiplayerStore.getState();
      const lastRemote = mpState.remoteStates[left.player_id];
      const fallbackPose = lastRemote
        ? {
            x: lastRemote.position.x,
            y: Math.max(-0.5, lastRemote.position.y - PLAYER_EYE_HEIGHT),
            z: lastRemote.position.z,
            yaw: lastRemote.rotation.yaw,
          }
        : null;
      this.releaseWorldBikesForPeer(left.player_id, fallbackPose);
      this.releaseWorldCarsForPeer(left.player_id, fallbackPose);
      const leavingName =
        mpState.players.find((p) => p.player_id === left.player_id)?.username ??
        mpState.remoteStates[left.player_id]?.username ??
        '';
      this.recentlyLeftAt.set(left.player_id, Date.now());
      mpState.removeRemotePlayer(left.player_id);
      this.handlers.onPeerLeft?.(left.player_id);
      const cleanLeaveName = sanitizeChatText(leavingName).slice(0, 24);
      if (cleanLeaveName) {
        useMultiplayerStore.getState().addChatMessage(
          {
            id: `sys-left-${left.eventId}`,
            sender_id: 'system',
            username: 'Sistem',
            avatar_color: '#526C91',
            text: `${cleanLeaveName} meninggalkan lab.`,
            kind: 'system',
            sent_at: Date.now(),
          },
          { incrementUnread: false }
        );
      }
      this.scheduleRefreshSnapshot();
    });

    channel.on('broadcast', { event: 'whiteboard' }, ({ payload }) => {
      const env = payload as BroadcastEnvelope<WhiteboardBroadcastPayload> | undefined;
      if (!env || env.sender_id === useMultiplayerStore.getState().playerId) return;
      if (!this.recordEventId(env.eventId)) return;
      this.handlers.onRemoteWhiteboardBroadcast?.(env.payload);
    });

    channel.on('broadcast', { event: 'projector' }, ({ payload }) => {
      const env = payload as BroadcastEnvelope<SharedProjectorState> | undefined;
      if (!env || env.sender_id === useMultiplayerStore.getState().playerId) return;
      if (!this.recordEventId(env.eventId)) return;
      this.applyRemoteProjector(env.payload, true);
    });

    channel.on('broadcast', { event: 'room_lights' }, ({ payload }) => {
      const env = payload as BroadcastEnvelope<SharedRoomLightsState> | undefined;
      if (!env || env.sender_id === useMultiplayerStore.getState().playerId) return;
      if (!this.recordEventId(env.eventId)) return;
      this.applyRemoteRoomLights(env.payload, true);
    });

    channel.on('broadcast', { event: 'room_environment' }, ({ payload }) => {
      const env = payload as BroadcastEnvelope<SharedRoomEnvironmentState> | undefined;
      if (!env || env.sender_id === useMultiplayerStore.getState().playerId) return;
      if (!this.recordEventId(env.eventId)) return;
      this.applyRemoteRoomEnvironment(env.payload, true);
    });

    channel.on('broadcast', { event: 'class_announcement' }, ({ payload }) => {
      const env = payload as BroadcastEnvelope<SharedClassAnnouncement> | undefined;
      if (!env || env.sender_id === useMultiplayerStore.getState().playerId) return;
      if (!this.recordEventId(env.eventId)) return;
      this.handlers.onRemoteAnnouncement?.(env.payload);
    });

    channel.on('broadcast', { event: 'class_partition_challenge' }, ({ payload }) => {
      const env = payload as BroadcastEnvelope<SharedPartitionChallengeBroadcast> | undefined;
      if (!env || env.sender_id === useMultiplayerStore.getState().playerId) return;
      if (!this.recordEventId(env.eventId)) return;
      this.latestPartitionChallenge = env.payload;
      this.handlers.onRemotePartitionChallenge?.(env.payload);
    });

    channel.on('broadcast', { event: 'cable_preview' }, ({ payload }) => {
      const store = useMultiplayerStore.getState();
      if (!payload || payload.sender_id === store.playerId) return;
      const live = store.remoteStates[payload.sender_id];
      const seat = live ? live.seated_pc_id : store.players.find(p => p.player_id === payload.sender_id)?.seated_pc_id;
      if (!seat || seat !== payload.pcId) return;
      this.handlers.onCablePreview?.(payload.pcId, payload.updatedAt, payload.cable);
    });

    channel.on('broadcast', { event: 'workstation_state' }, ({ payload }) => {
      const env = payload as BroadcastEnvelope<RemoteWorkstationStatePayload> | undefined;
      if (!env || env.sender_id === useMultiplayerStore.getState().playerId) return;
      if (!env.payload || env.payload.updatedBy !== env.sender_id) return;
      const {players,remoteStates} = useMultiplayerStore.getState();
      const owner = players.find(p =>
        (remoteStates[p.player_id] ?? p).seated_pc_id === env.payload.pcId && p.connection_status === 'online');
      if (owner && owner.player_id !== env.sender_id) return;
      if (!this.recordEventId(env.eventId)) return;
      this.handlers.onRemoteWorkstation?.(env.payload);
    });

    channel.on('broadcast', { event: 'chat_message' }, ({ payload }) => {
      const env = payload as BroadcastEnvelope<SharedChatMessage> | undefined;
      if (!env || env.sender_id === useMultiplayerStore.getState().playerId) return;
      if (!this.recordEventId(env.eventId)) return;
      this.applyRemoteChatMessage(env.payload);
    });

    channel.on('broadcast', { event: 'chat_history' }, ({ payload }) => {
      const env = payload as BroadcastEnvelope<SharedChatMessage[]> | undefined;
      if (!env || env.sender_id === useMultiplayerStore.getState().playerId) return;
      if (!this.recordEventId(env.eventId)) return;
      if (!Array.isArray(env.payload) || env.payload.length === 0) return;
      const sanitizedList: SharedChatMessage[] = [];
      for (const item of env.payload.slice(-30)) {
        const clean = sanitizeChatMessage(item);
        if (clean && clean.kind === 'chat') {
          sanitizedList.push(clean);
          this.recordChatHistory(clean);
        }
      }
      if (sanitizedList.length > 0) {
        useMultiplayerStore.getState().mergeChatHistory(sanitizedList);
      }
    });

    channel.on('broadcast', { event: 'voice_state' }, ({ payload }) => {
      const env = payload as BroadcastEnvelope<VoiceStateBroadcastPayload> | undefined;
      if (!env || env.sender_id === useMultiplayerStore.getState().playerId) return;
      if (!this.recordEventId(env.eventId)) return;
      this.handlers.onRemoteVoiceState?.(env.payload);
    });

    channel.on('broadcast', { event: 'voice_offer' }, ({ payload }) => {
      const env = payload as BroadcastEnvelope<VoiceOfferPayload> | undefined;
      const myId = useMultiplayerStore.getState().playerId;
      if (!env || env.sender_id === myId) return;
      if (!this.recordEventId(env.eventId)) return;
      if (!env.payload || env.payload.target_id !== myId) return;
      this.handlers.onRemoteVoiceOffer?.(env.sender_id, env.payload);
    });

    channel.on('broadcast', { event: 'voice_answer' }, ({ payload }) => {
      const env = payload as BroadcastEnvelope<VoiceAnswerPayload> | undefined;
      const myId = useMultiplayerStore.getState().playerId;
      if (!env || env.sender_id === myId) return;
      if (!this.recordEventId(env.eventId)) return;
      if (!env.payload || env.payload.target_id !== myId) return;
      this.handlers.onRemoteVoiceAnswer?.(env.sender_id, env.payload);
    });

    channel.on('broadcast', { event: 'voice_ice' }, ({ payload }) => {
      const env = payload as BroadcastEnvelope<VoiceIcePayload> | undefined;
      const myId = useMultiplayerStore.getState().playerId;
      if (!env || env.sender_id === myId) return;
      if (!this.recordEventId(env.eventId)) return;
      if (!env.payload || env.payload.target_id !== myId) return;
      this.handlers.onRemoteVoiceIce?.(env.sender_id, env.payload);
    });

    channel.on('broadcast', { event: 'player_punch' }, ({ payload }) => {
      this.applyRemotePunchBroadcast(payload as PlayerPunchBroadcastPayload | undefined);
    });

    channel.on('broadcast', { event: 'world_bike_event' }, ({ payload }) => {
      this.applyRemoteWorldBikeEvent(
        payload as BroadcastEnvelope<WorldBikeEventPayload> | undefined
      );
    });

    channel.on('broadcast', { event: 'world_bike_snapshot' }, ({ payload }) => {
      this.applyRemoteWorldBikeSnapshot(
        payload as BroadcastEnvelope<SharedWorldBikeRecord[]> | undefined
      );
    });

    channel.on('broadcast', { event: 'world_car_event' }, ({ payload }) => {
      this.applyRemoteWorldCarEvent(
        payload as BroadcastEnvelope<WorldCarEventPayload> | undefined
      );
    });

    channel.on('broadcast', { event: 'world_car_snapshot' }, ({ payload }) => {
      this.applyRemoteWorldCarSnapshot(
        payload as BroadcastEnvelope<SharedWorldCarRecord[]> | undefined
      );
    });

    channel.on('broadcast', { event: 'bike_horn' }, ({ payload }) => {
      this.applyRemoteBikeHorn(payload as BikeHornBroadcastPayload | undefined);
    });

    channel.on('broadcast', { event: 'player_bike_hit' }, ({ payload }) => {
      this.applyRemoteBikeHit(payload as PlayerBikeHitBroadcastPayload | undefined);
    });

    this.channel = channel;

    channel.subscribe(async (status) => {
      if (this.channel !== channel) return;

      if (status === 'SUBSCRIBED') {
        this.reconnectAttempt = 0;
        const current = useMultiplayerStore.getState();
        current.setConnectionState('connected');
        current.setLastHeartbeatAt(Date.now());
        this.startIntervals();

        try {
          await channel.track({
            player_id: current.playerId,
            username: current.username,
            avatar_color: current.avatarColor,
            connected_at: new Date().toISOString(),
          } satisfies PresenceMeta);

          await channel.send({
            type: 'broadcast',
            event: 'player_joined',
            payload: {
              eventId: makeEventId('join'),
              player_id: current.playerId,
              username: current.username,
              avatar_color: current.avatarColor,
              position: this.latestPosition,
              rotation: this.latestRotation,
              animation_state: this.latestAnimation,
              sent_at: Date.now(),
            } satisfies PlayerJoinedBroadcastPayload,
          });
          this.sendCurrentPlayerStateImmediate();
          setTimeout(() => {
            if (this.channel === channel && !this.isDisconnecting) {
              this.sendCurrentPlayerStateImmediate();
            }
          }, 800);
        } catch {
          // Presence/initial broadcast non-fatal error
        }
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        this.scheduleReconnect();
      } else if (status === 'CLOSED' && !this.isDisconnecting) {
        this.scheduleReconnect();
      }
    });
  }

  public async connect(
    usernameInput: string,
    spawnPose?: { position: PlayerPosition; rotation: PlayerRotation }
  ): Promise<GlobalWorldSnapshotRpcResult> {
    const store = useMultiplayerStore.getState();
    const cleanName = store.setUsername(usernameInput);
    if (!cleanName) {
      return { ok: false, error: 'INVALID_USERNAME' };
    }

    if (spawnPose) {
      this.latestPosition = { ...spawnPose.position };
      this.latestRotation = { ...spawnPose.rotation };
    }

    const client = getSupabaseClient();
    if (!client) {
      store.setConnectionState('offline');
      return { ok: false, error: 'SUPABASE_NOT_CONFIGURED' };
    }

    store.setConnectionState('connecting');
    const reqStartMs = Date.now();
    const { data, error } = await client.rpc('global_player_join', {
      p_player_id: store.playerId,
      p_username: cleanName,
      p_avatar_color: store.avatarColor,
      p_pos_x: Number(this.latestPosition.x.toFixed(3)),
      p_pos_y: Number(this.latestPosition.y.toFixed(3)),
      p_pos_z: Number(this.latestPosition.z.toFixed(3)),
      p_rot_yaw: Number(this.latestRotation.yaw.toFixed(3)),
      p_rot_pitch: Number(this.latestRotation.pitch.toFixed(3)),
    });
    const reqEndMs = Date.now();

    if (error || !data) {
      const msg = error?.message ?? 'CONNECT_FAILED';
      store.setConnectionState('error', msg);
      this.scheduleReconnect();
      return { ok: false, error: msg };
    }

    const res = data as GlobalWorldSnapshotRpcResult;
    if (!res.ok) {
      store.setConnectionState('error', res.error ?? 'CONNECT_FAILED');
      return res;
    }

    this.updateServerClockOffset(reqStartMs, reqEndMs, res.players, store.playerId);

    store.applyWorldSnapshot(this.filterRecentlyLeft(res));
    const pendingProj = this.pendingProjectorBroadcast;
    this.pendingProjectorBroadcast = null;
    const pendingLights = this.pendingRoomLightsBroadcast;
    this.pendingRoomLightsBroadcast = null;
    const pendingEnv = this.pendingRoomEnvBroadcast;
    this.pendingRoomEnvBroadcast = null;
    if (pendingProj) {
      const worldWithoutProjector = res.world
        ? {
            ...res.world,
            projector: undefined as unknown as SharedProjectorState,
          }
        : res.world;
      this.applyWorldHydration(worldWithoutProjector);
    } else {
      this.applyWorldHydration(res.world);
    }
    await this.connectGlobalChannel();
    if (pendingProj) {
      this.broadcastProjector(pendingProj);
    }
    if (pendingLights) {
      this.broadcastRoomLights(pendingLights.lightsOn);
    }
    if (pendingEnv) {
      this.broadcastRoomEnvironment(pendingEnv);
    }
    return res;
  }

  public async claimWorkstation(pcId: WorkstationId | null): Promise<GlobalWorldSnapshotRpcResult> {
    this.confirmedSeat = null;
    const token = useMultiplayerStore.getState().sessionToken;
    const request = this.seatRequest.then(async () => {
      await this.workstationWrites;
      if (token !== useMultiplayerStore.getState().sessionToken) return {ok:false,error:'SESSION_CHANGED'};
      const result = await this.requestSeat(pcId);
      if (token !== useMultiplayerStore.getState().sessionToken) return {ok:false,error:'SESSION_CHANGED'};
      this.confirmedSeat = this.latestSeatedPcId = result.ok ? pcId : null;
      if (result.ok && pcId) {
        this.latestAnimation = 'seated';
        const saved = result.world?.workstations?.[pcId];
        if (saved?.pcId === pcId) this.handlers.onRemoteWorkstation?.(saved,true);
      }
      if (result.ok) this.sendCurrentPlayerStateImmediate();
      return result;
    }).catch(() => ({ ok: false, error: 'RPC_FAILED' }));
    this.seatRequest = request.then(() => {});
    return request;
  }

  private async requestSeat(pcId: WorkstationId | null): Promise<GlobalWorldSnapshotRpcResult> {
    const client = getSupabaseClient();
    const store = useMultiplayerStore.getState();
    if (!client || !store.sessionToken) {
      return { ok: true };
    }

    // The last heartbeat may still show a player who has already left this seat.
    const { data, error } = await client.rpc('global_claim_workstation', {
      p_player_id: store.playerId,
      p_session_token: store.sessionToken,
      p_pc_id: pcId,
    });
    if (error || !data) return { ok: false, error: error?.message ?? 'RPC_FAILED' };
    const res = data as GlobalWorldSnapshotRpcResult;
    if (res.ok) {
      store.applyWorldSnapshot(this.filterRecentlyLeft(res));
    } else {
      store.setLastError(res.error ?? 'CLAIM_FAILED');
    }
    return res;
  }

  public forceBroadcastPlayerState(input: {
    position: PlayerPosition;
    rotation: PlayerRotation;
    animation_state: AnimationState;
    seated_pc_id: WorkstationId | null;
    emote?: PlayerEmoteId | null;
    bike?: RemoteBikeRideState | null;
    car?: RemoteCarRideState | null;
    hp?: number;
    wasted?: boolean;
    ragdoll?: boolean;
  }): void {
    this.latestPosition = input.position;
    this.latestRotation = input.rotation;
    this.latestAnimation = input.animation_state;
    this.latestSeatedPcId = input.seated_pc_id === this.confirmedSeat ? this.confirmedSeat : null;
    if (input.emote !== undefined) {
      this.latestEmote = input.emote;
    }
    if (input.bike !== undefined) {
      this.latestBike = input.bike;
    }
    if (input.car !== undefined) {
      this.latestCar = input.car ? sanitizeRemoteCarRideState(input.car) : null;
    }
    if (typeof input.hp === 'number' && Number.isFinite(input.hp)) {
      this.latestHp = Math.max(0, Math.min(100, Math.round(input.hp)));
    }
    if (typeof input.wasted === 'boolean') {
      this.latestWasted = input.wasted;
    }
    if (typeof input.ragdoll === 'boolean') {
      this.latestRagdoll = input.ragdoll;
    }
    this.lastBroadcastKey = '';
    this.lastStateBroadcastAt = performance.now();
    this.sendCurrentPlayerStateImmediate();
  }

  public broadcastPlayerState(input: {
    position: PlayerPosition;
    rotation: PlayerRotation;
    animation_state: AnimationState;
    seated_pc_id: WorkstationId | null;
    emote?: PlayerEmoteId | null;
    bike?: RemoteBikeRideState | null;
    car?: RemoteCarRideState | null;
    hp?: number;
    wasted?: boolean;
    ragdoll?: boolean;
  }): void {
    this.latestPosition = input.position;
    this.latestRotation = input.rotation;
    this.latestAnimation = input.animation_state;
    this.latestSeatedPcId = input.seated_pc_id === this.confirmedSeat ? this.confirmedSeat : null;
    if (input.emote !== undefined) {
      this.latestEmote = input.emote;
    }
    if (input.bike !== undefined) {
      this.latestBike = input.bike;
    }
    if (input.car !== undefined) {
      this.latestCar = input.car ? sanitizeRemoteCarRideState(input.car) : null;
    }
    if (typeof input.hp === 'number' && Number.isFinite(input.hp)) {
      this.latestHp = Math.max(0, Math.min(100, Math.round(input.hp)));
    }
    if (typeof input.wasted === 'boolean') {
      this.latestWasted = input.wasted;
    }
    if (typeof input.ragdoll === 'boolean') {
      this.latestRagdoll = input.ragdoll;
    }

    const channel = this.channel;
    const store = useMultiplayerStore.getState();
    if (!channel || store.connectionState !== 'connected') return;

    const now = performance.now();
    if (now - this.lastStateBroadcastAt < 60) return;

    const b = this.latestBike;
    const bikeSig = b
      ? `${b.variant}:${b.bodyHex}:${b.leanZ.toFixed(2)}:${(b.pitchX ?? 0).toFixed(2)}:${b.braking ? 1 : 0}:${b.boosting ? 1 : 0}:${b.worldBikeId ?? ''}`
      : '';
    const c = this.latestCar;
    const carImpLen = c?.impacts?.length ?? 0;
    const lastCarImp = carImpLen > 0 ? c!.impacts![carImpLen - 1] : null;
    const carSig = c
      ? `${c.variant}:${c.bodyHex}:${c.steer.toFixed(2)}:${(c.pitchX ?? 0).toFixed(2)}:${(c.rollZ ?? 0).toFixed(2)}:${c.braking ? 1 : 0}:${c.boosting ? 1 : 0}:${c.worldCarId ?? ''}:${carImpLen}:${lastCarImp ? `${lastCarImp.zone}${lastCarImp.impactSpeed.toFixed(1)}` : ''}`
      : '';
    const key = `${input.position.x.toFixed(2)}|${input.position.y.toFixed(2)}|${input.position.z.toFixed(2)}|${input.rotation.yaw.toFixed(2)}|${input.animation_state}|${input.seated_pc_id ?? ''}|${this.latestEmote ?? ''}|${bikeSig}|${carSig}|${this.latestHp}|${this.latestWasted ? 1 : 0}|${this.latestRagdoll ? 1 : 0}`;
    const elapsed = this.latestFuel?.service?.elapsed;
    const rideKey = key + '|' + (elapsed === undefined ? this.latestFuel?.ml ?? '' : 'pump' + Math.floor(elapsed * 6));
    if (rideKey === this.lastBroadcastKey && now - this.lastStateBroadcastAt < 4000) {
      return;
    }

    this.lastBroadcastKey = rideKey;
    this.lastStateBroadcastAt = now;
    this.sendCurrentPlayerStateImmediate();
  }

  public applyRemotePunchBroadcast(
    payload: PlayerPunchBroadcastPayload | null | undefined
  ): boolean {
    if (!payload || typeof payload !== 'object' || !payload.attacker_id) return false;
    if (payload.attacker_id === useMultiplayerStore.getState().playerId) return false;
    if (!this.recordEventId(payload.eventId)) return false;
    this.handlers.onRemotePunch?.(payload);
    return true;
  }

  public broadcastPlayerPunch(
    input: Omit<
      PlayerPunchBroadcastPayload,
      'eventId' | 'attacker_id' | 'attacker_name' | 'sent_at'
    >
  ): PlayerPunchBroadcastPayload {
    const store = useMultiplayerStore.getState();
    const payload: PlayerPunchBroadcastPayload = {
      eventId: makeEventId('punch'),
      attacker_id: store.playerId,
      attacker_name: store.username || 'Praktikan',
      combo: input.combo,
      attacker_pos: {
        x: Number(input.attacker_pos.x.toFixed(3)),
        y: Number(input.attacker_pos.y.toFixed(3)),
        z: Number(input.attacker_pos.z.toFixed(3)),
      },
      attacker_yaw: Number(input.attacker_yaw.toFixed(3)),
      target_id: input.target_id,
      damage: Math.max(0, Math.round(input.damage)),
      dir_x: Number(input.dir_x.toFixed(3)),
      dir_z: Number(input.dir_z.toFixed(3)),
      sent_at: Date.now(),
    };

    const channel = this.channel;
    if (channel && store.connectionState === 'connected') {
      void channel.send({
        type: 'broadcast',
        event: 'player_punch',
        payload,
      });
    }
    return payload;
  }

  public getSyncedWorldBikes(): SharedWorldBikeRecord[] {
    return Array.from(this.worldBikes.values());
  }

  public clearSyncedWorldBikes(): void {
    this.worldBikes.clear();
  }

  private releaseWorldBikesForPeer(
    peerId: string,
    fallbackPose: { x: number; y: number; z: number; yaw: number } | null
  ): void {
    const { parked, restored } = releaseBikesForDepartedPeer(
      this.worldBikes,
      peerId,
      fallbackPose,
      this.getSyncedNowMs()
    );
    for (const bike of parked) {
      this.handlers.onRemoteWorldBikeEvent?.({ action: 'PARK', bike });
    }
    for (const bike of restored) {
      this.handlers.onRemoteWorldBikeEvent?.({ action: 'RESTORE', bike });
    }
  }

  public broadcastWorldBikeEvent(
    action: WorldBikeEventAction,
    bike: Omit<SharedWorldBikeRecord, 'updatedAt' | 'updatedBy'>
  ): SharedWorldBikeRecord {
    const store = useMultiplayerStore.getState();
    const stamped: SharedWorldBikeRecord = {
      ...bike,
      x: Number(bike.x.toFixed(3)),
      y: Number(bike.y.toFixed(3)),
      z: Number(bike.z.toFixed(3)),
      yaw: Number(bike.yaw.toFixed(3)),
      leanZ: Number(bike.leanZ.toFixed(3)),
      ...(bike.slideVelX !== undefined ? { slideVelX: Number(bike.slideVelX.toFixed(3)) } : {}),
      ...(bike.slideVelZ !== undefined ? { slideVelZ: Number(bike.slideVelZ.toFixed(3)) } : {}),
      updatedAt: this.getSyncedNowMs(),
      updatedBy: store.playerId,
    };

    if (action === 'RESTORE') {
      this.worldBikes.delete(stamped.id);
    } else {
      const { evicted } = mergeWorldBikeRecord(this.worldBikes, stamped);
      for (const oldBike of evicted) {
        this.handlers.onRemoteWorldBikeEvent?.({ action: 'RESTORE', bike: oldBike });
      }
    }

    const channel = this.channel;
    if (channel && store.connectionState === 'connected') {
      void channel.send({
        type: 'broadcast',
        event: 'world_bike_event',
        payload: {
          eventId: makeEventId('bike'),
          sender_id: store.playerId,
          sent_at: Date.now(),
          payload: { action, bike: stamped },
        } satisfies BroadcastEnvelope<WorldBikeEventPayload>,
      });
    }
    return stamped;
  }

  public applyRemoteWorldBikeEvent(
    env: BroadcastEnvelope<WorldBikeEventPayload> | null | undefined
  ): boolean {
    if (!env || typeof env !== 'object' || !env.payload) return false;
    if (env.sender_id === useMultiplayerStore.getState().playerId) return false;
    if (!this.recordEventId(env.eventId)) return false;

    const action = env.payload.action;
    if (action !== 'MOUNT' && action !== 'PARK' && action !== 'CRASH' && action !== 'RESTORE') {
      return false;
    }
    const clean = sanitizeWorldBikeRecord(env.payload.bike);
    if (!clean) return false;

    if (action === 'RESTORE') {
      const existing = this.worldBikes.get(clean.id);
      if (existing && existing.updatedAt > clean.updatedAt) return false;
      this.worldBikes.delete(clean.id);
      this.handlers.onRemoteWorldBikeEvent?.({ action: 'RESTORE', bike: clean });
      return true;
    }

    const { accepted, evicted } = mergeWorldBikeRecord(this.worldBikes, clean);
    if (!accepted) return false;
    for (const oldBike of evicted) {
      this.handlers.onRemoteWorldBikeEvent?.({ action: 'RESTORE', bike: oldBike });
    }
    this.handlers.onRemoteWorldBikeEvent?.({ action, bike: clean });
    return true;
  }

  public applyRemoteWorldBikeSnapshot(
    env: BroadcastEnvelope<SharedWorldBikeRecord[]> | null | undefined
  ): SharedWorldBikeRecord[] {
    if (!env || typeof env !== 'object' || !Array.isArray(env.payload)) return [];
    if (env.sender_id === useMultiplayerStore.getState().playerId) return [];
    if (!this.recordEventId(env.eventId)) return [];

    const acceptedList: SharedWorldBikeRecord[] = [];
    for (const raw of env.payload.slice(0, 32)) {
      const clean = sanitizeWorldBikeRecord(raw);
      if (!clean) continue;
      const { accepted, evicted } = mergeWorldBikeRecord(this.worldBikes, clean);
      if (accepted) {
        acceptedList.push(clean);
        for (const oldBike of evicted) {
          this.handlers.onRemoteWorldBikeEvent?.({ action: 'RESTORE', bike: oldBike });
        }
      }
    }
    if (acceptedList.length > 0) {
      this.handlers.onRemoteWorldBikeSnapshot?.(acceptedList);
    }
    return acceptedList;
  }

  public getSyncedWorldCars(): SharedWorldCarRecord[] {
    return Array.from(this.worldCars.values());
  }

  public clearSyncedWorldCars(): void {
    this.worldCars.clear();
  }

  private releaseWorldCarsForPeer(
    peerId: string,
    fallbackPose: { x: number; y: number; z: number; yaw: number } | null
  ): void {
    const { parked, restored } = releaseCarsForDepartedPeer(
      this.worldCars,
      peerId,
      fallbackPose,
      this.getSyncedNowMs()
    );
    for (const car of parked) {
      this.handlers.onRemoteWorldCarEvent?.({ action: 'PARK', car });
    }
    for (const car of restored) {
      this.handlers.onRemoteWorldCarEvent?.({ action: 'RESTORE', car });
    }
  }

  public broadcastWorldCarEvent(
    action: WorldCarEventAction,
    car: Omit<SharedWorldCarRecord, 'updatedAt' | 'updatedBy'>
  ): SharedWorldCarRecord {
    const store = useMultiplayerStore.getState();
    const stamped: SharedWorldCarRecord = {
      ...car,
      x: Number(car.x.toFixed(3)),
      y: Number(car.y.toFixed(3)),
      z: Number(car.z.toFixed(3)),
      yaw: Number(car.yaw.toFixed(3)),
      impacts: sanitizeCarImpactList(car.impacts),
      updatedAt: this.getSyncedNowMs(),
      updatedBy: store.playerId,
    };

    if (action === 'RESTORE') {
      this.worldCars.delete(stamped.id);
    } else {
      const { evicted } = mergeWorldCarRecord(this.worldCars, stamped);
      for (const oldCar of evicted) {
        this.handlers.onRemoteWorldCarEvent?.({ action: 'RESTORE', car: oldCar });
      }
    }

    const channel = this.channel;
    if (channel && store.connectionState === 'connected') {
      void channel.send({
        type: 'broadcast',
        event: 'world_car_event',
        payload: {
          eventId: makeEventId('car'),
          sender_id: store.playerId,
          sent_at: Date.now(),
          payload: { action, car: stamped },
        } satisfies BroadcastEnvelope<WorldCarEventPayload>,
      });
    }
    return stamped;
  }

  public applyRemoteWorldCarEvent(
    env: BroadcastEnvelope<WorldCarEventPayload> | null | undefined
  ): boolean {
    if (!env || typeof env !== 'object' || !env.payload) return false;
    if (env.sender_id === useMultiplayerStore.getState().playerId) return false;
    if (!this.recordEventId(env.eventId)) return false;

    const action = env.payload.action;
    if (
      action !== 'MOUNT' &&
      action !== 'PARK' &&
      action !== 'IMPACT' &&
      action !== 'REPAIR' &&
      action !== 'RESTORE'
    ) {
      return false;
    }
    const clean = sanitizeWorldCarRecord(env.payload.car);
    if (!clean) return false;

    if (action === 'RESTORE') {
      const existing = this.worldCars.get(clean.id);
      if (existing && existing.updatedAt > clean.updatedAt) return false;
      this.worldCars.delete(clean.id);
      this.handlers.onRemoteWorldCarEvent?.({ action: 'RESTORE', car: clean });
      return true;
    }

    const { applied, evicted } = mergeWorldCarRecord(this.worldCars, clean);
    if (!applied) return false;
    for (const oldCar of evicted) {
      this.handlers.onRemoteWorldCarEvent?.({ action: 'RESTORE', car: oldCar });
    }
    this.handlers.onRemoteWorldCarEvent?.({ action, car: clean });
    return true;
  }

  public applyRemoteWorldCarSnapshot(
    env: BroadcastEnvelope<SharedWorldCarRecord[]> | null | undefined
  ): SharedWorldCarRecord[] {
    if (!env || typeof env !== 'object' || !Array.isArray(env.payload)) return [];
    if (env.sender_id === useMultiplayerStore.getState().playerId) return [];
    if (!this.recordEventId(env.eventId)) return [];

    const acceptedList: SharedWorldCarRecord[] = [];
    for (const raw of env.payload.slice(0, 24)) {
      const clean = sanitizeWorldCarRecord(raw);
      if (!clean) continue;
      const { applied, evicted } = mergeWorldCarRecord(this.worldCars, clean);
      if (applied) {
        acceptedList.push(clean);
        for (const oldCar of evicted) {
          this.handlers.onRemoteWorldCarEvent?.({ action: 'RESTORE', car: oldCar });
        }
      }
    }
    if (acceptedList.length > 0) {
      this.handlers.onRemoteWorldCarSnapshot?.(acceptedList);
    }
    return acceptedList;
  }

  public broadcastBikeHorn(pos: PlayerPosition): BikeHornBroadcastPayload {
    const store = useMultiplayerStore.getState();
    const payload: BikeHornBroadcastPayload = {
      eventId: makeEventId('horn'),
      player_id: store.playerId,
      x: Number(pos.x.toFixed(2)),
      y: Number(pos.y.toFixed(2)),
      z: Number(pos.z.toFixed(2)),
      sent_at: Date.now(),
    };
    const channel = this.channel;
    if (channel && store.connectionState === 'connected') {
      void channel.send({
        type: 'broadcast',
        event: 'bike_horn',
        payload,
      });
    }
    return payload;
  }

  public applyRemoteBikeHorn(
    payload: BikeHornBroadcastPayload | null | undefined
  ): boolean {
    if (!payload || typeof payload !== 'object' || !payload.player_id) return false;
    if (payload.player_id === useMultiplayerStore.getState().playerId) return false;
    if (!this.recordEventId(payload.eventId)) return false;
    if (
      typeof payload.x !== 'number' ||
      !Number.isFinite(payload.x) ||
      typeof payload.y !== 'number' ||
      !Number.isFinite(payload.y) ||
      typeof payload.z !== 'number' ||
      !Number.isFinite(payload.z)
    ) {
      return false;
    }
    this.handlers.onRemoteBikeHorn?.(payload);
    return true;
  }

  public broadcastPlayerBikeHit(
    input: Omit<
      PlayerBikeHitBroadcastPayload,
      'eventId' | 'rider_id' | 'rider_name' | 'sent_at'
    >
  ): PlayerBikeHitBroadcastPayload {
    const store = useMultiplayerStore.getState();
    const payload: PlayerBikeHitBroadcastPayload = {
      eventId: makeEventId('bike-hit'),
      rider_id: store.playerId,
      rider_name: store.username || 'Praktikan',
      target_id: input.target_id,
      speed: Number(input.speed.toFixed(2)),
      damage: Math.max(0, Math.round(input.damage)),
      dir_x: Number(input.dir_x.toFixed(3)),
      dir_z: Number(input.dir_z.toFixed(3)),
      impact_pos: {
        x: Number(input.impact_pos.x.toFixed(3)),
        y: Number(input.impact_pos.y.toFixed(3)),
        z: Number(input.impact_pos.z.toFixed(3)),
      },
      rider_bike_id: input.rider_bike_id ?? null,
      sent_at: Date.now(),
    };
    const channel = this.channel;
    if (channel && store.connectionState === 'connected') {
      void channel.send({
        type: 'broadcast',
        event: 'player_bike_hit',
        payload,
      });
    }
    return payload;
  }

  public applyRemoteBikeHit(
    payload: PlayerBikeHitBroadcastPayload | null | undefined
  ): boolean {
    if (!payload || typeof payload !== 'object' || !payload.rider_id || !payload.target_id) {
      return false;
    }
    if (payload.rider_id === useMultiplayerStore.getState().playerId) return false;
    if (!this.recordEventId(payload.eventId)) return false;
    this.handlers.onRemoteBikeHit?.(payload);
    return true;
  }

  private async persistWorldStatePatch(
    patchType:
      | 'projector'
      | 'whiteboard_clear'
      | 'whiteboard_reset'
      | 'whiteboard_stroke'
      | 'workstation',
    payload: unknown
  ): Promise<void> {
    const client = getSupabaseClient();
    const store = useMultiplayerStore.getState();
    if (!client || !store.sessionToken) return;
    try {
      const send = () => client.rpc('global_sync_world_state', {
        p_player_id: store.playerId, p_session_token: store.sessionToken,
        p_patch_type: patchType, p_payload: payload,
      });
      let result = await send();
      if (patchType !== 'workstation') return;
      if (result.error && useMultiplayerStore.getState().sessionToken === store.sessionToken) {
        await new Promise(resolve => setTimeout(resolve, 350));
        result = await send();
      }
      if (result.error || !result.data?.ok)
        store.setLastError(result.data?.error ?? 'WORKSTATION_SYNC_FAILED');
    } catch {
      if (patchType === 'workstation') store.setLastError('WORKSTATION_SYNC_FAILED');
    }
  }

  public broadcastProjector(
    state: SharedProjectorState,
    options?: { debouncePersistMs?: number }
  ): void {
    const store = useMultiplayerStore.getState();
    const nowSynced = this.getSyncedNowMs();
    const stamped: SharedProjectorState = {
      ...state,
      updatedBy: store.playerId,
      updatedAt: nowSynced,
    };
    this.latestProjectorState = stamped;
    this.lastAppliedProjectorUpdatedAt = stamped.updatedAt ?? nowSynced;
    this.lastAppliedProjectorSig = this.buildProjectorSig(stamped);

    if (!store.sessionToken) {
      this.pendingProjectorBroadcast = stamped;
      return;
    }

    const channel = this.channel;
    const client = getSupabaseClient();

    if (channel && store.connectionState === 'connected') {
      void channel.send({
        type: 'broadcast',
        event: 'projector',
        payload: {
          eventId: makeEventId('proj'),
          sender_id: store.playerId,
          sent_at: Date.now(),
          payload: stamped,
        } satisfies BroadcastEnvelope<SharedProjectorState>,
      });
    }

    if (!client) return;
    const persistNow = () => {
      void this.persistWorldStatePatch('projector', stamped);
    };

    if (this.projectorPersistTimer) {
      clearTimeout(this.projectorPersistTimer);
      this.projectorPersistTimer = null;
    }

    const debounceMs = options?.debouncePersistMs ?? 0;
    if (debounceMs > 0) {
      this.projectorPersistTimer = setTimeout(() => {
        this.projectorPersistTimer = null;
        persistNow();
      }, debounceMs);
    } else {
      persistNow();
    }
  }

  public broadcastRoomLights(lightsOn: boolean): void {
    const store = useMultiplayerStore.getState();
    const nowSynced = this.getSyncedNowMs();
    const stamped: SharedRoomLightsState = {
      lightsOn,
      updatedBy: store.playerId,
      updatedAt: nowSynced,
    };
    this.latestRoomLightsState = stamped;
    this.lastAppliedRoomLightsUpdatedAt = stamped.updatedAt ?? nowSynced;

    if (!store.sessionToken) {
      this.pendingRoomLightsBroadcast = stamped;
      return;
    }

    const channel = this.channel;
    if (channel && store.connectionState === 'connected') {
      void channel.send({
        type: 'broadcast',
        event: 'room_lights',
        payload: {
          eventId: makeEventId('lights'),
          sender_id: store.playerId,
          sent_at: Date.now(),
          payload: stamped,
        } satisfies BroadcastEnvelope<SharedRoomLightsState>,
      });
    }
  }

  public broadcastRoomEnvironment(state: Omit<SharedRoomEnvironmentState, 'updatedAt' | 'updatedBy'>): void {
    const store = useMultiplayerStore.getState();
    const nowSynced = this.getSyncedNowMs();
    const stamped: SharedRoomEnvironmentState = {
      ...state,
      cabinetItemsTaken: { ...state.cabinetItemsTaken },
      ...(state.betuahFansOn ? { betuahFansOn: { ...state.betuahFansOn } } : {}),
      updatedBy: store.playerId,
      updatedAt: nowSynced,
    };
    this.latestRoomEnvironmentState = stamped;
    this.lastAppliedRoomEnvUpdatedAt = stamped.updatedAt ?? nowSynced;

    if (!store.sessionToken) {
      this.pendingRoomEnvBroadcast = stamped;
      return;
    }

    const channel = this.channel;
    if (channel && store.connectionState === 'connected') {
      void channel.send({
        type: 'broadcast',
        event: 'room_environment',
        payload: {
          eventId: makeEventId('env'),
          sender_id: store.playerId,
          sent_at: Date.now(),
          payload: stamped,
        } satisfies BroadcastEnvelope<SharedRoomEnvironmentState>,
      });
    }
  }

  public broadcastClassAnnouncement(announcement: SharedClassAnnouncement): void {
    const store = useMultiplayerStore.getState();
    const channel = this.channel;
    if (!store.sessionToken || !channel || store.connectionState !== 'connected') return;
    void channel.send({
      type: 'broadcast',
      event: 'class_announcement',
      payload: {
        eventId: makeEventId('ann'),
        sender_id: store.playerId,
        sent_at: Date.now(),
        payload: announcement,
      } satisfies BroadcastEnvelope<SharedClassAnnouncement>,
    });
  }

  public broadcastPartitionChallenge(challenge: SharedPartitionChallengeBroadcast): void {
    this.latestPartitionChallenge = challenge;
    const store = useMultiplayerStore.getState();
    const channel = this.channel;
    if (!store.sessionToken || !channel || store.connectionState !== 'connected') return;
    void channel.send({
      type: 'broadcast',
      event: 'class_partition_challenge',
      payload: {
        eventId: makeEventId('chal'),
        sender_id: store.playerId,
        sent_at: Date.now(),
        payload: challenge,
      } satisfies BroadcastEnvelope<SharedPartitionChallengeBroadcast>,
    });
  }

  public broadcastWhiteboard(
    payload: WhiteboardBroadcastPayload,
    persist = true,
    broadcastLive = true
  ): void {
    const channel = this.channel;
    const client = getSupabaseClient();
    const store = useMultiplayerStore.getState();
    if (!store.sessionToken) return;

    if (broadcastLive && channel && store.connectionState === 'connected') {
      void channel.send({
        type: 'broadcast',
        event: 'whiteboard',
        payload: {
          eventId: makeEventId('wb'),
          sender_id: store.playerId,
          sent_at: Date.now(),
          payload,
        } satisfies BroadcastEnvelope<WhiteboardBroadcastPayload>,
      });
    }

    if (!persist || !client) return;
    if (payload.action === 'clear') {
      void this.persistWorldStatePatch('whiteboard_clear', {});
    } else if (payload.action === 'reset') {
      void this.persistWorldStatePatch('whiteboard_reset', {});
    } else if (payload.action === 'stroke' && payload.stroke) {
      void this.persistWorldStatePatch('whiteboard_stroke', payload.stroke);
    }
  }

  public broadcastCablePreview(pcId: WorkstationId): void {
    const store = useMultiplayerStore.getState();
    if (!this.channel || store.connectionState !== 'connected' || this.confirmedSeat !== pcId) return;
    const desk = getDesk(pcId);
    void this.channel.send({
      type: 'broadcast', event: 'cable_preview',
      payload: {pcId, sender_id: store.playerId, updatedAt: desk.nextStamp(this.getSyncedNowMs()), cable: desk.snapshot(true)},
    });
  }

  public broadcastWorkstationState(
    payload: Omit<RemoteWorkstationStatePayload, 'updatedBy' | 'updatedAt'>,
    forcePersist = false
  ): void {
    const channel = this.channel;
    const client = getSupabaseClient();
    const store = useMultiplayerStore.getState();
    if (!store.sessionToken || this.confirmedSeat !== payload.pcId) return;

    const now = performance.now();
    const prev = this.workstationThrottleMap.get(payload.pcId) ?? 0;
    if (!forcePersist && now - prev < 200) return;
    this.workstationThrottleMap.set(payload.pcId, now);

    const desk = getDesk(payload.pcId);
    const fullPayload: RemoteWorkstationStatePayload = {
      ...payload,
      mode: desk.mode,
      cable: desk.snapshot(true),
      updatedBy: store.playerId,
      updatedAt: desk.nextStamp(this.getSyncedNowMs()),
    };

    if (channel && store.connectionState === 'connected') {
      void channel.send({
        type: 'broadcast',
        event: 'workstation_state',
        payload: {
          eventId: makeEventId('ws'),
          sender_id: store.playerId,
          sent_at: Date.now(),
          payload: fullPayload,
        } satisfies BroadcastEnvelope<RemoteWorkstationStatePayload>,
      });
    }

    if (forcePersist && client) {
      const saved = { ...fullPayload, cable: desk.snapshot() };
      this.workstationWrites = this.workstationWrites.then(async () => {
        if (useMultiplayerStore.getState().sessionToken === store.sessionToken)
          await this.persistWorldStatePatch('workstation', saved);
      });
    }
  }

  private recordChatHistory(msg: SharedChatMessage): void {
    if (msg.kind !== 'chat') return;
    if (this.recentChatHistory.some((m) => m.id === msg.id)) return;
    this.recentChatHistory.push(msg);
    if (this.recentChatHistory.length > 30) {
      this.recentChatHistory = this.recentChatHistory.slice(-30);
    }
  }

  public applyRemoteChatMessage(raw: Partial<SharedChatMessage> | null | undefined): SharedChatMessage | null {
    const clean = sanitizeChatMessage(raw);
    if (!clean) return null;
    if (clean.sender_id === useMultiplayerStore.getState().playerId) return null;
    if (!this.recordEventId(`chat-msg-${clean.id}`)) return null;
    // Stamp with receiver clock if remote clock is wildly skewed (>5m) while preserving relative order
    const now = Date.now();
    const stamped: SharedChatMessage =
      Math.abs(now - clean.sent_at) > 5 * 60 * 1000 ? { ...clean, sent_at: now } : clean;
    this.recordChatHistory(stamped);
    this.handlers.onRemoteChatMessage?.(stamped);
    return stamped;
  }

  public sendChatMessage(
    rawText: string,
    context?: {
      location?: 'LAB' | 'BETUAH';
      seatedPcId?: WorkstationId | null;
      replyTo?: ChatReplyReference | null;
      nowMs?: number;
    }
  ): ChatSendResult {
    const text = sanitizeChatText(rawText);
    if (!text) {
      return { ok: false, error: 'EMPTY_MESSAGE' };
    }

    const now = context?.nowMs ?? Date.now();
    const windowMs = 4000;
    const maxBurst = 5;
    this.chatSendTimestamps = this.chatSendTimestamps.filter((ts) => now - ts < windowMs);
    if (this.chatSendTimestamps.length >= maxBurst) {
      const oldest = this.chatSendTimestamps[0];
      return {
        ok: false,
        error: 'RATE_LIMITED',
        retryAfterMs: Math.max(250, windowMs - (now - oldest)),
      };
    }
    this.chatSendTimestamps.push(now);

    const store = useMultiplayerStore.getState();
    const cleanReply: ChatReplyReference | null =
      context?.replyTo && context.replyTo.id && sanitizeChatText(context.replyTo.text)
        ? {
            id: context.replyTo.id.trim().slice(0, 64),
            username: sanitizeChatText(context.replyTo.username).slice(0, 24) || 'Praktikan',
            text: sanitizeChatText(context.replyTo.text).slice(0, 120),
          }
        : null;
    const message: SharedChatMessage = {
      id: makeEventId('chat'),
      sender_id: store.playerId,
      username: store.username || 'Praktikan',
      avatar_color: store.avatarColor,
      text,
      reply_to: cleanReply,
      location: context?.location,
      seated_pc_id: context?.seatedPcId ?? null,
      kind: 'chat',
      sent_at: now,
    };

    this.recordChatHistory(message);
    store.addChatMessage(message, { incrementUnread: false });

    const channel = this.channel;
    if (channel && store.connectionState === 'connected') {
      void channel.send({
        type: 'broadcast',
        event: 'chat_message',
        payload: {
          eventId: makeEventId('chat-ev'),
          sender_id: store.playerId,
          sent_at: now,
          payload: message,
        } satisfies BroadcastEnvelope<SharedChatMessage>,
      });
    }

    return { ok: true, message };
  }

  public broadcastVoiceState(state: Omit<VoiceStateBroadcastPayload, 'player_id'>): void {
    const channel = this.channel;
    const store = useMultiplayerStore.getState();
    if (!channel || store.connectionState !== 'connected') return;
    const payload: VoiceStateBroadcastPayload = {
      ...state,
      player_id: store.playerId,
    };
    void channel.send({
      type: 'broadcast',
      event: 'voice_state',
      payload: {
        eventId: makeEventId('vstate'),
        sender_id: store.playerId,
        sent_at: Date.now(),
        payload,
      } satisfies BroadcastEnvelope<VoiceStateBroadcastPayload>,
    });
  }

  public sendVoiceOffer(targetId: string, sdp: RTCSessionDescriptionInit): void {
    const channel = this.channel;
    const store = useMultiplayerStore.getState();
    if (!targetId || !channel || store.connectionState !== 'connected') return;
    void channel.send({
      type: 'broadcast',
      event: 'voice_offer',
      payload: {
        eventId: makeEventId('voffer'),
        sender_id: store.playerId,
        sent_at: Date.now(),
        payload: { target_id: targetId, sdp },
      } satisfies BroadcastEnvelope<VoiceOfferPayload>,
    });
  }

  public sendVoiceAnswer(targetId: string, sdp: RTCSessionDescriptionInit): void {
    const channel = this.channel;
    const store = useMultiplayerStore.getState();
    if (!targetId || !channel || store.connectionState !== 'connected') return;
    void channel.send({
      type: 'broadcast',
      event: 'voice_answer',
      payload: {
        eventId: makeEventId('vanswer'),
        sender_id: store.playerId,
        sent_at: Date.now(),
        payload: { target_id: targetId, sdp },
      } satisfies BroadcastEnvelope<VoiceAnswerPayload>,
    });
  }

  public sendVoiceIce(targetId: string, candidate: RTCIceCandidateInit): void {
    const channel = this.channel;
    const store = useMultiplayerStore.getState();
    if (!targetId || !channel || store.connectionState !== 'connected') return;
    void channel.send({
      type: 'broadcast',
      event: 'voice_ice',
      payload: {
        eventId: makeEventId('vice'),
        sender_id: store.playerId,
        sent_at: Date.now(),
        payload: { target_id: targetId, candidate },
      } satisfies BroadcastEnvelope<VoiceIcePayload>,
    });
  }

  public resetChatRateLimitForTests(): void {
    this.chatSendTimestamps = [];
    this.recentChatHistory = [];
  }
}

export const multiplayerService = new MultiplayerService();
