import * as THREE from 'three';
import { batch, disposeEquipment } from './club';
import { floorY, closestFloor, north, shaft, west, type ForklikFloor } from '../../../lab3d/forklikFloors';
import { inCab, type ForklikLift, type LiftButton, type LiftCommand } from '../../../lab3d/ForklikLift';
import { PLAYER_EYE_HEIGHT } from '../../../lab3d/labLayout';

type Paint = (ctx:CanvasRenderingContext2D,w:number,h:number) => void;
function painted(w:number, h:number, paint:Paint) {
  const canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  const ctx=canvas.getContext('2d')!;
  paint(ctx,w,h);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const mat=new THREE.MeshBasicMaterial({map});
  return {mat, redraw(draw:Paint) { draw(ctx,w,h); map.needsUpdate=true; }};
}
function finish(colors:string[], wood=false) {
  return painted(192,256,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,w,0);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    c.fillStyle=g;
    c.fillRect(0,0,w,h);
    for(let i=0;i<480;i++){
      c.fillStyle=i%3?'rgba(30,18,11,.038)':'rgba(255,234,203,.06)';
      if(wood) c.fillRect(i*73%w,0,(i%7)*.25,h);
      else c.fillRect(i*137%w,i*59%h,34+(i%105),.8);
    }
  }).mat;
}
function box(g:THREE.Group,m:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number) {
  const piece=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);
  piece.position.set(x,y,z);g.add(piece);
  return piece;
}
function face(g:THREE.Group,m:THREE.Material,x:number,y:number,z:number,w:number,h:number,reverse=false) {
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m);
  mesh.rotation.y=reverse ? -Math.PI/2 : Math.PI/2;
  mesh.position.set(x,y,z);g.add(mesh);
  return mesh;
}
function text(c:CanvasRenderingContext2D, value:string,x:number,y:number,size:number,color:string) {
  c.font='bold '+size+'px Arial, sans-serif';
  c.textAlign='center'; c.textBaseline='middle'; c.fillStyle=color;
  c.fillText(value,x,y);
}
function arrow(c:CanvasRenderingContext2D,x:number,y:number,sign:number) {
  c.beginPath();
  c.moveTo(x+sign*16,y);
  c.lineTo(x-sign*11,y-25);
  c.lineTo(x-sign*11,y+25);
  c.fill();
}
// Positive X faces the lobby. The panel is directly ahead when walking in.
const rear=shaft.back+.14, front=shaft.front;
const keyLayout: [LiftButton,number,number][]=[
  [3,1.49,.11],[4,1.49,-.11],[1,1.275,.11],[2,1.275,-.11],
  ['open',1.06,.11],['close',1.06,-.11],
];
function key(group:THREE.Group, x:number,y:number,z:number,label:LiftButton | 'call', edge:THREE.Material) {
  const plate=painted(128,128,()=>{});
  const bezel=new THREE.Mesh(new THREE.CylinderGeometry(.081,.084,.019,32),edge);
  bezel.rotation.z=-Math.PI/2;
  bezel.position.set(x,y,z);
  group.add(bezel);
  const cap=new THREE.Mesh(new THREE.CircleGeometry(.073,36),plate.mat);
  cap.rotation.y=Math.PI/2;
  cap.position.set(x+.021,y,z);
  group.add(cap);
  let lit:boolean | undefined, pressedAt=-1000, lastFloor=0;
  return {label,cap,press(now:number){pressedAt=now;},
    update(on:boolean,now:number,level:ForklikFloor) {
      const t=now-pressedAt;
      cap.position.x=x+.021-(t<230 ? .009*Math.sin(Math.PI*t/230) : 0);
      const glow=on||t<260;
      if(lit===glow && lastFloor===level) return;
      lastFloor=level;
      lit=glow;
      plate.redraw(c=>{
        c.fillStyle='#0b1015'; c.fillRect(0,0,128,128);
        c.strokeStyle=glow?'#ffca46':'#a9b3b8'; c.lineWidth=glow?9:4;
        c.beginPath();c.arc(64,64,57,0,Math.PI*2);c.stroke();
        const ink=glow?'#ffd05c':'#f8f5e8';
        if (typeof label==='number') text(c,String(label),64,67,73,ink);
        else if(label==='call') {
          c.fillStyle=ink;
          c.translate(64,64);
          c.rotate(Math.PI/2);
          if (level<4) arrow(c,level===1?0:-19,0,-1);
          if (level>1) arrow(c,level===4?0:19,0,1);
          c.resetTransform();
        } else {
          c.fillStyle=ink;
          c.fillRect(62,33,4,62);
          const dir=label==='open'?1:-1;
          arrow(c,40,64,-dir); arrow(c,88,64,dir);
        }
      });
    }};
}

function buildLift() {
  const shell=new THREE.Group(), car=new THREE.Group(), entrance=new THREE.Group();
  const root=new THREE.Group();
  root.name='ForklikLift';
  root.position.set(west,0,north+shaft.center);
  car.name='Kabin'; shell.name='Pintu lantai';
  root.add(shell,car,entrance);
  const dark=new THREE.MeshBasicMaterial({color:0x20252a});
  const stone=new THREE.MeshBasicMaterial({color:0xb9b6ab});
  const warm=new THREE.MeshBasicMaterial({color:0xffefc6});
  const steel=finish(['#635e58','#acaba4','#e0dcd2','#938f88','#b7b1a9','#77736f']);
  const oak=finish(['#473024','#8b5e42','#976c4a','#77553e','#493224'],true);
  const gold=finish(['#9f7342','#efd59b','#ba9256']);
  const rail=finish(['#383738','#787674','#424241']);
  // The shaft remains opaque behind the car and the two pairs of leaves
  // telescope into their jambs. There is no hidden plate across the entrance.
  const frame=new THREE.Group();
  for(const s of [-1,1]){
    box(frame,stone,2.19,2,s*.985,3.91,4,.09);
    box(frame,steel,front-.039,1.14,s*.631,.138,2.28,.061);
    box(frame,dark,front-.038,1.149,s*.842,.107,2.298,.362);
    box(frame,gold,front+.02,1.135,s*.996,.01,2.27,.018);
    for(let j=0;j<3;j++)box(frame,oak,front+.018,1.132,s*(.697+j*.045),.022,2.264,.036);
  }
  box(frame,stone,1.197,1.996,0,1.934,3.99,1.932);
  box(frame,dark,front-.045,3.093,0,.119,1.661,2.068);
  box(frame,steel,front-.013,2.276,0,.137,.077,1.33);
  box(frame,warm,front+.05,2.235,0,.012,.016,1.195);
  box(frame,gold,front+.018,2.85,0,.021,.012,2.05);
  box(frame,steel,front+.013,.012,0,.269,.024,1.293);
  for(const x of [front-.08,front-.023,front+.017])
    box(frame,dark,x,.025,0,.013,.004,1.207);
  box(frame,steel,front+.039,1.248,-.874,.044,.462,.224);
  box(frame,dark,front+.062,1.248,-.874,.005,.43,.204);
  batch(frame);shell.add(frame);
  const call=key(shell,front+.082,1.205,-.874,'call',steel);
  const floorTag=painted(256,144,()=>{});
  face(shell,floorTag.mat,front+.069,1.381,-.874,.162,.091);

  const interior=new THREE.Group();
  box(interior,rail,rear-.038,1.19,0,.098,2.397,1.9);
  const cx=(front+rear)/2-.066;
  for(const s of [-1,1]){
    box(interior,rail,cx,1.185,s*.923,1.732,2.368,.061);
    for(let j=0;j<4;j++)box(interior,oak,rear+.214+.421*j,1.168,s*.881,.41,2.261,.027);
    box(interior,steel,cx,1.01,s*.815,1.52,.049,.046);
    for(const offset of [-.67,.67])
      box(interior,rail,cx+offset,1.01,s*.852,.042,.043,.067);
    box(interior,steel,cx,.099,s*.865,1.70,.159,.026);
    box(interior,warm,cx,2.304,s*.842,1.68,.026,.026);
    box(interior,steel,rear+.022,1.16,s*.601,.029,2.237,.523);
    box(interior,gold,rear+.042,1.16,s*.326,.018,2.237,.018);
    box(interior,rail,front-.176,1.136,s*.762,.056,2.28,.317);
    box(interior,steel,front-.198,1.136,s*.621,.031,2.28,.036);
  }
  box(interior,dark,rear+.024,1.17,0,.043,2.26,.612);
  box(interior,steel,rear+.06,1.276,0,.026,.717,.493);
  box(interior,dark,rear+.075,1.276,0,.011,.686,.467);
  box(interior,rail,cx,-.026,0,1.81,.087,1.836);
  box(interior,stone,cx,.019,0,1.593,.012,1.626);
  box(interior,dark,cx,2.362,0,1.828,.08,1.869);
  box(interior,warm,cx,2.306,0,1.333,.033,1.13);
  box(interior,rail,front-.174,2.32,0,.076,.168,1.88);
  // Lintel display remains visible from inside the lift as well.
  batch(interior);car.add(interior);
  const keys=keyLayout.map(([id,y,z])=>key(car,rear+.095,y,z,id,steel));
  const name=painted(384,98,(c,w,h)=>{
    c.fillStyle='#20252a';c.fillRect(0,0,w,h);
    text(c,'F O R K L I K',w/2,h*.52,45,'#e7ce92');
  }).mat;
  face(car,name,rear+.052,2.073,0,.43,.112);
  face(shell,name,front+.023,2.729,0,.518,.132);
  const screen=painted(512,176,()=>{});
  face(car,screen.mat,rear+.052,1.821,0,.51,.175);
  face(shell,screen.mat,front+.025,2.493,0,.584,.201);
  face(car,screen.mat,front-.214,2.314,0,.407,.14,true);
  const guide=painted(512,249,(c,w,h)=>{
    c.fillStyle='#20252a'; c.fillRect(0,0,w,h);
    text(c,'L2 – L4    BILIAR',w/2,47,45,'#fff8e2');
    text(c,'L2    KASIR',w/2,121,42,'#f4d293');
    text(c,'L1    PARKIR',w/2,195,42,'#fff8e2');
  }).mat;
  face(shell,guide,front+.04,1.58,.829,.289,.141);
  // Keep the directory beside the buttons, clear of the interaction prompt.
  face(car,guide,rear+.052,1.48,.596,.407,.198);

  const leaves: {group:THREE.Group; sign:number; inner:boolean}[]=[];
  for (const sign of [-1,1]) for(const inner of [true,false]){
    const group=new THREE.Group();
    const x=front-(inner ? .072 : .122);
    box(group,steel,x,1.139,0,.042,2.224,.304);
    box(group,rail,x,1.137,-sign*.148,.044,2.218,.007);
    for(const h of [.144,2.134])box(group,gold,x,h,0,.045,.009,.3);
    batch(group);
    entrance.add(group);
    leaves.push({group,sign,inner});
  }
  return {root,car,shell,entrance,leaves,keys,call,screen,floorTag};
}

export class LiftView {
  private model?: ReturnType<typeof buildLift>;
  private lastTag = 0;
  private lastScreen = '';
  private readonly ray = new THREE.Raycaster();
  private readonly aim = new THREE.Vector2();
  constructor(private readonly scene:THREE.Scene) {}

  // Project onto the actual button plane in world space. A small margin lets
  // touch and crosshair users press the bezel without picking a neighbour.
  pick(camera:THREE.PerspectiveCamera,player:THREE.Vector3,level:ForklikFloor,
       u=0,v=0): LiftCommand | undefined {
    const m=this.model;
    if(!m?.root.visible) return;
    const inside = inCab(player);
    if(!inside && (player.x<west+front-.08 || player.x>west+front+2 ||
        Math.abs(player.z-north-shaft.center)>1.32)) return;
    this.ray.setFromCamera(this.aim.set(u,v),camera);
    const {origin,direction} = this.ray.ray;
    if(direction.x>-.08) return;
    const x=west+(inside ? rear+.116 : front+.103);
    const t=(x-origin.x)/direction.x;
    if(t<=0 || t>5) return;
    const z=origin.z+t*direction.z-north-shaft.center;
    const h=origin.y+t*direction.y-(inside?m.car.position.y:floorY(level));
    if(!inside) {
      if(Math.abs(z+.874)<.155 && Math.abs(h-1.24)<.239) return {button:level,hall:true};
      return;
    }
    for(const [button,y,offset] of keyLayout) {
      if((z-offset)**2+(h-y)**2<=.099**2) return {button};
    }
  }

  press(command:LiftCommand) {
    if(!this.model) return;
    const key=command.hall?this.model.call:this.model.keys.find(k=>k.label===command.button);
    key?.press(performance.now());
  }

  update(visible:boolean,level:ForklikFloor,lift:ForklikLift,p:THREE.Vector3) {
    if(!visible || Math.abs(p.x-west-front)>21 || Math.abs(p.z-north-shaft.center)>18) {
      if(this.model) this.model.root.visible=false;
      return;
    }
    if(!this.model) {
      this.model=buildLift();
      this.scene.add(this.model.root);
    }
    const m=this.model, s=lift.state, riding=inCab(p);
    const here=level===s.floor && !lift.travelling;
    const opening=here || riding ? lift.door : 0;
    m.root.visible=true;
    m.car.visible=riding || opening>0;
    m.shell.visible=!riding || opening>0;
    m.shell.position.y=floorY(level);
    m.car.position.y=lift.y;
    m.entrance.position.y=riding ? lift.y : floorY(level);
    for(const {group,sign,inner} of m.leaves)
      group.position.z=sign*(inner ? .15+.6*opening : .45+.3*opening);
    const now=performance.now();
    m.call.update(s.queue.includes(level) || (lift.travelling && level===s.destination) || opening>0,now,level);
    if(m.car.visible) for(const k of m.keys) {
      const n=k.label;
      const active=typeof n==='number' ? s.queue.includes(n) || (n===s.destination && lift.travelling) :
        (n==='open' && s.phase==='opening') || (n==='close' && s.phase==='closing');
      k.update(active,now,level);
    }
    if(this.lastTag!==level) {
      m.floorTag.redraw((c,w,h)=>{
        c.fillStyle='#20252a';c.fillRect(0,0,w,h);
        text(c,'L'+level,w/2,h/2,109,'#fff6da');
      });
      this.lastTag=level;
    }
    const cab=closestFloor(lift.y+PLAYER_EYE_HEIGHT);
    const direction=s.phase==='moving' ? Math.sign(s.destination-s.floor) : 0;
    const label = s.phase==='closing' ? 'MENUTUP' : s.phase==='opening' ? 'MEMBUKA' :
      s.phase==='open' ? 'TERBUKA' : s.phase==='moving' ? 'KE  L'+s.destination :
      s.phase==='levelling' ? 'TIBA' : s.phase==='departing' ? 'KE  L'+s.queue[0] :
      cab===1?'PARKIR':'BILIAR';
    const screen=cab+label;
    if(screen!==this.lastScreen) {
      this.lastScreen=screen;
      m.screen.redraw((c,w,h)=>{
        c.fillStyle='#101616';c.fillRect(0,0,w,h);
        text(c,'L'+cab,96,91,129,'#ffca49');
        text(c,label,346,91,52,'#fff2bf');
        if(direction) {
          c.save(); c.translate(205,89);c.rotate(-Math.PI/2);
          c.fillStyle='#ffca49';arrow(c,0,0,direction); c.restore();
        }
      });
    }
  }
  dispose() { if(this.model) disposeEquipment(this.model.root); }
}
