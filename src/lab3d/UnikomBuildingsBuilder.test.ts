import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildUnikomCampusBuildings } from './UnikomBuildingsBuilder';
import { buildUnikommartAlfamart } from './UnikommartBuilder';
import { buildWarungNasiSpg } from './WarungNasiSpgBuilder';
import { buildMasjidBaiturrahman } from './MasjidBaiturrahmanBuilder';
import { buildHitsUnikomRadioBuilding } from './HitsUnikomRadioBuildingBuilder';
import { buildHitsUnikomRadioMainStation } from './HitsUnikomRadioMainBuilder';
import { HITS } from './hitsRadioLayout';
import { buildDipatiUkurOppositeSmartBlock } from './DipatiUkurOppositeSmartBuilder';
import { buildDipatiUkurNorthToBetuahRow } from './DipatiUkurNorthToBetuahBuilder';
import { buildAkhbarToIthbRow } from './AkhbarToIthbRowBuilder';
import { buildIthbToMakaroniNgeheRow } from './IthbToMakaroniNgeheBuilder';
import { buildNeoHotelDipatiUkur } from './NeoHotelDipatiUkurBuilder';
import { buildNeoToSekeloaRow } from './NeoToSekeloaRowBuilder';
import { buildSekeloaToRizkiEyeRow } from './SekeloaToRizkiEyeRowBuilder';
import { buildIndomaretDipatiUkurBuilding } from './IndomaretDipatiUkurBuilder';
import { buildBetuahOppositeEstate } from './BetuahOppositeEstateBuilder';
import { buildRaraySaeFourCsBuilding } from './RaraySaeFourCsBuilder';
import { buildTomoroCoffeeBuilding } from './TomoroCoffeeBuilder';
import { buildUnikomNorthNeighborBlock } from './UnikomNorthNeighborBuilder';
import { buildDagoToUnikomStreetCorridor } from './DagoToUnikomStreetBuilder';
import { COURTYARD_UPPER_Y, DIPATI_UKUR_SHIFT_X, getCourtyardGroundY } from './labLayout';

describe('UnikomBuildingsBuilder (1:1 Gedung Baru & Gedung Miracle)', () => {
  it('keeps the Smart Building ground storey at the measured human scale: 6.1m podium, ~5.4m porte-cochere soffit', () => {
    const swY = -0.14;
    const handle = buildUnikomCampusBuildings({ groundY: swY });
    handle.group.updateMatrixWorld(true);

    // Black granite podium top (white belt-course starts here) measured ~6.1m against people at the lobby door
    const podium = handle.group.getObjectByName('UnikomSmartBuildingGraniteBase')!;
    const podiumBox = new THREE.Box3().setFromObject(podium);
    expect(podiumBox.max.y - swY).toBeCloseTo(6.1, 2);

    // Porte-cochere: soffit ~5.4m above the plaza, and the whole canopy finishes within the belt-course band
    const porte = handle.group.getObjectByName('UnikomSmartPorteCochere')!;
    const porteBox = new THREE.Box3().setFromObject(porte);
    expect(porteBox.min.y - swY).toBeGreaterThanOrEqual(5.3);
    expect(porteBox.min.y - swY).toBeLessThanOrEqual(5.5);
    expect(porteBox.max.y - swY).toBeLessThanOrEqual(6.1 + 0.54);

    // Building still has its 8 upper storeys above the podium (overall height just follows the lower podium)
    const smartBox = new THREE.Box3().setFromObject(handle.smartBuildingGroup);
    expect(smartBox.max.y - swY).toBeGreaterThan(6.1 + 8 * 3.45);
    handle.dispose();
  });

  it('builds 1:1 Gedung Miracle and Gedung Baru Smart Building landmarks on the West side of Jl. Dipati Ukur', () => {
    const handle = buildUnikomCampusBuildings({ groundY: -0.14 });

    expect(handle.miracleGroup.name).toBe('UnikomMiracleWing');
    expect(handle.smartBuildingGroup.name).toBe('GedungBaruUnikomSmartBuilding');
    expect(handle.group.getObjectByName('UnikomMiracleCenterTower')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomMiraclePorticoLogoCrest')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomMiracleLeftWingBody')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomMiracleMainBody')).toBeDefined();

    // 1:1 Gedung Baru / Smart Building signature architectural landmarks
    expect(handle.group.getObjectByName('UnikomSmartBuildingGraniteBase')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomSmartBuildingTowerCore')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomSmartSmoothBowedCurtainWall')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomSmartRooftopGlassCanopy')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomSmartPorteCochere')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomSmartSouthTower')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomSmartNorthTower')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomSmartSouthCantileverSkybox')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomSmartFrontGarden')).toBeDefined();
    const lobbyDriveway = handle.group.getObjectByName('UnikomSmartLobbyDriveway');
    expect(lobbyDriveway).toBeDefined();
    expect(lobbyDriveway?.userData?.laneWidthMeters).toBeGreaterThanOrEqual(2.8);
    expect(lobbyDriveway?.userData?.laneWidthMeters).toBeLessThanOrEqual(3.6);
    expect(handle.group.getObjectByName('UnikomSmartLobbyDrivewaySurface')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomSmartStoneLionStatue')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomSmartEagleStatue')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomSmartNorthBillboard')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomSmartNorthNeighborBlock')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomNorthSmallAlley')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomNorthEateryBay')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomNorthHaraldBarbershop')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomNorthKostNspTower')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomMonumentSign')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomSmartNorthExitSidewalkApron')).toBeDefined();

    handle.group.updateMatrixWorld(true);
    // Verify UNIKOM North OUT totem sits grounded on the continuous sidewalk apron with zero pit/floating gap
    const outTotem = handle.group.getObjectByName('UnikomMonumentSign')!;
    const outTotemBox = new THREE.Box3().setFromObject(outTotem);
    const outApron = handle.group.getObjectByName('UnikomSmartNorthExitSidewalkApron')!;
    const outApronBox = new THREE.Box3().setFromObject(outApron);
    expect(Math.abs(outTotemBox.min.y - (-0.14))).toBeLessThan(0.05);
    expect(outTotemBox.max.x).toBeLessThanOrEqual(-47.2);
    expect(outApronBox.min.x).toBeLessThanOrEqual(outTotemBox.min.x);
    expect(outApronBox.max.x).toBeGreaterThanOrEqual(-47.2);
    expect(outApronBox.min.z).toBeLessThanOrEqual(-124.6);
    expect(outApronBox.max.z).toBeGreaterThanOrEqual(-122.15);
    expect(Math.abs(outApronBox.max.y - (-0.14))).toBeLessThanOrEqual(0.03);
    const bounds = new THREE.Box3().setFromObject(handle.group);
    expect(Number.isFinite(bounds.min.x)).toBe(true);
    expect(Number.isFinite(bounds.max.x)).toBe(true);
    expect(Number.isFinite(bounds.max.y)).toBe(true);
    // Must stay strictly West of Jl. Dipati Ukur asphalt (-44.90), allowing sidewalk urn rims up to -46.2, and North of z = -22.6
    expect(bounds.max.x).toBeLessThanOrEqual(-46.2);
    expect(bounds.max.z).toBeLessThanOrEqual(-22.6);

    // Real-life broad horizontal UNIKOM Smart Building proportions (54.4m wide x 37.0m tall, W/H ~ 1.47 — never skinny!)
    const graniteBase = handle.group.getObjectByName('UnikomSmartBuildingGraniteBase')!;
    const graniteBox = new THREE.Box3().setFromObject(graniteBase);
    const smartWidth = graniteBox.max.z - graniteBox.min.z;
    const smartBox = new THREE.Box3().setFromObject(handle.smartBuildingGroup);
    const smartHeight = smartBox.max.y - (-0.14);
    expect(smartWidth).toBeGreaterThanOrEqual(52.0);
    expect(smartHeight).toBeGreaterThanOrEqual(35.5);
    expect(smartHeight).toBeLessThanOrEqual(39.5);
    expect(smartWidth / smartHeight).toBeGreaterThanOrEqual(1.35);

    // Eagle statue must perch elevated on top of the North natural-stone retaining wall (> groundY + 3.0m)
    const eagleStatue = handle.group.getObjectByName('UnikomSmartEagleStatue')!;
    const eagleBox = new THREE.Box3().setFromObject(eagleStatue);
    expect(eagleBox.min.y - (-0.14)).toBeGreaterThan(3.0);

    // Verify Miracle standing PKD guard matches realistic 1.70-1.80m human scale
    const pkdGuard = handle.group.getObjectByName('MiraclePkdGuard');
    expect(pkdGuard).toBeDefined();
    const guardBox = new THREE.Box3().setFromObject(pkdGuard!);
    const guardHeight = guardBox.max.y - guardBox.min.y;
    expect(guardHeight).toBeGreaterThanOrEqual(1.7);
    expect(guardHeight).toBeLessThanOrEqual(1.85);

    // Verify 1:1 Photo 1-3 calibrated height ratio between Gedung Miracle (~22.4m crown / 19.6m wings / 16.9m far-right wing)
    // and UNIKOM Smart Building (~37.8m canopy -> Miracle reaches ~59% of Smart Building height, never overly tall!)
    const centerTower = handle.group.getObjectByName('UnikomMiracleCenterTower')!;
    const towerBox = new THREE.Box3().setFromObject(centerTower);
    const miracleTowerHeight = towerBox.max.y - (-0.14);
    expect(miracleTowerHeight).toBeGreaterThanOrEqual(21.5);
    expect(miracleTowerHeight).toBeLessThanOrEqual(23.5);
    expect(miracleTowerHeight / smartHeight).toBeGreaterThanOrEqual(0.54);
    expect(miracleTowerHeight / smartHeight).toBeLessThanOrEqual(0.64);

    const leftWing = handle.group.getObjectByName('UnikomMiracleLeftWingBody')!;
    const leftWingBox = new THREE.Box3().setFromObject(leftWing);
    const miracleLeftWingHeight = leftWingBox.max.y - (-0.14);
    expect(miracleLeftWingHeight).toBeGreaterThanOrEqual(18.8);
    expect(miracleLeftWingHeight).toBeLessThanOrEqual(20.5);

    const farRightWing = handle.group.getObjectByName('UnikomMiracleFarRightVerticalWing')!;
    const farRightBox = new THREE.Box3().setFromObject(farRightWing);
    const miracleFarRightHeight = farRightBox.max.y - (-0.14);
    expect(miracleFarRightHeight).toBeGreaterThanOrEqual(16.0);
    expect(miracleFarRightHeight).toBeLessThanOrEqual(17.6);

    expect(handle.miracleExtraBikeSlots.length).toBe(8);

    const cobblePlaza = handle.group.getObjectByName('UnikomMiracleCobblePlaza')!;
    const plazaBox = new THREE.Box3().setFromObject(cobblePlaza);
    expect(plazaBox.max.x - plazaBox.min.x).toBeGreaterThanOrEqual(11.0);
    expect(handle.group.getObjectByName('UnikomMiracleDamagedApron')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomMiracleNorthChainBarrier')).toBeDefined();

    const inTotem = handle.group.getObjectByName('UnikomMiracleInTotem')!;
    const totemBox = new THREE.Box3().setFromObject(inTotem);
    expect(totemBox.max.y - totemBox.min.y).toBeLessThanOrEqual(2.45);
    // Spatially stands between widened Ramp #1 (-56.55..-59.1) and wide Ramp #2 (-59.75..-65.92)
    expect(totemBox.min.z).toBeGreaterThan(-60.3);
    expect(totemBox.max.z).toBeLessThan(-58.5);

    // Verify dedicated real-poster planes & exact aspect ratios for UNIKOM North Billboard (3:2) and Miracle UTV Billboard (2.57:1)
    const smartPoster = handle.group.getObjectByName('UnikomSmartNorthBillboardPoster') as THREE.Mesh;
    expect(smartPoster).toBeDefined();
    const smartPosterParams = (smartPoster.geometry as THREE.PlaneGeometry).parameters;
    const smartPosterAspect = smartPosterParams.width / smartPosterParams.height;
    expect(smartPosterAspect).toBeGreaterThanOrEqual(1.45);
    expect(smartPosterAspect).toBeLessThanOrEqual(1.55);

    const utvPoster = handle.group.getObjectByName('UnikomMiracleUtvBillboardPoster') as THREE.Mesh;
    expect(utvPoster).toBeDefined();
    const utvPosterParams = (utvPoster.geometry as THREE.PlaneGeometry).parameters;
    const utvPosterAspect = utvPosterParams.width / utvPosterParams.height;
    expect(utvPosterAspect).toBeGreaterThanOrEqual(2.5);
    expect(utvPosterAspect).toBeLessThanOrEqual(2.65);

    expect(handle.group.getObjectByName('UnikomMiracleSouthBillboardPoster')).toBeDefined();

    // Verify 1:1 dual descending basement ramps: glossy green-tiled parapet, silver iron-bar double gate, curved stone planter divider, basement tunnel & flush PIQIE banner
    expect(handle.group.getObjectByName('UnikomMiracleGreenTileWall')).toBeDefined();
    expect(handle.group.getObjectByName('UnikomMiracleRampPlanterDivider')).toBeDefined();

    const ironGate = handle.group.getObjectByName('UnikomMiracleBasementIronGate');
    expect(ironGate).toBeDefined();
    const gateBox = new THREE.Box3().setFromObject(ironGate!);
    expect(gateBox.min.y).toBeLessThan(-0.14 - 1.2);

    const basementTunnel = handle.group.getObjectByName('UnikomMiracleBasementTunnel');
    expect(basementTunnel).toBeDefined();
    const tunnelBox = new THREE.Box3().setFromObject(basementTunnel!);
    expect(tunnelBox.min.y).toBeLessThan(-0.14 - 2.2);
    // Custom BufferGeometry ramp surface normals must face strictly upward (+Y) so FrontSide is never backface-culled
    const customRampMesh = basementTunnel!.children[0] as THREE.Mesh;
    const customRampNorms = customRampMesh.geometry.getAttribute('normal') as THREE.BufferAttribute;
    expect(customRampNorms.getY(0)).toBeGreaterThan(0.5);

    const basementGarage = handle.group.getObjectByName('UnikomSmartBasementGarage');
    expect(basementGarage).toBeDefined();
    const rightCurveWall = handle.group.getObjectByName('UnikomBasementRightCurveWall');
    const curveContinuation = handle.group.getObjectByName('UnikomSmartBasementCurveContinuation');
    expect(rightCurveWall).toBeDefined();
    expect(curveContinuation).toBeDefined();
    expect(handle.group.getObjectByName('UnikomSmartBasementDrainPipe')).toBeDefined();
    const garageBox = new THREE.Box3().setFromObject(basementGarage!);
    expect(garageBox.min.y).toBeLessThan(-0.14 - 2.2);
    expect(garageBox.max.x - garageBox.min.x).toBeGreaterThanOrEqual(14.0);
    expect(garageBox.max.z - garageBox.min.z).toBeGreaterThanOrEqual(11.0);

    // 3D Raycast sightline & continuity audit from Jl. Dipati Ukur street mouth:
    // Sweeping 90° right-turn curved wall must completely seal straight-ahead sightlines so zero rays hit any above-floor garage structure (columns, boom gate, kiosk, cars, lights) straight through!
    const curveBox = new THREE.Box3().setFromObject(rightCurveWall!);
    const contBox = new THREE.Box3().setFromObject(curveContinuation!);
    expect(curveBox.min.z).toBeLessThanOrEqual(-64.6);
    expect(contBox.min.z).toBeLessThanOrEqual(-68.0);
    expect(contBox.max.z).toBeGreaterThanOrEqual(-65.0);

    handle.group.updateMatrixWorld(true);
    const streetOrigin = new THREE.Vector3(-44.0, -0.14 + 1.55, -63.2);
    const raycaster = new THREE.Raycaster();
    let garageAboveFloorHits = 0;
    let curveWallHits = 0;
    let curveContHits = 0;
    const hasNamedAncestor = (obj: THREE.Object3D | null, targetName: string): boolean => {
      let cur = obj;
      while (cur) {
        if (cur.name === targetName) return true;
        cur = cur.parent;
      }
      return false;
    };
    for (let iz = 0; iz <= 24; iz += 1) {
      const tz = -61.6 - (iz / 24) * 4.2; // -61.6..-65.8 across widened 4.62m portal mouth
      for (let iy = 0; iy <= 10; iy += 1) {
        const ty = -0.14 - 2.1 + (iy / 10) * 2.35; // -0.14-2.1 .. -0.14+0.25 under white lintel
        const dir = new THREE.Vector3(-60.2, ty, tz).sub(streetOrigin).normalize();
        raycaster.set(streetOrigin, dir);
        const hits = raycaster.intersectObject(handle.group, true);
        if (hits.length === 0) continue;
        const firstObj = hits[0].object;
        // Floor slab sits at SW_Y - 2.65 (-2.79); any above-floor hit means a sightline leak into columns/boom/kiosk/cars!
        if (hasNamedAncestor(firstObj, 'UnikomSmartBasementGarage') && hits[0].point.y > -0.14 - 2.6) {
          garageAboveFloorHits += 1;
        }
        if (hasNamedAncestor(firstObj, 'UnikomBasementRightCurveWall')) curveWallHits += 1;
        if (hasNamedAncestor(firstObj, 'UnikomSmartBasementCurveContinuation')) curveContHits += 1;
      }
    }
    expect(garageAboveFloorHits).toBe(0);
    expect(curveWallHits).toBeGreaterThan(20);
    expect(curveContHits).toBeGreaterThan(0);

    const piqieBanner = handle.group.getObjectByName('UnikomMiraclePiqieBanner');
    expect(piqieBanner).toBeDefined();
    const piqieBox = new THREE.Box3().setFromObject(piqieBanner!);
    // Real-life Photos 1, 2, 5, 6: PIQIE recessed ~2.0m inside 2.3m alley, resting on basement lintel (+0.67m) & top aligned with Smart Building's 6.20m black-granite podium!
    expect(piqieBox.min.y - (-0.14)).toBeGreaterThanOrEqual(0.5);
    expect(piqieBox.min.y - (-0.14)).toBeLessThanOrEqual(0.9);
    expect(piqieBox.max.y - (-0.14)).toBeGreaterThanOrEqual(5.75);
    expect(piqieBox.max.y - (-0.14)).toBeLessThanOrEqual(6.25);
    expect(piqieBox.max.x).toBeLessThan(-59.5);

    const piqiePoster = handle.group.getObjectByName('UnikomMiraclePiqiePoster') as THREE.Mesh;
    expect(piqiePoster).toBeDefined();
    const piqiePosterParams = (piqiePoster.geometry as THREE.PlaneGeometry).parameters;
    const piqiePosterAspect = piqiePosterParams.width / piqiePosterParams.height;
    expect(piqiePosterAspect).toBeGreaterThanOrEqual(0.48);
    expect(piqiePosterAspect).toBeLessThanOrEqual(0.56);

    // Verify animated Merah Putih waving flag: hoist pinned, fly edge billows across timeSec updates
    const flagGroup = handle.group.getObjectByName('UnikomMiracleMerahPutihFlag');
    expect(flagGroup).toBeDefined();
    const redStripe = handle.group.getObjectByName('MiracleFlagRedStripe') as THREE.Mesh;
    const flagPos = redStripe.geometry.getAttribute('position') as THREE.BufferAttribute;
    const hoistZ0 = flagPos.getZ(0);
    const tipZ0 = flagPos.getZ(flagPos.count - 1);
    handle.update(0.75);
    expect(flagPos.getZ(0)).toBeCloseTo(hoistZ0, 4);
    expect(Math.abs(flagPos.getZ(flagPos.count - 1) - tipZ0)).toBeGreaterThan(0.02);

    // Verify twin animated garden flags in front of Smart Building (Indonesia Merah Putih + UNIKOM Gold)
    const smartIndoFlag = handle.group.getObjectByName('UnikomSmartIndonesiaFlag');
    const smartCampusFlag = handle.group.getObjectByName('UnikomSmartCampusFlag');
    expect(smartIndoFlag).toBeDefined();
    expect(smartCampusFlag).toBeDefined();
    const smartRedStripe = handle.group.getObjectByName('SmartFlagRedStripe') as THREE.Mesh;
    const smartGoldFlag = handle.group.getObjectByName('SmartFlagUnikomGold') as THREE.Mesh;
    const smartRedPos = smartRedStripe.geometry.getAttribute('position') as THREE.BufferAttribute;
    const smartGoldPos = smartGoldFlag.geometry.getAttribute('position') as THREE.BufferAttribute;
    const smartRedHoistZ0 = smartRedPos.getZ(0);
    const smartRedTipZ0 = smartRedPos.getZ(smartRedPos.count - 1);
    const smartGoldHoistZ0 = smartGoldPos.getZ(0);
    const smartGoldTipZ0 = smartGoldPos.getZ(smartGoldPos.count - 1);
    handle.update(1.4);
    expect(smartRedPos.getZ(0)).toBeCloseTo(smartRedHoistZ0, 4);
    expect(Math.abs(smartRedPos.getZ(smartRedPos.count - 1) - smartRedTipZ0)).toBeGreaterThan(0.02);
    expect(smartGoldPos.getZ(0)).toBeCloseTo(smartGoldHoistZ0, 4);
    expect(Math.abs(smartGoldPos.getZ(smartGoldPos.count - 1) - smartGoldTipZ0)).toBeGreaterThan(0.02);

    // Verify 5 Smart Building sidewalk urns & segmented chain fence never clip through each other
    const chainFence = handle.group.getObjectByName('UnikomSmartFrontChainFence');
    expect(chainFence).toBeDefined();
    const urnZs = [-72.8, -82.0, -91.4, -100.8, -110.2];
    urnZs.forEach((uz, idx) => {
      const urn = handle.group.getObjectByName(`UnikomSmartSidewalkStoneUrn_${idx + 1}`);
      expect(urn).toBeDefined();
      const urnBox = new THREE.Box3().setFromObject(urn!);
      expect(urnBox.max.x).toBeLessThanOrEqual(-46.2);
      expect(Math.abs((urnBox.min.z + urnBox.max.z) * 0.5 - uz)).toBeLessThan(0.6);
    });
    const chainPosts: THREE.Mesh[] = [];
    const chainSpans: THREE.Mesh[] = [];
    chainFence!.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (child.userData.isChainPost) chainPosts.push(child);
        if (child.userData.isChainSpan) chainSpans.push(child);
      }
    });
    expect(chainPosts.length).toBeGreaterThanOrEqual(10);
    expect(chainSpans.length).toBeGreaterThanOrEqual(14);
    for (const post of chainPosts) {
      const postWorld = new THREE.Vector3();
      post.getWorldPosition(postWorld);
      for (const uz of urnZs) {
        expect(Math.abs(postWorld.z - uz)).toBeGreaterThanOrEqual(0.8);
      }
    }
    for (const span of chainSpans) {
      const spanBox = new THREE.Box3().setFromObject(span);
      for (const uz of urnZs) {
        const overlapsUrnInterior = spanBox.min.z < uz + 0.52 && spanBox.max.z > uz - 0.52;
        expect(overlapsUrnInterior).toBe(false);
      }
    }

    expect(() => handle.dispose()).not.toThrow();
  });

  it('scales Unikommart to realistic 1:1 human-to-building proportions with deep 10m apron, Foton box truck, wide dining pavilion, 4 GLB cars, and zero Kios intrusion', () => {
    const swY = 1.26;
    const mart = buildUnikommartAlfamart({ y: swY, anchorX: -23.2, anchorZ: -4.7 });
    mart.group.updateMatrixWorld(true);

    expect(mart.group.getObjectByName('UnikommartHippedRoof')).toBeDefined();
    expect(mart.group.getObjectByName('UnikommartDiningPavilion')).toBeDefined();
    expect(mart.group.getObjectByName('UnikommartBoxTruck')).toBeDefined();
    expect(mart.group.getObjectByName('UnikommartParkedSuv')).toBeDefined();
    expect(mart.group.getObjectByName('UnikommartParkedXpander')).toBeDefined();
    expect(mart.group.getObjectByName('UnikommartParkedAvanza')).toBeDefined();
    expect(mart.group.getObjectByName('UnikommartParkedWhiteSuv')).toBeDefined();
    expect(mart.extraCarSlots.length).toBe(3);
    expect(mart.bikeSlots.length).toBe(3);

    const roofBounds = new THREE.Box3().setFromObject(
      mart.group.getObjectByName('UnikommartHippedRoof')!
    );
    // 1:1 hipped terracotta roof ridge rises ~7.05m above sidewalk level (realistic 1:1 Street View height)
    expect(roofBounds.max.y - swY).toBeGreaterThanOrEqual(6.8);
    expect(roofBounds.max.y - swY).toBeLessThanOrEqual(7.6);
    // Must stay strictly West of Kios/Lab intrusion guard (x <= -12.0)
    expect(roofBounds.max.x).toBeLessThanOrEqual(-12.0);

    const pavilionBounds = new THREE.Box3().setFromObject(
      mart.group.getObjectByName('UnikommartDiningPavilion')!
    );
    expect(pavilionBounds.max.z - pavilionBounds.min.z).toBeGreaterThanOrEqual(6.4);
    expect(pavilionBounds.max.z - pavilionBounds.min.z).toBeLessThanOrEqual(7.8);
    expect(pavilionBounds.max.z).toBeLessThanOrEqual(11.0);
    expect(pavilionBounds.max.x).toBeLessThanOrEqual(-23.0);

    // Standing customer on Unikommart porch matches realistic 1.70-1.80m human scale
    const porchCustomer = mart.group.getObjectByName('UnikommartPorchCustomer');
    expect(porchCustomer).toBeDefined();
    const custBox = new THREE.Box3().setFromObject(porchCustomer!);
    const custHeight = custBox.max.y - custBox.min.y;
    expect(custHeight).toBeGreaterThanOrEqual(1.7);
    expect(custHeight).toBeLessThanOrEqual(1.82);

    // Unikommart sidewalk props must stay strictly on the trimmed 2.30m East sidewalk (x >= -32.2 + DIPATI_UKUR_SHIFT_X)
    const martBounds = new THREE.Box3().setFromObject(mart.group);
    expect(martBounds.min.x).toBeGreaterThanOrEqual(-32.2 + DIPATI_UKUR_SHIFT_X);

    expect(() => mart.dispose()).not.toThrow();
  });

  it('calibrates Jl. Dipati Ukur asphalt to 1:1 human scale (12.80m wide), North horizon vista, dynamic GLB vehicle subtrees, and synchronized ground heights', () => {
    const street = buildDagoToUnikomStreetCorridor({ loadExternalModels: false });
    street.staticGroup.updateMatrixWorld(true);

    // Every parked GLB car/bike slot inside staticGroup must be excluded from static mesh batching
    expect(street.dynamicSubtrees.length).toBeGreaterThanOrEqual(10);

    const asphaltDeck = street.staticGroup.getObjectByName('JlDipatiUkurAsphaltDeck');
    expect(asphaltDeck).toBeDefined();
    const asphaltBox = new THREE.Box3().setFromObject(asphaltDeck!);
    const roadWidth = asphaltBox.max.x - asphaltBox.min.x;
    expect(roadWidth).toBeGreaterThanOrEqual(12.6);
    expect(roadWidth).toBeLessThanOrEqual(13.2);

    const horizon = street.staticGroup.getObjectByName('DipatiUkurNorthHorizonVista');
    expect(horizon).toBeDefined();
    const bando = street.staticGroup.getObjectByName('DipatiUkurInDriveOverheadBillboard');
    expect(bando).toBeDefined();
    // Photo-measured bando: 12.1m x 5.65m framed board (2:1 poster) hanging ~6.2m clear above the street,
    // i.e. clearance ≈ 1.1–1.25x the board height, and offset toward the East pillar
    let frameBox: THREE.Box3 | null = null;
    bando!.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const b = new THREE.Box3().setFromObject(m);
      if (Math.abs(b.max.x - b.min.x - 12.1) < 0.02 && Math.abs(b.max.y - b.min.y - 5.65) < 0.02) frameBox = b;
    });
    expect(frameBox).not.toBeNull();
    const fb = frameBox as unknown as THREE.Box3;
    const bandoClear = fb.min.y - (COURTYARD_UPPER_Y + 0.08);
    expect(bandoClear).toBeGreaterThanOrEqual(6.0);
    expect(bandoClear).toBeLessThanOrEqual(6.5);
    expect(bandoClear / 5.65).toBeGreaterThan(1.05);
    const westGap = fb.min.x - (-46.85 + 0.81 + DIPATI_UKUR_SHIFT_X);
    const eastGap = -30.15 - 0.81 + DIPATI_UKUR_SHIFT_X - fb.max.x;
    expect(westGap).toBeGreaterThan(eastGap + 1.0);
    const richeeseObj = street.staticGroup.getObjectByName('DipatiUkurRicheeseFactory');
    expect(richeeseObj).toBeDefined();
    const richeeseBox = new THREE.Box3().setFromObject(richeeseObj!);
    const richeeseCenterZ = (richeeseBox.min.z + richeeseBox.max.z) * 0.5;
    // Shifted Richeese Factory aligns 1:1 across Jl. Dipati Ukur with Harald Barbershop (~z = -133.6)
    expect(richeeseCenterZ).toBeGreaterThanOrEqual(-136.0);
    expect(richeeseCenterZ).toBeLessThanOrEqual(-132.5);
    const horizonBox = new THREE.Box3().setFromObject(horizon!);
    expect(horizonBox.max.z).toBeLessThanOrEqual(-124.0);

    // 1:1 alignment: Jl. Raden Patah dead-center sejajar with UNIKOM North OUT ramp (z = -122.15..-116.25, center -119.2)
    const radenPatahRoad = street.staticGroup.getObjectByName('DipatiUkurJlRadenPatahRoad');
    expect(radenPatahRoad).toBeDefined();
    const rpBox = new THREE.Box3().setFromObject(radenPatahRoad!);
    const rpCenterZ = (rpBox.min.z + rpBox.max.z) * 0.5;
    expect(rpCenterZ).toBeGreaterThanOrEqual(-120.0);
    expect(rpCenterZ).toBeLessThanOrEqual(-118.4);

    // Compact Forklik side alley (~4.8m wide) & spacious 25.6m Forklik frontage
    const sideAlley = street.staticGroup.getObjectByName('DipatiUkurForklikSideAlley');
    expect(sideAlley).toBeDefined();
    const alleyBox = new THREE.Box3().setFromObject(sideAlley!);
    expect(alleyBox.max.z - alleyBox.min.z).toBeLessThanOrEqual(5.6);
    const forklikObj = street.staticGroup.getObjectByName('DipatiUkurForklikGlassBuilding');
    expect(forklikObj).toBeDefined();
    const forklikBox = new THREE.Box3().setFromObject(forklikObj!);
    expect(forklikBox.max.z - forklikBox.min.z).toBeGreaterThanOrEqual(24.5);

    // 95 Jl. Dipati Ukur far-left neighbor: 3-story enterable Warung Nasi SPG building
    expect(street.staticGroup.getObjectByName('WarungNasiSpgNeighbor')).toBeDefined();
    expect(street.staticGroup.getObjectByName('WarungSpgMainBanner')).toBeDefined();
    expect(street.staticGroup.getObjectByName('WarungSpgCoffeeEateryL2')).toBeDefined();

    // Authentic Indonesian Jl. Dipati Ukur / Bandung street landmarks strictly outside asphalt lanes
    expect(street.staticGroup.getObjectByName('DipatiUkurStreetNameSigns')).toBeDefined();
    expect(street.staticGroup.getObjectByName('DipatiUkurIndonesianStreetVibes')).toBeDefined();
    expect(street.staticGroup.getObjectByName('DipatiUkurHalteTmbUnikom')).toBeUndefined();
    expect(street.staticGroup.getObjectByName('DipatiUkurHalteTMB')).toBeUndefined();

    // Ground height synchronization: deep shifted Miracle plaza, expanded Unikommart apron, shifted Warung Nasi SPG, and widened asphalt edges
    expect(getCourtyardGroundY(-55.5 + DIPATI_UKUR_SHIFT_X, -53.0)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 4);
    expect(getCourtyardGroundY(-54.5 + DIPATI_UKUR_SHIFT_X, -20.1)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 4);
    expect(getCourtyardGroundY(-26.0, 5.0)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 4);
    expect(getCourtyardGroundY(-32.0, 5.0)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 4);
    expect(getCourtyardGroundY(-44.0 + DIPATI_UKUR_SHIFT_X, -50.0)).toBeCloseTo(COURTYARD_UPPER_Y, 4);
    expect(getCourtyardGroundY(-33.0 + DIPATI_UKUR_SHIFT_X, -50.0)).toBeCloseTo(COURTYARD_UPPER_Y, 4);

    expect(() => street.dispose()).not.toThrow();
  });

  it('builds 100% photo-matched 3-story enterable Warung Nasi SPG beside BNI with all 11 landmarks, pink Scoopy slot, and strict street bounds', () => {
    const swY = 1.26;
    const spg = buildWarungNasiSpg({ groundY: swY });
    spg.group.updateMatrixWorld(true);

    expect(spg.group.name).toBe('WarungNasiSpgNeighbor');
    for (const partName of [
      'WarungSpgMainBanner',
      'WarungSpgGofoodHeader',
      'WarungSpgCoffeeEateryL2',
      'WarungSpgAtticL3',
      'WarungSpgWhiteWoodDoor',
      'WarungSpgInteriorDining',
      'WarungSpgCyanCircleWall',
      'WarungSpgLeMineraleKiosk',
      'WarungSpgGoFoodBladeSign',
      'WarungSpgScoopySlot',
    ]) {
      expect(spg.group.getObjectByName(partName)).toBeDefined();
    }

    expect(spg.bikeSlots).toHaveLength(1);
    expect(spg.bikeSlots[0].variant).toBe('SCOOPY_RETRO');
    expect(spg.bikeSlots[0].bodyHex).toBe(0xf48fb1);

    const spgPoster = spg.group.getObjectByName('WarungSpgMainBannerPoster') as THREE.Mesh;
    expect(spgPoster).toBeDefined();
    const spgPosterParams = (spgPoster.geometry as THREE.PlaneGeometry).parameters;
    const spgPosterAspect = spgPosterParams.width / spgPosterParams.height;
    expect(spgPosterAspect).toBeGreaterThanOrEqual(2.9);
    expect(spgPosterAspect).toBeLessThanOrEqual(3.5);

    expect(spg.group.getObjectByName('WarungSpgNasiTelorPoster')).toBeDefined();
    expect(spg.group.getObjectByName('WarungSpgBottomMenuPoster')).toBeDefined();

    const bounds = new THREE.Box3().setFromObject(spg.group);
    const totalHeight = bounds.max.y - swY;
    expect(totalHeight).toBeGreaterThanOrEqual(11.5);
    expect(totalHeight).toBeLessThanOrEqual(13.5);
    // Building & roadside Le Minerale stall stay strictly West of road curb (-45.0) and South of UNIKOM Miracle (-26.0)
    expect(bounds.max.x).toBeLessThanOrEqual(-45.4);
    expect(bounds.min.z).toBeGreaterThanOrEqual(-26.0);

    expect(() => spg.dispose()).not.toThrow();
  });

  it('builds 1:1 Masjid Baiturrahman (Jl. Dipatiukur No. 120) South of the open parking lot without obstructing Jl. Dipati Ukur sidewalk', () => {
    const swY = COURTYARD_UPPER_Y + 0.12;
    const mosque = buildMasjidBaiturrahman({ groundY: swY });
    mosque.group.updateMatrixWorld(true);

    const requiredNames = [
      'MasjidBaiturrahman',
      'MasjidBaiturrahmanNameplate',
      'MasjidBaiturrahmanMashrabiyaGates',
      'MasjidBaiturrahmanSignboard',
      'MasjidBaiturrahmanBalconyRailing',
      'MasjidBaiturrahmanToaHorn',
      'MasjidBaiturrahmanMainDome',
      'MasjidBaiturrahmanTwinMinarets',
    ];
    for (const partName of requiredNames) {
      expect(mosque.group.getObjectByName(partName)).toBeDefined();
    }

    const bounds = new THREE.Box3().setFromObject(mosque.group);
    const totalHeight = bounds.max.y - swY;
    expect(totalHeight).toBeGreaterThanOrEqual(11.5);
    expect(totalHeight).toBeLessThanOrEqual(13.5);
    // Must stay strictly West of West sidewalk (-47.0) and fit tightly between open lot (z=+2.0) and Pelita Foto Copy (z>=+9.1)
    expect(bounds.max.x).toBeLessThanOrEqual(-47.0);
    expect(bounds.min.z).toBeGreaterThanOrEqual(2.0);
    expect(bounds.max.z).toBeLessThanOrEqual(9.1);

    expect(() => mosque.dispose()).not.toThrow();
  });

  it('builds 1:1 Hits Unikom Radio 103.9 FM streetfront annex South of Unikommart with billboard, blue veranda, and strict bounds', () => {
    const swY = COURTYARD_UPPER_Y + 0.12;
    const hits = buildHitsUnikomRadioBuilding({ groundY: swY });
    hits.group.updateMatrixWorld(true);

    const requiredNames = [
      'HitsUnikomRadioBuilding',
      'HitsRadioBillboard',
      'HitsRadioBrickWall',
      'HitsRadioBlueVeranda',
      'HitsRadioAsbestosRoof',
      'HitsRadioParkingApron',
    ];
    for (const partName of requiredNames) {
      expect(hits.group.getObjectByName(partName)).toBeDefined();
    }

    const bounds = new THREE.Box3().setFromObject(hits.group);
    const totalHeight = bounds.max.y - swY;
    expect(totalHeight).toBeGreaterThanOrEqual(4.0);
    expect(totalHeight).toBeLessThanOrEqual(5.2);
    expect(bounds.min.x).toBeGreaterThanOrEqual(-29.9 + DIPATI_UKUR_SHIFT_X);
    expect(bounds.max.x).toBeLessThanOrEqual(-20.2);
    expect(bounds.min.z).toBeGreaterThanOrEqual(10.2);
    expect(bounds.max.z).toBeLessThanOrEqual(19.4);

    expect(() => hits.dispose()).not.toThrow();
  });

  it('builds 1:1 colonial HITS UNIKOM RADIO 103.9 FM main station connecting South into Kampus Dago', () => {
    const swY = COURTYARD_UPPER_Y + 0.08;
    const station = buildHitsUnikomRadioMainStation({ groundY: swY });
    station.group.updateMatrixWorld(true);

    const requiredNames = [
      'HitsUnikomRadioMainStation',
      'HitsRadioMainCourtyard',
      'HitsRadioMainColonialVeranda',
      'HitsRadioMainRoofAndSign',
      'HitsRadioMainStreetProps',
    ];
    for (const partName of requiredNames) {
      expect(station.group.getObjectByName(partName)).toBeDefined();
    }

    const bounds = new THREE.Box3().setFromObject(station.group);
    const totalHeight = bounds.max.y - swY;
    expect(totalHeight).toBeGreaterThanOrEqual(4.8);
    expect(totalHeight).toBeLessThanOrEqual(6.2);
    expect(bounds.min.x).toBeGreaterThanOrEqual(-29.9 + DIPATI_UKUR_SHIFT_X);
    expect(bounds.max.x).toBeCloseTo(HITS.guardCorner, 4);
    expect(bounds.min.z).toBeGreaterThanOrEqual(19.0);
    expect(bounds.max.z).toBeCloseTo(HITS.end, 4);

    // Both banks stand flush on the tiles and pavers with the same sight line.
    const benchBox = (name: string) => new THREE.Box3().setFromObject(station.group.getObjectByName(name)!);
    const arcade = benchBox('HitsArcadeBench'), parking = benchBox('HitsParkingBench');
    expect(arcade.min.y).toBeCloseTo(swY + .032, 2);
    expect(parking.min.y).toBeCloseTo(swY + .024, 2);
    expect(Math.abs(arcade.max.y - parking.max.y)).toBeLessThan(.01);
    expect(parking.min.z - arcade.max.z).toBeGreaterThan(1.5);

    // Stage 3 human-scale validation against 1.70m porch reference model
    const humanRef = station.group.getObjectByName('HitsRadioHumanScaleRef');
    expect(humanRef).toBeDefined();
    const humanBox = new THREE.Box3().setFromObject(humanRef!);
    const humanH = humanBox.max.y - humanBox.min.y;
    expect(humanH).toBeGreaterThanOrEqual(1.68);
    expect(humanH).toBeLessThanOrEqual(1.72);
    const verandaBounds = new THREE.Box3().setFromObject(
      station.group.getObjectByName('HitsRadioMainColonialVeranda')!
    );
    expect(verandaBounds.max.y - swY).toBeGreaterThanOrEqual(3.2);

    expect(() => station.dispose()).not.toThrow();
  });

  it('builds 1:1 Jl. Dipati Ukur No. 89-93 opposite Smart Building block with Jackal Holidays, Circle K, 4-Story Forklik Glass Building, and Gerobaks', () => {
    const swY = COURTYARD_UPPER_Y + 0.12;
    const block = buildDipatiUkurOppositeSmartBlock({ groundY: swY });
    block.group.updateMatrixWorld(true);

    expect(block.group.name).toBe('DipatiUkurOppositeWhiteHall');
    const requiredNames = [
      'DipatiUkurOppositeWhiteHall',
      'DipatiUkurBlueCommercialBuilding',
      'DipatiUkurCircleK',
      'DipatiUkurForklikGlassBuilding',
      'DipatiUkurSmartOppositeGerobaks',
    ];
    for (const partName of requiredNames) {
      expect(block.group.getObjectByName(partName)).toBeDefined();
    }

    // Jackal turns along Raden Patah. Measure its shell separately from the
    // DU shop row so the tree crowns over the sidewalk don't count as walls.
    const jackal = block.group.getObjectByName('JackalHolidaysComplex')!;
    const shell = new THREE.Box3().setFromObject(jackal.getObjectByName('JH-Shell')!);
    expect(shell.min.x).toBeCloseTo(-20.35);
    expect(shell.max.x).toBeCloseTo(9.25);
    expect(shell.min.z).toBeCloseTo(-108.3);
    expect(shell.max.z).toBeCloseTo(-91.6);
    const bounds = new THREE.Box3();
    for (const child of block.group.children) {
      if (child !== jackal) bounds.expandByObject(child);
    }
    const totalHeight = bounds.max.y - swY;
    expect(totalHeight).toBeGreaterThanOrEqual(18.5);
    expect(totalHeight).toBeLessThanOrEqual(20.2);
    expect(bounds.min.x).toBeGreaterThanOrEqual(-29.85);
    expect(bounds.max.x).toBeLessThanOrEqual(-7.0);
    // Expanded 25.6m spacious Forklik (-89.4..-63.8) + -9.2m North-shifted Circle K (-96.2..-89.4) & Jackal Holidays (-113.0..-89.7)
    expect(bounds.min.z).toBeGreaterThanOrEqual(-113.6);
    expect(bounds.max.z).toBeLessThanOrEqual(-63.4);

    expect(() => block.dispose()).not.toThrow();
  });

  it('builds 1:1 detailed North Jl. Dipati Ukur row up to Warmindo Betuah & Akhbar Printing with zero solid plain boxes and exact Betuah lot clearance', () => {
    const swY = COURTYARD_UPPER_Y + 0.08;
    const row = buildDipatiUkurNorthToBetuahRow({ groundY: swY });
    row.group.updateMatrixWorld(true);

    expect(row.cullZones).toHaveLength(4);
    expect(row.carSlots).toHaveLength(1); // Aragon Transport white Toyota HiAce van
    expect(row.bikeSlots.length).toBeGreaterThanOrEqual(12);

    const strip1 = row.group.getObjectByName('DipatiUkurNorthRukoStrip1')!;
    const kabobs = row.group.getObjectByName('DipatiUkurNorthKabobsRedDoorz')!;
    const rezKios = row.group.getObjectByName('DipatiUkurNorthRezHeritageKios')!;
    const akhbar = row.group.getObjectByName('DipatiUkurNorthAkhbarPrinting')!;
    expect(strip1).toBeDefined();
    expect(kabobs).toBeDefined();
    expect(rezKios).toBeDefined();
    expect(akhbar).toBeDefined();

    // Each building block must be deeply articulated (many meshes, never a plain solid box)
    for (const seg of [strip1, kabobs, rezKios, akhbar]) {
      let meshCount = 0;
      seg.traverse((o) => {
        if (o instanceof THREE.Mesh) meshCount += 1;
      });
      expect(meshCount).toBeGreaterThanOrEqual(15);
    }

    const box1 = new THREE.Box3().setFromObject(strip1);
    const box2 = new THREE.Box3().setFromObject(kabobs);
    const box3 = new THREE.Box3().setFromObject(rezKios);
    const box4 = new THREE.Box3().setFromObject(akhbar);

    // Flush North of Warkop Suka Rasa (-147.2) with zero overlap
    expect(box1.max.z).toBeLessThanOrEqual(-147.0);
    // 1:1 Photo-detailed Kebab Monster sub-parts inside Segment 1A
    const kebabMonster = strip1.getObjectByName('KebabMonsterBuilding')!;
    expect(kebabMonster).toBeDefined();
    expect(kebabMonster.getObjectByName('KebabMonsterArchway')).toBeDefined();
    expect(kebabMonster.getObjectByName('KebabMonsterGiantWrap')).toBeDefined();
    expect(kebabMonster.getObjectByName('KebabMonsterRightHandHelmet')).toBeDefined();
    expect(kebabMonster.getObjectByName('KebabMonsterRoofSign')).toBeDefined();
    expect(kebabMonster.getObjectByName('KebabMonsterInterior')).toBeDefined();
    let kmMeshCount = 0;
    kebabMonster.traverse((o) => {
      if (o instanceof THREE.Mesh) kmMeshCount += 1;
    });
    expect(kmMeshCount).toBeGreaterThanOrEqual(60);
    // 1:1 photo-detailed walk-in Mixue + Pahlawan Gadget immediately North of Kebab Monster
    const mixuePahlawan = row.cullZones[0].group.getObjectByName('MixuePahlawanGadgetBuilding')!;
    expect(mixuePahlawan).toBeDefined();
    expect(mixuePahlawan.getObjectByName('PahlawanGadgetTopSign')).toBeDefined();
    expect(mixuePahlawan.getObjectByName('PahlawanGadgetKontrakBanner')).toBeDefined();
    expect(mixuePahlawan.getObjectByName('MixueMainFascia')).toBeDefined();
    expect(mixuePahlawan.getObjectByName('MixueCanopyAndBooyah')).toBeDefined();
    expect(mixuePahlawan.getObjectByName('MixueStoreInterior')).toBeDefined();
    let mixueMeshCount = 0;
    mixuePahlawan.traverse((o) => {
      if (o instanceof THREE.Mesh) mixueMeshCount += 1;
    });
    expect(mixueMeshCount).toBeGreaterThanOrEqual(70);
    // Compact photo-accurate single-ruko width (~6.0m, z = -154.6 .. -160.6)
    const mixueBox = new THREE.Box3().setFromObject(mixuePahlawan);
    const mixueWidth = mixueBox.max.z - mixueBox.min.z;
    expect(mixueWidth).toBeGreaterThanOrEqual(5.4);
    expect(mixueWidth).toBeLessThanOrEqual(6.4);
    expect(mixueBox.min.z).toBeGreaterThanOrEqual(-160.8);
    expect(mixueBox.max.z).toBeLessThanOrEqual(-154.5);
    // 1:1 photo-detailed walk-in Hannara (L2) + Galeri Pesta / webstation (Mid) + Soto Padang Uda Ujang (L1)
    const hannaraUdaUjang = row.cullZones[0].group.getObjectByName('HannaraUdaUjangBuilding')!;
    expect(hannaraUdaUjang).toBeDefined();
    expect(hannaraUdaUjang.getObjectByName('HannaraTopSign')).toBeDefined();
    expect(hannaraUdaUjang.getObjectByName('HannaraKontrakBalcony')).toBeDefined();
    expect(hannaraUdaUjang.getObjectByName('GaleriPestaWebstationSign')).toBeDefined();
    expect(hannaraUdaUjang.getObjectByName('UdaUjangFasciaAndFoodBanner')).toBeDefined();
    expect(hannaraUdaUjang.getObjectByName('UdaUjangApronAndOutdoorDining')).toBeDefined();
    expect(hannaraUdaUjang.getObjectByName('UdaUjangWalkInInterior')).toBeDefined();
    let huMeshCount = 0;
    hannaraUdaUjang.traverse((o) => {
      if (o instanceof THREE.Mesh) huMeshCount += 1;
    });
    expect(huMeshCount).toBeGreaterThanOrEqual(80);
    const huBox = new THREE.Box3().setFromObject(hannaraUdaUjang);
    const huWidth = huBox.max.z - huBox.min.z;
    expect(huWidth).toBeGreaterThanOrEqual(5.4);
    expect(huWidth).toBeLessThanOrEqual(6.4);
    expect(huBox.min.z).toBeGreaterThanOrEqual(-166.8);
    expect(huBox.max.z).toBeLessThanOrEqual(-160.5);
    // 1:1 photo-detailed Aragon Transport (L1) + Nusa Kamera (L2) + Stacked Sign Tower & Blue-Umbrella Snack Cart
    const aragonNusa = row.cullZones[0].group.getObjectByName('AragonNusaKameraBuilding')!;
    expect(aragonNusa).toBeDefined();
    expect(aragonNusa.getObjectByName('NusaKameraTopSign')).toBeDefined();
    expect(aragonNusa.getObjectByName('NusaKameraBalconyAndPromo')).toBeDefined();
    expect(aragonNusa.getObjectByName('AragonMainFasciaAndRouteValance')).toBeDefined();
    expect(aragonNusa.getObjectByName('AragonShuttleGarageAndForecourt')).toBeDefined();
    expect(aragonNusa.getObjectByName('AragonStackedSignTowerAndSnackCart')).toBeDefined();
    expect(aragonNusa.getObjectByName('NusaKameraGangKecil')).toBeDefined();
    let anMeshCount = 0;
    aragonNusa.traverse((o) => {
      if (o instanceof THREE.Mesh) anMeshCount += 1;
    });
    expect(anMeshCount).toBeGreaterThanOrEqual(75);
    const anBox = new THREE.Box3().setFromObject(aragonNusa);
    const anWidth = anBox.max.z - anBox.min.z;
    expect(anWidth).toBeGreaterThanOrEqual(7.4);
    expect(anWidth).toBeLessThanOrEqual(8.8);
    expect(anBox.min.z).toBeGreaterThanOrEqual(-175.0);
    expect(anBox.max.z).toBeLessThanOrEqual(-166.4);
    // Tall 4-story RedDoorz / Kabobs / Blue ACP NSP tower (~14.5m tall) immediately North of Gang Kecil (-174.6 .. -194.6)
    expect(box2.max.y - swY).toBeGreaterThanOrEqual(13.5);
    const kabobsRedDoorz = kabobs.getObjectByName('KabobsRedDoorzNspBuilding')!;
    expect(kabobsRedDoorz).toBeDefined();
    expect(kabobsRedDoorz.getObjectByName('KabobsTransformerAndBanner')).toBeDefined();
    expect(kabobsRedDoorz.getObjectByName('KabobsGroundFloorShopAndLobby')).toBeDefined();
    expect(kabobsRedDoorz.getObjectByName('KabobsGiantBillboardAndPolyCanopy')).toBeDefined();
    expect(kabobsRedDoorz.getObjectByName('RedDoorzUpperFloorsAndParapet')).toBeDefined();
    expect(kabobsRedDoorz.getObjectByName('NspBlueAcpTowerAndRedDoorzPylon')).toBeDefined();
    let krMeshCount = 0;
    kabobsRedDoorz.traverse((o) => {
      if (o instanceof THREE.Mesh) krMeshCount += 1;
    });
    expect(krMeshCount).toBeGreaterThanOrEqual(90);
    expect(box2.min.z).toBeGreaterThanOrEqual(-195.0);
    expect(box2.max.z).toBeLessThanOrEqual(-174.4);
    // 1:1 photo-detailed walk-in REZ Haircut & Shaves immediately North of RedDoorz Pylon (-194.6 .. -200.4)
    const rezHaircut = rezKios.getObjectByName('RezHaircutBuilding')!;
    expect(rezHaircut).toBeDefined();
    expect(rezHaircut.getObjectByName('RezCorrugatedFasciaAndLightbox')).toBeDefined();
    expect(rezHaircut.getObjectByName('RezCorrugatedAwningAndBarberProps')).toBeDefined();
    expect(rezHaircut.getObjectByName('RezWalkInBarbershopInterior')).toBeDefined();
    let rezMeshCount = 0;
    rezHaircut.traverse((o) => {
      if (o instanceof THREE.Mesh) rezMeshCount += 1;
    });
    expect(rezMeshCount).toBeGreaterThanOrEqual(60);
    const rezBox = new THREE.Box3().setFromObject(rezHaircut);
    const rezWidth = rezBox.max.z - rezBox.min.z;
    expect(rezWidth).toBeGreaterThanOrEqual(5.2);
    expect(rezWidth).toBeLessThanOrEqual(6.4);
    expect(rezBox.min.z).toBeGreaterThanOrEqual(-200.6);
    expect(rezBox.max.z).toBeLessThanOrEqual(-194.4);
    // 1:1 photo-detailed walk-in LaundryDay PICK UP DELIVERY SERVICE immediately North of REZ (-200.4 .. -206.0)
    const laundryDay = rezKios.getObjectByName('LaundryDayBuilding')!;
    expect(laundryDay).toBeDefined();
    expect(laundryDay.getObjectByName('LaundryDayPillSignAndRoof')).toBeDefined();
    expect(laundryDay.getObjectByName('LaundryDayAwningAndPromoBanner')).toBeDefined();
    expect(laundryDay.getObjectByName('LaundryDayWalkInShopInterior')).toBeDefined();
    let ldMeshCount = 0;
    laundryDay.traverse((o) => {
      if (o instanceof THREE.Mesh) ldMeshCount += 1;
    });
    expect(ldMeshCount).toBeGreaterThanOrEqual(50);
    const ldBox = new THREE.Box3().setFromObject(laundryDay);
    const ldWidth = ldBox.max.z - ldBox.min.z;
    expect(ldWidth).toBeGreaterThanOrEqual(5.0);
    expect(ldWidth).toBeLessThanOrEqual(6.2);
    expect(ldBox.min.z).toBeGreaterThanOrEqual(-206.2);
    expect(ldBox.max.z).toBeLessThanOrEqual(-200.2);
    // 1:1 photo-detailed walk-in KUE PUKIS KOTA BARU immediately North of LaundryDay (-206.0 .. -211.6)
    const kuePukis = rezKios.getObjectByName('KuePukisKotaBaruBuilding')!;
    expect(kuePukis).toBeDefined();
    expect(kuePukis.getObjectByName('KuePukisSignboardsAndBalcony')).toBeDefined();
    expect(kuePukis.getObjectByName('KuePukisAwningAndFrontage')).toBeDefined();
    expect(kuePukis.getObjectByName('KuePukisShowcaseCart')).toBeDefined();
    expect(kuePukis.getObjectByName('KuePukisWalkInInterior')).toBeDefined();
    let pukisMeshCount = 0;
    kuePukis.traverse((o) => {
      if (o instanceof THREE.Mesh) pukisMeshCount += 1;
    });
    expect(pukisMeshCount).toBeGreaterThanOrEqual(70);
    const pukisBox = new THREE.Box3().setFromObject(kuePukis);
    const pukisWidth = pukisBox.max.z - pukisBox.min.z;
    expect(pukisWidth).toBeGreaterThanOrEqual(5.0);
    expect(pukisWidth).toBeLessThanOrEqual(6.2);
    expect(pukisBox.min.z).toBeGreaterThanOrEqual(-211.8);
    expect(pukisBox.max.z).toBeLessThanOrEqual(-205.8);

    // Geometry seam & anti-clipping audit:
    // 1. No Ruko Strip 1 structural shell mesh slices across Mixue / Uda Ujang / Aragon walk-in interiors (-56.1 .. -53.8)
    const rukoInteriorNames = new Set([
      'MixuePahlawanGadgetBuilding',
      'HannaraUdaUjangBuilding',
      'AragonNusaKameraBuilding',
      'KebabMonsterBuilding',
    ]);
    for (const child of strip1.children) {
      if (rukoInteriorNames.has(child.name)) continue;
      if (!(child instanceof THREE.Mesh)) continue;
      const b = new THREE.Box3().setFromObject(child);
      const overlapsWalkInY = b.min.y < swY + 2.8 && b.max.y > swY + 0.2;
      const overlapsWalkInZ = b.min.z < -155.0 && b.max.z > -172.0;
      const isThinPartyWall = b.max.z - b.min.z <= 0.35;
      if (overlapsWalkInY && overlapsWalkInZ && !isThinPartyWall) {
        expect(b.max.x).toBeLessThanOrEqual(-56.45);
      }
    }
    // 2. Zero cross-building Z overlap between Kabobs/RedDoorz Pylon, REZ Haircut, LaundryDay, and Kue Pukis
    expect(box2.min.z).toBeGreaterThanOrEqual(-194.62);
    expect(rezBox.max.z).toBeLessThanOrEqual(-194.64);
    expect(rezBox.min.z).toBeGreaterThanOrEqual(-200.4);
    expect(ldBox.max.z).toBeLessThanOrEqual(-200.38);
    expect(ldBox.min.z).toBeGreaterThanOrEqual(-206.12);
    expect(pukisBox.max.z).toBeLessThanOrEqual(-206.0);

    // 3. 1:1 photo-detailed Kios DU with custom-generated remake textures immediately South of Warmindo Betuah (-225.2 .. -234.4)
    const kiosDu = rezKios.getObjectByName('KiosDuBuilding')!;
    expect(kiosDu).toBeDefined();
    expect(kiosDu.getObjectByName('KiosDuSignboardAndRoof')).toBeDefined();
    expect(kiosDu.getObjectByName('KiosDuCabinAndWindowDisplay')).toBeDefined();
    expect(kiosDu.getObjectByName('KiosDuBenchAndAlleyProps')).toBeDefined();
    let kiosDuMeshCount = 0;
    kiosDu.traverse((o) => {
      if (o instanceof THREE.Mesh) kiosDuMeshCount += 1;
    });
    expect(kiosDuMeshCount).toBeGreaterThanOrEqual(40);
    const kiosDuBox = new THREE.Box3().setFromObject(kiosDu);
    expect(kiosDuBox.min.z).toBeGreaterThanOrEqual(-234.5);
    expect(kiosDuBox.max.z).toBeLessThanOrEqual(-225.1);

    // Warmindo Betuah lot (-244.8 .. -234.4, shifted +19.4m South after removing fictional Kopi & Print) stays 100% open between Kios DU (-234.4) and Akhbar Printing (-244.8)
    expect(box3.min.z).toBeGreaterThanOrEqual(-234.55);
    expect(box4.max.z).toBeLessThanOrEqual(-244.65);

    expect(() => row.dispose()).not.toThrow();
  });

  it('builds 1:1 2-story Indomaret Point Dipati Ukur 95 immediately North of Richeese Factory with walkable forecourt, pole sign, covered staircase, and 10 GLB bike slots', () => {
    const swY = COURTYARD_UPPER_Y + 0.08;
    const indo = buildIndomaretDipatiUkurBuilding({ groundY: swY });
    indo.group.updateMatrixWorld(true);

    expect(indo.group.name).toBe('IndomaretDipatiUkur');
    expect(indo.group.getObjectByName('IndomaretPavingForecourt')).toBeDefined();
    expect(indo.group.getObjectByName('IndomaretRoadsidePoleSign')).toBeDefined();
    expect(indo.group.getObjectByName('IndomaretGlazedStorefront')).toBeDefined();
    expect(indo.group.getObjectByName('IndomaretCoveredStaircase')).toBeDefined();
    expect(indo.group.getObjectByName('IndomaretNorthSeatingPavilion')).toBeDefined();
    expect(indo.group.getObjectByName('IndomaretYummyChoiceBoards')).toBeDefined();
    expect(indo.bikeSlots.length).toBeGreaterThanOrEqual(10);

    const bounds = new THREE.Box3().setFromObject(indo.group);
    expect(bounds.min.x).toBeGreaterThanOrEqual(-30.6);
    expect(bounds.min.z).toBeGreaterThanOrEqual(-161.5);
    expect(bounds.max.z).toBeLessThanOrEqual(-145.0);

    // Walkable paving forecourt returns raised sidewalk/forecourt groundY
    expect(getCourtyardGroundY(-25.0 + DIPATI_UKUR_SHIFT_X, -153.0)).toBeCloseTo(swY, 3);

    expect(() => indo.dispose()).not.toThrow();
  });

  it('builds 1:1 photo-detailed Warkop Suka Rasa with red lightbox, crest medallion, GrabFood disc, kitchen counter, and clean North boundary', () => {
    const swY = COURTYARD_UPPER_Y + 0.08;
    const neighbor = buildUnikomNorthNeighborBlock({ groundY: swY });
    // Mirror exact mount offset from UnikomSmartBuildingBuilder.ts
    neighbor.group.position.z = -1.4;
    neighbor.group.updateMatrixWorld(true);

    const warkop = neighbor.group.getObjectByName('WarkopSukaRasaBuilding')!;
    expect(warkop).toBeDefined();
    expect(warkop.getObjectByName('WarkopSukaRasaRedLightbox')).toBeDefined();
    expect(warkop.getObjectByName('WarkopSukaRasaCrestMedallion')).toBeDefined();
    expect(warkop.getObjectByName('WarkopSukaRasaCrestBlade')).toBeDefined();
    expect(warkop.getObjectByName('WarkopSukaRasaGrabFoodDisc')).toBeDefined();
    expect(warkop.getObjectByName('WarkopSukaRasaKitchenCounter')).toBeDefined();

    let meshCount = 0;
    warkop.traverse((o) => {
      if (o instanceof THREE.Mesh) meshCount += 1;
    });
    expect(meshCount).toBeGreaterThanOrEqual(80);

    const bounds = new THREE.Box3().setFromObject(warkop);
    // Flush South of DipatiUkurNorthRukoStrip1 (-147.2) with zero overlap
    expect(bounds.min.z).toBeGreaterThanOrEqual(-147.35);

    expect(() => neighbor.dispose()).not.toThrow();
  });

  it('builds 1:1 photo-detailed East-side colonial white villa & lush garden estate opposite Warmindo Betuah (z = -228 .. -268)', () => {
    const swY = COURTYARD_UPPER_Y + 0.08;
    const estate = buildBetuahOppositeEstate({ groundY: swY });
    estate.group.updateMatrixWorld(true);

    expect(estate.group.name).toBe('BetuahOppositeEstateBuilding');
    expect(estate.group.getObjectByName('BetuahOppositeColonialFenceAndGates')).toBeDefined();
    expect(estate.group.getObjectByName('BetuahOppositeWhiteColonialVilla')).toBeDefined();
    expect(estate.group.getObjectByName('BetuahOppositeDenseTropicalCanopy')).toBeDefined();
    expect(estate.group.getObjectByName('BetuahOppositeSidewalkFurnitureAndProps')).toBeDefined();

    let meshCount = 0;
    estate.group.traverse((o) => {
      if (o instanceof THREE.Mesh) meshCount += 1;
    });
    expect(meshCount).toBeGreaterThanOrEqual(90);

    const bounds = new THREE.Box3().setFromObject(estate.group);
    expect(bounds.min.z).toBeGreaterThanOrEqual(-268.2);
    expect(bounds.max.z).toBeLessThanOrEqual(-227.8);

    expect(() => estate.dispose()).not.toThrow();
  });

  it('builds 1:1 photo-detailed THE RARAY Sae & Four Cs Cafe directly across from LaundryDay (z = -216 .. -194)', () => {
    const swY = COURTYARD_UPPER_Y + 0.08;
    const building = buildRaraySaeFourCsBuilding({ groundY: swY });
    building.group.updateMatrixWorld(true);

    expect(building.group.name).toBe('RaraySaeFourCsBuilding');
    expect(building.group.getObjectByName('RaraySaeDrivewayAndStudio')).toBeDefined();
    expect(building.group.getObjectByName('FourCsCafeTerraceAndHouse')).toBeDefined();
    expect(building.group.getObjectByName('RaraySaeFourCsSidewalkAndGreenery')).toBeDefined();

    expect(building.bikeSlots.length).toBeGreaterThanOrEqual(5);
    for (const slot of building.bikeSlots) {
      expect(slot.bikeRoot.position.x).toBeGreaterThan(-29.8);
    }

    let meshCount = 0;
    building.group.traverse((o) => {
      if (o instanceof THREE.Mesh) meshCount += 1;
    });
    expect(meshCount).toBeGreaterThanOrEqual(90);

    const bounds = new THREE.Box3().setFromObject(building.group);
    expect(bounds.min.z).toBeGreaterThanOrEqual(-216.4);
    expect(bounds.max.z).toBeLessThanOrEqual(-193.6);
    expect(bounds.min.x).toBeGreaterThanOrEqual(-32.05);

    expect(() => building.dispose()).not.toThrow();
  });

  it('builds 1:1 photo-detailed TOMORO COFFEE & iron-gated side alley directly beside Indomaret DU 95', () => {
    const swY = COURTYARD_UPPER_Y + 0.08;
    const building = buildTomoroCoffeeBuilding({ groundY: swY });
    building.group.updateMatrixWorld(true);

    expect(building.group.name).toBe('TomoroCoffeeBuilding');
    expect(building.group.getObjectByName('TomoroSideAlleyGate')).toBeDefined();
    expect(building.group.getObjectByName('TomoroCoffeeCarportAndFacade')).toBeDefined();
    expect(building.group.getObjectByName('TomoroRoadsideSignAndSouthSeam')).toBeDefined();

    expect(building.bikeSlots.length).toBeGreaterThanOrEqual(3);
    for (const slot of building.bikeSlots) {
      expect(slot.bikeRoot.position.x).toBeGreaterThan(-29.8);
    }

    let meshCount = 0;
    building.group.traverse((o) => {
      if (o instanceof THREE.Mesh) meshCount += 1;
    });
    expect(meshCount).toBeGreaterThanOrEqual(75);

    const bounds = new THREE.Box3().setFromObject(building.group);
    const indomaret = buildIndomaretDipatiUkurBuilding({ groundY: swY });
    const indomaretBounds = new THREE.Box3().setFromObject(indomaret.group);
    expect(bounds.min.z).toBeGreaterThanOrEqual(-176.3);
    expect(Math.abs(bounds.max.z - indomaretBounds.min.z)).toBeLessThan(.3);
    indomaret.dispose();
    expect(bounds.min.x).toBeGreaterThanOrEqual(-32.05);

    expect(() => building.dispose()).not.toThrow();
  });

  it('builds 1:1 photo-detailed row from Akhbar Print through Dokter Gigi, Baso Aci Tulang Muda, Gadai Elektronik, OXVA, Martabak Pecenongan 78, and ITHB / Kampus Harapan Bangsa', () => {
    const swY = COURTYARD_UPPER_Y + 0.08;
    const row = buildAkhbarToIthbRow({ groundY: swY });
    row.group.updateMatrixWorld(true);

    expect(row.cullZones).toHaveLength(3);
    expect(row.carSlots).toHaveLength(7);
    expect(row.bikeSlots.length).toBeGreaterThanOrEqual(12);

    for (const name of [
      'DokterGigiHasiana',
      'BasoAciTulangMuda',
      'EsTelerSultan88',
      'GadaiElektronik',
      'TokoPlastikOxva',
      'KiosKiriIthb',
      'TokoSetiaAqua',
      'WartegDuBahari',
      'MartabakMertua',
      'WarungDisny',
      'MartabakPecenongan78',
      'IthbNeoclassicalMain',
      'IthbGreenGlassTower',
    ]) {
      expect(row.group.getObjectByName(name), `Expected building group ${name}`).toBeDefined();
    }

    const bounds = new THREE.Box3().setFromObject(row.group);
    // Starts cleanly south of Akhbar Print (-252.8) with zero overlap, ends cleanly north of Jl. Multatuli (-375.7)
    expect(bounds.max.z).toBeLessThanOrEqual(-252.7);
    expect(bounds.min.z).toBeGreaterThanOrEqual(-372.5);

    expect(() => row.dispose()).not.toThrow();
  });

  it('builds 1:1 photo-detailed continuation from ITHB South End through Indomaret 80A, Vilour 76A, Apotek Nusa Indah, Gokil Zone, and Makaroni Ngehe', () => {
    const swY = COURTYARD_UPPER_Y + 0.08;
    const row = buildIthbToMakaroniNgeheRow({ groundY: swY });
    row.group.updateMatrixWorld(true);

    expect(row.cullZones).toHaveLength(2);
    expect(row.carSlots).toHaveLength(4);
    expect(row.bikeSlots.length).toBeGreaterThanOrEqual(12);

    for (const name of [
      'IthbSouthEndWing',
      'WarmindoGedeMiMilik',
      'IndomaretDipatiUkur80A',
      'Indomaret80Blender',
      'VilourRedBrickBuilding',
      'VilourSalon76A',
      'ApotekGokilMakaroniNgehe',
    ]) {
      expect(row.group.getObjectByName(name), `Expected building group ${name}`).toBeDefined();
    }

    const gokil = row.group.getObjectByName('GokilApotek76') as THREE.Mesh;
    gokil.geometry.computeBoundingBox();
    const block = gokil.geometry.boundingBox!;
    expect(block.min.z).toBeGreaterThan(-56.5);
    expect(block.max.z).toBeLessThan(-43.6);
    expect(block.max.x).toBeLessThan(-2.6);
    expect(block.max.y).toBeGreaterThan(10);
    const vilour = row.group.getObjectByName('VilourSalon76A') as THREE.Mesh;
    vilour.geometry.computeBoundingBox();
    const site = vilour.geometry.boundingBox!;
    expect(site.max.x).toBeLessThan(-3.5);
    expect(site.min.z).toBeGreaterThan(-41.8);
    expect(site.max.z).toBeLessThan(-22.3);
    // Measure vertices directly. Rotated local boxes overestimate the Multatuli corner.
    const bounds = new THREE.Box3().setFromObject(row.group, true);
    expect(bounds.max.z).toBeLessThanOrEqual(-368.0);
    expect(bounds.min.z).toBeGreaterThanOrEqual(-435.0);

    expect(() => row.dispose()).not.toThrow();
  });

  it('builds 1:1 photo-detailed Hotel NEO Dipatiukur (by ASTON) with retail arcade, basement ramp, monolith pylon, 5-story lattice facade, and GLB vehicles', () => {
    const swY = COURTYARD_UPPER_Y + 0.08;
    const hotel = buildNeoHotelDipatiUkur({ groundY: swY });
    hotel.group.updateMatrixWorld(true);

    expect(hotel.cullZones).toHaveLength(1);
    expect(hotel.carSlots).toHaveLength(5);
    expect(hotel.bikeSlots.length).toBeGreaterThanOrEqual(7);

    for (const name of [
      'NeoHotelRetailArcade',
      'NeoHotelMainEntranceAndPylon',
      'NeoHotelUpperFacade',
    ]) {
      expect(hotel.group.getObjectByName(name), `Expected hotel group ${name}`).toBeDefined();
    }

    const bounds = new THREE.Box3().setFromObject(hotel.group);
    expect(bounds.max.z).toBeLessThanOrEqual(-422.0);
    expect(bounds.min.z).toBeGreaterThanOrEqual(-482.0);

    expect(() => hotel.dispose()).not.toThrow();
  });

  it('builds 1:1 photo-detailed Zero Scale, Pasteur Trans Glass Arcade, Sekeloa street-food carts, and Jl. Sekeloa corner junction', () => {
    const swY = COURTYARD_UPPER_Y + 0.08;
    const row = buildNeoToSekeloaRow({ groundY: swY });
    row.group.updateMatrixWorld(true);

    expect(row.cullZones).toHaveLength(1);
    expect(row.carSlots).toHaveLength(3);
    expect(row.bikeSlots.length).toBeGreaterThanOrEqual(6);

    for (const name of [
      'WaroengSteakAndShake',
      'ZeroScaleRuko',
      'PasteurTransGlassArcade',
      'SekeloaCornerKiosksAndJunction',
    ]) {
      expect(row.group.getObjectByName(name), `Expected group ${name}`).toBeDefined();
    }

    const bounds = new THREE.Box3().setFromObject(row.group);
    const zero = row.group.getObjectByName('ZeroScaleRuko')!;
    expect(row.steak.parent).toBe(zero.parent);
    expect(row.steak.position.z).toBeCloseTo(-112);
    expect(row.steak.position.x).toBeGreaterThan(17);
    expect(row.steak.rotation.y).toBeCloseTo(-Math.PI / 2);
    expect(bounds.max.z).toBeLessThanOrEqual(-470.0);
    expect(bounds.min.z).toBeGreaterThanOrEqual(-545.0);

    expect(() => row.dispose()).not.toThrow();
  });

  it('builds 1:1 photo-detailed Jl. Sekeloa to Graha 68 (Orins), Vapeboss 24J & Optik Rizki Eye+ row', () => {
    const swY = COURTYARD_UPPER_Y + 0.08;
    const row = buildSekeloaToRizkiEyeRow({ groundY: swY });
    row.group.updateMatrixWorld(true);

    expect(row.cullZones).toHaveLength(1);
    expect(row.carSlots).toHaveLength(0);
    expect(row.bikeSlots.length).toBeGreaterThanOrEqual(10);

    for (const name of [
      'ServiceHpDokterGadgetRow',
      'DBestoAndJawaraRow',
      'PrintCopyAndYakinikuNokiRow',
      'Graha68OrinsComplex',
      'VapebossOptikRizkiEyeBlock',
    ]) {
      expect(row.group.getObjectByName(name), `Expected group ${name}`).toBeDefined();
    }

    const bounds = new THREE.Box3().setFromObject(row.group);
    expect(bounds.max.z).toBeLessThanOrEqual(-528.0);
    expect(bounds.min.z).toBeGreaterThanOrEqual(-600.0);

    expect(() => row.dispose()).not.toThrow();
  });
});
