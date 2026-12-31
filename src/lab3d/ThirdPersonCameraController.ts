import * as THREE from 'three';
import type { CameraMode } from '../store/useLabStore';
import {
  BETUAH_BOUNDS,
  BETUAH_CLUB_BOUNDS,
  BETUAH_CLUB_MID_LANDING_BOUNDS,
  BETUAH_CLUB_STAIR_LOWER_BOUNDS,
  BETUAH_CLUB_STAIR_UPPER_BOUNDS,
  BETUAH_CLUB_VESTIBULE_BOUNDS,
  BETUAH_L1_HEIGHT,
  BETUAH_L2_BOUNDS,
  BETUAH_L2_DISHWASH_BOUNDS,
  BETUAH_L2_FLOOR_Y,
  BETUAH_L2_HEIGHT,
  BETUAH_L2_WC_BOUNDS,
  BETUAH_STAIR_BOUNDS,
  BETUAH_WORLD_ANCHOR,
  worldToBetuah,
  type WorldLocation,
} from './betuahLayout';
import {
  COURTYARD_UPPER_Y,
  COURTYARD_L2_FLOOR_Y,
  LAB_COURTYARD_L2_COLLIDERS,
  isOnCourtyardL2Footprint,
  COURTYARD_WC_DOOR_COLLIDERS,
  DIPATI_UKUR_SHIFT_X,
  KOST_NSP_L2_COLLIDERS,
  KOST_NSP_L3_COLLIDERS,
  KOST_NSP_STAIR_COLLIDERS,
  LAB_BASEMENT_COLLIDERS,
  LAB_COLLIDERS,
  LAB_COLLIDERS_DOOR_OPEN,
  LAB_FLOOR_Y,
  PLAYER_EYE_HEIGHT,
  ROOM_HEIGHT,
  UNIKOM_BASEMENT_CEIL_OFFSET,
  getCourtyardGroundY,
  type AabbCollider2D,
} from './labLayout';
import { queryBandungCollidersNear } from './BandungRoadNetwork';
import { KOST_NSP_PLAN, isInKostNspFootprintSx } from './kostNspLayout';

export interface CameraCollisionContext {
  location: WorldLocation;
  playerInLabRoom: boolean;
  glassDoorOpen: boolean;
  courtyardWcDoorsOpen: readonly boolean[];
  betuahFloor: 1 | 2;
  betuahInClub: boolean;
  betuahWcDoorOpen: boolean;
  betuahClubDoorOpen: boolean;
}

export interface CameraUpdateInput {
  anchorPos: THREE.Vector3;
  yaw: number;
  pitch: number;
  roll: number;
  cameraMode: CameraMode;
  tppDistance: number;
  tppHeight: number;
  tppSmoothness: number;
  dtSec: number;
  collision: CameraCollisionContext;
}

export interface CameraUpdateResult {
  position: THREE.Vector3;
  yaw: number;
  pitch: number;
  roll: number;
  modeBlend: number;
  effectiveDistance: number;
  shouldShowLocalAvatar: boolean;
  shouldHideFirstPersonViewmodel: boolean;
}

const CAMERA_COLLISION_PADDING = 0.22;
const CAMERA_GROUND_CLEARANCE = 0.24;
const CAMERA_CEILING_CLEARANCE = 0.22;
// Over-the-right-shoulder framing: the avatar sits slightly left of screen center so the reticle stays unobstructed.
const SHOULDER_RIGHT_OFFSET = 0.36;
const MIN_AVATAR_VISIBLE_DIST = 0.52;
// Enclosed rooms (Lab classroom, Betuah L2, club) use a tighter boom so the camera is not constantly
// shoved into the avatar's back by the walls.
const INTERIOR_DISTANCE_SCALE = 0.8;
// Kost Premium NSP Lantai 2 & Lantai 3 ceiling clamps above Harald Barbershop
const KOST_NSP_SW_Y = COURTYARD_UPPER_Y + 0.08;
const KOST_NSP_L2_CAMERA_MAX_Y =
  KOST_NSP_SW_Y + KOST_NSP_PLAN.floor2Offset + KOST_NSP_PLAN.ceilingH - CAMERA_CEILING_CLEARANCE;
const KOST_NSP_L3_CAMERA_MAX_Y =
  KOST_NSP_SW_Y + KOST_NSP_PLAN.floor3Offset + KOST_NSP_PLAN.ceilingH - CAMERA_CEILING_CLEARANCE;

/**
 * Colliders that represent low furniture (desks, chairs, low bikes, benches, wheel-stops)
 * that an elevated third-person camera can safely see over without snapping inward.
 */
function isLowFurnitureCollider(id: string): boolean {
  return (
    id.startsWith('desk-') ||
    id.startsWith('chair-') ||
    id === 'lecturer-desk' ||
    id.startsWith('tree-bench') ||
    id === 'courtyard-concrete-bollard' ||
    id === 'pos-satpam-bollards' ||
    id.includes('bike') ||
    id.includes('scooter') ||
    id.startsWith('car-') ||
    id.startsWith('unikommart-parked-') ||
    id === 'hits-radio-alcove-brio' ||
    id.startsWith('hits-radio-annex-car-') ||
    id.startsWith('unikommart-porch-') ||
    id === 'unikommart-terrace-cafe-furniture' ||
    id.startsWith('unikommart-sidewalk-planter-') ||
    id.startsWith('kampus-dago-hero-planter-') ||
    id.startsWith('kampus-dago-barrier-') ||
    id === 'hits-radio-sidewalk-rope-barrier' ||
    id === 'kost-nsp-room03-bed' ||
    id === 'kost-nsp-room03-desk' ||
    id.startsWith('unikom-smart-sidewalk-urn-')
  );
}

// Physical ceiling underside & interior wall AABBs for Warmindo Betuah Underground Club + Stairwell
const BETUAH_CLUB_CEIL_UNDERSIDE_Y = 3.08;
const BETUAH_CLUB_INTERIOR_WALLS: readonly AabbCollider2D[] = [
  // East walls flanking the Club Lower Stair portal (z in [-16.85, -15.65])
  {
    id: 'club-east-wall-south',
    minX: BETUAH_CLUB_BOUNDS.maxX,
    maxX: BETUAH_CLUB_VESTIBULE_BOUNDS.maxX + 0.1,
    minZ: BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ,
    maxZ: BETUAH_CLUB_BOUNDS.maxZ + 0.1,
  },
  {
    id: 'club-east-wall-north',
    minX: BETUAH_CLUB_BOUNDS.maxX,
    maxX: BETUAH_CLUB_VESTIBULE_BOUNDS.maxX + 0.1,
    minZ: BETUAH_CLUB_BOUNDS.minZ - 0.1,
    maxZ: BETUAH_CLUB_STAIR_LOWER_BOUNDS.minZ,
  },
  // L2/Club separator pillar West of Upper Stair (x in [45.05, 45.32], z in [-15.65, -13.22])
  {
    id: 'club-stair-west-pillar',
    minX: BETUAH_CLUB_BOUNDS.maxX,
    maxX: BETUAH_CLUB_STAIR_UPPER_BOUNDS.minX,
    minZ: BETUAH_CLUB_STAIR_UPPER_BOUNDS.bottomZ,
    maxZ: BETUAH_CLUB_STAIR_UPPER_BOUNDS.topZ,
  },
];

// Pre-filtered camera-blocking colliders computed once at module load (avoids per-frame string checks)
const KAMDAG_UPPER_CAMERA_COLLIDERS = LAB_COURTYARD_L2_COLLIDERS.filter(
  c => !c.id.startsWith('l2-room-') && !c.id.startsWith('l2-wc-')
);
const LAB_CAMERA_COLLIDERS: readonly AabbCollider2D[] = LAB_COLLIDERS.filter(
  (c) => !isLowFurnitureCollider(c.id)
);
const LAB_CAMERA_COLLIDERS_DOOR_OPEN: readonly AabbCollider2D[] = LAB_COLLIDERS_DOOR_OPEN.filter(
  (c) => !isLowFurnitureCollider(c.id)
);
const LAB_BASEMENT_CAMERA_COLLIDERS: readonly AabbCollider2D[] = LAB_BASEMENT_COLLIDERS.filter(
  (c) =>
    !isLowFurnitureCollider(c.id) &&
    !c.id.startsWith('basement-car-') &&
    !c.id.includes('parapet') &&
    !c.id.includes('stair-center-rail')
);
const KOST_NSP_L2_CAMERA_COLLIDERS: readonly AabbCollider2D[] = KOST_NSP_L2_COLLIDERS.filter(
  (c) => !isLowFurnitureCollider(c.id)
);
const KOST_NSP_L3_CAMERA_COLLIDERS: readonly AabbCollider2D[] = KOST_NSP_L3_COLLIDERS.filter(
  (c) => !isLowFurnitureCollider(c.id)
);
const KOST_NSP_STAIR_CAMERA_COLLIDERS: readonly AabbCollider2D[] = KOST_NSP_STAIR_COLLIDERS.filter(
  (c) => !isLowFurnitureCollider(c.id)
);

/**
 * Exact 2D ray-segment vs padded AABB slab intersection.
 * Returns smallest entry fraction t in [0, 1], or 1 if no hit.
 * Returns 1 if the ray origin is already inside the box so camera never traps at t=0.
 */
export function intersectSegmentAabb2D(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  box: AabbCollider2D,
  pad: number
): number {
  const b = box.obb;
  if (b) {
    const rx = ox - b.x, rz = oz - b.z, worldDX = dx;
    ox = rx * b.axisX + rz * b.axisZ;
    oz = rz * b.axisX - rx * b.axisZ;
    dx = worldDX * b.axisX + dz * b.axisZ;
    dz = dz * b.axisX - worldDX * b.axisZ;
  }
  const minX = (b ? -b.halfWidth : box.minX) - pad;
  const maxX = (b ? b.halfWidth : box.maxX) + pad;
  const minZ = (b ? -b.halfLength : box.minZ) - pad;
  const maxZ = (b ? b.halfLength : box.maxZ) + pad;

  // Skip if origin itself is inside the padded slab
  if (ox >= minX && ox <= maxX && oz >= minZ && oz <= maxZ) {
    return 1;
  }

  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-7) {
    if (ox < minX || ox > maxX) return 1;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ox) * inv;
    let t2 = (maxX - ox) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return 1;
  }

  if (Math.abs(dz) < 1e-7) {
    if (oz < minZ || oz > maxZ) return 1;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - oz) * inv;
    let t2 = (maxZ - oz) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return 1;
  }

  return tMin >= 0 && tMin <= 1 ? tMin : 1;
}

/**
 * Clamps a 3D ray segment from pivot -> desired against an axis-aligned interior box
 * (keeping the camera strictly inside rooms like Betuah L1/L2/Club).
 */
function clampSegmentInsideRoom(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number
): number {
  let t = 1;
  if (dx < -1e-6 && ox > minX) t = Math.min(t, (minX - ox) / dx);
  if (dx > 1e-6 && ox < maxX) t = Math.min(t, (maxX - ox) / dx);
  if (dy < -1e-6 && oy > minY) t = Math.min(t, (minY - oy) / dy);
  if (dy > 1e-6 && oy < maxY) t = Math.min(t, (maxY - oy) / dy);
  if (dz < -1e-6 && oz > minZ) t = Math.min(t, (minZ - oz) / dz);
  if (dz > 1e-6 && oz < maxZ) t = Math.min(t, (maxZ - oz) / dz);
  return Math.max(0, Math.min(1, t));
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

/**
 * Production third-person camera rig integrated directly on top of the engine's single camera.
 * Supports smooth FPS <-> TPP blending, damped follow/orbit, shoulder offset, zoom distance,
 * height tuning, and fast wall/ceiling/floor collision pullback with zero per-frame allocations.
 */
export class ThirdPersonCameraController {
  private readonly smoothedAnchor = new THREE.Vector3();
  private readonly pivotPos = new THREE.Vector3();
  private readonly desiredPos = new THREE.Vector3();
  private readonly outPos = new THREE.Vector3();
  private readonly result: CameraUpdateResult = {
    position: this.outPos,
    yaw: 0,
    pitch: 0,
    roll: 0,
    modeBlend: 0,
    effectiveDistance: 0,
    shouldShowLocalAvatar: false,
    shouldHideFirstPersonViewmodel: false,
  };
  private smoothedYaw = 0;
  private smoothedPitch = 0;
  private modeBlend = 0; // 0 = FPS, 1 = TPP
  private currentDistance = 0;
  private interiorBlend = 0; // 0 = open world boom, 1 = tighter enclosed-room boom
  private initialized = false;
  // Stationary collision cache so idle TPP frames skip redundant AABB ray sweeps
  private lastColKey = '';
  private lastColFrac = 1;

  /**
   * Immediately snaps internal springs to a new spawn/teleport pose so there is no
   * multi-meter camera fly-in artifact across teleports or respawns.
   */
  public snap(
    anchorPos: THREE.Vector3,
    yaw: number,
    pitch: number,
    cameraMode: CameraMode,
    tppDistance: number
  ): void {
    this.smoothedAnchor.copy(anchorPos);
    this.smoothedYaw = yaw;
    this.smoothedPitch = pitch;
    this.modeBlend = cameraMode === 'TPP' ? 1 : 0;
    this.currentDistance = cameraMode === 'TPP' ? tppDistance : 0;
    this.lastColKey = '';
    this.initialized = true;
  }

  public getModeBlend(): number {
    return this.modeBlend;
  }

  public getEffectiveDistance(): number {
    return this.currentDistance * this.modeBlend;
  }

  public update(input: CameraUpdateInput): CameraUpdateResult {
    const dt = Math.min(0.05, Math.max(0.001, input.dtSec));
    const targetBlend = input.cameraMode === 'TPP' ? 1 : 0;

    if (!this.initialized) {
      this.snap(input.anchorPos, input.yaw, input.pitch, input.cameraMode, input.tppDistance);
    }

    // Smooth mode switch transition (~0.24s)
    const blendRate = 11.5;
    const blendAlpha = 1 - Math.exp(-blendRate * dt);
    this.modeBlend += (targetBlend - this.modeBlend) * blendAlpha;
    if (Math.abs(targetBlend - this.modeBlend) < 0.002) {
      this.modeBlend = targetBlend;
    }

    // Pure FPS fast-path: exact zero-latency lock to authoritative eye pose
    if (this.modeBlend <= 0.001) {
      this.smoothedAnchor.copy(input.anchorPos);
      this.smoothedYaw = input.yaw;
      this.smoothedPitch = input.pitch;
      this.currentDistance = 0;
      this.outPos.copy(input.anchorPos);
      this.result.position = this.outPos;
      this.result.yaw = input.yaw;
      this.result.pitch = input.pitch;
      this.result.roll = input.roll;
      this.result.modeBlend = 0;
      this.result.effectiveDistance = 0;
      this.result.shouldShowLocalAvatar = false;
      this.result.shouldHideFirstPersonViewmodel = false;
      return this.result;
    }

    // Damped follow & rotation scaled cleanly by tppSmoothness (0.2 = snappy, 2.0 = cinematic)
    const smooth = Math.max(0.2, Math.min(2.0, input.tppSmoothness));
    const followRate = 24 / (0.42 + 0.85 * smooth);
    const rotRate = 32 / (0.35 + 0.72 * smooth);
    const followAlpha = 1 - Math.exp(-followRate * dt);
    const rotAlpha = 1 - Math.exp(-rotRate * dt);

    this.smoothedAnchor.lerp(input.anchorPos, followAlpha);
    this.smoothedYaw = lerpAngle(this.smoothedYaw, input.yaw, rotAlpha);
    this.smoothedPitch = THREE.MathUtils.lerp(this.smoothedPitch, input.pitch, rotAlpha);

    // Blend between exact FPS eye anchor (modeBlend=0) and damped TPP anchor (modeBlend=1)
    const blend = this.modeBlend;
    const effYaw = lerpAngle(input.yaw, this.smoothedYaw, blend);
    const effPitch = THREE.MathUtils.lerp(input.pitch, this.smoothedPitch, blend);

    // Shoulder-height pivot behind/beside head so center reticle has unobstructed forward sightline
    const sinY = Math.sin(effYaw);
    const cosY = Math.cos(effYaw);
    const cosP = Math.cos(effPitch);
    const sinP = Math.sin(effPitch);

    // Camera right vector for YXZ Euler is (cosY, 0, -sinY)
    const shoulderOffset = SHOULDER_RIGHT_OFFSET * blend;
    this.pivotPos.set(
      THREE.MathUtils.lerp(input.anchorPos.x, this.smoothedAnchor.x, blend) +
        cosY * shoulderOffset * 0.45,
      THREE.MathUtils.lerp(input.anchorPos.y, this.smoothedAnchor.y, blend) -
        0.08 * blend +
        input.tppHeight * 0.4 * blend,
      THREE.MathUtils.lerp(input.anchorPos.z, this.smoothedAnchor.z, blend) -
        sinY * shoulderOffset * 0.45
    );

    // Camera backward unit vector for Three.js YXZ (forward is (-sinY*cosP, sinP, -cosY*cosP))
    const backX = sinY * cosP;
    const backY = -sinP;
    const backZ = cosY * cosP;

    const inEnclosedRoom =
      input.collision.location === 'LAB'
        ? input.collision.playerInLabRoom
        : input.collision.betuahInClub || input.collision.betuahFloor === 2;
    // Ease the boom length over ~0.4 s so walking through a doorway never pops the camera
    const interiorTarget = inEnclosedRoom ? 1 : 0;
    this.interiorBlend += (interiorTarget - this.interiorBlend) * (1 - Math.exp(-6 * dt));
    if (Math.abs(interiorTarget - this.interiorBlend) < 0.002) this.interiorBlend = interiorTarget;
    const targetDist =
      input.tppDistance * (1 - (1 - INTERIOR_DISTANCE_SCALE) * this.interiorBlend) * blend;
    const lateralRightX = cosY * shoulderOffset * 0.55;
    const lateralRightZ = -sinY * shoulderOffset * 0.55;

    this.desiredPos.set(
      this.pivotPos.x + backX * targetDist + lateralRightX,
      this.pivotPos.y + backY * targetDist + input.tppHeight * 0.6 * blend,
      this.pivotPos.z + backZ * targetDist + lateralRightZ
    );

    const col = input.collision;
    const wcBits =
      (col.courtyardWcDoorsOpen[0] ? 1 : 0) |
      (col.courtyardWcDoorsOpen[1] ? 2 : 0) |
      (col.courtyardWcDoorsOpen[2] ? 4 : 0) |
      (col.courtyardWcDoorsOpen[3] ? 8 : 0);
    const colKey = `${this.pivotPos.x.toFixed(3)}|${this.pivotPos.y.toFixed(3)}|${this.pivotPos.z.toFixed(3)}|${this.desiredPos.x.toFixed(3)}|${this.desiredPos.y.toFixed(3)}|${this.desiredPos.z.toFixed(3)}|${col.location}|${col.glassDoorOpen ? 1 : 0}|${col.playerInLabRoom ? 1 : 0}|${col.betuahFloor}|${col.betuahInClub ? 1 : 0}|${col.betuahWcDoorOpen ? 1 : 0}|${col.betuahClubDoorOpen ? 1 : 0}|${wcBits}`;
    let safeFrac: number;
    if (colKey === this.lastColKey) {
      safeFrac = this.lastColFrac;
    } else {
      safeFrac = this.computeCollisionFraction(
        this.pivotPos.x,
        this.pivotPos.y,
        this.pivotPos.z,
        this.desiredPos.x,
        this.desiredPos.y,
        this.desiredPos.z,
        col
      );
      this.lastColKey = colKey;
      this.lastColFrac = safeFrac;
    }
    const safeDist = targetDist * safeFrac;

    // AAA spring response: instant pull-in on wall hit, smooth ease-out when clear
    if (safeDist < this.currentDistance) {
      const pullAlpha = 1 - Math.exp(-30 * dt);
      this.currentDistance += (safeDist - this.currentDistance) * pullAlpha;
    } else {
      const recoverRate = 8.5 / (0.5 + 0.5 * smooth);
      const recoverAlpha = 1 - Math.exp(-recoverRate * dt);
      this.currentDistance += (safeDist - this.currentDistance) * recoverAlpha;
    }
    this.currentDistance = Math.max(0, Math.min(safeDist, this.currentDistance));

    const appliedFrac = targetDist > 1e-4 ? this.currentDistance / targetDist : 0;
    this.outPos.set(
      this.pivotPos.x + (this.desiredPos.x - this.pivotPos.x) * appliedFrac,
      this.pivotPos.y + (this.desiredPos.y - this.pivotPos.y) * appliedFrac,
      this.pivotPos.z + (this.desiredPos.z - this.pivotPos.z) * appliedFrac
    );

    // Enforce ground & ceiling safety floor on final camera position
    this.clampFinalVerticalBounds(this.outPos, input.collision);

    const actualDist = this.outPos.distanceTo(input.anchorPos);
    this.result.position = this.outPos;
    this.result.yaw = effYaw;
    this.result.pitch = effPitch;
    this.result.roll = input.roll;
    this.result.modeBlend = blend;
    this.result.effectiveDistance = actualDist;
    this.result.shouldShowLocalAvatar = blend > 0.08 && actualDist >= MIN_AVATAR_VISIBLE_DIST;
    this.result.shouldHideFirstPersonViewmodel = blend > 0.35;
    return this.result;
  }

  private computeCollisionFraction(
    ox: number,
    oy: number,
    oz: number,
    tx: number,
    ty: number,
    tz: number,
    ctx: CameraCollisionContext
  ): number {
    const dx = tx - ox;
    const dy = ty - oy;
    const dz = tz - oz;
    let bestT = 1;

    if (ctx.location === 'LAB') {
      const inUnikomBasement =
        oy < COURTYARD_UPPER_Y - 0.05 &&
        ox < -46.0 + DIPATI_UKUR_SHIFT_X &&
        oz >= -124.0 &&
        oz <= -46.0;
      const anchorFeetY = oy - PLAYER_EYE_HEIGHT;
      const inKostNspUpper =
        !inUnikomBasement &&
        anchorFeetY >= KOST_NSP_SW_Y + 1.2 &&
        isInKostNspFootprintSx(ox - DIPATI_UKUR_SHIFT_X, oz);
      const onKamdagL2 = anchorFeetY >= 3 && isOnCourtyardL2Footprint(ox, oz);
      const baseColliders = onKamdagL2 ? KAMDAG_UPPER_CAMERA_COLLIDERS : inUnikomBasement
        ? LAB_BASEMENT_CAMERA_COLLIDERS
        : inKostNspUpper
          ? anchorFeetY >= KOST_NSP_SW_Y + 7.6
            ? KOST_NSP_L3_CAMERA_COLLIDERS
            : anchorFeetY >= KOST_NSP_SW_Y + 4.2 && anchorFeetY < KOST_NSP_SW_Y + 6.2
              ? KOST_NSP_L2_CAMERA_COLLIDERS
              : KOST_NSP_STAIR_CAMERA_COLLIDERS
          : ctx.glassDoorOpen
            ? LAB_CAMERA_COLLIDERS_DOOR_OPEN
            : LAB_CAMERA_COLLIDERS;
      for (let i = 0; i < baseColliders.length; i += 1) {
        const hitT = intersectSegmentAabb2D(
          ox,
          oz,
          dx,
          dz,
          baseColliders[i],
          CAMERA_COLLISION_PADDING
        );
        if (hitT < bestT) bestT = hitT;
      }
      if (!inUnikomBasement && !inKostNspUpper && !onKamdagL2) {
        // Also respect closed UNIKOM Courtyard WC doors
        for (let i = 0; i < COURTYARD_WC_DOOR_COLLIDERS.length; i += 1) {
          if (ctx.courtyardWcDoorsOpen[i]) continue;
          const hitT = intersectSegmentAabb2D(
            ox,
            oz,
            dx,
            dz,
            COURTYARD_WC_DOOR_COLLIDERS[i],
            CAMERA_COLLISION_PADDING
          );
          if (hitT < bestT) bestT = hitT;
        }

        // Bandung Dago–Dipati Ukur city buildings & outer roadblocks (O(1) spatial hash lookup)
        const bandungCols = queryBandungCollidersNear(
          (ox + tx) * 0.5,
          (oz + tz) * 0.5,
          Math.hypot(dx, dz) * 0.5 + 14
        );
        for (let i = 0; i < bandungCols.length; i += 1) {
          const hitT = intersectSegmentAabb2D(
            ox,
            oz,
            dx,
            dz,
            bandungCols[i],
            CAMERA_COLLISION_PADDING
          );
          if (hitT < bestT) bestT = hitT;
        }
      }

      // Lab classroom, UNIKOM B1 basement, and Miracle underpass ceiling clamp (open-air Miracle courtyard stays uncapped!)
      if (ctx.playerInLabRoom && dy > 1e-6) {
        const maxCeilY = LAB_FLOOR_Y + ROOM_HEIGHT - CAMERA_CEILING_CLEARANCE;
        if (oy < maxCeilY && ty > maxCeilY) {
          bestT = Math.min(bestT, (maxCeilY - oy) / dy);
        }
      } else if (inUnikomBasement && dy > 1e-6) {
        const underSmartB1 = ox <= -58.2 + DIPATI_UKUR_SHIFT_X && oz <= -64.2;
        const underMiracleTunnel =
          ox >= -74.4 + DIPATI_UKUR_SHIFT_X &&
          ox <= -60.0 + DIPATI_UKUR_SHIFT_X &&
          oz >= -61.3 &&
          oz <= -56.0;
        if (underSmartB1 || underMiracleTunnel) {
          const ceilOffset = underMiracleTunnel ? 1.12 : UNIKOM_BASEMENT_CEIL_OFFSET;
          const maxBmCeilY = COURTYARD_UPPER_Y + 0.08 + ceilOffset - CAMERA_CEILING_CLEARANCE;
          if (oy < maxBmCeilY && ty > maxBmCeilY) {
            bestT = Math.min(bestT, (maxBmCeilY - oy) / dy);
          }
        }
      } else if (inKostNspUpper && dy > 1e-6) {
        const kostCeilY =
          anchorFeetY >= KOST_NSP_SW_Y + 7.6 ? KOST_NSP_L3_CAMERA_MAX_Y : KOST_NSP_L2_CAMERA_MAX_Y;
        if (oy < kostCeilY && ty > kostCeilY) {
          bestT = Math.min(bestT, (kostCeilY - oy) / dy);
        }
      }

      if (dy > 0 && isOnCourtyardL2Footprint(ox, oz)) {
        const ceiling = COURTYARD_L2_FLOOR_Y + (onKamdagL2 ? 3.15 : -.28) - CAMERA_CEILING_CLEARANCE;
        if (oy < ceiling && ty > ceiling) bestT = Math.min(bestT, (ceiling - oy) / dy);
      }
      // Sample the same level as the anchor, including on the bridge.
      const sampleRefGroundY = inUnikomBasement ? oy - 1.5 : inKostNspUpper || onKamdagL2 ? anchorFeetY : 0;
      for (let s = 1; s <= 4; s += 1) {
        const frac = (s / 4) * bestT;
        const sx = ox + dx * frac;
        const sy = oy + dy * frac;
        const sz = oz + dz * frac;
        const minGroundY = getCourtyardGroundY(sx, sz, sampleRefGroundY) + CAMERA_GROUND_CLEARANCE;
        if (sy < minGroundY && dy < -1e-6) {
          const groundT = Math.max(0, (minGroundY - oy) / dy);
          if (groundT < bestT) bestT = groundT;
        }
      }
    } else {
      // Warmindo Betuah L1 / Stairwell / L2 + East Annex / Underground Club envelopes in Betuah-local space
      const lo = worldToBetuah(ox, oy, oz);
      const lt = worldToBetuah(tx, ty, tz);
      const ldx = lt.x - lo.x;
      const ldy = lt.y - lo.y;
      const ldz = lt.z - lo.z;
      const pad = CAMERA_COLLISION_PADDING;

      if (ctx.betuahInClub) {
        const clubSouthInnerZ = BETUAH_CLUB_BOUNDS.maxZ - 0.03;
        const inLowerStairCorridor =
          lo.z >= BETUAH_CLUB_STAIR_LOWER_BOUNDS.minZ &&
          lo.z <= BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ &&
          lo.x >= BETUAH_CLUB_STAIR_LOWER_BOUNDS.bottomX - 0.2;
        const onClubStairs = inLowerStairCorridor && lo.x > BETUAH_CLUB_BOUNDS.maxX - 0.15;
        const canLookEastIntoStairs = inLowerStairCorridor && ldx > 1e-6;
        const clubCeilY = BETUAH_CLUB_CEIL_UNDERSIDE_Y - CAMERA_CEILING_CLEARANCE;
        bestT = Math.min(
          bestT,
          clampSegmentInsideRoom(
            lo.x,
            lo.y,
            lo.z,
            ldx,
            ldy,
            ldz,
            BETUAH_CLUB_BOUNDS.minX + pad,
            (canLookEastIntoStairs ? BETUAH_CLUB_VESTIBULE_BOUNDS.maxX : BETUAH_CLUB_BOUNDS.maxX) -
              pad,
            CAMERA_GROUND_CLEARANCE,
            (onClubStairs && lo.x >= BETUAH_CLUB_STAIR_UPPER_BOUNDS.minX
              ? BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT - CAMERA_CEILING_CLEARANCE
              : clubCeilY),
            (onClubStairs && canLookEastIntoStairs
              ? BETUAH_CLUB_STAIR_LOWER_BOUNDS.minZ
              : BETUAH_CLUB_BOUNDS.minZ) + pad,
            (onClubStairs && canLookEastIntoStairs
              ? BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ
              : clubSouthInnerZ) - pad
          )
        );
        if (inLowerStairCorridor) {
          for (const w of BETUAH_CLUB_INTERIOR_WALLS) {
            bestT = Math.min(bestT, intersectSegmentAabb2D(lo.x, lo.z, ldx, ldz, w, pad));
          }
        }
      } else if (ctx.betuahFloor === 2) {
        const inClubStairwell =
          lo.z < BETUAH_L2_DISHWASH_BOUNDS.minZ &&
          (lo.x > BETUAH_L2_BOUNDS.maxX - 0.05 ||
            (lo.y < BETUAH_L2_FLOOR_Y + 0.3 &&
              lo.z >= BETUAH_CLUB_STAIR_LOWER_BOUNDS.minZ - 0.08 &&
              lo.z <= BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ + 0.08 &&
              lo.x >= BETUAH_CLUB_STAIR_LOWER_BOUNDS.bottomX - 0.1));

        if (inClubStairwell) {
          const inVestibule = lo.z >= BETUAH_CLUB_VESTIBULE_BOUNDS.minZ - 0.05;
          const inMidOrLower = lo.z < BETUAH_CLUB_STAIR_UPPER_BOUNDS.bottomZ;
          const minX =
            inVestibule && ctx.betuahClubDoorOpen
              ? BETUAH_L2_BOUNDS.minX + pad
              : inMidOrLower && lo.z <= BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ
                ? (lo.x < BETUAH_CLUB_STAIR_UPPER_BOUNDS.minX || ldx < -1e-6
                    ? BETUAH_CLUB_BOUNDS.minX + pad
                    : BETUAH_CLUB_STAIR_UPPER_BOUNDS.minX + pad)
                : BETUAH_CLUB_STAIR_UPPER_BOUNDS.minX + pad;
          const maxX = BETUAH_CLUB_VESTIBULE_BOUNDS.maxX - pad;
          const minZ = BETUAH_CLUB_MID_LANDING_BOUNDS.minZ + pad;
          const maxZ =
            inMidOrLower && lo.x < BETUAH_CLUB_STAIR_UPPER_BOUNDS.minX
              ? BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ - pad
              : BETUAH_CLUB_VESTIBULE_BOUNDS.maxZ - pad;
          const maxY =
            (lo.x < BETUAH_CLUB_STAIR_UPPER_BOUNDS.minX
              ? BETUAH_CLUB_CEIL_UNDERSIDE_Y
              : BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT) - CAMERA_CEILING_CLEARANCE;

          bestT = Math.min(
            bestT,
            clampSegmentInsideRoom(
              lo.x,
              lo.y,
              lo.z,
              ldx,
              ldy,
              ldz,
              minX,
              maxX,
              CAMERA_GROUND_CLEARANCE,
              maxY,
              minZ,
              maxZ
            )
          );
          for (const w of BETUAH_CLUB_INTERIOR_WALLS) {
            bestT = Math.min(bestT, intersectSegmentAabb2D(lo.x, lo.z, ldx, ldz, w, pad));
          }
        } else {
          let maxX = BETUAH_L2_BOUNDS.maxX - pad;
          if (
            lo.z >= BETUAH_L2_WC_BOUNDS.minZ - 0.2 &&
            lo.z <= BETUAH_L2_WC_BOUNDS.maxZ + 0.2 &&
            (ctx.betuahWcDoorOpen || lo.x > BETUAH_L2_BOUNDS.maxX - 0.2)
          ) {
            maxX = BETUAH_L2_WC_BOUNDS.maxX - pad;
          } else if (
            lo.z >= BETUAH_L2_DISHWASH_BOUNDS.minZ - 0.2 &&
            lo.z <= BETUAH_L2_DISHWASH_BOUNDS.maxZ + 0.2
          ) {
            maxX = BETUAH_L2_DISHWASH_BOUNDS.maxX - pad;
          } else if (
            ctx.betuahClubDoorOpen &&
            lo.z >= BETUAH_CLUB_VESTIBULE_BOUNDS.minZ - 0.2 &&
            lo.z <= BETUAH_CLUB_VESTIBULE_BOUNDS.maxZ + 0.2
          ) {
            maxX = BETUAH_CLUB_VESTIBULE_BOUNDS.maxX - pad;
          }

          const nearStairOpening = lo.x >= 39.1 && lo.x <= 45.2 && lo.z >= -7.2;
          const maxZ = nearStairOpening ? BETUAH_STAIR_BOUNDS.maxZ + 0.8 : BETUAH_L2_BOUNDS.maxZ - pad;
          const minY =
            lo.x >= 39.1 && lo.z >= -6.4
              ? Math.min(lo.y - 0.4, BETUAH_L2_FLOOR_Y) + CAMERA_GROUND_CLEARANCE
              : BETUAH_L2_FLOOR_Y + CAMERA_GROUND_CLEARANCE;

          bestT = Math.min(
            bestT,
            clampSegmentInsideRoom(
              lo.x,
              lo.y,
              lo.z,
              ldx,
              ldy,
              ldz,
              BETUAH_L2_BOUNDS.minX + pad,
              maxX,
              minY,
              BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT - CAMERA_CEILING_CLEARANCE,
              BETUAH_L2_BOUNDS.minZ + pad,
              maxZ
            )
          );
        }
      } else {
        // Betuah L1 + rear stairwell + open front parking street
        const insideStorefront = lo.z <= BETUAH_BOUNDS.maxZ + 0.15;
        if (insideStorefront) {
          const onL1Stairs = (lo.x >= 39.1 && lo.z <= -3.2) || lo.y > 2.0;
          const ceilY =
            (onL1Stairs ? BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT : BETUAH_L1_HEIGHT) -
            CAMERA_CEILING_CLEARANCE;
          bestT = Math.min(
            bestT,
            clampSegmentInsideRoom(
              lo.x,
              lo.y,
              lo.z,
              ldx,
              ldy,
              ldz,
              BETUAH_BOUNDS.minX + pad,
              BETUAH_BOUNDS.maxX - pad,
              CAMERA_GROUND_CLEARANCE,
              ceilY,
              BETUAH_BOUNDS.minZ + pad,
              BETUAH_BOUNDS.maxZ + 10.0 // Front storefront opens smoothly onto sidewalk/street!
            )
          );
        } else {
          // Outdoor Betuah sidewalk & Dipati Ukur street floor clamp
          const minStreetY = (lt.z > 9.1 ? -0.14 : 0) + CAMERA_GROUND_CLEARANCE;
          if (ldy < -1e-6 && lo.y > minStreetY && lt.y < minStreetY) {
            bestT = Math.min(bestT, (minStreetY - lo.y) / ldy);
          }
        }
      }
    }

    return Math.max(0, Math.min(1, bestT));
  }

  private clampFinalVerticalBounds(pos: THREE.Vector3, ctx: CameraCollisionContext): void {
    if (ctx.location === 'LAB') {
      const inUnikomUnderground =
        pos.x <= -58.2 + DIPATI_UKUR_SHIFT_X &&
        pos.z >= -119.0 &&
        pos.z <= -46.5 &&
        pos.y < COURTYARD_UPPER_Y + 0.55;
      const minY =
        getCourtyardGroundY(pos.x, pos.z, inUnikomUnderground ? pos.y - 1.5 : 0) +
        CAMERA_GROUND_CLEARANCE;
      if (pos.y < minY) pos.y = minY;
      if (ctx.playerInLabRoom) {
        const maxY = LAB_FLOOR_Y + ROOM_HEIGHT - CAMERA_CEILING_CLEARANCE;
        if (pos.y > maxY) pos.y = maxY;
      } else if (inUnikomUnderground) {
        const underSmartB1 = pos.z <= -64.2;
        const underMiracleTunnel =
          pos.x >= -74.4 + DIPATI_UKUR_SHIFT_X &&
          pos.x <= -60.0 + DIPATI_UKUR_SHIFT_X &&
          pos.z >= -61.3 &&
          pos.z <= -56.0;
        if (underSmartB1 || underMiracleTunnel) {
          const ceilOffset = underMiracleTunnel ? 1.12 : UNIKOM_BASEMENT_CEIL_OFFSET;
          const maxBmY = COURTYARD_UPPER_Y + 0.08 + ceilOffset - CAMERA_CEILING_CLEARANCE;
          if (pos.y > maxBmY) pos.y = maxBmY;
        }
      } else if (isInKostNspFootprintSx(pos.x - DIPATI_UKUR_SHIFT_X, pos.z)) {
        if (pos.y > KOST_NSP_L2_CAMERA_MAX_Y && pos.y < KOST_NSP_L2_CAMERA_MAX_Y + 0.85) {
          pos.y = KOST_NSP_L2_CAMERA_MAX_Y;
        } else if (pos.y > KOST_NSP_L3_CAMERA_MAX_Y && pos.y < KOST_NSP_L3_CAMERA_MAX_Y + 0.85) {
          pos.y = KOST_NSP_L3_CAMERA_MAX_Y;
        }
      }
    } else {
      const lp = worldToBetuah(pos.x, pos.y, pos.z);
      let localY = lp.y;
      if (ctx.betuahInClub) {
        const onClubStairs =
          lp.x >= BETUAH_CLUB_STAIR_UPPER_BOUNDS.minX &&
          lp.z >= BETUAH_CLUB_MID_LANDING_BOUNDS.minZ &&
          lp.z <= BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ;
        const minLocalY = CAMERA_GROUND_CLEARANCE;
        const maxLocalY =
          (onClubStairs
            ? BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT
            : BETUAH_CLUB_CEIL_UNDERSIDE_Y) - CAMERA_CEILING_CLEARANCE;
        localY = Math.max(minLocalY, Math.min(maxLocalY, localY));
      } else if (ctx.betuahFloor === 2) {
        const inClubStairwell =
          lp.z < BETUAH_L2_DISHWASH_BOUNDS.minZ &&
          (lp.x > BETUAH_L2_BOUNDS.maxX - 0.05 ||
            (lp.z >= BETUAH_CLUB_STAIR_LOWER_BOUNDS.minZ - 0.08 &&
              lp.z <= BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ + 0.08 &&
              lp.x >= BETUAH_CLUB_STAIR_LOWER_BOUNDS.bottomX - 0.1));
        const minLocalY =
          inClubStairwell || lp.z > BETUAH_L2_BOUNDS.maxZ - 0.2
            ? CAMERA_GROUND_CLEARANCE
            : BETUAH_L2_FLOOR_Y + CAMERA_GROUND_CLEARANCE;
        const maxLocalY =
          (inClubStairwell && lp.x < BETUAH_CLUB_STAIR_UPPER_BOUNDS.minX
            ? BETUAH_CLUB_CEIL_UNDERSIDE_Y
            : BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT) - CAMERA_CEILING_CLEARANCE;
        localY = Math.max(minLocalY, Math.min(maxLocalY, localY));
      } else {
        const minLocalY = (lp.z > 9.1 ? -0.14 : 0) + CAMERA_GROUND_CLEARANCE;
        if (localY < minLocalY) localY = minLocalY;
        if (lp.z <= BETUAH_BOUNDS.maxZ + 0.15) {
          const onL1Stairs = (lp.x >= 39.1 && lp.z <= -3.2) || lp.y > 2.0;
          const maxLocalY =
            (onL1Stairs ? BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT : BETUAH_L1_HEIGHT) -
            CAMERA_CEILING_CLEARANCE;
          if (localY > maxLocalY) localY = maxLocalY;
        }
      }
      pos.y = BETUAH_WORLD_ANCHOR.y + localY;
    }
  }
}
