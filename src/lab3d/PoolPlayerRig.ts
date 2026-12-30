import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { computeTwoBoneIkElbow } from './DrivableMotorcycleController';
import type { PoolStance } from '../components/lab/pool/playerStance';

type Joint = Object3D | null;
type Side = 'left' | 'right';
type Bones = Record<'hips' | 'spine' | 'spine1' | 'spine2' | 'neck' | 'head' |
  `${Side}${'Shoulder' | 'Arm' | 'ForeArm' | 'Hand' | 'UpLeg' | 'Leg' | 'Foot'}`, Joint>;

const bridgeSpread: Readonly<Record<string, number>> = {Index:.03, Middle:-.05, Ring:-.16, Pinky:-.30};
const up = new Vector3(0, 1, 0);
const down = new Vector3(0, -1, 0);
const origin = new Vector3(), elbow = new Vector3(), target = new Vector3(), pole = new Vector3();
const direction = new Vector3(), normal = new Vector3(), torsoForward = new Vector3();
const xAxis = new Vector3(), yAxis = new Vector3(), zAxis = new Vector3();
const basis = new Matrix4(), rotation = new Quaternion(), parentRotation = new Quaternion();
const bridgeWrist = new Vector3(), gripWrist = new Vector3(), shift = new Vector3();

// RPM skeletons use local +Y along the limb. The second direction fixes roll
// so a flat bridge hand and a closed grip stay oriented as the player aims.
function aim(joint: Object3D, along: Vector3, facing: Vector3) {
  yAxis.copy(along).normalize();
  xAxis.crossVectors(yAxis, facing);
  if (xAxis.lengthSq() < .000001) xAxis.crossVectors(yAxis, Math.abs(yAxis.y) < .9 ? up : torsoForward);
  xAxis.normalize();
  zAxis.crossVectors(xAxis, yAxis);
  rotation.setFromRotationMatrix(basis.makeBasis(xAxis, yAxis, zAxis));
  joint.parent!.getWorldQuaternion(parentRotation);
  joint.quaternion.copy(parentRotation.invert()).multiply(rotation);
}

function bendLimb(upper: Joint, lower: Joint, end: Joint, destination: Vector3, bend: Vector3, scale: number) {
  if (!upper || !lower || !end) return;
  upper.getWorldPosition(origin);
  computeTwoBoneIkElbow(origin, destination, lower.position.length() * scale,
    end.position.length() * scale, bend, elbow);
  aim(upper, direction.subVectors(elbow, origin), bend);
  aim(lower, direction.subVectors(destination, elbow), bend);
}

// On shots across the bed a player keeps their feet planted and leans
// further over the cushion. Move the pelvis just enough to reach the wrist.
function reach(arm: Joint, forearm: Joint, hand: Joint, wrist: Vector3, scale: number) {
  if (!arm || !forearm || !hand) return;
  const span = (forearm.position.length() + hand.position.length()) * scale * .99;
  arm.getWorldPosition(origin);
  direction.subVectors(wrist, origin.add(shift));
  const horizontal = Math.sqrt(Math.max(0, span * span - direction.y * direction.y));
  direction.y = 0;
  const distance = direction.length();
  if (distance > horizontal) shift.addScaledVector(direction, 1 - horizontal / distance);
}

function offsetHips(hips: Joint, offset: Vector3) {
  if (!hips?.parent) return;
  hips.getWorldPosition(origin);
  hips.position.copy(hips.parent.worldToLocal(origin.add(offset)));
}

export class PoolPlayerRig {
  private readonly saved: {joint: Object3D; rotation: Quaternion}[] = [];
  private readonly hipPosition = new Vector3();
  private readonly fingers: {joint: Object3D; curl: number; spread: number; thumb: boolean}[] = [];
  private readonly scale: number;
  private active = false;

  constructor(private readonly bones: Bones, model: Object3D, private readonly hipHeight: number) {
    this.scale = model.getWorldScale(new Vector3()).y;
    model.traverse(joint => {
      if (joint.type !== 'Bone') return;
      this.saved.push({joint, rotation: new Quaternion()});
      const finger = /^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)([123])$/.exec(joint.name);
      if (!finger) return;
      const [,side,name,segment] = finger;
      const thumb = name === 'Thumb';
      const curl = side === 'Right' ? (thumb ? .42 : segment === '2' ? 1.20 : .88) :
        thumb ? .14 : segment === '1' ? .16 : .07;
      const spread = side === 'Left' && segment === '1' ? (bridgeSpread[name] ?? 0) : 0;
      this.fingers.push({joint, curl, spread, thumb});
    });
  }

  restore() {
    if (!this.active) return;
    for (const {joint, rotation} of this.saved) joint.quaternion.copy(rotation);
    this.bones.hips?.position.copy(this.hipPosition);
    this.active = false;
  }

  apply(pose: PoolStance, root: Object3D) {
    const b = this.bones;
    if (!this.active) {
      for (const item of this.saved) item.rotation.copy(item.joint.quaternion);
      if (b.hips) this.hipPosition.copy(b.hips.position);
      this.active = true;
    }
    const w = pose.weight, load = pose.effort;
    const lean = (.99 - .055 * load - .24 * pose.raised) * w;
    if (b.hips) {
      b.hips.position.set(0, this.hipHeight - (.025 + .06 * w), 0);
      b.hips.rotation.set(.57 * lean, 0, -.035 * w);
    }
    b.spine?.rotation.set(.33 * lean, -.08 * w, 0);
    b.spine1?.rotation.set(.21 * lean, -.09 * w, .04 * w);
    b.spine2?.rotation.set(.14 * lean, -.14 * w, .03 * w);
    b.neck?.rotation.set(-.45 * lean, .19 * w, 0);
    b.head?.rotation.set(-.55 * lean, .19 * w, -.07 * w);
    b.leftShoulder?.rotation.set(1.02, .59, -1.23);
    b.rightShoulder?.rotation.set(1.02, -.59, 1.23);

    bridgeWrist.copy(pose.bridge).addScaledVector(pose.left, .047).addScaledVector(pose.forward, -.075);
    bridgeWrist.y -= .007;
    gripWrist.copy(pose.grip).addScaledVector(pose.left, -.026).addScaledVector(pose.forward, -.022);
    gripWrist.y += .081 * this.scale;
    torsoForward.set(0, 0, -1).applyQuaternion(root.quaternion);
    if (pose.firstPerson && b.leftArm && b.leftForeArm && b.leftHand) {
      // The cue camera sits ahead of the shoulder. Route the visible sleeve
      // out of the lower left of the frame, keeping the same wrist anchor.
      aim(b.leftArm, direction.copy(pose.forward).addScaledVector(pose.left, -.75), down);
      aim(b.leftForeArm, direction.copy(pose.forward).addScaledVector(pose.left, -.72)
        .addScaledVector(down, .12 + .04 * load), down);
      aim(b.leftHand, direction.copy(pose.forward).addScaledVector(down, .10), down);
      b.leftHand.getWorldPosition(origin);
      offsetHips(b.hips, shift.subVectors(bridgeWrist, origin));
    } else {
      shift.set(0, 0, 0);
      reach(b.rightArm, b.rightForeArm, b.rightHand, gripWrist, this.scale);
      reach(b.leftArm, b.leftForeArm, b.leftHand, bridgeWrist, this.scale);
      if (shift.lengthSq() > .000001) {
        reach(b.rightArm, b.rightForeArm, b.rightHand, gripWrist, this.scale);
        reach(b.leftArm, b.leftForeArm, b.leftHand, bridgeWrist, this.scale);
        offsetHips(b.hips, shift.clampLength(0, .52));
      }
      this.leg(root, true);
      this.leg(root, false);
      this.arm(pose, true);
      this.arm(pose, false);
    }
    for (const {joint, curl, spread, thumb} of this.fingers) {
      if (thumb && joint.name.endsWith('1')) {
        if (joint.name.startsWith('Left')) joint.rotation.set(-.62, .12, .48);
        else joint.rotation.set(.23, -.13, -.79);
      } else {
        joint.rotation.set(curl, 0, spread);
      }
    }
  }

  private leg(root: Object3D, left: boolean) {
    const b = this.bones;
    const foot = left ? b.leftFoot : b.rightFoot;
    if (!foot) return;
    // Root forward is -Z, with the lead foot nearer the table.
    root.localToWorld(target.set(left ? -.16 : .17, .13 * this.scale, left ? -.21 : .17));
    pole.copy(torsoForward);
    bendLimb(left ? b.leftUpLeg : b.rightUpLeg, left ? b.leftLeg : b.rightLeg, foot, target, pole, this.scale);
    aim(foot, direction.copy(torsoForward).multiplyScalar(.83).addScaledVector(down,.56), up);
  }

  private arm(pose: PoolStance, bridge: boolean) {
    const {left, forward} = pose, b = this.bones;
    const hand = bridge ? b.leftHand : b.rightHand;
    if (!hand) return;
    if (bridge) {
      target.copy(bridgeWrist);
      pole.copy(left).addScaledVector(down,.36);
    } else {
      target.copy(gripWrist);
      pole.copy(forward).negate().addScaledVector(up, 1.56).addScaledVector(left, -.27);
    }
    bendLimb(bridge ? b.leftArm : b.rightArm, bridge ? b.leftForeArm : b.rightForeArm,
      hand, target, pole, this.scale);
    if (bridge) {
      aim(hand, direction.copy(forward).addScaledVector(down, .10), down);
    } else {
      aim(hand, direction.copy(down).addScaledVector(forward,.16).addScaledVector(left,.22),
        normal.copy(left).addScaledVector(forward,.12));
    }
  }
}
