import * as THREE from 'three';
import { GRADE_STEPS, HITS, hitsPassageY } from './hitsRadioLayout';
import { createSignAtlas } from './signAtlas';

function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const pavementWest = -33;
const pavementWidth = 20.3;
const pavementU = (x: number) => (x - pavementWest) / pavementWidth;

// One continuous UV field from the north alcove to the parking lane. Individual
// pavers, moss, leaf litter and canopy shadows cost no extra meshes or lights.
export function radioPavingTexture() {
  if (typeof document === 'undefined') return;
  const canvas=document.createElement('canvas');
  const size=1024;
  canvas.width=canvas.height=size;
  const c=canvas.getContext('2d');
  if (!c) return;
  const rnd=randomSource(1039);
  c.fillStyle='#524f42';
  c.fillRect(0,0,size,size);
  const cell=8.25, dy=cell*Math.sqrt(3);
  const stone=new Path2D();
  for(let j=0;j<6;j++) {
    const a=j*Math.PI/3;
    stone.lineTo((cell-.39)*Math.cos(a),(cell-.39)*Math.sin(a));
  }
  stone.closePath();
  for(let i=0;i<85;i++) for(let j=-1;j<73;j++) {
    const x=i*1.5*cell, y=(j+(i%2)*.5)*dy;
    const patches=Math.sin(x*.034+y*.015)+Math.cos(y*.065-x*.009)+Math.sin(x*.086+y*.073);
    const shade=Math.max(0,Math.min(1,(y-705)/227+patches*.185+rnd()*.11));
    const l=154 + Math.round(30*rnd()+patches*3-18*shade);
    c.setTransform(1,0,0,1,x,y);
    c.fillStyle='rgb('+l+','+Math.round(l-7+shade*14)+','+Math.round(l-19-shade*31)+')';
    c.fill(stone);
    c.strokeStyle='rgba(39,36,22,.46)';
    c.lineWidth=.63;
    c.stroke(stone);
    c.fillStyle='rgba(255,248,207,.34)';
    c.fillRect(-3.7,-6.8,7.4,.7);
  }
  c.resetTransform();
  for(let i=0;i<17600;i++){
    c.fillStyle=i%2?'rgba(42,36,25,.17)':'rgba(250,246,227,.18)';
    c.fillRect(rnd()*size,rnd()*size,.5+rnd(),.5+rnd());
  }
  const shade=(x:number,y:number,r:number,opacity:number)=>{
    const t=c.createRadialGradient(x,y,0,x,y,r);
    t.addColorStop(0,'rgba(19,29,22,'+opacity+')');
    t.addColorStop(1,'rgba(19,29,22,0)');
    c.fillStyle=t;
    c.fillRect(x-r,y-r,2*r,2*r);
  };
  for (const [tx,tz,s] of HITS.trees) {
    const x=pavementU(tx)*size, y=(tz-19)*size/21.5;
    shade(x,y,64,.87);
    shade(x,y,s*340,.215);
    for (let n=0;n<230;n++) {
      const a=rnd()*Math.PI*2, r=rnd()*345*s;
      shade(x+r*Math.cos(a),y+r*Math.sin(a),5+rnd()*23,.16);
    }
  }
  for (let i=0;i<800;i++) {
    c.fillStyle=['#b5a965','#b69550','#877341','#dbb777'][i%4];
    const x=rnd()*size,y=(.75+.25*rnd())*size;
    c.beginPath();c.ellipse(x,y,.77,1.85,rnd()*Math.PI,0,Math.PI*2);c.fill();
  }
  const tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

export function radioPaving(west: number, groundY: number) {
  const h = HITS, pos: number[] = [], uv: number[] = [];
  const corner = (x: number, z: number) => {
    const y = hitsPassageY(x, z, groundY) ?? groundY;
    pos.push(x, y - groundY + .024, z);
    const u = pavementU(x);
    uv.push(u > 1 ? 2-u : u, 1 - (z-19)/21.5);
  };
  const section = (x: number, u: number, z: number, v: number) => {
    corner(x,z); corner(x,v); corner(u,v);
    corner(x,z); corner(u,v); corner(u,z);
  };
  section(west, h.east, 19.2, 25.15);
  section(west, h.corner, 25.15, h.side);
  section(west, h.east, h.side, h.end);

  // Behind the last door the paving turns into the lower yard. Each pair
  // of strips meets along the same diagonal as the two grades in hitsPassageY.
  let x0: number = h.guardCorner, z0: number = h.guardStart;
  for (let i = 1; i <= GRADE_STEPS; i++) {
    const t = i / GRADE_STEPS;
    const x1 = THREE.MathUtils.lerp(h.guardCorner, h.east, t);
    const z1 = THREE.MathUtils.lerp(h.guardStart, h.side, t);
    if (i < GRADE_STEPS) {
      corner(h.east,z0); corner(h.east,z1); corner(x1,z1);
    }
    corner(h.east,z0); corner(x1,z1); corner(x0,z0);
    corner(x1,z1); corner(x1,h.end); corner(x0,h.end);
    corner(x1,z1); corner(x0,h.end); corner(x0,z0);
    x0 = x1; z0 = z1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  return g;
}

type Canvas = CanvasRenderingContext2D;
function label(c:Canvas,s:string,x:number,y:number,size:number,ink:string,w:number) {
  c.fillStyle=ink;
  c.font='900 '+size+'px Arial, sans-serif';
  c.textAlign='center';
  c.textBaseline='middle';
  c.fillText(s,x,y,w);
}
function tag(c:Canvas,x:number,y:number,scale:number,ink:string) {
  c.save();
  c.translate(x,y);c.scale(scale,scale);
  c.beginPath();
  c.moveTo(0,29);c.bezierCurveTo(55,-33,43,-7,10,42);
  c.lineTo(39,12);c.lineTo(50,38);c.lineTo(70,-6);
  c.bezierCurveTo(13,2,84,71,111,1);
  c.lineTo(85,28);c.lineTo(97,30);c.lineTo(124,16);
  c.lineTo(110,38);c.quadraticCurveTo(154,-10,155,6);
  c.lineTo(147,30);c.quadraticCurveTo(180,-5,145,4);
  c.moveTo(15,52);c.quadraticCurveTo(127,21,177,45);
  c.strokeStyle=ink;c.lineWidth=3;c.stroke();c.restore();
}

// The side window bears overlapping station, campus and local gig stickers.
// Generate these once, then share the same atlas as the posters and street signs.
function stickers(c:Canvas,w:number,h:number) {
  const rnd=randomSource(419);
  const names=['HITS','RADIO','103.9','DU','ON AIR','BANDUNG','FM','STEREO','UNIKOM','LIVE','KAMPUS','STUDIO'];
  const ink=['#e9e2ce','#e5ad41','#b03c2c','#466678','#232427','#b8c6bc','#467a6a'];
  c.fillStyle='#303b3a';c.fillRect(0,0,w,h);
  for(let i=0;i<158;i++) {
    const side=i%2;
    const x=(.04+side*.5+rnd()*.42)*w, y=rnd()*h;
    const a=13+rnd()*32, b=9+rnd()*12;
    c.save();c.translate(x,y);c.rotate((rnd()-.5)*.86);
    c.fillStyle='#d2cebe';c.strokeStyle='#ddd6c4';c.lineWidth=1.38;
    c.beginPath();
    if(i%5===0)c.arc(0,0,b*.65,0,Math.PI*2);
    else c.rect(-a*.5,-b*.5,a,b);
    c.fillStyle=ink[i%ink.length];c.fill();c.stroke();
    const fg=i%7===0||i%7===1||i%7===5?'#263331':'#fff5da';
    if(i%5===0) {
      for(let k=1;k<4;k++) {
        c.beginPath();c.arc(0,0,b*k*.14,0,Math.PI*2);c.strokeStyle=fg;c.lineWidth=.85;c.stroke();
      }
    } else label(c,names[i%names.length],0,0,b*.71,fg,a-2);
    c.restore();
  }
  const light=c.createLinearGradient(0,0,w,h);
  light.addColorStop(0,'#e2eee72e');light.addColorStop(.47,'#7c878420');
  light.addColorStop(.48,'#09120b29');light.addColorStop(1,'#30443d36');
  c.fillStyle=light;c.fillRect(0,0,w,h);
}

function posters(c:Canvas,w:number,h:number) {
  c.fillStyle='#d4cfc0';c.fillRect(0,0,w,h);
  const colors=['#1f2d32','#eab042','#7c2435','#506c78','#ebe3ce'];
  const words=['HITS','KAMPUS','LIVE','BANDUNG','RADIO','STEREO','ON AIR','GIG','MUSIK','103.9'];
  const rnd=randomSource(267);
  for(let i=0;i<10;i++){
    const tone=(i+(i<5?0:3))%5;
    const back=colors[tone],fg=tone===1||tone===4?'#1d2424':'#f7e7c9';
    c.save();
    c.translate((i%5+.5)*w/5,(i<5?.245:.745)*h);
    c.rotate((rnd()-.5)*.14);
    c.fillStyle='#9f998c';c.fillRect(-30,-39,64,85);
    c.fillStyle=back;c.fillRect(-32,-41,64,85);
    label(c,words[i],0,-29,14,fg,58);
    c.fillStyle=fg;
    if(i%2){
      c.beginPath();c.arc(0,-2,16,0,Math.PI*2);c.fill();
      c.fillStyle=back;c.beginPath();c.arc(0,-2,4,0,Math.PI*2);c.fill();
    } else for(let j=0;j<15;j++){
      const d=3+rnd()*29;c.fillRect(-28+j*4,-d*.5-3,2,d);
    }
    label(c,i%2?'103.9 FM':'DIPATI UKUR',0,21,8,fg,55);
    c.fillStyle=fg;
    for(let j=0;j<3;j++)c.fillRect(-25,29+j*4,26+21*rnd(),1.6);
    c.restore();
  }
}

function notice(c:Canvas,w:number,h:number) {
  c.fillStyle='#eae9df';c.fillRect(0,0,w,h);
  c.strokeStyle='#836841';c.lineWidth=3;c.strokeRect(3,3,w-6,h-6);
  for (const x of [32,w-32]) {
    c.fillStyle=x<50?'#216aa0':'#256c59';
    c.beginPath();c.arc(x,28,17,0,Math.PI*2);c.fill();
    label(c,x<50?'BNN':'U',x,28,13,'#fbf6de',29);
  }
  label(c,'UNIVERSITAS KOMPUTER INDONESIA',w/2,69,22,'#293134',w-37);
  label(c,'BERKOMITMEN MENCIPTAKAN LINGKUNGAN',w/2,99,21,'#293134',w-24);
  label(c,'BEBAS',w*.36,139,26,'#293134',85);
  label(c,'NARKOBA',w*.64,139,26,'#a53223',118);
}

function grating(c:Canvas,w:number,h:number) {
  const filter=c.createLinearGradient(0,0,0,h);
  filter.addColorStop(0,'#1c2729');filter.addColorStop(.45,'#3a4746');
  filter.addColorStop(.8,'#4b5957');filter.addColorStop(1,'#222d2d');
  c.fillStyle=filter;c.fillRect(0,0,w,h);
  c.fillStyle='#bdcabe23';c.fillRect(0,h*.72,w,22);
  c.strokeStyle='#949a8e9e';c.lineWidth=1.25;
  c.beginPath();
  for(let i=-h;i<w+h;i+=15) {
    c.moveTo(i,0);c.lineTo(i+h*.69,h);c.moveTo(i,0);c.lineTo(i-h*.69,h);
  }
  c.stroke();
}

export function radioGraphics(parent:THREE.Object3D, track:<T extends THREE.BufferGeometry>(geo:T)=>T) {
  const atlas=createSignAtlas(1024,1024);
  const put=(tile:ReturnType<typeof atlas.addTile>,w:number,h:number,x:number,y:number,z:number,yaw=0)=>{
    const mesh=atlas.createSignMesh(w,h,tile,track);
    mesh.rotation.y=yaw;
    mesh.position.set(x,y,z);
    parent.add(mesh);
  };
  const left=-Math.PI/2;
  put(atlas.addTile(336,192,stickers),1.47,1.137,-21.55,1.141,36.965);
  put(atlas.addTile(366,192,posters),1.33,.974,-20.021,1.225,36.968);
  put(atlas.addTile(384,192,notice),2.147,1.312,HITS.noticeX-.052,HITS.noticeY,HITS.noticeZ,left);
  const rear=atlas.addTile(380,192,(c,w,h)=>{
    c.fillStyle='#acaba0';c.fillRect(0,0,w,h);
    const rnd=randomSource(42);
    for(let i=0;i<150;i++){
      c.fillStyle='rgba(97,59,25,.12)';c.fillRect(rnd()*w,0,rnd()*3,110*rnd());
    }
    c.save();c.translate(13,17);c.rotate(.08);
    tag(c,10,2,.93,'#434439');c.restore();
    tag(c,28,84,1.47,'#252928');
    c.save();c.translate(214,89);c.rotate(-.36);
    tag(c,5,13,.75,'#252522');c.restore();
  });
  put(rear,2.147,1.312,HITS.noticeX+.052,HITS.noticeY,HITS.noticeZ,-left);
  put(atlas.addTile(374,142,(c,w,h)=>{
    c.fillStyle='#e8c560';c.fillRect(0,0,w,h);
    c.fillStyle='#266451';c.fillRect(4,4,72,h-8);
    label(c,'U',40,71,61,'#f9ece0',57);
    label(c,'AREA KAMPUS',225,39,28,'#24342a',260);
    label(c,'WAJIB MENJAGA KEBERSIHAN',225,76,20,'#29342b',259);
    label(c,'UNIVERSITAS KOMPUTER INDONESIA',225,112,12,'#334534',250);
  }),1.66,.597,-23.247,1.626,35.955,left);
  const grille=atlas.addTile(350,185,grating);
  put(grille,2.053,1.222,-21.213,1.62,27.75,left);
  put(grille,.92,1.174,-22.862,1.60,35.96,left);
  const poster=atlas.addTile(132,189,(c,w,h)=>{
    c.fillStyle='#17457c';c.fillRect(0,0,w,h);
    label(c,'HITS',w/2,45,42,'#f4edce',w-16);
    label(c,'103.9 FM',w/2,91,24,'#e6c062',w-15);
    c.fillStyle='#f1ebdc';
    for(let j=0;j<7;j++)c.fillRect(12,119+j*7,w-25-(j%3)*12,3);
  });
  for(const z of [26.19,29.4,32.23]) put(poster,.39,.625,-21.202,2.011,z,left);
  const wall=atlas.addTile(382,107,(c,w,h)=>{
    c.fillStyle='#68685e';c.fillRect(0,0,w,h);
    const rnd=randomSource(1351);
    for(let i=0;i<3600;i++){
      c.fillStyle=i%3?'#2329212e':'#bcc1a729';
      c.fillRect(w*rnd(),h*rnd(),2+rnd()*4,rnd()*6);
    }
    c.fillStyle='#a94844';c.beginPath();c.ellipse(133,54,87,32,.08,0,Math.PI*2);c.fill();
    tag(c,11,26,1.09,'#dedbc7');tag(c,163,21,1.14,'#252a2b');tag(c,181,26,.96,'#dddccc');
  });
  put(wall,3.45,.409,-21.55,-.359,40.057,Math.PI);
  atlas.finalize();
  return atlas;
}
