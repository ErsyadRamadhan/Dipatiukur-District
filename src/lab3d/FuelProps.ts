import * as THREE from 'three';

function cashTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffccc0';
    ctx.fillRect(0, 0, 256, 112);
    ctx.fillStyle = '#b52f40';
    ctx.fillRect(6, 6, 244, 100);
    ctx.fillStyle = '#f49786';
    ctx.fillRect(10, 10, 236, 92);
    ctx.strokeStyle = '#e35156';
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.ellipse(70, 56, 42, 14, i * Math.PI / 12, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.font = 'bold 37px Georgia, serif';
    ctx.fillStyle = '#76273c';
    ctx.fillText('Rp', 164, 69);
    ctx.fillStyle = '#ffe1a9';
    ctx.fillRect(130, 3, 10, 106);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

const HOSE_SEGMENTS = 16;
const UP = new THREE.Vector3(0, 1, 0);

// The hose uses one dynamic draw call. All geometry lives for the lifetime of the scene.
export class FuelProps {
  readonly group = new THREE.Group();
  readonly cash = new THREE.Group();
  readonly nozzle = new THREE.Group();
  readonly cap = new THREE.Group();
  private readonly rubber = new THREE.MeshStandardMaterial({ color: 0x171b20, roughness: 0.74 });
  private readonly metal = new THREE.MeshStandardMaterial({ color: 0xbac2ca, metalness: 0.48, roughness: 0.32 });
  private readonly green = new THREE.MeshStandardMaterial({ color: 0x00ad55, roughness: 0.45 });
  private readonly cashMap = cashTexture();
  private readonly paper = new THREE.MeshBasicMaterial({ map: this.cashMap, side: THREE.DoubleSide });
  private readonly hose = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 7),
    this.rubber, HOSE_SEGMENTS);
  private readonly spout = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.019, 1, 10), this.metal);
  private readonly dummy = new THREE.Object3D();
  private readonly prev = new THREE.Vector3();
  private readonly point = new THREE.Vector3();
  private readonly delta = new THREE.Vector3();
  private readonly hoseEnd = new THREE.Vector3();
  private readonly tip = new THREE.Vector3();

  constructor() {
    this.group.name = 'PertaminaFuelService';
    this.cash.name = 'PembayaranTunai';
    this.nozzle.name = 'Nozzle';
    this.hose.frustumCulled = false;
    this.hose.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.cash, this.nozzle, this.cap, this.hose, this.spout);
    const note = new THREE.PlaneGeometry(0.164, 0.074);
    for (let i = -1; i <= 1; i++) {
      const bill = new THREE.Mesh(note, this.paper);
      bill.position.set(i * 0.003, i * 0.002, i * 0.001);
      bill.rotation.z = i * 0.1;
      this.cash.add(bill);
    }
    // Grip, trigger guard, green housing and hose coupling. The spout is aimed separately.
    const block = (mat: THREE.Material, x: number, y: number, w: number, h: number, angle = 0) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.055), mat);
      mesh.position.set(x, y, 0);
      mesh.rotation.z = angle;
      this.nozzle.add(mesh);
    };
    block(this.rubber, 0, 0, 0.047, 0.168, -0.45);
    block(this.green, 0.04, 0.078, 0.169, 0.088, -0.09);
    block(this.rubber, 0.092, -0.008, 0.018, 0.099, -0.18);
    block(this.rubber, 0.028, -0.06, 0.117, 0.018);
    block(this.metal, -0.04, -0.085, 0.06, 0.034, -0.45);
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 0.026, 16), this.metal);
    const opening = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.012, 16), this.rubber);
    opening.position.y = 0.012;
    this.cap.add(lip, opening);
  }

  private segment(obj: THREE.Object3D, start: THREE.Vector3, end: THREE.Vector3) {
    this.delta.subVectors(end, start);
    obj.scale.y = this.delta.length() + 0.007;
    obj.quaternion.setFromUnitVectors(UP, this.delta.normalize());
    obj.position.lerpVectors(start, end, 0.5);
  }

  updateNozzle(origin: THREE.Vector3, hand: THREE.Vector3, port: THREE.Vector3, yaw: number,
    insert: number, visible: boolean) {
    this.nozzle.visible = this.spout.visible = this.hose.visible = visible;
    if (!visible) return;
    this.nozzle.position.copy(hand);
    this.nozzle.rotation.set(0, yaw, -0.18 - 0.53 * insert, 'YXZ');
    this.point.set(0.11, 0.065, 0).applyQuaternion(this.nozzle.quaternion).add(hand);
    this.tip.set(0.245, -0.01, 0).applyQuaternion(this.nozzle.quaternion).add(hand).lerp(port, insert);
    this.segment(this.spout, this.point, this.tip);
    this.hoseEnd.set(-0.044, -0.098, 0).applyQuaternion(this.nozzle.quaternion).add(hand);
    this.prev.copy(origin);
    const sag = Math.min(0.76, 0.25 + origin.distanceTo(this.hoseEnd) * 0.18);
    for (let i = 1; i <= HOSE_SEGMENTS; i++) {
      const t = i / HOSE_SEGMENTS;
      this.point.lerpVectors(origin, this.hoseEnd, t);
      this.point.y -= 4 * sag * t * (1 - t);
      this.segment(this.dummy, this.prev, this.point);
      this.dummy.updateMatrix();
      this.hose.setMatrixAt(i - 1, this.dummy.matrix);
      this.prev.copy(this.point);
    }
    this.hose.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    this.hose.dispose();
    const geos = new Set<THREE.BufferGeometry>();
    this.group.traverse(child => { if (child instanceof THREE.Mesh) geos.add(child.geometry); });
    geos.forEach(geo => geo.dispose());
    this.cashMap.dispose();
    for (const mat of [this.paper, this.green, this.rubber, this.metal]) mat.dispose();
  }
}
