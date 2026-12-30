import { Vector3, MathUtils, type Object3D } from 'three';
import { length, width } from '../../../lab3d/forklikPool';
import { railDistance } from './aim';

const up = new Vector3(0, 1, 0);

// Positions in metres, derived from the actual rendered cue on this floor.
export class PoolStance {
  readonly feet = new Vector3();
  readonly bridge = new Vector3();
  readonly grip = new Vector3();
  readonly forward = new Vector3();
  readonly left = new Vector3();
  bridgeDistance = 0;
  bearing = 0;
  yaw = 0;
  effort = 0;
  raised = 0;
  weight = 1;
  firstPerson = false;

  sample(pivot: Object3D, shaft: Object3D, weight: number, firstPerson: boolean) {
    const table = pivot.parent!;
    const {x, z} = pivot.position;
    const backX = Math.sin(pivot.rotation.y), backZ = Math.cos(pivot.rotation.y);
    const rail = railDistance(x, z, backX, backZ);
    this.raised = MathUtils.smoothstep(-pivot.rotation.x, .16, .70);
    const bridgeDistance = .32 + .15 * MathUtils.smoothstep(rail, .6, 1.55);
    this.bridgeDistance = bridgeDistance;
    const stanceDistance = (bridgeDistance + .79) * Math.cos(pivot.rotation.x);

    // The planted hand belongs to the bridge; only the back hand rides the shaft.
    pivot.localToWorld(this.bridge.set(0, 0, bridgeDistance));
    this.forward.set(-backX, 0, -backZ).transformDirection(table.matrixWorld);
    this.left.crossVectors(up, this.forward);
    this.effort = MathUtils.clamp((shaft.position.z - .04) / .25, 0, 1);
    this.weight = weight;
    this.firstPerson = firstPerson;

    let fx = x + backX * stanceDistance - backZ * .24;
    let fz = z + backZ * stanceDistance + backX * .24;
    // For a long reach, approach the cushion nearest both hands. Projecting
    // from the butt alone can put the player on the opposite side of the bed.
    const margin = .30;
    if (fx > -margin && fx < length + margin && fz > -margin && fz < width + margin) {
      const reach = (bridgeDistance + .43) * Math.cos(pivot.rotation.x);
      const midX = x + backX * reach - backZ * .08;
      const midZ = z + backZ * reach + backX * .08;
      const edge = Math.min(midX, length - midX, midZ, width - midZ);
      if (edge === midX || edge === length - midX) {
        fx = edge === midX ? -margin : length + margin;
        fz = MathUtils.lerp(fz, midZ, .50);
      } else {
        fz = edge === midZ ? -margin : width + margin;
        fx = MathUtils.lerp(fx, midX, .50);
      }
    }
    // Choke up on the cue when reaching sideways or shooting over a ball.
    // Compute the grip from the stance, so it never slides during a draw.
    const along = (fx - x) * backX + (fz - z) * backZ - bridgeDistance;
    const across = -(fx - x) * backZ + (fz - z) * backX;
    const awkward = MathUtils.clamp((Math.abs(Math.atan2(across, along) - .25) - .17) / 1.1, 0, 1);
    const gripDistance = bridgeDistance + .61 - Math.max(.18 * this.raised, .28 * awkward);
    shaft.localToWorld(this.grip.set(0, 0, gripDistance));
    this.bearing = Math.atan2(fz - width / 2, fx - length / 2);
    table.localToWorld(this.feet.set(fx, -.847, fz));
    this.yaw = Math.atan2(this.feet.x - this.bridge.x, this.feet.z - this.bridge.z) - .07;
    return this;
  }
}
