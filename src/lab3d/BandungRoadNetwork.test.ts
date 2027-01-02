import { buildDagoFrontages } from './DagoFrontages';
import { shoeShopProximity } from './DagoShoeShop';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  BANDUNG_CITY_COLLIDERS,
  BANDUNG_DUMMY_BUILDINGS,
  BANDUNG_LANDMARKS,
  BANDUNG_NODES,
  BANDUNG_ROADBLOCKS,
  BANDUNG_ROADS,
  BANDUNG_ROAD_PATHS,
  BANDUNG_ROAD_SEGMENTS,
  PASUPATI_TURN,
  BANDUNG_STREET_FURNITURE_PLACEMENTS,
  BORROMEUS_COMPOUND_ZONES,
  DAGO_BORROMEUS_LOTS,
  DAGO_LOTS,
  DAGO_MONJU_LOTS,
  DAGO_UNPAD_LOTS,
  DAGO_SHOE_SHOP,
  DAGO_SIDE_STREETS,
  DAGO_WEST_LOTS,
  DISTRICT_DRIVEWAYS,
  DISTRICT_GARDENS,
  MONJU_CENTER_POS,
  MONJU_COMPOUND_ZONES,
  MONJU_FRAME,
  JUANDA_GAPURA_LAYOUT,
  SIMPANG_DAGO_MCD_ACCESS,
  SIMPANG_DAGO_UTILITY_POLES,
  UNPAD_COMPOUND_ZONES,
  UNPAD_FOUNTAIN_POS,
  computeGpsTurnDirection,
  computeRouteLengthMeters,
  findShortestRoadRoute,
  getBandungRoadZoneLabel,
  isPointInsideAkhbarToIthbStrip,
  isPointInsideBorromeusCompound,
  isPointInsideIthbToMakaroniStrip,
  isPointInsideMonjuCompound,
  isPointInsideNeoHotelStrip,
  isPointInsideNeoToSekeloaStrip,
  isPointInsideSekeloaToRizkiEyeStrip,
  isPointInsideSimpangDagoEastStrip,
  isPointInsideSimpangDagoHub,
  isPointInsideSimpangDagoWestStrip,
  isPointInsideUnpadCompound,
  isPointInsideYamahaOppositeStrip,
  northUpMapToWorld,
  queryBandungCollidersNear,
  queryBandungRoadSurface,
  roundGpsRouteCorners,
  snapPointToRoadSegment,
  worldToNorthUpMap,
  type BandungNodeId,
} from './BandungRoadNetwork';
import { buildBandungCityMap } from './BandungCityMapBuilder';
import { junctionCornerGaps, roadFrameAt, roadHalfWidthAt } from './bandungRoadPaths';
import { getDipatiUkurSidewalkSpans } from './dipatiUkurSidewalkProfile';
import { ThirdPersonCameraController } from './ThirdPersonCameraController';
import { resolveCarMovement3Circle, resolveMotorcycleMovementObb } from './DrivableCarController';
import { createBandungBuildingFacadeTextures, createPbrMaterialParams } from './BandungCityTextures';
import { buildNeoHotelDipatiUkur } from './NeoHotelDipatiUkurBuilder';
import { buildNeoToSekeloaRow } from './NeoToSekeloaRowBuilder';
import { buildSekeloaToRizkiEyeRow } from './SekeloaToRizkiEyeRowBuilder';
import { buildYamahaSentraAnugrahRow } from './YamahaSentraAnugrahBuilder';
import { buildBrotherChangRow } from './BrotherChangDipatiUkurBuilder';
import { foreHousePoint } from './brotherChangFrontage';
import { freezeStaticTransforms } from './scenePerfUtils';
import { aabbFromObject, pointInsideAabb } from './viewCulling';
import { isInsideNdowerLot, ndowerPoint } from './ithbFrontage';
import { inSekeloaShops, sekeloaShopFootprints, sekeloaShopPoint } from './sekeloaJunctionLayout';
import { buildAkhbarToIthbRow } from './AkhbarToIthbRowBuilder';
import { buildIthbNeoclassicalMain } from './IthbNeoclassicalBuilder';
import { buildIthbGreenGlassTower } from './IthbGlassTowerBuilder';
import { buildIndomaretDipatiUkur80 } from './IndomaretDipatiUkur80Builder';
import { buildIthbToMakaroniNgeheRow } from './IthbToMakaroniNgeheBuilder';
import { buildKampusDagoFrontParking } from './KampusDagoFrontAndKiosksBuilder';
import { buildKampusDagoSouthSideVilla } from './KampusDagoSouthSideBuilder';
import { buildAlmazDayTransRow } from './AlmazDayTransRowBuilder';
import { buildCircleKLintasSimpangDagoRow } from './CircleKLintasSimpangDagoBuilder';
import { buildSimpangDagoWestNorthRow } from './SimpangDagoWestNorthBuilder';
import { buildSimpangDagoWestSouthRow } from './SimpangDagoWestSouthBuilder';
import { buildSimpangDagoIntersection } from './SimpangDagoIntersectionBuilder';
import { buildRicheeseFactoryBuilding } from './RicheeseFactoryBuilder';
import { buildJackalHolidaysComplex } from './JackalHolidaysBuilder';
import { buildUnpadDipatiUkurFront, UNPAD_FRONT_LAYOUT } from './UnpadDipatiUkurFrontBuilder';
import { createSignAtlas } from './signAtlas';
import {
  applyBandungElevationToObject,
  getBandungElevationAsl,
  getBandungElevationDeltaY,
  getBandungRoadGradientPct,
} from './bandungElevationProfile';
import { COURTYARD_UPPER_Y, PLAYER_RADIUS, getCourtyardGroundY, resolvePlayerMovement } from './labLayout';

describe('BandungRoadNetwork & BandungCityMapBuilder', () => {
  it('rounds gentle bends without cutting through junctions or sharp turns', () => {
    const { rounded, paths } = BANDUNG_ROAD_PATHS;
    for (const id of ['DU_CURVE_N1', 'DU_MID_CURVE', 'JUANDA_KAMPUS', 'SILIWANGI_BEND'] as const) {
      expect(rounded.has(id), id).toBe(true);
    }
    for (const id of ['SIMPANG_DAGO', 'DU_SEKELOA', 'WIRAYUDA_MONJU', 'KUBANG_UTARA'] as const) {
      expect(rounded.has(id), id).toBe(false);
    }
    const fork = BANDUNG_ROAD_SEGMENTS.find((s) => s.fromNodeId === 'DU_BEBEK_ALI' && s.toNodeId === 'DU_UNPAD_NE')!;
    const boulevard = BANDUNG_ROAD_SEGMENTS.find((s) => s.fromNodeId === 'DU_UNPAD_NE' && s.toNodeId === 'DU_UNPAD_SE')!;
    expect(roadHalfWidthAt(fork, 0) * 2).toBeCloseTo(18, 5);
    expect(roadHalfWidthAt(fork, 20) * 2).toBeCloseTo(18, 5);
    expect(roadHalfWidthAt(fork, fork.length)).toBe(boulevard.halfWidth);
    expect(roadHalfWidthAt(boulevard, boulevard.length * 0.5) * 2).toBeCloseTo(19, 5);
    const south = BANDUNG_ROAD_SEGMENTS.find(s => s.fromNodeId === 'DU_UNPAD_SE')!;
    expect(roadHalfWidthAt(south, 0)).toBe(boulevard.halfWidth);
    expect(roadHalfWidthAt(south, 36) * 2).toBeCloseTo(12.8);
    for (const id of rounded) {
      const before = BANDUNG_ROAD_SEGMENTS.find(s => s.toNodeId === id)!;
      const after = BANDUNG_ROAD_SEGMENTS.find(s => s.fromNodeId === id)!;
      const a = paths.get(before)!, b = paths.get(after)!;
      const end = a[a.length - 1];
      expect({ ...end, m: 0 }).toEqual(b[0]);
      const offset = Math.hypot(end.x - before.bx, end.z - before.bz);
      expect(offset).toBeLessThanOrEqual(1.00001);
      if (id === 'DU_CURVE_N1') expect(offset).toBeGreaterThan(0.5);
      expect(queryBandungRoadSurface(end.x, end.z).distToCenter).toBeCloseTo(0);
      expect(snapPointToRoadSegment(end.x, end.z)?.distToSegment).toBeCloseTo(0);
      for (const path of [a, b]) {
        for (let i = 1; i < path.length; i++) {
          const p = path[i - 1], q = path[i];
          expect(q.m).toBeGreaterThan(p.m);
          expect(p.nx * q.nx + p.nz * q.nz).toBeGreaterThan(Math.cos(3 * Math.PI / 180));
        }
      }
    }
  });

  it('fills sharp-turn and junction corners without circular asphalt discs', () => {
    const rightTurn = junctionCornerGaps(0, 0, [
      { dx: 0, dz: -1, halfWidth: 4 },
      { dx: 1, dz: 0, halfWidth: 4 },
    ]);
    expect(rightTurn.length).toBe(2);
    const outer = rightTurn.find((corner) => corner.cx < 0 && corner.cz > 0);
    expect(outer).toBeDefined();
    expect(outer!.cx).toBeCloseTo(-4.06, 2);
    expect(outer!.cz).toBeCloseTo(4.06, 2);

    const through = junctionCornerGaps(0, 0, [
      { dx: 1, dz: 0, halfWidth: 4 },
      { dx: -1, dz: 0, halfWidth: 4 },
    ]);
    expect(through).toHaveLength(0);

    const tee = junctionCornerGaps(0, 0, [
      { dx: 1, dz: 0, halfWidth: 5 },
      { dx: -1, dz: 0, halfWidth: 5 },
      { dx: 0, dz: 1, halfWidth: 4 },
    ]);
    expect(tee).toHaveLength(2);
  });

  it('maintains 1:1 real-life Bandung scale and exact orthogonal North-Up projection round-trip', () => {
    const unikom = BANDUNG_NODES.DU_UNIKOM;
    const betuah = BANDUNG_NODES.DU_BETUAH;
    expect(Math.hypot(betuah.x - unikom.x, betuah.z - unikom.z)).toBeCloseTo(154.6, 1);

    const simpangDago = BANDUNG_NODES.SIMPANG_DAGO;
    const simpangSel = BANDUNG_NODES.SIMPANG_DU_SEL;
    const nsLength = Math.hypot(simpangSel.x - simpangDago.x, simpangSel.z - simpangDago.z);
    expect(nsLength).toBeGreaterThan(1350);
    expect(nsLength).toBeLessThan(1650);

    const juandaBorromeus = BANDUNG_NODES.JUANDA_BORROMEUS;
    const unpadEast = BANDUNG_NODES.DU_UNPAD_SE;
    const ewWidth = Math.hypot(unpadEast.x - juandaBorromeus.x, unpadEast.z - juandaBorromeus.z);
    expect(ewWidth).toBeGreaterThan(480);
    expect(ewWidth).toBeLessThan(660);

    // Exact orthogonal round-trip for every node
    for (const node of Object.values(BANDUNG_NODES)) {
      const m = worldToNorthUpMap(node.x, node.z);
      const back = northUpMapToWorld(m.mx, m.mz);
      expect(back.x).toBeCloseTo(node.x, 5);
      expect(back.z).toBeCloseTo(node.z, 5);
    }

    // Verify true real-life North-Up orientation: Simpang Dago is North (smaller mz) than UNIKOM,
    // Simpang Selatan is South (larger mz), Jl. Ir. H. Juanda is West (smaller mx) than UNPAD!
    const mDago = worldToNorthUpMap(simpangDago.x, simpangDago.z);
    const mUnikom = worldToNorthUpMap(unikom.x, unikom.z);
    const mSel = worldToNorthUpMap(simpangSel.x, simpangSel.z);
    const mJuanda = worldToNorthUpMap(juandaBorromeus.x, juandaBorromeus.z);
    const mUnpad = worldToNorthUpMap(unpadEast.x, unpadEast.z);
    expect(mDago.mz).toBeLessThan(mUnikom.mz - 150);
    expect(mSel.mz).toBeGreaterThan(mUnikom.mz + 1000);
    expect(mJuanda.mx).toBeLessThan(mUnpad.mx - 450);
  });

  it('connects every intersection node in the Bandung road graph via Dijkstra shortest-path routing', () => {
    const start = BANDUNG_NODES.DU_UNIKOM;
    const closedEnds = new Set<BandungNodeId>(BANDUNG_ROADBLOCKS.map((r) => r.nodeId));
    for (const node of Object.values(BANDUNG_NODES)) {
      if (closedEnds.has(node.id) || node.id === 'DU_UNIKOM') continue;
      const route = findShortestRoadRoute(start.x, start.z, node.x, node.z);
      expect(route.length, `Route to ${node.id} must exist`).toBeGreaterThanOrEqual(2);
      expect(route[0].x).toBeCloseTo(start.x, 4);
      expect(route[0].z).toBeCloseTo(start.z, 4);
      expect(route[route.length - 1].x).toBeCloseTo(node.x, 4);
      expect(route[route.length - 1].z).toBeCloseTo(node.z, 4);
    }

    // Verify all 5 major landmarks have valid zone labels
    for (const lm of BANDUNG_LANDMARKS) {
      const label = getBandungRoadZoneLabel(lm.x, lm.z);
      expect(label, `Landmark ${lm.id} must resolve a zone label`).toBeTruthy();
    }
  });

  it('keeps Jl. Ir. H. Juanda and all dummy buildings 100% clear of existing Kampus Dago, roads, and sidewalks', { timeout: 20000 }, () => {
    // 1. Jl. Ir. H. Juanda must clear Kampus Dago back wall (x = 45.2, z in [-15, 68]) by >= 5m beyond sidewalk
    const j1 = BANDUNG_NODES.SIMPANG_DAGO;
    const j2 = BANDUNG_NODES.JUANDA_KAMPUS;
    for (let z = -14; z <= 68; z += 4) {
      const t = (z - j1.z) / (j2.z - j1.z);
      const jx = j1.x + t * (j2.x - j1.x);
      const edgeClearance = jx - 7.0 - 2.3 - 45.2;
      expect(edgeClearance, `Juanda clearance at z=${z}`).toBeGreaterThanOrEqual(5.0);
    }

    // 1b. Real OpenStreetMap footprints line Jl. Dipati Ukur beyond the hand-built corridor on BOTH ends and BOTH sides,
    //     keep real-world sizes, and never replace the corridor itself
    const osm = BANDUNG_DUMMY_BUILDINGS.filter((b) => b.source === 'OSM');
    expect(osm.length).toBeGreaterThanOrEqual(60);
    // Both East & West sides of dipati-ukur-north (cz > 88) are now 1:1 detailed, leaving only outer OSM blocks
    expect(osm.filter((b) => b.cz > 88).length).toBeGreaterThanOrEqual(1);
    expect(osm.filter((b) => b.cz < -284).length).toBeGreaterThanOrEqual(50);
    const justSouthOfBetuah = osm.filter((b) => b.cz < -284 && b.cz > -380);
    expect(justSouthOfBetuah.some((b) => b.cx < -41.5)).toBe(true);
    expect(justSouthOfBetuah.some((b) => b.cx > -41.5)).toBe(true);
    for (const b of osm) {
      expect(b.width).toBeGreaterThanOrEqual(3.5);
      expect(b.depth).toBeGreaterThanOrEqual(3);
      expect(b.width).toBeLessThanOrEqual(90);
      expect(b.depth).toBeLessThanOrEqual(90);
      expect(b.height).toBeGreaterThanOrEqual(4);
      expect(b.height).toBeLessThanOrEqual(60);
      expect(b.label).toBeUndefined();
    }
    // Procedural filler still covers roads without OSM data
    expect(BANDUNG_DUMMY_BUILDINGS.filter((b) => b.source !== 'OSM').length).toBeGreaterThan(80);

    // 2. Zero dummy buildings inside existing detailed corridor or overlapping ANY road/sidewalk
    expect(BANDUNG_DUMMY_BUILDINGS.length).toBeGreaterThan(80);
    for (const b of BANDUNG_DUMMY_BUILDINGS) {
      const cos = Math.cos(b.rotY);
      const sin = Math.sin(b.rotY);
      const hw = b.width * 0.5;
      const hd = b.depth * 0.5;
      const corners: Array<[number, number]> = [
        [b.cx, b.cz],
        [b.cx - hw * cos - hd * sin, b.cz + hw * sin - hd * cos],
        [b.cx + hw * cos - hd * sin, b.cz - hw * sin - hd * cos],
        [b.cx + hw * cos + hd * sin, b.cz - hw * sin + hd * cos],
        [b.cx - hw * cos + hd * sin, b.cz + hw * sin + hd * cos],
      ];
      for (const [px, pz] of corners) {
        const insideExisting = pz >= -282 && pz <= 86 &&
          px >= (pz < -128 ? -73 : pz < -32 ? -102 : -80) && px <= (pz < -32 ? -6 : 50);
        expect(insideExisting, `Dummy ${b.id} must not overlap existing Kampus/UNIKOM`).toBe(false);
        const surf = queryBandungRoadSurface(px, pz);
        expect(surf.onRoad, `Dummy ${b.id} must not touch road asphalt`).toBe(false);
        expect(surf.onSidewalk, `Dummy ${b.id} must not touch sidewalk`).toBe(false);
      }
    }

    // 3. Zero building/median colliders block ANY drivable vehicle lane sampled every 4m
    //    Include both sides of the concrete divider and refuge on the Pasupati approach.
    const roadblockIds = new Set(BANDUNG_ROADBLOCKS.flatMap((rb) => rb.colliders.map((c) => c.id)));
    for (const seg of BANDUNG_ROAD_SEGMENTS) {
      if (seg.isExistingDetailed || seg.category === 'STUB') continue;
      const isDivided =
        seg.roadId === 'ir-h-juanda' ||
        (seg.fromNodeId === 'DU_UNPAD_NE' && seg.toNodeId === 'DU_UNPAD_SE');
      const laneOffsets = seg === PASUPATI_TURN.du ? [-3.2, 3.2] : isDivided ? [-3.75, 3.75] : [0];
      const steps = Math.max(2, Math.ceil(seg.length / 4));
      for (let i = 1; i < steps; i += 1) {
        const t = i / steps;
        const baseX = seg.ax + (seg.bx - seg.ax) * t;
        const baseZ = seg.az + (seg.bz - seg.az) * t;
        for (const latOff of laneOffsets) {
          // Check the centre of the through lane beside the DAMRI buses.
          const effectiveLat =
            seg.fromNodeId === 'DU_UNPAD_NE' && seg.toNodeId === 'DU_UNPAD_SE' && latOff < 0
              ? -3.1
              : latOff;
          const arc = seg === PASUPATI_TURN.du && effectiveLat < 0 && t * seg.length > PASUPATI_TURN.slipStart
            ? PASUPATI_TURN.outboundPose(t * seg.length, -effectiveLat) : null;
          const px = arc?.x ?? (baseX + seg.normX * effectiveLat);
          const pz = arc?.z ?? (baseZ + seg.normZ * effectiveLat);
          const nearCols = queryBandungCollidersNear(px, pz, 12).filter((c) => !roadblockIds.has(c.id));
          for (const c of nearCols) {
            const overlaps =
              px + 1.0 > c.minX && px - 1.0 < c.maxX && pz + 1.0 > c.minZ && pz - 1.0 < c.maxZ;
            expect(overlaps, `Building collider ${c.id} blocks ${seg.roadId} lane(${effectiveLat}) at (${px},${pz})`).toBe(false);
          }
        }
      }
    }
  });

  it('fills the rear lots on both sides of DU while keeping the Raden Patah bend open', () => {
    const rear = BANDUNG_DUMMY_BUILDINGS.filter(b => b.cz >= -282 && b.cz < -32);
    expect(rear.filter(b => b.cx > -6 && b.cx < 50).length).toBeGreaterThan(25);
    expect(rear.filter(b => b.cx < -73 && b.cx > -102).length).toBeGreaterThan(10);
    for (const road of BANDUNG_ROAD_SEGMENTS.filter(s => s.roadId.startsWith('raden-patah'))) {
      for (let t = 0; t < road.length; t += 1) {
        const x = road.ax + t * road.dirX;
        const z = road.az + t * road.dirZ;
        const hit = queryBandungCollidersNear(x, z, 2).find(c =>
          x > c.minX - 1.5 && x < c.maxX + 1.5 && z > c.minZ - 1.5 && z < c.maxZ + 1.5);
        expect(hit, road.roadId).toBeUndefined();
      }
    }
  });

  it('keeps district buildings solid and their street entrances and parks clear', () => {
    const sites = BANDUNG_DUMMY_BUILDINGS.filter(b => b.frontage);
    expect(BANDUNG_DUMMY_BUILDINGS.find(b => b.id === 'likmi')).toMatchObject({ source: 'BLENDER', kind: 'CAMPUS' });
    expect(sites.map(b => b.id)).toEqual(expect.arrayContaining([
      'rsgm-unpad', 'rs-pasundan', 'kyomi', 'third-space',
    ]));
    expect(DISTRICT_DRIVEWAYS).toHaveLength(sites.length);
    expect(BANDUNG_DUMMY_BUILDINGS.filter(b => b.id.startsWith('osm-district-')).length).toBeGreaterThan(1000);

    for (const b of BANDUNG_DUMMY_BUILDINGS) {
      const solid = queryBandungCollidersNear(b.cx, b.cz, 1).some(c =>
        c.id.startsWith(`col-${b.id}-`) && b.cx >= c.minX && b.cx <= c.maxX && b.cz >= c.minZ && b.cz <= c.maxZ);
      expect(solid, b.id).toBe(true);
    }
    for (const site of sites) {
      const entry = BANDUNG_LANDMARKS.find(lm => lm.id === site.id)!;
      const road = snapPointToRoadSegment(entry.x, entry.z)!;
      for (let d = 0; d <= road.distToSegment - road.seg.halfWidth; d += 0.5) {
        const x = entry.x + (road.projX - entry.x) * d / road.distToSegment;
        const z = entry.z + (road.projZ - entry.z) * d / road.distToSegment;
        const hit = queryBandungCollidersNear(x, z, 1).find(c =>
          x >= c.minX - 0.35 && x <= c.maxX + 0.35 && z >= c.minZ - 0.35 && z <= c.maxZ + 0.35);
        expect(hit, site.id).toBeUndefined();
      }
    }
    for (const park of DISTRICT_GARDENS) {
      for (const dx of [-park.width / 2, 0, park.width / 2]) {
        for (const dz of [-park.depth / 2, 0, park.depth / 2]) {
          const x = park.cx + dx * Math.cos(park.rotY) + dz * Math.sin(park.rotY);
          const z = park.cz - dx * Math.sin(park.rotY) + dz * Math.cos(park.rotY);
          const surface = queryBandungRoadSurface(x, z);
          expect(surface.onRoad || surface.onSidewalk, park.id).toBe(false);
        }
      }
    }
  });

  it('provides continuous real-world sloped road ground height, unobstructed driving on all streets, and solid outer map roadblocks', () => {
    // 1. Sample every 6m along every non-stub new road: groundY === COURTYARD_UPPER_Y + elevationDelta & unobstructed movement
    for (const seg of BANDUNG_ROAD_SEGMENTS) {
      if (seg.isExistingDetailed || seg.category === 'STUB') continue;
      const isDivided =
        seg.roadId === 'ir-h-juanda' ||
        (seg.fromNodeId === 'DU_UNPAD_NE' && seg.toNodeId === 'DU_UNPAD_SE');
      const laneOffsets = seg === PASUPATI_TURN.du ? [-3.2, 3.2] : isDivided ? [-2.22, 3.75] : [0];
      const steps = Math.max(2, Math.ceil(seg.length / 6));
      for (let i = 1; i < steps; i += 1) {
        const t = i / steps;
        const baseX = seg.ax + (seg.bx - seg.ax) * t;
        const baseZ = seg.az + (seg.bz - seg.az) * t;
        for (const latOff of laneOffsets) {
          const arc = seg === PASUPATI_TURN.du && latOff < 0 && t * seg.length > PASUPATI_TURN.slipStart
            ? PASUPATI_TURN.outboundPose(t * seg.length, -latOff) : null;
          const px = arc?.x ?? (baseX + seg.normX * latOff);
          const pz = arc?.z ?? (baseZ + seg.normZ * latOff);
          const expectedY = COURTYARD_UPPER_Y + getBandungElevationDeltaY(px, pz);
          const gy = getCourtyardGroundY(px, pz, expectedY);
          expect(gy, `Ground Y on ${seg.roadId} at (${px.toFixed(1)},${pz.toFixed(1)})`).toBeCloseTo(
            expectedY,
            3
          );
          const { dirX, dirZ } = arc ?? seg;
          const gradPct = Math.abs(getBandungRoadGradientPct(px, pz, dirX, dirZ));
          expect(gradPct, `Gradient on ${seg.roadId} at (${px.toFixed(1)},${pz.toFixed(1)})`).toBeLessThanOrEqual(5.6);
          const stepFwd = resolvePlayerMovement(
            px,
            pz,
            px + dirX * 1.5,
            pz + dirZ * 1.5,
            0.35,
            undefined,
            false,
            [false, false, false, false],
            expectedY
          );
          const moved = Math.hypot(stepFwd.x - px, stepFwd.z - pz);
          expect(moved, `Movement blocked on ${seg.roadId} at (${px.toFixed(1)},${pz.toFixed(1)})`).toBeGreaterThan(1.0);
        }
      }
    }

    // 1B. Verify real-world UNPAD Dipatiukur -> Simpang Dago uphill & Simpang Dago -> Pasupati downhill
    const unpadAsl = getBandungElevationAsl(-104.0, -874.6);
    const sekeloaAsl = getBandungElevationAsl(BANDUNG_NODES.DU_SEKELOA.x, BANDUNG_NODES.DU_SEKELOA.z);
    const unikomAsl = getBandungElevationAsl(-41.5, -85.0);
    const simpangDagoAsl = getBandungElevationAsl(BANDUNG_NODES.SIMPANG_DAGO.x, BANDUNG_NODES.SIMPANG_DAGO.z);
    const pasupatiAsl = getBandungElevationAsl(BANDUNG_NODES.SIMPANG_DU_SEL.x, BANDUNG_NODES.SIMPANG_DU_SEL.z);
    expect(unpadAsl).toBeCloseTo(761.0, 1);
    expect(sekeloaAsl).toBeGreaterThan(unpadAsl + 5.0);
    expect(unikomAsl).toBeGreaterThan(sekeloaAsl + 5.0);
    expect(simpangDagoAsl).toBeGreaterThan(unikomAsl + 1.5);
    expect(pasupatiAsl).toBeLessThan(unpadAsl - 5.0);

    // 2. Seamless C1-continuous ground height & unobstructed driving across all 3 corridor portals
    const corridorPortals: Array<{ name: string; x: number; z: number; dx: number; dz: number }> = [
      { name: 'DU_BETUAH_S', x: BANDUNG_NODES.DU_BETUAH_S.x, z: BANDUNG_NODES.DU_BETUAH_S.z, dx: 0, dz: -1 },
      { name: 'DU_KAMPUS_N', x: BANDUNG_NODES.DU_KAMPUS_N.x, z: BANDUNG_NODES.DU_KAMPUS_N.z, dx: 0, dz: 1 },
      { name: 'RP_STUB_WEST', x: BANDUNG_NODES.RP_STUB_WEST.x, z: BANDUNG_NODES.RP_STUB_WEST.z, dx: 1, dz: 0 },
    ];
    for (const portal of corridorPortals) {
      for (const offset of [-3, -1, 0, 1, 3]) {
        const px = portal.x + portal.dx * offset;
        const pz = portal.z + portal.dz * offset;
        const expectedPortalY = COURTYARD_UPPER_Y + getBandungElevationDeltaY(px, pz);
        expect(
          getCourtyardGroundY(px, pz, expectedPortalY),
          `Portal ${portal.name} groundY at offset ${offset}`
        ).toBeCloseTo(expectedPortalY, 3);
      }
      let curX = portal.x - portal.dx * 3;
      let curZ = portal.z - portal.dz * 3;
      for (let step = 0; step < 8; step += 1) {
        const res = resolvePlayerMovement(
          curX,
          curZ,
          curX + portal.dx * 1.0,
          curZ + portal.dz * 1.0,
          0.35,
          undefined,
          false,
          [false, false, false, false],
          COURTYARD_UPPER_Y
        );
        curX = res.x;
        curZ = res.z;
      }
      const distPastPortal = (curX - portal.x) * portal.dx + (curZ - portal.z) * portal.dz;
      expect(distPastPortal, `Portal ${portal.name} must allow unobstructed driving across junction`).toBeGreaterThan(3.5);
    }

    // 3. Every closed outer stub roadblock MUST block driving past the map boundary
    expect(BANDUNG_ROADBLOCKS.length).toBe(8);
    for (const rb of BANDUNG_ROADBLOCKS) {
      let curX = rb.x - rb.dirX * 3.5;
      let curZ = rb.z - rb.dirZ * 3.5;
      for (let step = 0; step < 8; step += 1) {
        const res = resolvePlayerMovement(
          curX,
          curZ,
          curX + rb.dirX * 0.8,
          curZ + rb.dirZ * 0.8,
          0.5,
          undefined,
          false,
          [false, false, false, false],
          COURTYARD_UPPER_Y
        );
        curX = res.x;
        curZ = res.z;
      }
      const distPastBarrier = (curX - rb.x) * rb.dirX + (curZ - rb.z) * rb.dirZ;
      expect(distPastBarrier, `Roadblock ${rb.id} must block crossing boundary`).toBeLessThan(0.5);
    }

    expect(BANDUNG_CITY_COLLIDERS.length).toBeGreaterThan(50);
  });

  it('preserves surveyed sidewalk finishes and driveway cuts on both legs of Multatuli', () => {
    const start = BANDUNG_NODES.DU_MULTATULI;
    const junction = BANDUNG_NODES.DU_MULTATULI_JUNCTION;
    const end = BANDUNG_NODES.DU_SEKELOA;
    const firstLength = Math.hypot(junction.x - start.x, junction.z - start.z);
    const secondLength = Math.hypot(end.x - junction.x, end.z - junction.z);
    const westBeforeJunction = getDipatiUkurSidewalkSpans(start.id, junction.id, 'WEST', 0, 0, firstLength, 2.2);
    const westAfterJunction = getDipatiUkurSidewalkSpans(junction.id, end.id, 'WEST', 0, 0, secondLength, 2.2);
    const eastAfterJunction = getDipatiUkurSidewalkSpans(junction.id, end.id, 'EAST', 0, 0, secondLength, 2.2);

    expect(westBeforeJunction.record?.surfaceFinish).toBe('SLABS');
    expect(westBeforeJunction.spans.map(({ startM, endM }) => [startM, endM])).toEqual([[0, 10], [21, firstLength]]);
    expect(westAfterJunction.spans[0].endM).toBeCloseTo(64 - firstLength);
    expect(westAfterJunction.spans[1].startM).toBeCloseTo(86 - firstLength);
    expect(eastAfterJunction.record?.surfaceFinish).toBe('PATTERNED_TILES');
    expect(eastAfterJunction.record?.hasTactilePaving).toBe(false);
    expect(eastAfterJunction.spans[0].startM).toBeCloseTo(36 - firstLength);
  });

  it('seats each shared prop at its own elevation and applies the slope to a parked vehicle only once', () => {
    const group = new THREE.Group();
    const geometry = new THREE.BoxGeometry(1, 1, 2).translate(0, 0.5, 0);
    const material = new THREE.MeshBasicMaterial();
    const first = new THREE.Mesh(geometry, material);
    const second = new THREE.Mesh(geometry, material);
    const flat = new THREE.Mesh(geometry, material);
    first.position.set(-80, COURTYARD_UPPER_Y, -845);
    second.position.set(-25, COURTYARD_UPPER_Y, 140);
    const lot = new THREE.Group();
    lot.position.set(-55, COURTYARD_UPPER_Y, -460);
    lot.rotation.y = Math.PI / 4;
    const car = new THREE.Group();
    car.position.set(2, 0.02, 0);
    const fallback = new THREE.Mesh(geometry, material);
    car.add(fallback);
    lot.add(car);
    group.add(first, second, flat, lot);
    const carBefore = car.getWorldPosition(new THREE.Vector3());
    const source = geometry.getAttribute('position');

    const clones = applyBandungElevationToObject(group, new Set([car]));
    expect(clones).toHaveLength(2);
    for (const prop of [first, second]) {
      const positions = prop.geometry.getAttribute('position');
      for (let i = 0; i < source.count; i += 1) {
        const point = new THREE.Vector3().fromBufferAttribute(source, i).add(prop.position);
        expect(positions.getY(i)).toBeCloseTo(source.getY(i) + getBandungElevationDeltaY(point.x, point.z), 5);
      }
    }
    expect(flat.geometry).toBe(geometry);
    expect(fallback.geometry).toBe(geometry);
    const carAfter = car.getWorldPosition(new THREE.Vector3());
    expect(carAfter.x).toBeCloseTo(carBefore.x, 6);
    expect(carAfter.z).toBeCloseTo(carBefore.z, 6);
    expect(carAfter.y).toBeCloseTo(carBefore.y + getBandungElevationDeltaY(carBefore.x, carBefore.z), 6);
    const groundNormal = new THREE.Vector3(
      -getBandungRoadGradientPct(carBefore.x, carBefore.z, 1, 0) / 100,
      1,
      -getBandungRoadGradientPct(carBefore.x, carBefore.z, 0, 1) / 100
    ).normalize();
    const carUp = new THREE.Vector3(0, 1, 0).applyQuaternion(car.getWorldQuaternion(new THREE.Quaternion()));
    expect(carUp.distanceTo(groundNormal)).toBeLessThan(1e-6);

    geometry.dispose();
    material.dispose();
    clones.forEach((clone) => clone.dispose());
  });

  it('keeps a collision footprint under every visible pole and tree planter while leaving asphalt clear', () => {
    const colliders = new Map(BANDUNG_CITY_COLLIDERS.map((collider) => [collider.id, collider]));
    for (const [kind, placements] of [
      ['signpole', BANDUNG_STREET_FURNITURE_PLACEMENTS.signPositions],
      ['lamp', BANDUNG_STREET_FURNITURE_PLACEMENTS.lampTransforms],
      ['tree', BANDUNG_STREET_FURNITURE_PLACEMENTS.treeTransforms],
    ] as const) {
      expect(placements.length).toBeGreaterThan(0);
      for (const [index, { x, z }] of placements.entries()) {
        const id = `col-bandung-${kind}-${index}`;
        const collider = colliders.get(id);
        expect(collider, id).toBeDefined();
        expect((collider!.minX + collider!.maxX) * 0.5).toBeCloseTo(x, 5);
        expect((collider!.minZ + collider!.maxZ) * 0.5).toBeCloseTo(z, 5);
        expect(queryBandungRoadSurface(x, z).onRoad).toBe(false);
      }
    }
  });

  it('builds the 3D Bandung city map with cohesive textured archetypes, non-bleeding metric UVs, finite normals, and clean disposal', { timeout: 20000 }, () => {
    const handle = buildBandungCityMap();
    let meshCount = 0;
    let totalVertices = 0;
    const meshNames = new Set<string>();
    const meshesByName = new Map<string, THREE.Mesh[]>();
    const buildingWallMeshes: THREE.Mesh[] = [];

    handle.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        meshCount += 1;
        if (obj.name) meshNames.add(obj.name);
        const sameName = meshesByName.get(obj.name);
        if (sameName) sameName.push(obj);
        else meshesByName.set(obj.name, [obj]);
        if (obj.name.startsWith('BandungBuildings_') && obj.name !== 'BandungBuildings_ArchTrim') {
          buildingWallMeshes.push(obj);
        }
        const pos = obj.geometry.getAttribute('position');
        const norm = obj.geometry.getAttribute('normal');
        const uv = obj.geometry.getAttribute('uv');
        expect(pos).toBeDefined();
        expect(norm).toBeDefined();
        expect(uv).toBeDefined();
        totalVertices += pos.count;
        for (let i = 0; i < Math.min(pos.count, 500); i += 1) {
          expect(Number.isFinite(pos.getX(i))).toBe(true);
          expect(Number.isFinite(pos.getY(i))).toBe(true);
          expect(Number.isFinite(pos.getZ(i))).toBe(true);
          expect(Number.isFinite(uv.getX(i))).toBe(true);
          expect(Number.isFinite(uv.getY(i))).toBe(true);
          const nLen = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
          expect(nLen).toBeCloseTo(1.0, 2);
        }
      }
    });

    // Verify all cohesive textured road, curb, ground, building archetype, roof, trim & tree meshes exist
    for (const requiredName of [
      'BandungCityBaseGround',
      'BandungRoadsAsphaltMesh',
      'BandungSidewalksMesh',
      'BandungSidewalkCurbsMesh',
      'BandungBuildings_RUKO',
      'BandungBuildings_HOUSE',
      'BandungBuildings_OFFICE',
      'BandungBuildings_CAMPUS',
      'BandungBuildings_HOSPITAL',
      'BandungRoofs_TerracottaHipped',
      'BandungRoofs_FlatConcrete',
      'BandungBuildings_ArchTrim',
      'BandungRoadsideTreePlanters',
    ]) {
      expect(meshNames.has(requiredName), `Missing expected mesh ${requiredName}`).toBe(true);
    }

    // Verify zero cross-band UV bleed on every building wall triangle (each triangle stays strictly in Ground [0..0.5] or Upper [0.5..1.0])
    expect(buildingWallMeshes.length).toBeGreaterThanOrEqual(5);
    for (const wallMesh of buildingWallMeshes) {
      const uv = wallMesh.geometry.getAttribute('uv');
      for (let i = 0; i + 2 < uv.count; i += 3) {
        const v0 = uv.getY(i);
        const v1 = uv.getY(i + 1);
        const v2 = uv.getY(i + 2);
        const minV = Math.min(v0, v1, v2);
        const maxV = Math.max(v0, v1, v2);
        const inGroundBand = minV >= 0 && maxV <= 0.5;
        const inUpperBand = minV >= 0.5 && maxV <= 1.0;
        expect(
          inGroundBand || inUpperBand,
          `${wallMesh.name} triangle ${i / 3} crosses ground/upper UV seam (${minV}..${maxV})`
        ).toBe(true);
      }
    }

    const sidewalkFinishes = new Set<number>();
    for (const mesh of meshesByName.get('BandungSidewalksMesh')!) {
      const uv = mesh.geometry.getAttribute('uv');
      const finishAt = (i: number) => Number(uv.getX(i) >= 0.5) + 2 * Number(uv.getY(i) >= 0.5);
      for (let i = 0; i < uv.count; i += 3) {
        const cell = finishAt(i);
        expect(finishAt(i + 1)).toBe(cell);
        expect(finishAt(i + 2)).toBe(cell);
        sidewalkFinishes.add(cell);
      }
    }
    expect(sidewalkFinishes.size).toBe(4);

    // Verify EVERY triangle on roads, aprons, sidewalks & lane markings is strictly CCW upward-facing (+Y, never backface-culled)
    expect(meshNames.has('BandungJunctionApronsMesh')).toBe(false);

    const covers = (mesh: THREE.Mesh, x: number, z: number) => {
      const asphaltPos = mesh.geometry.getAttribute('position');
      for (let i = 0; i + 2 < asphaltPos.count; i += 3) {
        const ax = asphaltPos.getX(i), az = asphaltPos.getZ(i);
        const bx = asphaltPos.getX(i + 1), bz = asphaltPos.getZ(i + 1);
        const cx = asphaltPos.getX(i + 2), cz = asphaltPos.getZ(i + 2);
        const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        if (Math.abs(den) < 1e-10) continue;
        const w1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den;
        const w2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den;
        const w3 = 1 - w1 - w2;
        if (w1 >= -0.002 && w2 >= -0.002 && w3 >= -0.002) return true;
      }
      return false;
    };
    for (const nid of ['DU_SEKELOA', 'KUBANG_UTARA', 'WIRAYUDA_MONJU', 'SIMPANG_DAGO'] as const) {
      const n = BANDUNG_NODES[nid];
      const arms = BANDUNG_ROAD_SEGMENTS
        .filter((seg) => !seg.isExistingDetailed && (seg.fromNodeId === nid || seg.toNodeId === nid))
        .map((seg) => {
          const path = BANDUNG_ROAD_PATHS.paths.get(seg)!;
          const fromStart = seg.fromNodeId === nid;
          const a = fromStart ? path[0] : path[path.length - 1];
          const b = fromStart ? path[1] : path[path.length - 2];
          return { dx: b.x - a.x, dz: b.z - a.z, halfWidth: seg.halfWidth };
        });
      const corners = junctionCornerGaps(n.x, n.z, arms);
      expect(corners.length, `${nid} needs asphalt corner fills`).toBeGreaterThan(0);
      for (const corner of corners) {
        const x = n.x + (corner.cx - n.x) * 0.72;
        const z = n.z + (corner.cz - n.z) * 0.72;
        expect(meshesByName.get('BandungRoadsAsphaltMesh')!.some(mesh => covers(mesh, x, z)),
          `${nid} asphalt must cover turn corner ${x.toFixed(2)},${z.toFixed(2)}`).toBe(true);
      }
    }

    // Follow the white approach to the painted fork in Dago-Pasupati.
    // No centre stripe should continue into the space between the two arms.
    const { du, duPaintEnd } = PASUPATI_TURN;
    const approachPaint = (name: string, distance: number, offset: number) => {
      const x = du.ax + du.dirX * (duPaintEnd + distance) + du.normX * offset;
      const z = du.az + du.dirZ * (duPaintEnd + distance) + du.normZ * offset;
      return meshesByName.get(name)!.some(mesh => covers(mesh, x, z));
    };
    expect(approachPaint('BandungWhiteMarkingsMesh', -.3, 0)).toBe(true);
    expect(approachPaint('BandungWhiteMarkingsMesh', .6, 0)).toBe(false);
    for (const offset of [-.14, .14]) {
      expect(approachPaint('BandungYellowMarkingsMesh', -1, offset)).toBe(false);
    }

    for (const flatMeshName of [
      'BandungRoadsAsphaltMesh',
      'BandungSidewalksMesh',
      'BandungBuildingFrontageMesh',
      'BandungYellowMarkingsMesh',
      'BandungWhiteMarkingsMesh',
    ]) {
      // A spatial tile can contain only vertical foundation faces at its edge.
      let checkedTris = 0;
      for (const obj of meshesByName.get(flatMeshName)!) {
        const pos = obj.geometry.getAttribute('position');
        for (let i = 0; i + 2 < pos.count; i += 3) {
          const e1x = pos.getX(i + 1) - pos.getX(i);
          const e1z = pos.getZ(i + 1) - pos.getZ(i);
          const e2x = pos.getX(i + 2) - pos.getX(i);
          const e2z = pos.getZ(i + 2) - pos.getZ(i);
          const ny = e1z * e2x - e1x * e2z;
          if (Math.abs(ny) < 1e-8) continue;
          expect(ny, `${flatMeshName} triangle ${i / 3} must be CCW upward-facing (+Y)`).toBeGreaterThan(0);
          checkedTris += 1;
        }
      }
      expect(checkedTris, `${flatMeshName} must have non-zero horizontal triangles`).toBeGreaterThan(0);
    }

    const sample = BANDUNG_DUMMY_BUILDINGS.find((building) => {
      const road = snapPointToRoadSegment(building.cx, building.cz);
      return !!road && !road.seg.isExistingDetailed && road.distToSegment > road.seg.halfWidth + road.seg.sidewalkWidth + 2;
    })!;
    const road = snapPointToRoadSegment(sample.cx, sample.cz)!;
    const dx = sample.cx - road.projX;
    const dz = sample.cz - road.projZ;
    const dist = Math.hypot(dx, dz);
    const reach = (road.seg.halfWidth + road.seg.sidewalkWidth + 0.7) / dist;
    expect(meshesByName.get('BandungBuildingFrontageMesh')!
      .some(mesh => covers(mesh, road.projX + dx * reach, road.projZ + dz * reach)),
      'sidewalk frontage must reach the building').toBe(true);

    // Verify Bandung buildings, roofs, and roadside trees cast crisp sunlit shadows
    for (const shadowCasterName of [
      'BandungBuildings_RUKO',
      'BandungBuildings_HOUSE',
      'BandungBuildings_CAMPUS',
      'BandungRoofs_TerracottaHipped',
      'BandungRoofs_FlatConcrete',
      'BandungRoadsideTreeTrunks',
      'BandungRoadsideTreeCrowns',
    ]) {
      const obj = handle.group.getObjectByName(shadowCasterName);
      expect(obj?.castShadow, `${shadowCasterName} must cast shadows`).toBe(true);
    }

    // Every prop outside the central cutout must reach the rendered terrain.
    const terrain = meshesByName.get('BandungCityBaseGround')!;
    const ray = new THREE.Raycaster();
    const matrix = new THREE.Matrix4();
    const center = new THREE.Vector3();
    const down = new THREE.Vector3(0, -1, 0);
    for (const name of ['BandungStreetSignPoles', 'BandungStreetLampPoles', 'BandungRoadsideTreePlanters']) {
      const props = handle.group.getObjectByName(name) as THREE.InstancedMesh;
      props.geometry.computeBoundingBox();
      const bottom = props.geometry.boundingBox!.min.y;
      let checked = 0;
      for (let i = 0; i < props.count; i += 1) {
        props.getMatrixAt(i, matrix);
        matrix.premultiply(props.matrixWorld);
        center.set(0, bottom, 0).applyMatrix4(matrix);
        ray.set(new THREE.Vector3(center.x, center.y + 20, center.z), down);
        const ground = ray.intersectObjects(terrain, false)[0];
        if (!ground) continue;
        expect(center.y - ground.point.y, `${name} ${i} at ${center.x.toFixed(1)}, ${center.z.toFixed(1)}`).toBeLessThan(0.015);
        checked += 1;
      }
      expect(checked).toBeGreaterThan(0);
    }

    // Roads + sidewalks + curbs + markings + 5 building archetypes + 2 roofs + trim + lamps + trees + signs + barriers + Monju/UNPAD front batches stay lightweight
    expect(meshCount).toBeGreaterThan(14);
    expect(meshCount).toBeLessThan(550);
    expect(totalVertices).toBeGreaterThan(5000);
    expect(BANDUNG_ROADS.length).toBeGreaterThanOrEqual(20);

    expect(() => handle.dispose()).not.toThrow();
  });

  it('prevents ThirdPersonCameraController from clipping through Bandung city buildings', () => {
    const buildingCol = BANDUNG_CITY_COLLIDERS.find((c) => c.id.startsWith('col-dummy-'));
    expect(buildingCol).toBeDefined();
    if (!buildingCol) return;

    const midX = (buildingCol.minX + buildingCol.maxX) * 0.5;
    // Place player just south of the building (-Z face) looking north (yaw = 0 -> camera sits behind at +Z inside building!)
    const playerPos = new THREE.Vector3(midX, COURTYARD_UPPER_Y + 1.65, buildingCol.minZ - 0.8);
    const tpp = new ThirdPersonCameraController();
    tpp.snap(playerPos, 0, 0, 'TPP', 5.5);

    let res = tpp.update({
      anchorPos: playerPos,
      yaw: 0,
      pitch: 0,
      roll: 0,
      cameraMode: 'TPP',
      tppDistance: 5.5,
      tppHeight: 0.6,
      tppSmoothness: 0.5,
      dtSec: 0.016,
      collision: {
        location: 'LAB',
        playerInLabRoom: false,
        glassDoorOpen: true,
        courtyardWcDoorsOpen: [false, false, false, false],
        betuahFloor: 1,
        betuahInClub: false,
        betuahWcDoorOpen: false,
        betuahClubDoorOpen: false,
      },
    });
    for (let i = 0; i < 20; i += 1) {
      res = tpp.update({
        anchorPos: playerPos,
        yaw: 0,
        pitch: 0,
        roll: 0,
        cameraMode: 'TPP',
        tppDistance: 5.5,
        tppHeight: 0.6,
        tppSmoothness: 0.5,
        dtSec: 0.016,
        collision: {
          location: 'LAB',
          playerInLabRoom: false,
          glassDoorOpen: true,
          courtyardWcDoorsOpen: [false, false, false, false],
          betuahFloor: 1,
          betuahInClub: false,
          betuahWcDoorOpen: false,
          betuahClubDoorOpen: false,
        },
      });
    }

    // Camera must be pulled in cleanly before penetrating the building wall
    expect(res.effectiveDistance).toBeLessThan(2.2);
    expect(res.position.z).toBeLessThan(buildingCol.minZ + 0.15);
  });

  it('snaps mid-segment GPS endpoints without backtracking, rounds 90-degree corners, and computes accurate road length & turn arrows', () => {
    // 1. Mid-segment points on Jl. Ir. H. Juanda between JUANDA_BORROMEUS and JUANDA_HASANUDIN
    const bor = BANDUNG_NODES.JUANDA_BORROMEUS;
    const has = BANDUNG_NODES.JUANDA_HASANUDIN;
    const p1 = { x: bor.x + (has.x - bor.x) * 0.25, z: bor.z + (has.z - bor.z) * 0.25 };
    const p2 = { x: bor.x + (has.x - bor.x) * 0.75, z: bor.z + (has.z - bor.z) * 0.75 };

    const snap1 = snapPointToRoadSegment(p1.x + 2, p1.z);
    expect(snap1).not.toBeNull();
    expect(snap1!.distToSegment).toBeLessThan(3);

    const sameSegRoute = findShortestRoadRoute(p1.x, p1.z, p2.x, p2.z);
    const directDist = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const routeLen = computeRouteLengthMeters(sameSegRoute);
    // Must go straight along the segment without backtracking to endpoints
    expect(routeLen).toBeCloseTo(directDist, 1);
    expect(sameSegRoute[0]).toEqual(p1);
    expect(sameSegRoute[sameSegRoute.length - 1]).toEqual(p2);

    // 2. Bezier corner rounding preserves exact start/end while adding smooth curve vertices
    const sharpL = [
      { x: 0, z: 0 },
      { x: 0, z: -40 },
      { x: -40, z: -40 },
    ];
    const rounded = roundGpsRouteCorners(sharpL, 6.5);
    expect(rounded.length).toBeGreaterThan(sharpL.length);
    expect(rounded[0]).toEqual(sharpL[0]);
    expect(rounded[rounded.length - 1]).toEqual(sharpL[sharpL.length - 1]);
    // Mid-curve point must be smoothly inset inside the 90-deg corner (not at exact (0, -40))
    expect(rounded.some((pt) => pt.x < -0.5 && pt.x > -6.5 && pt.z < -33.5 && pt.z > -40)).toBe(true);

    // 3. Turn-by-turn arrow detection (Three.js yaw = 0 faces North -Z, left is -X, right is +X)
    expect(computeGpsTurnDirection([{ x: 0, z: 0 }, { x: 0, z: -50 }], 0)).toBe('STRAIGHT');
    expect(
      computeGpsTurnDirection(
        [
          { x: 0, z: 0 },
          { x: 0, z: -25 },
          { x: -30, z: -25 },
        ],
        0
      )
    ).toBe('LEFT');
    expect(
      computeGpsTurnDirection(
        [
          { x: 0, z: 0 },
          { x: 0, z: -25 },
          { x: 30, z: -25 },
        ],
        0
      )
    ).toBe('RIGHT');
    // Facing South (yaw = PI) while route heads North (-Z) -> UTURN
    expect(computeGpsTurnDirection([{ x: 0, z: 0 }, { x: 0, z: -50 }], Math.PI)).toBe('UTURN');
  });

  it('maps the full 10-building RS Santo Borromeus satellite compound with tiled colliders, zero filler intrusion, and site paving/garden meshes', () => {
    const bormeBuildings = BANDUNG_DUMMY_BUILDINGS.filter((b) => b.id.startsWith('borromeus-'));
    expect(bormeBuildings.length).toBe(10);
    for (const b of bormeBuildings) {
      expect(b.kind).toBe('HOSPITAL');
      expect(isPointInsideBorromeusCompound(b.cx, b.cz)).toBe(true);
    }

    // Verify iconic landmarks & roof styles match the satellite photo
    const southMain = bormeBuildings.find((b) => b.id === 'borromeus-main-heritage-south');
    const childrenCenter = bormeBuildings.find((b) => b.id === 'borromeus-children-center');
    const yosefTower = bormeBuildings.find((b) => b.id === 'borromeus-yosef-tower');
    expect(southMain?.roofStyle).toBe('HIPPED');
    expect(childrenCenter?.roofStyle).toBe('HIPPED');
    expect(yosefTower?.roofStyle).toBe('FLAT');

    // Zero procedural filler road buildings may spawn inside the Borromeus hospital grounds
    const intruders = BANDUNG_DUMMY_BUILDINGS.filter(
      (b) => !b.id.startsWith('borromeus-') && isPointInsideBorromeusCompound(b.cx, b.cz)
    );
    expect(intruders).toEqual([]);

    // Elongated 76m South Main Building emits multiple tiled colliders covering its full width
    const southCols = BANDUNG_CITY_COLLIDERS.filter((c) =>
      c.id.startsWith('col-borromeus-main-heritage-south')
    );
    expect(southCols.length).toBeGreaterThanOrEqual(3);

    // Compound site zones & 3D meshes exist cleanly
    expect(BORROMEUS_COMPOUND_ZONES.length).toBeGreaterThanOrEqual(7);
    const city = buildBandungCityMap();
    const names = new Set<string>();
    city.group.traverse((obj) => {
      if (obj.name) names.add(obj.name);
    });
    expect(names.has('BandungCompoundPaving')).toBe(true);
    expect(names.has('BandungCompoundGardens')).toBe(true);
    city.dispose();
  });

  it('maps the UNPAD Kampus Dipati Ukur satellite compound with 11 rear/campus buildings, tiled colliders, zero filler intrusion, lawns, and 1:1 front complex', () => {
    const unpadBuildings = BANDUNG_DUMMY_BUILDINGS.filter((b) => b.id.startsWith('unpad-'));
    expect(unpadBuildings.length).toBe(11);
    for (const b of unpadBuildings) {
      expect(b.kind).toBe('CAMPUS');
      expect(isPointInsideUnpadCompound(b.cx, b.cz)).toBe(true);
    }

    // Old placeholder front boxes are removed; iconic rear/campus UNPAD wings remain intact
    for (const removedId of [
      'unpad-main-north-wing',
      'unpad-main-center-pavilion',
      'unpad-main-south-wing',
    ]) {
      expect(unpadBuildings.find((b) => b.id === removedId)).toBeUndefined();
    }
    const rearCross = unpadBuildings.find((b) => b.id === 'unpad-main-rear-cross');
    const westTerracotta = unpadBuildings.find((b) => b.id === 'unpad-west-long-terracotta');
    const grahaSanusi = unpadBuildings.find((b) => b.id === 'unpad-graha-sanusi');
    expect(rearCross?.roofStyle).toBe('HIPPED');
    expect(westTerracotta?.roofStyle).toBe('HIPPED');
    expect(grahaSanusi?.label).toBe('GRAHA SANUSI UNPAD');

    // Zero random procedural or OSM buildings may intrude inside the UNPAD campus grounds
    const intruders = BANDUNG_DUMMY_BUILDINGS.filter(
      (b) => !b.id.startsWith('unpad-') && isPointInsideUnpadCompound(b.cx, b.cz)
    );
    expect(intruders).toEqual([]);

    // Elongated UNPAD wings emit multiple tiled colliders
    const terracottaCols = BANDUNG_CITY_COLLIDERS.filter((c) =>
      c.id.startsWith('col-unpad-west-long-terracotta')
    );
    expect(terracottaCols.length).toBeGreaterThanOrEqual(4);

    // Site zones & 3D compound meshes exist cleanly; old 3-cylinder BandungUnpadFountain is replaced by UnpadDipatiUkurFront
    expect(UNPAD_COMPOUND_ZONES.length).toBeGreaterThanOrEqual(6);
    const city = buildBandungCityMap();
    const names = new Set<string>();
    city.group.traverse((obj) => {
      if (obj.name) names.add(obj.name);
    });
    expect(names.has('BandungCompoundPaving')).toBe(true);
    expect(names.has('BandungCompoundGardens')).toBe(true);
    expect(names.has('BandungUnpadFountain')).toBe(false);
    expect(names.has('UnpadDipatiUkurFront')).toBe(true);
    city.dispose();
  });

  it('maps Monumen Perjuangan (MONJU) & Taman 1 satellite compound with landmark, zone label, Unpad frontage and rear hall, solid podium collider, zero filler intrusion, and single merged monument mesh', () => {
    const lm = BANDUNG_LANDMARKS.find((item) => item.id === 'monumen-perjuangan');
    expect(lm).toBeDefined();
    expect(lm?.label).toBe('MP');
    expect(getBandungRoadZoneLabel(MONJU_CENTER_POS.x, MONJU_CENTER_POS.z)).toContain(
      'MONUMEN PERJUANGAN'
    );

    const monjuBuildings = BANDUNG_DUMMY_BUILDINGS.filter((b) => b.id.startsWith('monju-'));
    expect(monjuBuildings.map(b => b.id)).toEqual(['monju-north-gazebo', 'monju-sw-hall']);
    const unpadIds = new Set(DAGO_UNPAD_LOTS.flatMap(lot => lot.buildings.map(b => b.id)));
    const unpad = BANDUNG_DUMMY_BUILDINGS.filter(b => unpadIds.has(b.id));
    expect(unpad).toHaveLength(unpadIds.size);
    expect(unpad.find(b => b.id === 'aula-unpad')).toMatchObject({ kind: 'CAMPUS', source: 'BLENDER' });
    for (const b of unpad) {
      expect(b.source).toBe('BLENDER');
      expect(queryBandungRoadSurface(b.cx, b.cz).onRoad).toBe(false);
    }
    for (const b of monjuBuildings) {
      expect(isPointInsideMonjuCompound(b.cx, b.cz)).toBe(true);
      const surf = queryBandungRoadSurface(b.cx, b.cz);
      expect(surf.onRoad, `${b.id} must not overlap any road`).toBe(false);
    }

    const haurIds = new Set(DAGO_MONJU_LOTS.flatMap(lot => lot.buildings.map(b => b.id)));
    const haur = BANDUNG_DUMMY_BUILDINGS.filter(b => haurIds.has(b.id));
    expect(haur).toHaveLength(2);
    for (const b of haur) {
      expect(b.source).toBe('BLENDER');
      expect(queryBandungRoadSurface(b.cx, b.cz).onRoad).toBe(false);
    }

    // Zero random procedural or OSM buildings may intrude inside Monju & Taman 1 grounds
    const intruders = BANDUNG_DUMMY_BUILDINGS.filter(
      (b) => !b.id.startsWith('monju-') && !unpadIds.has(b.id) && !haurIds.has(b.id) &&
        isPointInsideMonjuCompound(b.cx, b.cz)
    );
    expect(intruders).toEqual([]);

    // The monument's walls (wings, blades, Garuda wall, museum ring) are solid; the mound itself is walkable
    const monjuCols = BANDUNG_CITY_COLLIDERS.filter((c) => c.id.startsWith('col-monju-'));
    expect(monjuCols.length).toBeGreaterThan(100);
    expect(monjuCols.some((c) => c.id.startsWith('col-monju-garuda-wall-'))).toBe(true);

    // Compound site zones & 3D merged monument + instanced street sign poles exist cleanly
    expect(MONJU_COMPOUND_ZONES.length).toBe(7);
    const city = buildBandungCityMap();
    const names = new Set<string>();
    let meshCount = 0;
    city.group.traverse((obj) => {
      if (obj.name) names.add(obj.name);
      if ((obj as THREE.Mesh).isMesh) meshCount += 1;
    });
    expect(names.has('BandungMonjuMonument')).toBe(true);
    expect(names.has('BandungStreetSignPoles')).toBe(true);
    expect(meshCount).toBeLessThan(550);
    city.dispose();
  });

  it('registers ITHB landmark, excludes OSM/filler blocks from the detailed Akhbar-to-ITHB frontage strip, and emits non-road-blocking building colliders', () => {
    const lm = BANDUNG_LANDMARKS.find((item) => item.id === 'ithb-dipati-ukur');
    expect(lm).toBeDefined();
    expect(lm?.label).toBe('IH');
    expect(getBandungRoadZoneLabel(lm!.x, lm!.z)).toContain('ITHB');

    // Zero OSM or procedural filler buildings may overlap the detailed Akhbar-to-ITHB front strip
    const intruders = BANDUNG_DUMMY_BUILDINGS.filter((b) => isPointInsideAkhbarToIthbStrip(b.cx, b.cz));
    expect(intruders).toEqual([]);

    // Solid building colliders exist for the Akhbar-to-ITHB strip and never block any road
    const stripCols = BANDUNG_CITY_COLLIDERS.filter((c) => c.id.startsWith('col-akhbar-ithb-'));
    expect(stripCols.length).toBeGreaterThanOrEqual(9);
    for (const c of stripCols) {
      const midX = (c.minX + c.maxX) * 0.5;
      const midZ = (c.minZ + c.maxZ) * 0.5;
      expect(queryBandungRoadSurface(midX, midZ).onRoad, `${c.id} must not overlap road`).toBe(false);
    }
  });

  it('registers Makaroni Ngehe landmark, excludes OSM/filler blocks from the ITHB-to-Makaroni Ngehe frontage strip, and emits non-road-blocking colliders', () => {
    const lm = BANDUNG_LANDMARKS.find((item) => item.id === 'makaroni-ngehe-du');
    expect(lm).toBeDefined();
    expect(lm?.label).toBe('MN');
    expect(getBandungRoadZoneLabel(lm!.x, lm!.z)).toContain('MAKARONI NGEHE');

    const intruders = BANDUNG_DUMMY_BUILDINGS.filter((b) => isPointInsideIthbToMakaroniStrip(b.cx, b.cz));
    expect(intruders).toEqual([]);

    const stripCols = BANDUNG_CITY_COLLIDERS.filter((c) => c.id.startsWith('col-ithb-makaroni-'));
    expect(stripCols.length).toBeGreaterThanOrEqual(6);
    for (const c of stripCols) {
      const midX = (c.minX + c.maxX) * 0.5;
      const midZ = (c.minZ + c.maxZ) * 0.5;
      expect(queryBandungRoadSurface(midX, midZ).onRoad, `${c.id} must not overlap road`).toBe(false);
    }
  });

  it('registers Hotel NEO Dipatiukur landmark, excludes OSM/filler blocks from the Hotel NEO lot, and emits non-road-blocking building colliders', () => {
    const lm = BANDUNG_LANDMARKS.find((item) => item.id === 'hotel-neo-du');
    expect(lm).toBeDefined();
    expect(lm?.label).toBe('NH');
    expect(getBandungRoadZoneLabel(lm!.x, lm!.z)).toContain('HOTEL NEO');

    const intruders = BANDUNG_DUMMY_BUILDINGS.filter((b) => isPointInsideNeoHotelStrip(b.cx, b.cz));
    expect(intruders).toEqual([]);

    const hotelCols = BANDUNG_CITY_COLLIDERS.filter((c) => c.id.startsWith('col-neo-hotel-'));
    expect(hotelCols.length).toBeGreaterThanOrEqual(5);
    for (const c of hotelCols) {
      const midX = (c.minX + c.maxX) * 0.5;
      const midZ = (c.minZ + c.maxZ) * 0.5;
      expect(queryBandungRoadSurface(midX, midZ).onRoad, `${c.id} must not overlap road`).toBe(false);
    }
  });

  it('keeps a vehicle corridor clear on both sides of the Sekeloa banyan', () => {
    expect(BANDUNG_CITY_COLLIDERS.some(c => c.id.startsWith('col-sekeloa-vendor-'))).toBe(true);
    const approaches = BANDUNG_ROAD_SEGMENTS.filter(s => s.roadId === 'sekeloa-up' || s.roadId === 'sekeloa-down');
    for (const seg of approaches) {
      expect(seg.width).toBeLessThan(4.5);
      const path = BANDUNG_ROAD_PATHS.paths.get(seg)!;
      for (let j = 0; j <= 32; j++) {
        const { x, z, nx, nz } = roadFrameAt(path, seg.length * j / 32);
        for (const offset of [-1, 0, 1]) {
          const px = x + nx * offset, pz = z + nz * offset;
          expect(queryBandungRoadSurface(px, pz).onRoad).toBe(true);
          const hit = BANDUNG_CITY_COLLIDERS.find(c => px > c.minX && px < c.maxX && pz > c.minZ && pz < c.maxZ);
          expect(hit?.id, seg.roadId).toBeUndefined();
        }
      }
    }
    const fork = BANDUNG_NODES.SEKELOA_FORK;
    for (const id of ['DU_SEKELOA', 'SEKELOA_UPPER_S'] as const) {
      const top = BANDUNG_NODES[id];
      const drop = getBandungElevationDeltaY(top.x, top.z) - getBandungElevationDeltaY(fork.x, fork.z);
      expect(drop).toBeGreaterThan(1.4);
      expect(drop).toBeLessThan(2.2);
    }
    const continuation = BANDUNG_ROAD_SEGMENTS.find(s => s.fromNodeId === 'SEKELOA_FORK' && s.toNodeId === 'SEKELOA_END')!;
    expect(roadHalfWidthAt(continuation, 0) * 2).toBeCloseTo(6.2);
    expect(roadHalfWidthAt(continuation, 32) * 2).toBeCloseTo(8.4);
  });

  it('fits the Sekeloa shops at Blender scale on the inside street frontage', () => {
    const row = buildSekeloaToRizkiEyeRow({ groundY: 0 });
    try {
      const edge = row.shops.localToWorld(new THREE.Vector3(-7.06, 0, 0.31));
      const expected = sekeloaShopPoint(-7.06, -0.31);
      expect(edge.x).toBeCloseTo(expected.x);
      expect(edge.z).toBeCloseTo(expected.z);
      expect(BANDUNG_DUMMY_BUILDINGS.some(b => inSekeloaShops(b.cx, b.cz))).toBe(false);
      for (const [index, [left, right, front, rear]] of sekeloaShopFootprints.entries()) {
        for (const x of [left, right]) {
          const point = sekeloaShopPoint(x, front - 0.5);
          expect(queryBandungRoadSurface(point.x, point.z).onRoad).toBe(false);
        }
        const point = sekeloaShopPoint((left + right) / 2, (front + rear) / 2);
        expect(BANDUNG_CITY_COLLIDERS.some(c => c.id.startsWith(`col-sekeloa-shops-${index}-`) &&
          point.x >= c.minX && point.x <= c.maxX && point.z >= c.minZ && point.z <= c.maxZ)).toBe(true);
      }
    } finally {
      row.dispose();
    }
  });

  it('keeps both Waroeng Steak driveways open opposite Zero Scale', () => {
    const a = BANDUNG_NODES.DU_MULTATULI;
    const b = BANDUNG_NODES.DU_SEKELOA;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const dx = (b.x - a.x) / len;
    const dz = (b.z - a.z) / len;
    const blockers = (along: number, east: number) => {
      const x = a.x + dx * along - dz * east;
      const z = a.z + dz * along + dx * east;
      return BANDUNG_CITY_COLLIDERS.filter(c => c.minX <= x && c.maxX >= x && c.minZ <= z && c.maxZ >= z);
    };
    expect(blockers(112, 9.5).some(c => c.id.startsWith('col-waroeng-steak-sign'))).toBe(true);
    expect(blockers(112, 23).some(c => c.id.startsWith('col-waroeng-steak-dining'))).toBe(true);
    for (const along of [101.4, 122.7]) {
      for (let east = 7; east <= 14; east++) {
        expect(blockers(along, east).map(c => c.id)).toEqual([]);
      }
    }
  });

  it('registers Simpang Sekeloa landmark, excludes OSM/filler blocks from the Zero Scale -> Pasteur Trans -> Sekeloa strip, and emits non-road-blocking colliders', () => {
    const lm = BANDUNG_LANDMARKS.find((item) => item.id === 'sekeloa-dipati-ukur');
    expect(lm).toBeDefined();
    expect(lm?.label).toBe('SK');
    expect(getBandungRoadZoneLabel(lm!.x, lm!.z)).toContain('SEKELOA');

    const intruders = BANDUNG_DUMMY_BUILDINGS.filter((b) => isPointInsideNeoToSekeloaStrip(b.cx, b.cz));
    expect(intruders).toEqual([]);

    const stripCols = BANDUNG_CITY_COLLIDERS.filter((c) => c.id.startsWith('col-neo-sekeloa-'));
    expect(stripCols.length).toBeGreaterThanOrEqual(4);
    for (const c of stripCols) {
      const midX = (c.minX + c.maxX) * 0.5;
      const midZ = (c.minZ + c.maxZ) * 0.5;
      expect(queryBandungRoadSurface(midX, midZ).onRoad, `${c.id} must not overlap road`).toBe(false);
    }
  });

  it('registers Graha 68 / Optik Rizki Eye+ landmark, excludes OSM/filler blocks from the Sekeloa -> Optik Rizki Eye strip, and emits 7 non-road-blocking colliders', () => {
    const lm = BANDUNG_LANDMARKS.find((item) => item.id === 'optik-rizki-eye-du');
    expect(lm).toBeDefined();
    expect(lm?.label).toBe('RE');
    expect(getBandungRoadZoneLabel(lm!.x, lm!.z)).toContain('OPTIK RIZKI EYE');

    const intruders = BANDUNG_DUMMY_BUILDINGS.filter((b) =>
      isPointInsideSekeloaToRizkiEyeStrip(b.cx, b.cz)
    );
    expect(intruders).toEqual([]);

    const stripCols = BANDUNG_CITY_COLLIDERS.filter((c) => c.id.startsWith('col-sekeloa-rizki-'));
    expect(stripCols.length).toBeGreaterThanOrEqual(7);
    for (const c of stripCols) {
      const midX = (c.minX + c.maxX) * 0.5;
      const midZ = (c.minZ + c.maxZ) * 0.5;
      expect(queryBandungRoadSurface(midX, midZ).onRoad, `${c.id} must not overlap road`).toBe(false);
    }
  });

  it('packs 35+ street banner tiles into createSignAtlas without overflow and keeps row material counts bounded', () => {
    const atlas = createSignAtlas(2048, 2048);
    const tiles = Array.from({ length: 36 }, (_, idx) =>
      atlas.addTile(
        512,
        160,
        (ctx, w, h) => {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
        },
        { doubleSide: idx % 5 === 0 }
      )
    );
    expect(atlas.getTileCount()).toBe(36);
    expect(atlas.hasOverflowed()).toBe(false);

    const uniqueMaterials = new Set<THREE.Material>();
    for (const tile of tiles) {
      expect(tile.u0).toBeGreaterThanOrEqual(0);
      expect(tile.u1).toBeLessThanOrEqual(1);
      expect(tile.v0).toBeGreaterThanOrEqual(0);
      expect(tile.v1).toBeLessThanOrEqual(1);
      expect(tile.u1).toBeGreaterThan(tile.u0);
      expect(tile.v1).toBeGreaterThan(tile.v0);
      const mesh = atlas.createSignMesh(2, 1, tile);
      uniqueMaterials.add(mesh.material as THREE.Material);
      mesh.geometry.dispose();
    }
    expect(uniqueMaterials.size).toBeLessThanOrEqual(2);
    atlas.finalize();
    atlas.dispose();

    const sekeloa = buildSekeloaToRizkiEyeRow({ groundY: 0 });
    const neoRow = buildNeoToSekeloaRow({ groundY: 0 });
    const neoHotel = buildNeoHotelDipatiUkur({ groundY: 0 });
    const countMats = (root: THREE.Object3D) => {
      const mats = new Set<THREE.Material>();
      const canvasTexs = new Set<THREE.Texture>();
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mat = (obj as THREE.Mesh).material;
          const list = Array.isArray(mat) ? mat : mat ? [mat] : [];
          for (const m of list) {
            mats.add(m);
            const std = m as THREE.MeshStandardMaterial;
            if (std.map instanceof THREE.CanvasTexture) {
              canvasTexs.add(std.map);
            }
          }
        }
      });
      return { mats: mats.size, canvasTexs: canvasTexs.size };
    };
    expect(countMats(sekeloa.group).mats).toBeLessThanOrEqual(52);
    expect(countMats(neoRow.group).mats).toBeLessThanOrEqual(36);
    expect(countMats(neoHotel.group).mats).toBeLessThanOrEqual(38);
    sekeloa.dispose();
    neoRow.dispose();
    neoHotel.dispose();

    for (const kind of ['RUKO', 'HOUSE', 'OFFICE', 'CAMPUS', 'HOSPITAL'] as const) {
      const pair = createBandungBuildingFacadeTextures(kind);
      const params = createPbrMaterialParams({ color: 0xe8e0d5 }, pair);
      expect('roughnessMap' in params && params.roughnessMap === undefined).toBe(false);
      expect('map' in params && params.map === undefined).toBe(false);
      if (pair) {
        expect(pair.roughnessMap).toBeTruthy();
        pair.map.dispose();
        pair.bumpMap?.dispose();
        pair.roughnessMap?.dispose();
      }
    }
  });

  it('builds Yamaha Sentra Anugrah Motor & Classic White Villa directly East opposite Martabak Mertua without OSM overlap or road-blocking colliders', () => {
    const lm = BANDUNG_LANDMARKS.find((item) => item.id === 'yamaha-sentra-du');
    expect(lm).toBeDefined();
    expect(lm?.label).toBe('YM');
    expect(lm!.z).toBeGreaterThanOrEqual(-308);
    expect(lm!.z).toBeLessThanOrEqual(-301);
    expect(getBandungRoadZoneLabel(lm!.x, lm!.z)).toContain('YAMAHA');

    const intruders = BANDUNG_DUMMY_BUILDINGS.filter((b) => isPointInsideYamahaOppositeStrip(b.cx, b.cz));
    expect(intruders).toEqual([]);

    // Oversized OSM campus dummy blocks (e.g. osm-du-82 behind Pecenongan & OXVA) must also never intrude by corner/edge
    const akhbarCornerIntruders = BANDUNG_DUMMY_BUILDINGS.filter((b) => {
      const cos = Math.cos(b.rotY);
      const sin = Math.sin(b.rotY);
      const hw = b.width * 0.5;
      const hd = b.depth * 0.5;
      const pts: Array<[number, number]> = [
        [0, 0],
        [-hw, -hd],
        [hw, -hd],
        [hw, hd],
        [-hw, hd],
      ];
      return pts.some(([lx, lz]) =>
        isPointInsideAkhbarToIthbStrip(b.cx + lx * cos + lz * sin, b.cz - lx * sin + lz * cos)
      );
    });
    expect(akhbarCornerIntruders).toEqual([]);

    const yamahaCols = BANDUNG_CITY_COLLIDERS.filter((c) => c.id.startsWith('col-yamaha-du-'));
    expect(yamahaCols.length).toBeGreaterThanOrEqual(8);
    for (const c of yamahaCols) {
      const midX = (c.minX + c.maxX) * 0.5;
      const midZ = (c.minZ + c.maxZ) * 0.5;
      expect(queryBandungRoadSurface(midX, midZ).onRoad, `${c.id} must stay clear of road`).toBe(false);
    }

    const handle = buildYamahaSentraAnugrahRow({ groundY: 0 });
    expect(handle.group.getObjectByName('YamahaSentraAnugrahMotor')).toBeTruthy();
    expect(handle.group.getObjectByName('YamahaSouthDrivewayAndWhiteVilla')).toBeTruthy();
    expect(handle.group.getObjectByName('YamahaLeftPosSatpamAndPoles')).toBeTruthy();
    expect(handle.carSlots.length).toBe(1);
    expect(handle.carSlots[0].variant).toBe('HATCHBACK');
    expect(handle.bikeSlots.length).toBe(11);
    expect(handle.cullZones.length).toBe(1);
    expect(handle.cullZones[0].minZ).toBe(-322.5);
    expect(handle.cullZones[0].maxZ).toBe(-275.0);
    for (const bs of handle.bikeSlots) {
      expect(bs.bikeRoot.parent).toBe(handle.cullZones[0].group);
    }
    expect(() => handle.dispose()).not.toThrow();
  });

  it('builds Brother Chang (No. 73) directly East across from ITHB with BRIKFAST wing, hedged lot, 5 car slots, and non-road-blocking colliders', () => {
    const lm = BANDUNG_LANDMARKS.find((item) => item.id === 'brother-chang-du');
    expect(lm).toBeDefined();
    expect(lm?.label).toBe('BC');
    expect(lm!.z).toBeGreaterThanOrEqual(-336);
    expect(lm!.z).toBeLessThanOrEqual(-330);
    expect(getBandungRoadZoneLabel(lm!.x, lm!.z)).toContain('BROTHER CHANG');

    const bcCols = BANDUNG_CITY_COLLIDERS.filter((c) => c.id.startsWith('col-brother-chang-'));
    expect(bcCols.length).toBeGreaterThanOrEqual(5);
    for (const c of bcCols) {
      const midX = (c.minX + c.maxX) * 0.5;
      const midZ = (c.minZ + c.maxZ) * 0.5;
      expect(queryBandungRoadSurface(midX, midZ).onRoad, `${c.id} must stay clear of road`).toBe(false);
    }

    const handle = buildBrotherChangRow({ groundY: 0 });
    expect(handle.group.getObjectByName('BrotherChangDrivewayAndBrikfast')).toBeTruthy();
    expect(handle.group.getObjectByName('BrotherChangMainRestaurant')).toBeTruthy();
    expect(handle.group.getObjectByName('BrotherChangSouthGardenHouse')).toBeTruthy();
    expect(handle.carSlots.length).toBe(5);
    expect(handle.cullZones.map(zone => zone.name)).toEqual(['BrotherChangDipatiUkurRow', 'RumahForeMultatuli']);
    expect(handle.cullZones[0].minZ).toBe(-376);
    const lots = handle.storefronts.map((lot) => new THREE.Box3().setFromObject(lot));
    expect(lots[0].max.z - lots[0].min.z).toBeCloseTo(28.2);
    expect(lots[1].max.z - lots[1].min.z).toBeCloseTo(25.8);
    expect(lots[0].min.z).toBeCloseTo(lots[1].max.z);
    expect(lots[0].max.y).toBeCloseTo(7.54);
    expect(lots[1].max.y).toBeCloseTo(7.19);
    expect(handle.cullZones[0].maxZ).toBe(-320.0);
    expect(handle.signAtlasOverflow).toBe(false);

    const mats = new Set<THREE.Material>();
    let multiMaterialMeshCount = 0;
    let meshCount = 0;
    handle.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        meshCount += 1;
        const m = (obj as THREE.Mesh).material;
        if (Array.isArray(m)) {
          multiMaterialMeshCount += 1;
          m.forEach((x) => mats.add(x));
        } else if (m) {
          mats.add(m);
        }
      }
    });
    expect(meshCount).toBeGreaterThan(100);
    expect(multiMaterialMeshCount).toBe(0);
    expect(mats.size).toBeLessThanOrEqual(22);
    // Open-frame sign must be alpha-cut with no opaque backing
    const openSign = [...mats].find((m) => (m as THREE.MeshStandardMaterial).alphaTest === 0.45);
    expect(openSign).toBeDefined();
    expect(() => handle.dispose()).not.toThrow();
  });

  it('fits the house beside Fore and keeps the Multatuli bend and 71A opening clear', () => {
    const root = buildBrotherChangRow({ groundY: 0 });
    try {
      const model = root.group.getObjectByName('RumahForeMultatuli69And71A')!;
      // Mirror the production scene optimization before the GLB finishes loading.
      freezeStaticTransforms(root.group);
      const sample = model.localToWorld(new THREE.Vector3(-15.56, 0, -12));
      const target = foreHousePoint(-15.56, 12);
      expect(sample.x).toBeCloseTo(target.x);
      expect(sample.z).toBeCloseTo(target.z);
      expect(model.getObjectByName('RumahForeFallback')?.visible).toBe(true);
      const bounds = aabbFromObject(model);
      const corner = foreHousePoint(-15.93, 25);
      expect(pointInsideAabb(corner.x, 1, corner.z, bounds)).toBe(true);
      const walls = BANDUNG_CITY_COLLIDERS.filter(c => c.id.startsWith('col-fore-house'));
      expect(walls.some(c => c.id.startsWith('col-fore-house-corner-hedge'))).toBe(true);
      for (const wall of walls) {
        expect(queryBandungRoadSurface((wall.minX + wall.maxX) / 2, (wall.minZ + wall.maxZ) / 2).onRoad).toBe(false);
      }
      const gate = foreHousePoint(6.48, 0);
      expect(walls.some(c => gate.x >= c.minX && gate.x <= c.maxX &&
        gate.z >= c.minZ && gate.z <= c.maxZ)).toBe(false);
      const garden = foreHousePoint(-13.2, 10);
      expect(BANDUNG_CITY_COLLIDERS.some(c => c.id.startsWith('col-dummy') &&
        garden.x >= c.minX && garden.x <= c.maxX && garden.z >= c.minZ && garden.z <= c.maxZ)).toBe(false);
    } finally {
      root.dispose();
    }
  });

  it('fits Sambal Ndower on the south corner without blocking either road', () => {
    const row = buildIthbToMakaroniNgeheRow({ groundY: 0 });
    try {
      expect(row.ndower.getObjectByName('SambalNdowerFallback')).toBeDefined();
      const corners = [[7.55, -1.2], [7.55, 14.4], [-6.58, -1.2], [-6.58, 14.4], [8.01, 9.31]];
      for (const [across, inland] of corners) {
        const point = ndowerPoint(across, inland);
        expect(queryBandungRoadSurface(point.x, point.z).onRoad).toBe(false);
        expect(isInsideNdowerLot(point.x, point.z)).toBe(true);
      }
      expect(BANDUNG_DUMMY_BUILDINGS.some(b => isInsideNdowerLot(b.cx, b.cz))).toBe(false);
      const walls = BANDUNG_CITY_COLLIDERS.filter(c => c.id.startsWith('col-sambal-ndower-'));
      expect(walls.length).toBeGreaterThan(5);
      const hall = ndowerPoint(0, 6);
      expect(walls.some(c => hall.x > c.minX && hall.x < c.maxX &&
        hall.z > c.minZ && hall.z < c.maxZ)).toBe(true);
    } finally {
      row.dispose();
    }
  });

  it('builds 1:1 ITHB Neoclassical Main & Kampus Harapan Bangsa Glass Tower cleanly with bounded materials, zero atlas overflow, zero multi-material arrays, and intact AkhbarToIthbRow cullZones/bikeSlots', () => {
    const inspectBatchHygiene = (root: THREE.Object3D) => {
      const mats = new Set<THREE.Material>();
      let meshCount = 0;
      let multiMaterialMeshCount = 0;
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          meshCount += 1;
          const mat = (obj as THREE.Mesh).material;
          if (Array.isArray(mat)) {
            multiMaterialMeshCount += 1;
            mat.forEach((m) => mats.add(m));
          } else if (mat) {
            mats.add(mat);
          }
        }
      });
      return { meshCount, uniqueMaterialCount: mats.size, multiMaterialMeshCount };
    };

    const neo = buildIthbNeoclassicalMain();
    expect(neo.signAtlasOverflow).toBe(false);
    const neoStats = inspectBatchHygiene(neo.group);
    expect(neoStats.meshCount).toBeGreaterThan(20);
    expect(neoStats.multiMaterialMeshCount).toBe(0);
    expect(neoStats.uniqueMaterialCount).toBeLessThanOrEqual(22);
    expect(() => neo.dispose()).not.toThrow();

    const glass = buildIthbGreenGlassTower();
    expect(glass.signAtlasOverflow).toBe(false);
    const glassStats = inspectBatchHygiene(glass.group);
    expect(glassStats.meshCount).toBeGreaterThan(20);
    expect(glassStats.multiMaterialMeshCount).toBe(0);
    expect(glassStats.uniqueMaterialCount).toBeLessThanOrEqual(18);
    expect(glass.group.getObjectByName('IthbVeritasMonument')).toBeTruthy();
    expect(() => glass.dispose()).not.toThrow();

    const row = buildAkhbarToIthbRow({ groundY: 0 });
    const ithbZone = row.cullZones.find((cz) => cz.name === 'IthbCampusComplex');
    expect(ithbZone).toBeDefined();
    expect(ithbZone!.minZ).toBe(-371.5);
    expect(ithbZone!.maxZ).toBe(-317.5);
    expect(ithbZone!.group.getObjectByName('IthbNeoclassicalMain')).toBeTruthy();
    expect(ithbZone!.group.getObjectByName('IthbGreenGlassTower')).toBeTruthy();

    const cullZoneGroups = new Set<THREE.Object3D>(row.cullZones.map((cz) => cz.group));
    expect(row.bikeSlots.length).toBeGreaterThanOrEqual(10);
    for (const bs of row.bikeSlots) {
      expect(bs.bikeRoot.parent).toBeTruthy();
      expect(cullZoneGroups.has(bs.bikeRoot.parent!)).toBe(true);
    }
    const ithbZoneBikes = row.bikeSlots.filter((bs) => bs.bikeRoot.parent === ithbZone!.group);
    expect(ithbZoneBikes.length).toBe(4);
    expect(row.carSlots.length).toBe(7);
    expect(() => row.dispose()).not.toThrow();

    const southRow = buildIthbToMakaroniNgeheRow({ groundY: 0 });
    expect(southRow.group.getObjectByName('IthbVeritasMonument')).toBeFalsy();
    expect(() => southRow.dispose()).not.toThrow();
  });

  it('builds 1:1 Indomaret Dipatiukur 80A + Warmindo + RM Uni Kapau Jaya + Pole Sign + Gantry cleanly with bounded materials, zero atlas overflow, zero multi-material arrays, and intact IthbEndToIndomaretRow cullZones/bikeSlots', () => {
    const indo = buildIndomaretDipatiUkur80();
    expect(indo.signAtlasOverflow).toBe(false);
    const mats = new Set<THREE.Material>();
    let meshCount = 0;
    let multiMaterialMeshCount = 0;
    indo.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        meshCount += 1;
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          multiMaterialMeshCount += 1;
          mat.forEach((m) => mats.add(m));
        } else if (mat) {
          mats.add(mat);
        }
      }
    });
    expect(meshCount).toBeGreaterThan(20);
    expect(multiMaterialMeshCount).toBe(0);
    expect(mats.size).toBeLessThanOrEqual(22);
    expect(indo.group.getObjectByName('IndomaretRoadsidePoleSign')).toBeTruthy();
    const facade = indo.group.getObjectByName('Indomaret80Blender')!;
    const bounds = new THREE.Box3().setFromObject(facade);
    expect(bounds.max.x).toBeLessThan(-3.75);
    expect(bounds.max.y).toBeCloseTo(9.12, 1);
    expect(bounds.min.z).toBeGreaterThan(-22.6);
    expect(bounds.max.z).toBeLessThan(-7.9);
    expect(() => indo.dispose()).not.toThrow();

    const row = buildIthbToMakaroniNgeheRow({ groundY: 0 });
    const indoZone = row.cullZones.find((cz) => cz.name === 'IthbEndToIndomaretRow');
    expect(indoZone).toBeDefined();
    expect(indoZone!.minZ).toBe(-399.0);
    expect(indoZone!.maxZ).toBe(-368.0);
    expect(indoZone!.group.getObjectByName('IndomaretDipatiUkur80Complex')).toBeTruthy();

    const cullZoneGroups = new Set<THREE.Object3D>(row.cullZones.map((cz) => cz.group));
    expect(row.bikeSlots.length).toBe(15);
    for (const bs of row.bikeSlots) {
      expect(bs.bikeRoot.parent).toBeTruthy();
      expect(cullZoneGroups.has(bs.bikeRoot.parent!)).toBe(true);
    }
    const indoZoneBikes = row.bikeSlots.filter((bs) => bs.bikeRoot.parent === indoZone!.group);
    expect(indoZoneBikes.length).toBe(8);
    expect(() => row.dispose()).not.toThrow();
  });

  it('builds 1:1 Kampus Dago motorcycle gate shelter and adjacent South colonial heritage villa cleanly with zero atlas overflow, zero multi-material arrays, bounded materials, and clean disposal', () => {
    const inspectHygiene = (root: THREE.Object3D) => {
      const mats = new Set<THREE.Material>();
      let meshCount = 0;
      let multiMaterialMeshCount = 0;
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          meshCount += 1;
          const mat = (obj as THREE.Mesh).material;
          if (Array.isArray(mat)) {
            multiMaterialMeshCount += 1;
            mat.forEach((m) => mats.add(m));
          } else if (mat) {
            mats.add(mat);
          }
        }
      });
      return { meshCount, uniqueMaterialCount: mats.size, multiMaterialMeshCount };
    };

    const villa = buildKampusDagoSouthSideVilla({ groundY: 0, swY: 0.14 });
    expect(villa.signAtlasOverflow).toBe(false);
    expect(villa.group.name).toBe('KampusDagoSouthSideVilla');
    expect(villa.group.getObjectByName('ColonialMosaicFenceAndGate')).toBeTruthy();
    expect(villa.group.getObjectByName('IndonesianMerahPutihFlag')).toBeTruthy();
    expect(villa.group.getObjectByName('ColonialSouthGazeboAndGarden')).toBeTruthy();
    expect(villa.group.getObjectByName('ColonialSouthSideStreetscape')).toBeTruthy();
    const villaStats = inspectHygiene(villa.group);
    expect(villaStats.meshCount).toBeGreaterThan(80);
    expect(villaStats.multiMaterialMeshCount).toBe(0);
    expect(villaStats.uniqueMaterialCount).toBeLessThanOrEqual(22);
    expect(() => villa.dispose()).not.toThrow();

    const front = buildKampusDagoFrontParking({ y: 0, swY: 0.14 });
    expect(front.signAtlasOverflow).toBe(false);
    expect(front.group.name).toBe('KampusDagoMainGate');
    expect(front.group.getObjectByName('KampusDagoMotorcycleGateShelter')).toBeTruthy();
    expect(front.bikeSlots?.length).toBeGreaterThanOrEqual(3);
    const frontStats = inspectHygiene(front.group);
    expect(frontStats.meshCount).toBeGreaterThan(50);
    expect(frontStats.multiMaterialMeshCount).toBe(0);
    expect(frontStats.uniqueMaterialCount).toBeLessThanOrEqual(36);
    expect(() => front.dispose()).not.toThrow();
  });

  it('builds 1:1 Simpang Dago East curve strip (Almaz, DayTrans, Circle K, Lintas Shuttle) cleanly with zero dummy-building overlap, bounded materials, direct cullZone parenting, and clean disposal', () => {
    // 1. Zero procedural or OSM dummy buildings intrude inside the Simpang Dago East 1:1 strip (center or corners)
    const stripIntruders = BANDUNG_DUMMY_BUILDINGS.filter((b) => {
      const cos = Math.cos(b.rotY);
      const sin = Math.sin(b.rotY);
      const hw = b.width * 0.5;
      const hd = b.depth * 0.5;
      const pts: Array<[number, number]> = [
        [0, 0],
        [-hw, -hd],
        [hw, -hd],
        [hw, hd],
        [-hw, hd],
      ];
      return pts.some(([lx, lz]) =>
        isPointInsideSimpangDagoEastStrip(b.cx + lx * cos + lz * sin, b.cz - lx * sin + lz * cos)
      );
    });
    expect(stripIntruders).toEqual([]);

    // 2. Verify static building colliders exist and stay clear of roads & Simpang Dago intersection
    const sdCols = BANDUNG_CITY_COLLIDERS.filter(
      (c) => c.id.startsWith('col-simpang-dago-') && !c.id.startsWith('col-simpang-dago-hub-')
    );
    expect(sdCols.length).toBeGreaterThanOrEqual(14);
    for (const c of sdCols) {
      const midX = (c.minX + c.maxX) * 0.5;
      const midZ = (c.minZ + c.maxZ) * 0.5;
      expect(queryBandungRoadSurface(midX, midZ).onRoad, `${c.id} must stay clear of road`).toBe(false);
    }

    const inspectRow = (
      handle: {
        group: THREE.Group;
        carSlots: Array<{ carRoot: THREE.Object3D }>;
        bikeSlots: Array<{ bikeRoot: THREE.Object3D }>;
        cullZones: Array<{ group: THREE.Object3D }>;
        signAtlasOverflow: boolean;
        dispose: () => void;
      },
      label: string
    ) => {
      expect(handle.signAtlasOverflow, `${label} signAtlasOverflow`).toBe(false);
      const mats = new Set<THREE.Material>();
      let meshCount = 0;
      let multiMaterialMeshCount = 0;
      handle.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          meshCount += 1;
          const mat = (obj as THREE.Mesh).material;
          if (Array.isArray(mat)) {
            multiMaterialMeshCount += 1;
            mat.forEach((m) => mats.add(m));
          } else if (mat) {
            mats.add(mat);
          }
        }
      });
      expect(meshCount, `${label} meshCount`).toBeGreaterThan(40);
      expect(multiMaterialMeshCount, `${label} multiMaterialMeshCount`).toBe(0);
      expect(mats.size, `${label} uniqueMaterialCount`).toBeLessThanOrEqual(22);

      const zoneGroups = new Set<THREE.Object3D>(handle.cullZones.map((cz) => cz.group));
      expect(handle.cullZones.length, `${label} cullZones`).toBeGreaterThanOrEqual(2);
      for (const cs of handle.carSlots) {
        expect(cs.carRoot.parent, `${label} carSlot parent`).toBeTruthy();
        expect(zoneGroups.has(cs.carRoot.parent!), `${label} carSlot parented to cullZone`).toBe(true);
      }
      for (const bs of handle.bikeSlots) {
        expect(bs.bikeRoot.parent, `${label} bikeSlot parent`).toBeTruthy();
        expect(zoneGroups.has(bs.bikeRoot.parent!), `${label} bikeSlot parented to cullZone`).toBe(true);
      }
      expect(() => handle.dispose(), `${label} dispose`).not.toThrow();
    };

    const almazDayTrans = buildAlmazDayTransRow({ groundY: 0 });
    expect(almazDayTrans.bikeSlots.length).toBeGreaterThanOrEqual(2);
    inspectRow(almazDayTrans, 'AlmazDayTransRow');

    const circleKLintas = buildCircleKLintasSimpangDagoRow({ groundY: 0 });
    expect(circleKLintas.carSlots.length).toBeGreaterThanOrEqual(1);
    expect(circleKLintas.bikeSlots.length).toBeGreaterThanOrEqual(1);
    inspectRow(circleKLintas, 'CircleKLintasSimpangDagoRow');
  });

  it('builds the 1:1 UNPAD Dipati Ukur front complex strictly West of Jl. Dipati Ukur with bounded materials, removed placeholders, open main gate, and solid fence/Gedung 1 colliders', () => {
    const unpad = buildUnpadDipatiUkurFront({ groundY: 0 });
    unpad.group.updateMatrixWorld(true);
    expect(unpad.signAtlasOverflow).toBe(false);
    expect(UNPAD_FRONT_LAYOUT.mainGateS).toEqual({ minS: -6.5, maxS: 6.5 });

    // Compute exact West (UNPAD-side) normal of DU_UNPAD_NE -> DU_UNPAD_SE
    const a = BANDUNG_NODES.DU_UNPAD_NE;
    const b = BANDUNG_NODES.DU_UNPAD_SE;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    // East/Monju normal is (+tz, -tx); West/UNPAD normal is (-tz, +tx)
    const westNx = -tz;
    const westNz = tx;
    expect((UNPAD_FOUNTAIN_POS.x - a.x) * westNx + (UNPAD_FOUNTAIN_POS.z - a.z) * westNz).toBeGreaterThan(40);

    const mats = new Set<THREE.Material>();
    let meshCount = 0;
    let multiMaterialMeshCount = 0;
    let minWestOffset = Infinity;
    let minGroundWestOffset = Infinity;
    const v = new THREE.Vector3();

    unpad.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        meshCount += 1;
        if (Array.isArray(mesh.material)) {
          multiMaterialMeshCount += 1;
          mesh.material.forEach((m) => mats.add(m));
        } else if (mesh.material) {
          mats.add(mesh.material);
        }
        const pos = mesh.geometry.getAttribute('position');
        expect(pos).toBeDefined();
        const step = Math.max(1, Math.floor(pos.count / 400));
        for (let i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
          const westLat = (v.x - a.x) * westNx + (v.z - a.z) * westNz;
          if (westLat < minWestOffset) minWestOffset = westLat;
          if (v.y < 3.0 && westLat < minGroundWestOffset) minGroundWestOffset = westLat;
        }
      }
    });

    expect(meshCount).toBeGreaterThan(0);
    expect(multiMaterialMeshCount).toBe(0);
    expect(mats.size).toBeLessThanOrEqual(22);
    expect(minWestOffset).toBeGreaterThan(9);
    expect(minGroundWestOffset).toBeGreaterThan(11.25);
    expect(() => unpad.dispose()).not.toThrow();
    // Idempotent dispose must also not throw
    expect(() => unpad.dispose()).not.toThrow();

    // Old placeholder front buildings must be removed from BANDUNG_DUMMY_BUILDINGS
    for (const oldId of [
      'unpad-main-north-wing',
      'unpad-main-center-pavilion',
      'unpad-main-south-wing',
    ]) {
      expect(BANDUNG_DUMMY_BUILDINGS.some((bld) => bld.id === oldId)).toBe(false);
    }

    // Static colliders exist for Gedung 1, fountain island, perimeter fence & Pos Satpam, strictly off road/sidewalk
    const gedung1Cols = BANDUNG_CITY_COLLIDERS.filter((c) => c.id.startsWith('col-unpad-gedung1-'));
    const fountainCols = BANDUNG_CITY_COLLIDERS.filter((c) => c.id.startsWith('col-unpad-fountain-island-'));
    const northFenceCols = BANDUNG_CITY_COLLIDERS.filter((c) => c.id.startsWith('col-unpad-fence-north-'));
    const southFenceCols = BANDUNG_CITY_COLLIDERS.filter((c) => c.id.startsWith('col-unpad-fence-south-'));
    const satpamCols = BANDUNG_CITY_COLLIDERS.filter((c) => c.id.startsWith('col-unpad-pos-satpam-'));
    expect(gedung1Cols.length).toBeGreaterThanOrEqual(25);
    expect(fountainCols.length).toBeGreaterThanOrEqual(10);
    expect(northFenceCols.length).toBeGreaterThanOrEqual(30);
    expect(southFenceCols.length).toBeGreaterThanOrEqual(30);
    expect(satpamCols.length).toBe(4);

    for (const c of [...gedung1Cols, ...fountainCols, ...northFenceCols, ...southFenceCols, ...satpamCols]) {
      const cx = (c.minX + c.maxX) * 0.5;
      const cz = (c.minZ + c.maxZ) * 0.5;
      const surf = queryBandungRoadSurface(cx, cz);
      expect(surf.onRoad, `${c.id} must not overlap road`).toBe(false);
      expect(surf.onSidewalk, `${c.id} must not overlap sidewalk`).toBe(false);
      const westLat = (cx - a.x) * westNx + (cz - a.z) * westNz;
      expect(westLat, `${c.id} must be strictly >= 8.8m West of road center`).toBeGreaterThanOrEqual(8.8);
    }

    const unpadEsToWorld = (e: number, s: number) => ({
      x: UNPAD_FOUNTAIN_POS.x + e * MONJU_FRAME.eastX + s * MONJU_FRAME.southX,
      z: UNPAD_FOUNTAIN_POS.z + e * MONJU_FRAME.eastZ + s * MONJU_FRAME.southZ,
    });

    const walkUnpadEs = (fromE: number, fromS: number, toE: number, toS: number): boolean => {
      let { x, z } = unpadEsToWorld(fromE, fromS);
      const goal = unpadEsToWorld(toE, toS);
      for (let i = 0; i < 240; i += 1) {
        const remX = goal.x - x;
        const remZ = goal.z - z;
        const dist = Math.hypot(remX, remZ);
        if (dist < 0.08) return true;
        const step = Math.min(0.12, dist);
        const next = resolvePlayerMovement(
          x,
          z,
          x + (remX / dist) * step,
          z + (remZ / dist) * step,
          PLAYER_RADIUS,
          undefined,
          false,
          undefined,
          COURTYARD_UPPER_Y + 0.08
        );
        if (Math.hypot(next.x - x, next.z - z) < 1e-4) return false;
        x = next.x;
        z = next.z;
      }
      return Math.hypot(goal.x - x, goal.z - z) < 0.15;
    };

    // Main Entrance Gate (s = 0, plus s = -4 & s = +4 inside -6.5..+6.5m) must be 100% OPEN & passable from sidewalk into forecourt
    expect(walkUnpadEs(46.0, 0.0, 26.0, 0.0), 'Main gate center (s=0) must be passable').toBe(true);
    expect(walkUnpadEs(46.0, -4.0, 26.0, -4.0), 'Main gate north lane (s=-4) must be passable').toBe(true);
    expect(walkUnpadEs(46.0, 4.0, 26.0, 4.0), 'Main gate south lane (s=+4) must be passable').toBe(true);

    // Closed North & South fence stretches must block crossing from sidewalk into UNPAD grounds
    expect(walkUnpadEs(46.0, -24.0, 32.0, -24.0), 'North perimeter fence must block').toBe(false);
    expect(walkUnpadEs(47.0, 24.0, 32.0, 24.0), 'South perimeter fence must block').toBe(false);

    // Roundabout fountain island & Gedung 1 (central pavilion + wings) must block properly
    expect(walkUnpadEs(16.0, 0.0, -6.0, 0.0), 'Fountain island must block').toBe(false);
    expect(walkUnpadEs(-20.0, 0.0, -42.0, 0.0), 'Gedung 1 central pavilion must block').toBe(false);
    expect(walkUnpadEs(-24.0, -25.0, -44.0, -25.0), 'Gedung 1 North wing must block').toBe(false);
    expect(walkUnpadEs(-24.0, 25.0, -44.0, 25.0), 'Gedung 1 South wing must block').toBe(false);
  });

  it('builds 1:1 Simpang Dago West outer curve strip (Warteg, Bhisa, Pasteur Trans, Villa Parfum, Tiga Putra, Saji Rasa, DU Motor, Bengkel Mizzle) cleanly with zero dummy-building overlap, bounded materials, direct cullZone parenting, and clean disposal', () => {
    // 1. Zero procedural or OSM dummy buildings intrude inside the Simpang Dago West 1:1 strip (center or corners)
    const stripIntruders = BANDUNG_DUMMY_BUILDINGS.filter((b) => {
      const cos = Math.cos(b.rotY);
      const sin = Math.sin(b.rotY);
      const hw = b.width * 0.5;
      const hd = b.depth * 0.5;
      const pts: Array<[number, number]> = [
        [0, 0],
        [-hw, -hd],
        [hw, -hd],
        [hw, hd],
        [-hw, hd],
      ];
      return pts.some(([lx, lz]) =>
        isPointInsideSimpangDagoWestStrip(b.cx + lx * cos + lz * sin, b.cz - lx * sin + lz * cos)
      );
    });
    expect(stripIntruders).toEqual([]);

    // 2. Verify static building colliders exist and stay strictly clear of roads & sidewalks
    const swCols = BANDUNG_CITY_COLLIDERS.filter((c) => c.id.startsWith('col-simpang-west-'));
    expect(swCols.length).toBeGreaterThanOrEqual(12);
    for (const c of swCols) {
      const midX = (c.minX + c.maxX) * 0.5;
      const midZ = (c.minZ + c.maxZ) * 0.5;
      const surf = queryBandungRoadSurface(midX, midZ);
      expect(surf.onRoad, `${c.id} must stay clear of road`).toBe(false);
      expect(surf.onSidewalk, `${c.id} must stay clear of sidewalk`).toBe(false);
    }

    const inspectRow = (
      handle: {
        group: THREE.Group;
        carSlots: Array<{ carRoot: THREE.Object3D }>;
        bikeSlots: Array<{ bikeRoot: THREE.Object3D }>;
        cullZones: Array<{ group: THREE.Object3D }>;
        signAtlasOverflow: boolean;
        dispose: () => void;
      },
      label: string
    ) => {
      expect(handle.signAtlasOverflow, `${label} signAtlasOverflow`).toBe(false);
      const mats = new Set<THREE.Material>();
      let meshCount = 0;
      let multiMaterialMeshCount = 0;
      handle.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          meshCount += 1;
          const mat = (obj as THREE.Mesh).material;
          if (Array.isArray(mat)) {
            multiMaterialMeshCount += 1;
            mat.forEach((m) => mats.add(m));
          } else if (mat) {
            mats.add(mat);
          }
        }
      });
      expect(meshCount, `${label} meshCount`).toBeGreaterThan(40);
      expect(multiMaterialMeshCount, `${label} multiMaterialMeshCount`).toBe(0);
      expect(mats.size, `${label} uniqueMaterialCount`).toBeLessThanOrEqual(22);

      const zoneGroups = new Set<THREE.Object3D>(handle.cullZones.map((cz) => cz.group));
      expect(handle.cullZones.length, `${label} cullZones`).toBeGreaterThanOrEqual(1);
      for (const cs of handle.carSlots) {
        expect(cs.carRoot.parent, `${label} carSlot parent`).toBeTruthy();
        expect(zoneGroups.has(cs.carRoot.parent!), `${label} carSlot parented to cullZone`).toBe(true);
      }
      for (const bs of handle.bikeSlots) {
        expect(bs.bikeRoot.parent, `${label} bikeSlot parent`).toBeTruthy();
        expect(zoneGroups.has(bs.bikeRoot.parent!), `${label} bikeSlot parented to cullZone`).toBe(true);
      }
      expect(() => handle.dispose(), `${label} dispose`).not.toThrow();
    };

    const westNorth = buildSimpangDagoWestNorthRow({ groundY: 0 });
    expect(westNorth.bikeSlots.length).toBeGreaterThanOrEqual(3);
    inspectRow(westNorth, 'SimpangDagoWestNorthRow');

    const westSouth = buildSimpangDagoWestSouthRow({ groundY: 0 });
    expect(westSouth.bikeSlots.length).toBeGreaterThanOrEqual(5);
    expect(westSouth.cullZones.length).toBe(2);
    inspectRow(westSouth, 'SimpangDagoWestSouthRow');
  });

  it('keeps all four Simpang Dago approaches and the McDonald’s side entrance drivable', () => {
    const { z } = BANDUNG_NODES.SIMPANG_DAGO;
    const arms = BANDUNG_ROAD_SEGMENTS.filter(s =>
      s.fromNodeId === 'SIMPANG_DAGO' || s.toNodeId === 'SIMPANG_DAGO');
    expect(arms.map(s => s.roadId).sort()).toEqual([
      'dipati-ukur-north', 'ir-h-juanda', 'ir-h-juanda-north-cap', 'siliwangi',
    ]);
    const west = BANDUNG_ROAD_SEGMENTS.find(s => s.toNodeId === 'SILIWANGI_END')!;
    for (const seg of [...arms, west]) {
      const offset = seg.halfWidth / 2;
      for (const lane of [-offset, offset]) {
        // Allow room for the SUV nose before the end-of-map barrier.
        const end = seg === west ? seg.length - 10 : Math.min(seg.length, 46);
        for (let d = 0; d < end; d += 0.8) {
          const cx = seg.ax + seg.dirX * d + seg.normX * lane;
          const cz = seg.az + seg.dirZ * d + seg.normZ * lane;
          expect(queryBandungRoadSurface(cx, cz).onRoad).toBe(true);
          const move = resolveCarMovement3Circle(cx, cz, cx + seg.dirX * 0.8, cz + seg.dirZ * 0.8,
            Math.atan2(-seg.dirX, -seg.dirZ), 'SUV', getCourtyardGroundY(cx, cz), false, []);
          expect(move.blocked, `${seg.roadId} at ${cx}, ${cz}`).toBe(false);
        }
      }
    }

    const access = SIMPANG_DAGO_MCD_ACCESS;
    const accessX = (access.minX + access.maxX) / 2;
    for (let cz = z + 7; cz < access.maxZ - 1; cz += 0.6) {
      const floor = getCourtyardGroundY(accessX, cz);
      const move = resolveCarMovement3Circle(accessX, cz, accessX, cz + 0.6, Math.PI,
        'SUV', floor, false, []);
      expect(move.blocked, `McDonald’s entrance at ${cz.toFixed(1)}`).toBe(false);
    }
  });

  it('fits both Dago frontages past Teuku Umar, clear of all side streets', () => {
    expect(DAGO_LOTS.filter(l => l.title).map(l => l.id)).toEqual([
      'trans', 'indomaret-fresh', 'pascasarjana', 'ojk-jabar', 'klinik', 'bri', 'btn',
      'evermos', 'patra', 'equity', 'ocbc', 'lounge', 'mega', 'bca', 'toko-sepatu',
    ]);
    expect(DAGO_WEST_LOTS.filter(l => l.title).map(l => l.id)).toEqual([
      'hokben-dago', 'shu-guo', 'seuri', 'aroem', 'cimb-niaga', 'dayang-sumbi', 'saisan',
      'circle-k', 'jl-ix', 'skin', 'ftl', 'gacoan', 'nike', 'spbu', 'krom', 'toyota', 'dago-panyawangan', 'russ',
      'adf-outlet', 'asta', 'seabank',
    ]);
    const row = DAGO_WEST_LOTS.slice(DAGO_WEST_LOTS.findIndex(lot => lot.id === 'russ'));
    expect(row.map(lot => lot.id)).toEqual([
      'russ', 'adf-outlet', 'dago121', 'asta', 'dago117', 'dago115', 'dago-parking',
      'dago-seng', 'renovasi-ganesa', 'gudang-ganesa', 'seabank', 'sudut-ganesa',
    ]);
    for (let i = 1; i < row.length; i++) {
      expect(row[i].station - row[i - 1].station).toBeCloseTo(
        (row[i].parcel.width + row[i - 1].parcel.width) / 2);
    }
    const gacoan = DAGO_WEST_LOTS.find(l => l.id === 'gacoan')!;
    const index = DAGO_WEST_LOTS.indexOf(gacoan);
    // West-side stations increase to the left when viewed from the road.
    expect(DAGO_WEST_LOTS[index - 1].id).toBe('ftl');
    expect(DAGO_WEST_LOTS[index + 1].id).toBe('dago149');
    const villa = DAGO_LOTS.find(l => l.id === 'villa-batu')!;
    expect(gacoan.station).toBe(villa.station);
    expect(gacoan.segment).toBe(villa.segment);
    expect(Math.cos(gacoan.rotY - villa.rotY)).toBeCloseTo(-1);
    for (const lot of [...DAGO_LOTS, ...DAGO_WEST_LOTS, ...DAGO_BORROMEUS_LOTS]) {
      const { width, rotY } = lot.parcel;
      if (lot.id === 'pascasarjana') expect(Math.abs(lot.station - JUANDA_GAPURA_LAYOUT.station)).toBeLessThan(width / 2);
      if (lot.title) {
        const { x, z } = lot.entrance;
        expect(BANDUNG_LANDMARKS.find(l => l.id === lot.id)).toMatchObject(lot.entrance);
        const blocked = queryBandungCollidersNear(x, z, 1).some(c =>
          x >= c.minX - .35 && x <= c.maxX + .35 && z >= c.minZ - .35 && z <= c.maxZ + .35);
        expect(blocked, lot.id).toBe(false);
      }
      for (const b of [...lot.solids, ...lot.buildings]) {
        const hit = queryBandungCollidersNear(b.cx, b.cz, 1).some(c => c.id.startsWith('col-' + b.id + '-'));
        expect(hit, b.id).toBe(true);
        for (const dx of [-b.width / 2, b.width / 2]) {
          for (const dz of [-b.depth / 2, b.depth / 2]) {
            const x = b.cx + dx * Math.cos(rotY) + dz * Math.sin(rotY);
            const z = b.cz - dx * Math.sin(rotY) + dz * Math.cos(rotY);
            expect(queryBandungRoadSurface(x, z).onRoad, b.id).toBe(false);
          }
        }
      }
    }
  });

  it('keeps the shoe shop accessible from Juanda and the interior visible behind the doorway', () => {
    const { segment, front, rotY, entrance } = DAGO_SHOE_SHOP;
    expect(segment.fromNodeId).toBe('JUANDA_TU');
    const point = (right: number, back: number) => ({
      x: front.x + right * Math.cos(rotY) - back * Math.sin(rotY),
      z: front.z - right * Math.sin(rotY) - back * Math.cos(rotY),
    });
    const blocked = ({x, z}: {x: number; z: number}) => queryBandungCollidersNear(x, z, 1)
      .some(c => x >= c.minX - .35 && x <= c.maxX + .35 && z >= c.minZ - .35 && z <= c.maxZ + .35);
    let previous = point(2.6, -4);
    for (let step = -15; step <= 68; step++) {
      const { x, z } = point(2.6, step / 4);
      const y = getCourtyardGroundY(x, z);
      const moved = resolvePlayerMovement(previous.x, previous.z, x, z, PLAYER_RADIUS,
        undefined, false, [false, false, false, false], y);
      expect(Math.hypot(moved.x - x, moved.z - z), 'walkway at ' + step / 4).toBeLessThan(.01);
      previous = moved;
    }
    expect(getBandungRoadZoneLabel(previous.x, previous.z)).toContain('TOKO SEPATU');
    expect(blocked(point(0, 7))).toBe(true);
    expect(blocked(point(0, 18.62))).toBe(true);
    expect(shoeShopProximity(point(2.6, -11), true)).toEqual({ preload: false, show: false, obscurity: 1 });
    expect(shoeShopProximity(point(2.6, -3), false)).toEqual({ preload: true, show: false, obscurity: 1 });
    expect(shoeShopProximity(point(2.6, -3), true).show).toBe(true);
    expect(shoeShopProximity(entrance, false).show).toBe(true);
    expect(shoeShopProximity(point(-5, 19), false).show).toBe(true);
  });

  it('keeps all three west side streets and the two fuel station approaches open', () => {
    const station = DAGO_WEST_LOTS.find(lot => lot.id === 'spbu')!;
    expect(DAGO_SIDE_STREETS.map(l => l.id)).toEqual(['dayang-sumbi', 'jl-ix', 'jl-ganesha']);
    for (const lot of [...DAGO_SIDE_STREETS, station]) {
      const c = Math.cos(lot.rotY), s = Math.sin(lot.rotY);
      const fuel = lot === station;
      for (const offset of fuel ? [-12, 14] : [0]) {
        for (let back = -6; back < (fuel ? 12 : lot.parcel.depth - 2); back += .5) {
          const x = lot.center.x + c * offset - s * (back - 2);
          const z = lot.center.z - s * offset - c * (back - 2);
          if (!fuel) expect(queryBandungRoadSurface(x, z)).toMatchObject({ onRoad: true, roadId: lot.id });
          const hit = queryBandungCollidersNear(x, z, 1).find(b =>
            x >= b.minX - 1 && x <= b.maxX + 1 && z >= b.minZ - 1 && z <= b.maxZ + 1);
          expect(hit, lot.id).toBeUndefined();
        }
      }
    }
  });

  it('builds the Simpang Dago landmarks with clear road arms, bounded materials, and clean disposal', () => {
    const hub = buildSimpangDagoIntersection({ roadY: 0, sidewalkY: 0.08 });
    expect(hub.signAtlasOverflow).toBe(false);
    expect(hub.group.getObjectByName('PosGaturSimpangDago')).toBeDefined();
    expect(hub.group.getObjectByName('McDonaldsSideAccess')).toBeDefined();
    const frontages = buildDagoFrontages(.08);
    expect(frontages.group.getObjectByName('UnikomPascasarjanaJuandaFrontage')).toBeDefined();
    frontages.dispose();
    expect(hub.group.getObjectByName('JuandaApproachCycleMarkings')).toBeDefined();
    const road = BANDUNG_ROAD_SEGMENTS.find((segment) => segment.roadId === 'siliwangi')!;
    const roadEdgeZ = BANDUNG_NODES.SIMPANG_DAGO.z + road.halfWidth;
    for (const name of ['McDonaldsSimpangDago', 'DagoSuitesHighRiseTower']) {
      const landmark = hub.group.getObjectByName(name)!;
      expect(new THREE.Box3().setFromObject(landmark).min.z, name).toBeGreaterThan(roadEdgeZ);
    }
    const utilities = hub.group.getObjectByName('SimpangDagoOverheadUtilities')!;
    expect(utilities.children.filter((child) => (child as THREE.Mesh).geometry.type === 'TubeGeometry')).toHaveLength(25);

    const mats = new Set<THREE.Material>();
    let meshCount = 0;
    let multiMaterialMeshCount = 0;
    hub.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        meshCount += 1;
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          multiMaterialMeshCount += 1;
          mat.forEach((m) => mats.add(m));
        } else if (mat) {
          mats.add(mat);
        }
      }
    });
    expect(meshCount).toBeGreaterThan(40);
    expect(multiMaterialMeshCount).toBe(0);
    expect(mats.size).toBeLessThanOrEqual(22);
    expect(() => hub.dispose()).not.toThrow();
    expect(() => hub.dispose()).not.toThrow();

    // Zero dummy procedural or OSM buildings intrude inside the 4 Simpang Dago hub zones (center or corners)
    const hubIntruders = BANDUNG_DUMMY_BUILDINGS.filter((b) => {
      const cos = Math.cos(b.rotY);
      const sin = Math.sin(b.rotY);
      const hw = b.width * 0.5;
      const hd = b.depth * 0.5;
      const pts: Array<[number, number]> = [
        [0, 0],
        [-hw, -hd],
        [hw, -hd],
        [hw, hd],
        [-hw, hd],
      ];
      return pts.some(([lx, lz]) =>
        isPointInsideSimpangDagoHub(b.cx + lx * cos + lz * sin, b.cz - lx * sin + lz * cos)
      );
    });
    expect(hubIntruders).toEqual([]);

    // All col-simpang-dago-hub-* colliders exist and stay strictly clear of all 4 road arms & sidewalks
    const hubCols = BANDUNG_CITY_COLLIDERS.filter((c) => c.id.startsWith('col-simpang-dago-hub-'));
    expect(hubCols.length).toBeGreaterThanOrEqual(10);
    expect(hubCols.some((c) => c.id === 'col-simpang-dago-hub-pos-gatur')).toBe(true);
    expect(hubCols.filter((c) => c.id.startsWith('col-simpang-dago-hub-utility-'))).toHaveLength(SIMPANG_DAGO_UTILITY_POLES.length);

    const fourArms = BANDUNG_ROAD_SEGMENTS.filter(
      (s) =>
        s.roadId === 'dipati-ukur-north' ||
        s.roadId === 'ir-h-juanda' ||
        s.roadId === 'ir-h-juanda-north-cap' ||
        s.roadId === 'tubagus-ismail-east' || s.roadId === 'siliwangi'
    );
    expect(fourArms.length).toBeGreaterThanOrEqual(4);

    for (const c of hubCols) {
      const samplePts: Array<[number, number]> = [
        [(c.minX + c.maxX) * 0.5, (c.minZ + c.maxZ) * 0.5],
        [c.minX, c.minZ],
        [c.maxX, c.minZ],
        [c.maxX, c.maxZ],
        [c.minX, c.maxZ],
      ];
      for (const [px, pz] of samplePts) {
        const surf = queryBandungRoadSurface(px, pz);
        expect(surf.onRoad, `${c.id} must stay clear of road asphalt`).toBe(false);
        expect(surf.onSidewalk, `${c.id} must stay clear of sidewalk`).toBe(false);
        for (const seg of fourArms) {
          const t = Math.max(0, Math.min(1, ((px - seg.ax) * seg.dirX + (pz - seg.az) * seg.dirZ) / seg.length));
          const cx = seg.ax + seg.dirX * (t * seg.length);
          const cz = seg.az + seg.dirZ * (t * seg.length);
          const dist = Math.hypot(px - cx, pz - cz);
          const minClear = seg.width * 0.5 + seg.sidewalkWidth;
          expect(dist, `${c.id} corner (${px.toFixed(1)},${pz.toFixed(1)}) must clear ${seg.roadId}`).toBeGreaterThan(
            minClear
          );
        }
      }
    }
  });

  it('matches the DU curve and Juanda approach on the north-up Simpang Dago grid', () => {
    const origin = BANDUNG_NODES.SIMPANG_DAGO;
    const hub = worldToNorthUpMap(origin.x, origin.z);
    // Metres east and south of the crossing from the 1 arcsecond grid.
    for (const [id, east, south] of [
      ['DU_CURVE_N2', 48, 8], ['DU_CURVE_N1', 82, 27], ['DU_KAMPUS_N', 102, 48],
      ['JUANDA_KAMPUS', -16, 184], ['SILIWANGI_BEND', -43, -4],
    ] as const) {
      const n = BANDUNG_NODES[id];
      const p = worldToNorthUpMap(n.x, n.z);
      expect(Math.hypot(p.mx - hub.mx - east, p.mz - hub.mz - south), id).toBeLessThan(2);
    }
    const approach = BANDUNG_ROAD_SEGMENTS.find(s => s.toNodeId === 'JUANDA_KAMPUS')!;
    expect(roadHalfWidthAt(approach, JUANDA_GAPURA_LAYOUT.station)).toBe(8);
    expect(roadHalfWidthAt(approach, approach.length)).toBe(approach.halfWidth);
  });

  it('keeps both vehicle openings under Gapura Djuanda clear and its median pier solid', () => {
    const hub = buildSimpangDagoIntersection({ roadY: 0, sidewalkY: 0.08 });
    const portal = hub.group.getObjectByName('GapuraJlDagoTwinArch')!;
    const { station, outerPier, vehicleCrown } = JUANDA_GAPURA_LAYOUT;
    const origin = BANDUNG_NODES.SIMPANG_DAGO;
    const dest = BANDUNG_NODES.JUANDA_KAMPUS;
    const direction = new THREE.Vector2(dest.x - origin.x, dest.z - origin.z).normalize();
    const point = (s: number, offset: number) => ({
      x: origin.x + direction.x * s + direction.y * offset,
      z: origin.z + direction.y * s - direction.x * offset,
    });
    const yaw = Math.atan2(-direction.x, -direction.y);
    const roof = worldToNorthUpMap(portal.position.x, portal.position.z);
    const crossing = worldToNorthUpMap(origin.x, origin.z);
    expect(Math.hypot(roof.mx - crossing.mx, roof.mz - crossing.mz)).toBeCloseTo(station, 1);
    expect(vehicleCrown).toBeGreaterThan(8);
    hub.group.updateMatrixWorld(true);
    for (const side of [-1, 1]) {
      const offset = side * outerPier / 2;
      const center = point(station, offset);
      const ray = new THREE.Raycaster(new THREE.Vector3(center.x, 4, center.z), new THREE.Vector3(0, 1, 0));
      expect(ray.intersectObject(portal, true)[0]?.point.y).toBeCloseTo(vehicleCrown, 1);
      const heading = side > 0 ? yaw : yaw + Math.PI;
      for (let s = -4; s < 4; s += .5) {
        const a = point(station + side * s, side * 2);
        const b = point(station + side * (s + .5), side * 2);
        expect(resolveMotorcycleMovementObb(a.x, a.z, b.x, b.z, heading, getCourtyardGroundY(a.x, a.z),
          false, []).blocked).toBe(false);
      }
      const start = point(station - 2, offset);
      const end = point(station + 2, offset);
      expect(resolveCarMovement3Circle(start.x, start.z, end.x, end.z, yaw, 'SUV',
        getCourtyardGroundY(start.x, start.z), false, []).blocked).toBe(false);
    }
    const middle = point(station, 0);
    expect(queryBandungCollidersNear(middle.x, middle.z, 2).some((c) => c.id === 'col-juanda-gapura-median-pier')).toBe(true);
    hub.dispose();
  });

  it('builds 1:1 Jackal Holidays Dipati Ukur & Raden Patah complex cleanly with SignAtlas non-overflow, bounded materials, and idempotent disposal', () => {
    const jackal = buildJackalHolidaysComplex({ groundY: 0 });
    expect(jackal.signAtlasOverflow).toBe(false);
    expect(jackal.group.getObjectByName('DipatiUkurBlueCommercialBuilding')).toBeDefined();

    const mats = new Set<THREE.Material>();
    let meshCount = 0;
    let multiMaterialMeshCount = 0;
    jackal.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        meshCount += 1;
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          multiMaterialMeshCount += 1;
          mat.forEach((m) => mats.add(m));
        } else if (mat) {
          mats.add(mat);
        }
      }
    });

    expect(meshCount).toBeGreaterThan(40);
    expect(multiMaterialMeshCount).toBe(0);
    expect(mats.size).toBeLessThanOrEqual(22);
    expect(() => jackal.dispose()).not.toThrow();
    expect(() => jackal.dispose()).not.toThrow();
  });

  it('builds 1:1 Richeese Factory Dipati Ukur cleanly with SignAtlas non-overflow, bounded materials, direct-child bikeSlots, and idempotent disposal', () => {
    const richeese = buildRicheeseFactoryBuilding({ groundY: 0 });
    expect(richeese.signAtlasOverflow).toBe(false);
    expect(richeese.group.name).toBe('DipatiUkurRicheeseFactory');
    expect(richeese.group.getObjectByName('RadenPatahBoomBarrier')).toBeDefined();
    expect(richeese.group.getObjectByName('BatagorSaskiaPushcart')).toBeDefined();
    expect(richeese.group.getObjectByName('NeighborBandungHouseRoof')).toBeDefined();
    expect(richeese.carSlots.length).toBeGreaterThanOrEqual(3);
    expect(richeese.bikeSlots.length).toBeGreaterThanOrEqual(5);
    for (const bs of richeese.bikeSlots) {
      expect(bs.bikeRoot.parent).toBe(richeese.group);
    }

    const mats = new Set<THREE.Material>();
    let meshCount = 0;
    let multiMaterialMeshCount = 0;
    richeese.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        meshCount += 1;
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          multiMaterialMeshCount += 1;
          mat.forEach((m) => mats.add(m));
        } else if (mat) {
          mats.add(mat);
        }
      }
    });

    expect(meshCount).toBeGreaterThan(80);
    expect(multiMaterialMeshCount).toBe(0);
    expect(mats.size).toBeLessThanOrEqual(22);
    expect(() => richeese.dispose()).not.toThrow();
    expect(() => richeese.dispose()).not.toThrow();
  });
});
