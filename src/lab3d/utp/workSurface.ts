import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { point } from './practice';

export type Vec = [number, number, number];
export const dark = '#182128', steel = '#95a4ac', yellow = '#ffb721', blue = '#1b74cd';
export const mint = '#71ffd4', chalk = '#e5efec', red = '#ff5949';
type Finish = 'plastic' | 'metal' | 'rubber' | 'clear' | 'led' | 'ink';

function surfaceMap() {
  const canvas=document.createElement('canvas');
  canvas.width=2048; canvas.height=1152;
  const c=canvas.getContext('2d')!;
  let seed=192;
  const rand=()=> ((seed = seed*16807%2147483647) / 2147483647);
  c.fillStyle='#aa7952'; c.fillRect(0,0,2048,1152);
  for(let i=0; i<3700; i++){
    c.fillStyle=rand()>.46?'#5f392014':'#f4cf8721';
    c.fillRect(rand()*2480-500,rand()*1152,80+rand()*780,rand()*3);
  }
  c.translate(1024,576);
  c.fillStyle='#102522';
  c.beginPath();c.roundRect(-519,-280,1047,577,16);c.fill();
  c.fillStyle='#20524d';
  c.beginPath();c.roundRect(-520,-286,1040,572,15);c.fill();
  for(let x=-500;x<=500;x+=20) {
    c.fillStyle=x%100?'#c2f0de23':'#c2f0de46';c.fillRect(x,-260,.8,520);
    if(Math.abs(x)<=250)c.fillRect(-500,x,1000,.8);
    for(let i=0;i<5;i++) {
      if(x===500 && i)break;
      c.fillRect(x+4*i,260,1,i?4:10); c.fillRect(x+4*i,-260,1,i?-4:-10);
    }
  }
  c.strokeStyle='#ccffe890';c.lineWidth=1.3;c.strokeRect(-500,-260,1000,520);
  for(let i=0;i<94;i++){
    const x=rand()*910-455,y=rand()*433-216;
    c.beginPath(); c.moveTo(x,y); c.lineTo(x+rand()*80-40,y+rand()*100-50);
    c.strokeStyle='#d6f5df10';c.stroke();
  }
  // A fine cut-resistant surface with a numbered measurement edge.
  c.fillStyle='#b4d9c9';c.font='10px monospace';c.textAlign='center';
  for(let i=0;i<=50;i+=2)c.fillText(String(i),-500+i*20,280);
  const image=c.getImageData(0,0,2048,1152);
  for(let i=0;i<image.data.length;i+=4){
    const n=rand()*11-5.5;
    for(let j=i;j<i+3;j++) image.data[j]+=n;
  }
  c.putImageData(image,0,0);
  const tex=new T.CanvasTexture(canvas); tex.colorSpace=T.SRGBColorSpace;
  return tex;
}

// All tools are specified in mat coordinates. Reuse GPU resources while dragging.
export class Surface {
  private scene = new T.Scene();
  private camera = new T.OrthographicCamera(-512,512,288,-288,10,3000);
  private renderer: T.WebGLRenderer;
  private geometries = new Map<string,T.BufferGeometry>();
  private materials = new Map<string,T.Material>();
  private textures: T.Texture[] = [];
  private objects: T.Mesh[] = [];
  private count=0;
  private sun = new T.DirectionalLight(0xfff5e6,2.25);
  private env: T.WebGLRenderTarget;
  private mat=surfaceMap();
  private zoom=1;
  private tilt=.19;
  private disk=new T.CylinderGeometry(1,1,1,32).rotateX(Math.PI/2);
  private plane=new T.PlaneGeometry();
  private cube=new T.BoxGeometry();
  private ring=new T.TorusGeometry(1,.08,8,40);
  private occlusion:T.MeshBasicMaterial;
  constructor(private canvas:HTMLCanvasElement) {
    const gl=this.renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:false});
    gl.setPixelRatio(Math.min(window.devicePixelRatio||1,1.65));
    gl.shadowMap.enabled=true;
    gl.shadowMap.type=T.PCFShadowMap;
    this.scene.background=new T.Color('#93684a');
    const bake=new T.PMREMGenerator(gl);
    const room=new RoomEnvironment();
    this.env=bake.fromScene(room,.06,.1,100,{size:64});
    room.dispose(); bake.dispose();
    this.scene.environment=this.env.texture;
    this.scene.environmentIntensity=.36;
    this.scene.environmentRotation.y=1.23;
    this.sun.position.set(-530,560,940);
    this.sun.castShadow=true;
    this.sun.shadow.mapSize.set(1024,1024);
    Object.assign(this.sun.shadow.camera,{left:-660,right:660,bottom:-610,top:610,near:10,far:2050});
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.normalBias=.68; this.sun.shadow.bias=-.00035; this.sun.shadow.radius=3;
    this.scene.add(this.sun,new T.HemisphereLight(0xf0fbff,0xe0b386,.96));
    const pad=new T.Mesh(this.plane,new T.MeshStandardMaterial({map:this.mat,roughness:.91,bumpMap:this.mat,bumpScale:.44}));
    pad.scale.set(2048,1152,1);
    pad.receiveShadow=true;
    this.scene.add(pad);
    this.materials.set('mat',pad.material);
    const a=document.createElement('canvas'); a.width=a.height=128;
    const ctx=a.getContext('2d')!, g=ctx.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'#000000a0');g.addColorStop(.63,'#00000072');g.addColorStop(1,'#00000000');
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    const ao=new T.CanvasTexture(a);
    this.occlusion=new T.MeshBasicMaterial({map:ao,transparent:true,depthWrite:false});
    this.materials.set('ao',this.occlusion);
    this.textures.push(ao,this.mat);
    this.resize();
  }
  resize(){
    const w=this.canvas.clientWidth||1,h=this.canvas.clientHeight||1;
    this.zoom=Math.min(w/1030,h/565);
    this.renderer.setSize(w,h,false);
    const x=w/(2*this.zoom),y=h/(2*this.zoom);
    this.camera.position.set(0,-1500*Math.sin(this.tilt),1500*Math.cos(this.tilt));
    this.camera.lookAt(0,0,0);
    Object.assign(this.camera,{left:-x,right:x,bottom:-y,top:y});
    this.camera.updateProjectionMatrix();
  }
  pointer(e:PointerEvent){
    const r=this.canvas.getBoundingClientRect();
    return point((e.clientX-r.left-r.width/2)/this.zoom, (r.top+r.height/2-e.clientY)/this.zoom/Math.cos(this.tilt));
  }
  begin(){ this.count=0; }
  finish(){
    for(let i=this.count;i<this.objects.length;i++) this.objects[i].visible=false;
    this.renderer.render(this.scene,this.camera);
  }
  dispose(){
    for(const g of [this.disk,this.plane,this.cube,this.ring,...this.geometries.values()]) g.dispose();
    for(const m of this.materials.values()) m.dispose();
    for(const t of this.textures) t.dispose();
    this.sun.shadow.dispose();this.env.dispose();this.renderer.dispose();
  }
  private material(color:string,finish:Finish){
    const key=finish+color;
    let mat=this.materials.get(key);
    if(!mat){
      mat=finish==='ink'||finish==='led' ? new T.MeshBasicMaterial({color}) :
        new T.MeshStandardMaterial({color,roughness:finish==='metal'?.36:finish==='rubber'?.89:finish==='clear'?.13:.61,
          metalness:finish==='metal'?.74:.04,transparent:finish==='clear',opacity:finish==='clear'?.24:1,depthWrite:finish!=='clear'});
      this.materials.set(key,mat);
    }
    return mat;
  }
  private mesh(g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,a=0){
    let o=this.objects[this.count++];
    if(!o){
      o=new T.Mesh(g,m);this.objects.push(o);this.scene.add(o);
    }
    o.visible=true; o.geometry=g; o.material=m;
    o.position.set(x,y,z);o.rotation.set(0,0,a);o.scale.set(w,h,d);
    o.castShadow=o.receiveShadow=g!==this.plane && !m.transparent;
    o.renderOrder=m===this.occlusion?-2:0;
    return o;
  }
  ao(x:number,y:number,w:number,h:number,a=0){
    this.mesh(this.plane,this.occlusion,x+2,y-3,.45,w*1.42,h*1.53,1,a);
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,color:string,r=0,finish:Finish='plastic',angle=0){
    let g:T.BufferGeometry=this.cube;
    if(r>0){
      const key=[w,h,d,r].join(',');
      g=this.geometries.get(key) ?? new RoundedBoxGeometry(w,h,d,2,r);
      this.geometries.set(key,g);
    }
    this.mesh(g,this.material(color,finish),x,y,z,r?1:w,r?1:h,r?1:d,angle);
  }
  disc(x:number,y:number,z:number,r:number,d:number,color:string,finish:Finish='plastic'){
    this.mesh(this.disk,this.material(color,finish),x,y,z,r,r,d);
  }
  loop(x:number,y:number,z:number,r:number,col:string){
    this.mesh(this.ring,this.material(col,'plastic'),x,y,z,r,r,r);
  }
  screw(x:number,y:number,z:number,r=6){
    this.disc(x,y,z,r,3,steel,'metal');
    this.box(x,y,z+1.6,r*1.5,1.8,1,dark,0,'rubber',-.38);
  }
  label(text:string,x:number,y:number,z:number,size:number,col=chalk,angle=0){
    const key='txt'+text+col;
    let m=this.materials.get(key) as T.MeshBasicMaterial | undefined;
    if(!m){
      const a=document.createElement('canvas');
      const c=a.getContext('2d')!;
      const font='bold 44px Arial, sans-serif';
      c.font=font;
      a.width=Math.ceil(c.measureText(text).width)+12;a.height=60;
      c.font=font;c.textBaseline='middle';c.fillStyle=col;
      c.fillText(text,6,32);
      const map=new T.CanvasTexture(a);map.colorSpace=T.SRGBColorSpace;
      this.textures.push(map);
      m=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
      this.materials.set(key,m);
    }
    const k=size/44;
    this.mesh(this.plane,m,x,y,z,(m.map!.image as HTMLCanvasElement).width*k,60*k,1,angle).renderOrder=2;
  }
  // Cables use a constant topology. Only moved centerlines need new vertices.
  tube(points:Vec[],radius:number,color:string,segments=24,finish:Finish='plastic'){
    const key='tube'+this.count+'-'+segments;
    let g=this.geometries.get(key) as T.TubeGeometry | undefined;
    const signature=radius+':'+points.join(';');
    if(g?.userData.path===signature){
      this.mesh(g,this.material(color,finish),0,0,0,1,1,1);
      return;
    }
    const shape = new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    shape.arcLengthDivisions=segments*3;
    if(!g){
      g=new T.TubeGeometry(shape,segments,radius,8,false);
      this.geometries.set(key,g);
    } else {
        const pos=g.attributes.position, norm=g.attributes.normal;
        const {normals,binormals}=shape.computeFrenetFrames(segments,false);
        const center=new T.Vector3(),n=new T.Vector3();
        for(let i=0;i<=segments;i++){
          shape.getPointAt(i/segments,center);
          for(let j=0;j<=8;j++){
            const a=j*Math.PI/4, index=i*9+j;
            n.copy(normals[i]).multiplyScalar(-Math.cos(a)).addScaledVector(binormals[i],Math.sin(a));
            norm.setXYZ(index,n.x,n.y,n.z);
            n.multiplyScalar(radius).add(center);
            pos.setXYZ(index,n.x,n.y,n.z);
          }
        }
        pos.needsUpdate=norm.needsUpdate=true;
        g.computeBoundingSphere();
    }
    g.userData.path=signature;
    this.mesh(g,this.material(color,finish),0,0,0,1,1,1);
  }
}
