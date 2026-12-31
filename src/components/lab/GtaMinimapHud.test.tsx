import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  COURTYARD_UPPER_Y,
  DIPATI_UKUR_SHIFT_X,
  UNIKOM_BASEMENT_FLOOR_OFFSET,
  UNIKOM_BASEMENT_PLAN,
  UNIKOM_BASEMENT_STAIR_BOUNDS,
} from '../../lab3d/labLayout';
import { kamdagParking, kamdagPoint } from '../../lab3d/kamdagLayout';
import { useMultiplayerStore } from '../../multiplayer/useMultiplayerStore';
import { useLabStore } from '../../store';
import { GTA_BLIP_SPRITE_IDS, getGtaBlipUrl } from './gtaBlipSprites';
import {
  GtaMinimapHud,
  computeGpsRoutePoints,
  getMinimapZoneLabel,
  projectTiltedRadarPoint,
  stepSmoothMapCamera,
  worldToRadarLocal,
} from './GtaMinimapHud';

const mapIconAssets = import.meta.glob('/public/images/map-icons/*.svg');

describe('GtaMinimapHud', () => {
  beforeEach(() => {
    useLabStore.getState().resetLabSession();
    useMultiplayerStore.getState().resetSessionState();
  });

  it('projects world XZ offsets cleanly into heading-up radar coordinates', () => {
    // Facing North (yaw = 0): World North (-Z) is +forward, World East (+X) is +right
    const north0 = worldToRadarLocal(0, -10, 0, 0, 0);
    expect(north0.right).toBeCloseTo(0, 5);
    expect(north0.forward).toBeCloseTo(10, 5);

    const east0 = worldToRadarLocal(10, 0, 0, 0, 0);
    expect(east0.right).toBeCloseTo(10, 5);
    expect(east0.forward).toBeCloseTo(0, 5);

    // Facing West (yaw = +PI/2): West (-X) is straight ahead (+forward), North (-Z) is to the right
    const west90 = worldToRadarLocal(-10, 0, 0, 0, Math.PI / 2);
    expect(west90.right).toBeCloseTo(0, 5);
    expect(west90.forward).toBeCloseTo(10, 5);

    const north90 = worldToRadarLocal(0, -10, 0, 0, Math.PI / 2);
    expect(north90.right).toBeCloseTo(10, 5);
    expect(north90.forward).toBeCloseTo(0, 5);
  });

  it('distinguishes the Forklik hall from the driveway directly below it', () => {
    expect(getMinimapZoneLabel('LAB', -14.63, 7.36, -73.88, 1, false)).toBe('FORKLIK BILIAR · L2');
    expect(getMinimapZoneLabel('LAB', -14.63, 2.84, -73.88, 1, false)).toBe('FORKLIK · L1');
    expect(getMinimapZoneLabel('LAB', -14.63, 11.78, -73.88, 1, false)).toBe('FORKLIK BILIAR · L3');
    expect(getMinimapZoneLabel('LAB', -14.63, 16.33, -73.88, 1, false)).toBe('FORKLIK BILIAR · L4');
  });

  it('distinguishes the Kamdag bridge, parking, upstairs WC and exit to Dago', () => {
    const zone = (u: number, v: number, y: number) => {
      const { x, z } = kamdagPoint(u, v);
      return getMinimapZoneLabel('LAB', x, y, z, 1, false);
    };
    expect(zone(-7.35, 11.55, 3.64)).toBe('KAMDAG · PARKIR MOTOR');
    expect(zone(-7.35, 11.55, 7.27)).toBe('KELAS L2 · PASCA SARJANA');
    expect(zone(-10, 16.4, 7.27)).toBe('WC LANTAI 2 · KAMPUS DAGO');
    expect(zone(24, 0, 2.84)).toBe('KAMDAG · PINTU JL. DAGO');
    const { x, z } = kamdagPoint(38.05, 0);
    const route = computeGpsRoutePoints(kamdagParking.x, kamdagParking.z, x, z);
    expect(route).toContainEqual(kamdagPoint(0, 11.55));
    expect(route).toContainEqual(kamdagPoint(0, 0));
  });

  it('detects dynamic UNIKOM, Unikommart, Hits Radio, Dipati Ukur, and Betuah zone labels', () => {
    expect(getMinimapZoneLabel('LAB', 0, 1.66, 0, 1, false)).toBe('LAB KOMPUTER UNIKOM');
    expect(getMinimapZoneLabel('LAB', -25, 2.84, -3.5, 1, false)).toBe('UNIKOMMART (ALFAMART)');
    expect(getMinimapZoneLabel('LAB', -16.6, 1.66, 18.2, 1, false)).toBe('GEDUNG HITS RADIO 103.9');
    expect(getMinimapZoneLabel('LAB', -38.5, 2.84, -20.0, 1, false)).toBe('JL. DIPATI UKUR');
    expect(getMinimapZoneLabel('LAB', -51.5, 2.84, -85.0, 1, false)).toBe(
      'GEDUNG UNIKOM · SMART BLDG'
    );
    expect(getMinimapZoneLabel('LAB', 0, 2.84, 42.0, 1, false)).toBe(
      'LAPANG PARKIR · KAMPUS DAGO'
    );
    expect(getMinimapZoneLabel('LAB', 26.5, 6.63, 39.0, 1, false)).toBe(
      'KELAS L2 · PASCA SARJANA'
    );
    expect(getMinimapZoneLabel('LAB', -9.2, 1.66, 1.5, 1, false)).toBe('FOTOKOPI & KIOS KOPI');

    expect(getMinimapZoneLabel('BETUAH', 40, 1.66, 0, 1, false)).toBe('WARMINDO BETUAH · L1');
    expect(getMinimapZoneLabel('BETUAH', 40, 5.0, -10, 2, true)).toBe('BETUAH NIGHT CLUB');
    expect(getMinimapZoneLabel('BETUAH', 120, 1.66, 0, 1, false)).toBe('PLAZA GEDUNG UNIKOM');

    // Updated Jl. Dipati Ukur 1:1 landmarks
    expect(getMinimapZoneLabel('LAB', -50.0, 1.66, -239.6, 1, false)).toBe('WARMINDO BETUAH · L1');
    expect(getMinimapZoneLabel('LAB', -22.0, 1.66, -153.0, 1, false)).toBe('INDOMARET DIPATIUKUR 85');
    expect(getMinimapZoneLabel('LAB', -22.0, 1.66, -135.0, 1, false)).toBe('RICHEESE FACTORY');
    expect(getMinimapZoneLabel('LAB', -23.0, 1.66, -185.0, 1, false)).toBe('TOMORO COFFEE');
    expect(getMinimapZoneLabel('LAB', -23.0, 1.66, -204.0, 1, false)).toBe("FOUR C'S & RARAYSAE");
  });

  it('labels B1 canteen, lift 4/5 and stairs from the shared basement floor plan', () => {
    const eyeY = COURTYARD_UPPER_Y + 0.08 + UNIKOM_BASEMENT_FLOOR_OFFSET + 1.58;
    const surfaceEyeY = COURTYARD_UPPER_Y + 0.08 + 1.58;
    const labelAt = (planX: number, z: number, y = eyeY) =>
      getMinimapZoneLabel('LAB', planX + DIPATI_UKUR_SHIFT_X, y, z, 1, false);
    const mid = (a: number, b: number) => (a + b) / 2;
    const { canteen, liftLobby, ropeLine, wallBlock, centralLanes } = UNIKOM_BASEMENT_PLAN;
    const stair = UNIKOM_BASEMENT_STAIR_BOUNDS;

    // Canteen room behind the hall's West wall, including just inside its doorway
    expect(labelAt(mid(canteen.minSx, canteen.maxSx), mid(canteen.minZ, canteen.maxZ))).toBe(
      'UNIKOM CANTEEN · B1'
    );
    expect(labelAt(canteen.maxSx - 0.3, mid(canteen.doorMinZ, canteen.doorMaxZ))).toBe(
      'UNIKOM CANTEEN · B1'
    );

    // Lift 4/5 core and the apron in front of it, up to the rope line
    expect(labelAt(mid(liftLobby.maxSx, ropeLine.sx), mid(liftLobby.minZ, liftLobby.maxZ))).toBe(
      'LIFT 4 & 5 · B1'
    );
    expect(labelAt(ropeLine.sx + 0.5, mid(liftLobby.minZ, liftLobby.maxZ))).toBe(
      'BASEMENT B1 · SMART BLDG'
    );

    // Stairs in the North-West corner
    expect(labelAt(mid(stair.minSx, stair.maxSx), mid(stair.lowerMinZ, stair.lowerMaxZ))).toBe(
      'TANGGA · B1'
    );

    // The old hand-written zones no longer claim the wrong rooms
    expect(labelAt(mid(wallBlock.minSx, wallBlock.maxSx) + 2, mid(wallBlock.minZ, wallBlock.maxZ))).toBe(
      'BASEMENT B1 · SMART BLDG'
    );
    expect(labelAt(mid(centralLanes.minSx, centralLanes.maxSx), centralLanes.midZ)).toBe(
      'BASEMENT B1 · SMART BLDG'
    );

    // Street level above the same footprint keeps the surface label
    expect(labelAt(mid(liftLobby.maxSx, ropeLine.sx), mid(liftLobby.minZ, liftLobby.maxZ), surfaceEyeY)).toBe(
      'GEDUNG UNIKOM · SMART BLDG'
    );
  });

  it('renders in ROAMING mode, toggles zoom on click or KeyZ, and hides in WORKSTATION or chatOpen', async () => {
    const user = userEvent.setup();

    render(
      <GtaMinimapHud
        getPlayerTelemetry={() => ({ x: -25.0, y: 2.84, z: -3.5, yaw: Math.PI / 2 })}
      />
    );

    // Hidden while still on START welcome screen
    expect(screen.queryByTestId('gta-minimap-hud')).not.toBeInTheDocument();

    act(() => {
      useLabStore.getState().startRoaming();
    });

    const hud = screen.getByTestId('gta-minimap-hud');
    expect(hud).toHaveAttribute('data-expanded', 'false');
    expect(screen.getByTestId('gta-minimap-zone')).toHaveTextContent('UNIKOMMART (ALFAMART)');

    // Click toggles zoom/expand
    await user.click(screen.getByRole('button', { name: /Perluas Minimap/i }));
    expect(screen.getByTestId('gta-minimap-hud')).toHaveAttribute('data-expanded', 'true');

    // KeyZ toggles back to compact
    fireEvent.keyDown(window, { key: 'z', code: 'KeyZ' });
    expect(screen.getByTestId('gta-minimap-hud')).toHaveAttribute('data-expanded', 'false');

    // Does not toggle while typing in an input element
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    fireEvent.keyDown(input, { key: 'z', code: 'KeyZ' });
    expect(screen.getByTestId('gta-minimap-hud')).toHaveAttribute('data-expanded', 'false');
    input.remove();

    // Hides when entering WORKSTATION mode
    act(() => {
      useLabStore.getState().focusWorkstation('PC-01');
    });
    expect(screen.queryByTestId('gta-minimap-hud')).not.toBeInTheDocument();

    // Restores when returning to ROAMING, and hides again when opening Chat
    act(() => {
      useLabStore.getState().startRoaming();
    });
    expect(screen.getByTestId('gta-minimap-hud')).toBeInTheDocument();

    act(() => {
      useLabStore.getState().setChatOpen(true);
    });
    expect(screen.queryByTestId('gta-minimap-hud')).not.toBeInTheDocument();
  });

  it('opens GTA-style full map modal with Legend via KeyM, highlights selected legend items, and closes via Escape/KeyM', async () => {
    const user = userEvent.setup();
    useLabStore.setState({
      interactionMode: 'ROAMING',
      activeLocation: 'LAB',
      locatorOpen: false,
      chatOpen: false,
    });

    render(
      <GtaMinimapHud getPlayerTelemetry={() => ({ x: -38.5, y: 1.66, z: -42.0, yaw: 0 })} />
    );

    expect(screen.queryByTestId('gta-full-map-modal')).not.toBeInTheDocument();

    // Press KeyM to open full GTA Map + Legend
    fireEvent.keyDown(window, { key: 'm', code: 'KeyM' });
    expect(screen.getByTestId('gta-full-map-modal')).toBeInTheDocument();
    const legend = screen.getByTestId('gta-map-legend');
    expect(legend).toHaveTextContent('Lab Komputer UNIKOM');
    expect(legend).toHaveTextContent('UNIKOM Smart Building');
    expect(legend).toHaveTextContent('Gedung Miracle & BNI');
    expect(legend).toHaveTextContent('Halte TMB UNIKOM');
    expect(legend).toHaveTextContent('Titik Jemput Ojol');
    expect(legend).toHaveTextContent('SPBU Pertamina Dago');
    expect(legend).toHaveTextContent('SPBU Pertamina Sekeloa');

    // Click a legend item to focus & highlight it
    const halteBtn = screen.getByRole('button', { name: /Halte TMB UNIKOM/i });
    await user.click(halteBtn);
    expect(halteBtn).toHaveAttribute('aria-pressed', 'true');

    // Press Escape to close cleanly
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    expect(screen.queryByTestId('gta-full-map-modal')).not.toBeInTheDocument();

    // Open via M button on minimap and close via KeyM
    await user.click(screen.getByTestId('gta-minimap-open-map-btn'));
    expect(screen.getByTestId('gta-full-map-modal')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'm', code: 'KeyM' });
    expect(screen.queryByTestId('gta-full-map-modal')).not.toBeInTheDocument();
  });

  it('renders live player HP bar and numeric readout under minimap and hides when WASTED', () => {
    useLabStore.setState({
      interactionMode: 'ROAMING',
      activeLocation: 'LAB',
      locatorOpen: false,
      chatOpen: false,
    });

    render(
      <GtaMinimapHud getPlayerTelemetry={() => ({ x: -38.5, y: 1.66, z: -20.0, yaw: 0 })} />
    );

    const hpBar = screen.getByTestId('player-health-bar');
    const hpVal = screen.getByTestId('player-health-value');
    expect(hpBar).toHaveAttribute('aria-valuenow', '100');
    expect(hpVal).toHaveTextContent('100');

    act(() => {
      useLabStore.getState().applyPlayerDamage(45, 'Tertabrak Mobil di Jl. Dipati Ukur');
    });

    expect(screen.getByTestId('player-health-bar')).toHaveAttribute('aria-valuenow', '55');
    expect(screen.getByTestId('player-health-value')).toHaveTextContent('55');

    // Reaching 0 HP triggers WASTED and hides the minimap cleanly
    act(() => {
      useLabStore.getState().applyPlayerDamage(60, 'Tertabrak Mobil di Jl. Dipati Ukur');
    });
    expect(useLabStore.getState().playerWasted).toBe(true);
    expect(screen.queryByTestId('gta-minimap-hud')).not.toBeInTheDocument();
  });

  it('sets and clears an active GPS waypoint from Legend, shows live distance on minimap, and computes road route', async () => {
    const user = userEvent.setup();
    useLabStore.setState({
      interactionMode: 'ROAMING',
      activeLocation: 'LAB',
      locatorOpen: false,
      chatOpen: false,
    });

    const route = computeGpsRoutePoints(0, 0, -54, -239.6);
    expect(route.length).toBeGreaterThanOrEqual(4);
    expect(route[0]).toEqual({ x: 0, z: 0 });
    expect(route[route.length - 1]).toEqual({ x: -54, z: -239.6 });

    render(
      <GtaMinimapHud getPlayerTelemetry={() => ({ x: -38.5, y: 1.66, z: -42.0, yaw: 0 })} />
    );

    fireEvent.keyDown(window, { key: 'm', code: 'KeyM' });
    expect(screen.getByTestId('gta-full-map-modal')).toBeInTheDocument();

    // Filter Legend to Kuliner and set GPS waypoint to TOMORO COFFEE
    await user.click(screen.getByRole('button', { name: 'Kuliner' }));
    const tomoroBtn = screen.getByRole('button', { name: /TOMORO COFFEE/i });
    await user.click(tomoroBtn);
    expect(tomoroBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('gta-map-clear-waypoint-btn')).toBeInTheDocument();

    // Close map and verify live waypoint chip on minimap
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    expect(screen.getByTestId('minimap-waypoint-chip')).toHaveTextContent(/\d+m/);

    // Reopen map and clear GPS waypoint
    fireEvent.keyDown(window, { key: 'm', code: 'KeyM' });
    await user.click(screen.getByTestId('gta-map-clear-waypoint-btn'));
    expect(screen.queryByTestId('gta-map-clear-waypoint-btn')).not.toBeInTheDocument();
  });

  it('supports instant location search with genuine empty-state recovery and collapsible directory drawer', async () => {
    const user = userEvent.setup();
    useLabStore.setState({
      interactionMode: 'ROAMING',
      activeLocation: 'LAB',
      locatorOpen: false,
      chatOpen: false,
    });

    render(
      <GtaMinimapHud getPlayerTelemetry={() => ({ x: -38.5, y: 1.66, z: -42.0, yaw: 0 })} />
    );

    fireEvent.keyDown(window, { key: 'm', code: 'KeyM' });
    const searchInput = screen.getByLabelText('Cari lokasi di peta');
    await user.type(searchInput, 'Indomaret');
    expect(screen.getByRole('button', { name: /Indomaret Dipatiukur 85/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /TOMORO COFFEE/i })).not.toBeInTheDocument();

    // Non-matching query displays actionable empty state
    await user.clear(searchInput);
    await user.type(searchInput, 'LokasiTidakAdaXYZ');
    expect(screen.getByText(/Tidak ada lokasi cocok/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Tampilkan Semua Lokasi/i }));
    expect(screen.getByRole('button', { name: /TOMORO COFFEE/i })).toBeInTheDocument();

    // Collapsing & reopening directory drawer works cleanly
    await user.click(screen.getByRole('button', { name: 'Sembunyikan Daftar Lokasi' }));
    expect(screen.queryByTestId('gta-map-legend')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Buka Daftar Lokasi' }));
    expect(screen.getByTestId('gta-map-legend')).toBeInTheDocument();
  });

  it('projects tilted GTA V 3D radar points accurately and resolves all 17 sprite IDs to project-owned map icons', () => {
    const cx = 118;
    const cy = 95.2;

    // Flat mode (expanded radar): identity
    expect(projectTiltedRadarPoint(140, 60, cx, cy, false)).toEqual({ x: 140, y: 60, scale: 1 });

    // Player arrow origin stays locked at (cx, cy)
    const origin = projectTiltedRadarPoint(cx, cy, cx, cy, true);
    expect(origin.x).toBeCloseTo(cx, 5);
    expect(origin.y).toBeCloseTo(cy, 5);
    expect(origin.scale).toBeCloseTo(1, 5);

    // Horizon (above cy) narrows (scale < 1), foreground (below cy) widens (scale > 1)
    const ahead = projectTiltedRadarPoint(cx + 30, cy - 45, cx, cy, true);
    const behind = projectTiltedRadarPoint(cx + 30, cy + 25, cx, cy, true);
    expect(ahead.scale).toBeLessThan(1);
    expect(behind.scale).toBeGreaterThan(1);
    expect(behind.x - cx).toBeGreaterThan(ahead.x - cx);

    // Every sprite ID resolves to an existing project-owned SVG in public/images/map-icons/
    expect(GTA_BLIP_SPRITE_IDS).toHaveLength(19);
    expect(getGtaBlipUrl('radar_high_heel')).toBe('/images/map-icons/high-heel.svg');
    for (const id of GTA_BLIP_SPRITE_IDS) {
      const url = getGtaBlipUrl(id);
      expect(url).toMatch(/^\/images\/map-icons\/[a-z-]+\.svg$/);
      expect(mapIconAssets[`/public${url}`]).toBeDefined();
    }

    // Full Map legend renders map icon <img> tags with explicit width & height
    useLabStore.setState({
      interactionMode: 'ROAMING',
      activeLocation: 'LAB',
      locatorOpen: false,
      chatOpen: false,
    });
    render(
      <GtaMinimapHud getPlayerTelemetry={() => ({ x: 0, y: 1.66, z: 0, yaw: 0 })} />
    );
    fireEvent.keyDown(window, { key: 'm', code: 'KeyM' });
    const legend = screen.getByTestId('gta-map-legend');
    const imgs = legend.querySelectorAll('img');
    expect(imgs.length).toBeGreaterThanOrEqual(10);
    for (const img of imgs) {
      expect(img.getAttribute('src')).toMatch(/^\/images\/map-icons\/[a-z-]+\.svg$/);
      expect(img.getAttribute('width')).toBeTruthy();
      expect(img.getAttribute('height')).toBeTruthy();
    }
  });

  it('displays dynamic turn arrow & road distance on minimap and toggles custom waypoints via right-click on full map', async () => {
    const user = userEvent.setup();
    useLabStore.setState({
      interactionMode: 'ROAMING',
      activeLocation: 'LAB',
      locatorOpen: false,
      chatOpen: false,
    });

    render(
      <GtaMinimapHud getPlayerTelemetry={() => ({ x: -38.5, y: 1.66, z: -42.0, yaw: 0 })} />
    );

    fireEvent.keyDown(window, { key: 'm', code: 'KeyM' });
    const modal = screen.getByTestId('gta-full-map-modal');
    const canvas = modal.querySelector('canvas')!;
    const canvasContainer = canvas.parentElement!;

    // Right-click on full map places a road-snapped custom waypoint with a real zone/street label
    fireEvent.contextMenu(canvasContainer, { clientX: 520, clientY: 220 });
    expect(screen.getByTestId('gta-map-clear-waypoint-btn')).toBeInTheDocument();

    // Closing map shows live turn arrow glyph and road distance on minimap chip
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    const turnEl = screen.getByTestId('minimap-waypoint-turn');
    expect(['↑', '↖', '↰', '↗', '↱', '↶']).toContain(turnEl.textContent);
    expect(screen.getByTestId('minimap-waypoint-chip')).toHaveTextContent(/\d+(m|\.\d+km)/);

    // Reopen and clear via clear button
    fireEvent.keyDown(window, { key: 'm', code: 'KeyM' });
    await user.click(screen.getByTestId('gta-map-clear-waypoint-btn'));
    expect(screen.queryByTestId('gta-map-clear-waypoint-btn')).not.toBeInTheDocument();
  });

  it('smoothly eases map zoom, flies to targets, and glides with kinetic inertia on drag release', () => {
    const cam = {
      x: 0,
      z: 0,
      targetX: 100,
      targetZ: -80,
      zoom: 1.0,
      targetZoom: 2.0,
      velX: 0,
      velZ: 0,
    };

    // Single 16ms frame moves smoothly toward target without snapping abruptly
    const moving1 = stepSmoothMapCamera(cam, 0.016, false);
    expect(moving1).toBe(true);
    expect(cam.zoom).toBeGreaterThan(1.1);
    expect(cam.zoom).toBeLessThan(1.35);
    expect(cam.x).toBeGreaterThan(10);
    expect(cam.x).toBeLessThan(35);

    // After ~1.2s of 60fps frames, camera settles cleanly on exact target
    for (let i = 0; i < 75; i += 1) {
      stepSmoothMapCamera(cam, 0.016, false);
    }
    expect(cam.zoom).toBeCloseTo(2.0, 2);
    expect(cam.x).toBeCloseTo(100, 1);
    expect(cam.z).toBeCloseTo(-80, 1);

    // Kinetic flick inertia glides forward and smoothly decays to zero
    cam.velX = 120;
    const xBeforeGlide = cam.x;
    for (let i = 0; i < 60; i += 1) {
      stepSmoothMapCamera(cam, 0.016, false);
    }
    expect(cam.x).toBeGreaterThan(xBeforeGlide + 10);
    expect(Math.abs(cam.velX)).toBeLessThan(2.5);
  });
});
