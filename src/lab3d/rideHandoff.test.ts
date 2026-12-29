import { expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { LabSceneEngine } from './LabSceneEngine';
import { useMultiplayerStore } from '../multiplayer/useMultiplayerStore';
import { useLabStore } from '../store/useLabStore';
import { PLAYER_EYE_HEIGHT } from './labLayout';
import type { PlayerStateBroadcastPayload } from '../multiplayer/types';

it('keeps a passenger at the parked vehicle, follows the next driver and allows manual exit', () => {
  const engine = Object.assign(Object.create(LabSceneEngine.prototype), {
    seatRequest: { driverId:'first', vehicleId:'same-car' },
    reParkedCars: [], playerPos:new Vector3(), ragdollTimerSec:0,
    updateRideCamera:vi.fn(()=>true), clearMovementKeys:vi.fn(),
  });
  const lab = useLabStore.getState();
  const network = useMultiplayerStore.getState();
  const driver = (id:string, x:number) => ({
    player_id:id, sent_at:Date.now(), position:{x,y:1.26+PLAYER_EYE_HEIGHT,z:-80},rotation:{yaw:0,pitch:0},
    car:{variant:'SEDAN',worldCarId:'same-car',bodyHex:0,speed:0,steer:0}, passengers:[network.playerId],
  } as PlayerStateBroadcastPayload);
  try {
    useLabStore.setState({interactionMode:'ROAMING',activeLocation:'LAB',playerWasted:false});
    useMultiplayerStore.setState({connectionState:'connected',remoteStates:{first:driver('first',-24)}});
    expect(engine.updatePassenger(.016)).toBe(true);
    useMultiplayerStore.setState({remoteStates:{}});
    expect(engine.updatePassenger(.016)).toBe(true);
    engine.reParkedCars.push({id:'same-car',x:-23,y:1.26,z:-80,yaw:0});
    engine.requestUntil = 0;
    expect(engine.updatePassenger(.016)).toBe(true);
    expect(engine.playerPos.x).toBe(-23);
    engine.reParkedCars = [];
    useMultiplayerStore.setState({remoteStates:{second:driver('second',-22)}});
    expect(engine.updatePassenger(.016)).toBe(true);
    expect(engine.playerPos.x).toBe(-22);
    expect(engine.seatRequest.driverId).toBe('second');
    engine.togglePassenger();
    expect(engine.seatRequest).toBeUndefined();
    expect(engine.playerPos.x).not.toBe(-22);
  } finally {
    useLabStore.setState(lab);
    useMultiplayerStore.setState(network);
  }
});
