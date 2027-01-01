import { isLocalBlobVideoUrl } from '../lab3d/betuahTvChannels';
import { useLabStore } from '../store/useLabStore';
import { multiplayerService } from './multiplayerService';

/**
 * Broadcasts the unified Lab + Betuah + Underground Party Club environment snapshot
 * so every connected player stays synchronized across doors, fans, TV, AC, lights, and breakers.
 */
export function broadcastCurrentRoomEnvironment(): void {
  const s = useLabStore.getState();
  const isLocalBlob = isLocalBlobVideoUrl(s.betuahTvVideoSrc);
  multiplayerService.broadcastRoomEnvironment({
    mainPowerOn: s.mainPowerOn,
    ceilingLightsOn: s.ceilingLightsOn,
    acPoweredOn: s.acPoweredOn,
    acTemperature: s.acTemperature,
    acSwingOn: s.acSwingOn,
    glassDoorOpen: s.glassDoorOpen,
    glassDoorLocked: s.glassDoorLocked,
    serverRackDoorOpen: s.serverRackDoorOpen,
    labNetworkOnline: s.labNetworkOnline,
    cabinetDoorOpen: s.cabinetDoorOpen,
    cabinetItemsTaken: { ...s.cabinetItemsTaken },
    betuahWcDoorOpen: s.betuahWcDoorOpen,
    courtyardWcDoorsOpen: [...s.courtyardWcDoorsOpen],
    betuahClubDoorLocked: s.betuahClubDoorLocked,
    betuahClubDoorOpen: s.betuahClubDoorOpen,
    betuahClubTrackId: s.betuahClubTrackId,
    betuahClubTrackSrc: s.betuahClubTrackSrc,
    betuahClubTrackTitle: s.betuahClubTrackTitle,
    betuahClubMusicPlaying: s.betuahClubMusicPlaying,
    betuahClubTrackStartedAt: s.betuahClubTrackStartedAt,
    betuahTvPoweredOn: s.betuahTvPoweredOn,
    betuahTvChannelIndex: s.betuahTvChannelIndex,
    betuahTvMode: isLocalBlob ? 'CHANNEL' : s.betuahTvMode,
    betuahTvMediaUrl: s.betuahTvMediaUrl,
    betuahTvMediaId: s.betuahTvMediaId,
    betuahTvVideoSrc: isLocalBlob ? null : s.betuahTvVideoSrc,
    betuahTvMediaTitle: isLocalBlob ? '' : s.betuahTvMediaTitle,
    betuahTvStartedAt: s.betuahTvStartedAt,
    betuahFansOn: { ...s.betuahFansOn },
  });
}
