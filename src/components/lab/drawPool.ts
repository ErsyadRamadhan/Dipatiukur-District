import { colors, length, width, radius, pockets, type PoolTable } from '../../lab3d/forklikPool';

export const rail = .146;
export const boardW = length+2*rail, boardH = width+2*rail;
type Pen = CanvasRenderingContext2D;

function disc(c:Pen,x:number,y:number,r:number,fill:string|CanvasGradient) {
  c.fillStyle=fill;
  c.beginPath();
  c.arc(x,y,r,0,Math.PI*2);
  c.fill();
}

// Cache stationary timber, brass sights, baize and pocket liners at display resolution.
export function surface(canvas:HTMLCanvasElement) {
  const c=canvas.getContext('2d')!;
  const scale=canvas.width/boardW;
  c.setTransform(scale,0,0,scale,rail*scale,rail*scale);
  const surround=(pad:number,curve:number,paint:string|CanvasGradient)=>{
    c.fillStyle=paint;
    c.beginPath();
    c.roundRect(-pad,-pad,length+pad*2,width+pad*2,curve);
    c.fill();
  };
  surround(rail,.107,'#181815');
  surround(.14,.102,'#ab8660');
  const wood=c.createLinearGradient(0,-rail,0,width+rail);
  wood.addColorStop(0,'#764732');
  wood.addColorStop(.25,'#4f2e22');
  wood.addColorStop(.8,'#39211b');
  wood.addColorStop(1,'#633b26');
  surround(.137,.099,wood);
  for(let i=0;i<28;i++) {
    c.strokeStyle=i%3 ? '#1c0b051f':'#ffc28a15';
    c.lineWidth=.0015;
    const inset=.055+i*.0028;
    c.beginPath();
    c.roundRect(-inset,-inset,length+2*inset,width+2*inset,inset*.74);
    c.stroke();
  }
  for (let i=1;i<8;i++) {
    if (i===4) continue;
    for (const y of [-.092,width+.092]) disc(c,length*i/8,y,.007,'#e2c896');
    if(i<4) for(const x of [-.092,length+.092]) disc(c,x,width*i/4,.007,'#e2c896');
  }
  surround(.055,.045,'#121b18');
  surround(.047,.04,'#44987e');
  surround(.042,.04,'#1e6957');
  surround(.011,.018,'#092e26');
  const felt=c.createRadialGradient(length/2,width*.39,0,length/2,width*.5,1.58);
  felt.addColorStop(0,'#238564');
  felt.addColorStop(.78,'#11634e');
  felt.addColorStop(1,'#0b493b');
  surround(0,.01,felt);
  c.fillStyle='#062d2590';
  for (let i=0;i<24000;i++) c.fillRect((i*.61803399%1)*length,(i*.3922513%1)*width,.0016,.001);
  c.fillStyle='#c2efdc32';
  c.fillRect(length/4,0,.0015,width);
  c.font='800 .089px Arial';
  c.textAlign='center';
  c.fillStyle='#c2efdc1c';
  c.fillText('Forklik',length/2,width/2+.025);
  for (const p of pockets) {
    disc(c,p.x,p.y,.09,'#28221e');
    disc(c,p.x,p.y,.078,'#aa8052');
    disc(c,p.x,p.y,.074,'#171d19');
    disc(c,p.x,p.y-.004,.066,'#050c0a');
  }
}

function aim(c:Pen,table:PoolTable,angle:number,power:number) {
  const cue=table.balls[0], u=Math.cos(angle), v=Math.sin(angle);
  let d=Infinity;
  if (Math.abs(u)>1e-6) d=((u>0?length-radius:radius)-cue.x)/u;
  if (Math.abs(v)>1e-6) d=Math.min(d,((v>0?width-radius:radius)-cue.y)/v);
  let hit=0;
  for (let i=1;i<table.balls.length;i++) {
    const b=table.balls[i];
    if (b.out) continue;
    const x=b.x-cue.x, y=b.y-cue.y;
    const along=x*u+y*v, lateral=x*v-y*u;
    if (along<=0 || Math.abs(lateral)>=2*radius) continue;
    const dist=along-Math.sqrt(4*radius**2-lateral**2);
    if (dist<d) { hit=i; d=dist; }
  }
  const x=cue.x+d*u, y=cue.y+d*v;
  c.save();
  c.strokeStyle=hit && hit!==table.target?'#ff9981':'#f7ffefbf';
  c.lineWidth=.003;
  c.setLineDash([.02,.013]);
  c.beginPath();
  c.moveTo(cue.x,cue.y);
  c.lineTo(x,y);
  c.stroke();
  c.setLineDash([]);
  c.beginPath();
  c.arc(x,y,radius,0,Math.PI*2);
  c.stroke();
  if(hit) {
    const b=table.balls[hit];
    c.beginPath();
    c.moveTo(b.x,b.y);
    c.lineTo(b.x+(b.x-x)*3,b.y+(b.y-y)*3);
    c.stroke();
  }
  c.translate(cue.x,cue.y);
  c.rotate(angle);
  c.translate(-radius-.012-power*.12,0);
  c.fillStyle='#10251f70';
  c.fillRect(-1.45,.009,1.45,.021);
  c.fillStyle='#dec194';
  c.beginPath();
  c.moveTo(0,-.006);
  c.lineTo(-1.45,-.019);
  c.lineTo(-1.45,.019);
  c.lineTo(0,.006);
  c.fill();
  c.fillStyle='#282425';
  c.fillRect(-1.45,-.018,.78,.036);
  c.fillStyle='#d7a851';
  c.fillRect(-.7,-.018,.012,.036);
  c.fillStyle='#fff7e4';
  c.fillRect(-.025,-.007,.024,.014);
  c.fillStyle='#76bcdb';
  c.fillRect(-.005,-.007,.006,.014);
  c.restore();
}

export function drawPool(c:Pen,bed:HTMLCanvasElement,table:PoolTable,angle:number,power:number,ready:boolean) {
  const scale=bed.width/boardW;
  c.resetTransform();
  c.clearRect(0,0,bed.width,bed.height);
  c.drawImage(bed,0,0);
  c.setTransform(scale,0,0,scale,rail*scale,rail*scale);
  if (ready) aim(c,table,angle,power);
  table.balls.forEach(({x,y,out},i)=>{
    if(out) return;
    disc(c,x+.005,y+.009,radius*1.06,'#00181286');
    disc(c,x,y,radius,i===9?'#fbf4df':colors[i]);
    if(i===9) {
      c.save();
      c.clip();
      c.fillStyle=colors[9];
      c.fillRect(x-radius,y-.017,2*radius,.034);
      c.restore();
    }
    if(i) {
      disc(c,x,y,.015,'#fffbed');
      c.fillStyle='#101a19';
      c.font='bold .024px Arial';
      c.textBaseline='middle';
      c.textAlign='center';
      c.fillText(String(i),x,y+.001);
    }
    const gloss=c.createRadialGradient(x-.011,y-.014,0,x,y,radius);
    gloss.addColorStop(0,'#ffffff85');
    gloss.addColorStop(.42,'#ffffff00');
    gloss.addColorStop(1,'#100e155c');
    disc(c,x,y,radius,gloss);
    disc(c,x-.011,y-.016,.0045,'#ffffffe0');
  });
}
