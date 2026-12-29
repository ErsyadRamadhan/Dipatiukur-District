import { CODES, INKS, NICK, PRESSED, SCORE, SEATED } from './cable';
import { clamp, pinX, point, Practice } from './practice';
import { blue, chalk, dark, mint, red, steel, Surface, yellow, type Vec } from './workSurface';
import { instruments } from './instruments';

const copper = '#e59452', gold='#f5b83b', glass='#b8e4ef';
function conductor(s:Surface, id:number, points:Vec[], radius:number){
  const color=INKS[id>>1];
  s.tube(points,radius,id%2?color:'#f3f1dc',32);
  if(!(id%2))s.tube(points.map(([x,y,z])=>[x,y,z+radius*.87]),radius*.31,color,32);
}
function marks(s:Surface,x:number,y:number,w:number,h:number,col=mint){
  for(const sx of [-1,1]) for(const sy of [-1,1]){
    s.box(x+(w/2-10)*sx,y+h/2*sy,1,22,3,1,col,0,'ink');
    s.box(x+w/2*sx,y+(h/2-10)*sy,1,3,22,1,col,0,'ink');
  }
}
function arrow(s:Surface,x:number,y:number,a=0,col=mint,z=2){
  const dx=Math.cos(a),dy=Math.sin(a);
  for(const side of [-1,1]){
    s.box(x+dy*side*6,y-dx*side*6,z,20,4,1,col,0,'ink',a+side*.7);
  }
}
function smallPlug(s:Surface,x:number,y:number){
  s.ao(x,y,32,61);
  s.box(x,y,10,30,55,18,glass,3,'clear');
  s.box(x,y-8,3,13,41,4,steel,1);
  for(let i=0;i<8;i++)s.box(x-10.5+i*3,y+15,18,1.9,17,4,gold,0,'metal');
  for(const j of [-1,1])s.box(x+14*j,y,17,2,54,2,chalk);
}
function inventory(s:Surface,m:Practice){
  s.ao(-343,100,226,220);
  s.box(-343,116,35,221,143,44,dark,10,'rubber');
  s.box(-343,118,57,198,117,3,'#0a3035',3);
  for(let i=0;i<5;i++) s.box(-371+14*i,129,61,7,9+7*i,1,mint,0,'ink');
  s.label('LAB UNIKOM',-343,87,62,17);
  s.box(-343,29,22,44,34,22,steel,4,'metal');
  s.box(-343,12,9,122,24,17,graphite,5);
  s.box(-343,-19,14,212,38,26,graphite,4);
  s.disc(-258,-19,28,5,2,mint,'led');
  for(let i=0;i<12;i++)s.box(-426+i*7,-19,28,3,21,1,dark);
  s.ao(-37,143,252,110);
  s.box(-37,146,17,252,97,28,'#265686',6,'metal');
  s.label('Fast Ethernet     8 PORT',-37,164,33,14);
  for(let i=0;i<8;i++){
    const x=-132+i*27;
    s.box(x,123,33,23,18,3,steel);
    s.box(x,123,35,19,14,3,dark);
    s.box(x,137,34,5,3,2,i===0?mint:dark);
  }
  s.ao(294,147,260,165);
  for (const i of [0,1]){
    const x=239+120*i;
    s.box(x,147,15,i?94:133,154,27,'#f4efdd',8);
    s.box(x,149,29,i?79:118,118,3,graphite,3);
    s.label(i?'REMOTE':'MASTER',x,186,32,11);
    for(let j=0;j<8;j++){
      s.disc(x-12,169-9*j,32,3,2,'#488875');
      s.label(String(j+1),x+5,169-9*j,32,9);
    }
    s.box(x,81,30,30,17,3,dark);
  }
  // Pivot, steel jaws, return spring and rubber sleeves.
  s.ao(-345,-135,237,179);
  for(const dir of [-1,1]){
    s.box(-363,-137+dir*21,16,157,23,16,steel,4,'metal',dir*.26);
    s.box(-386,-137+dir*29,19,142,32,21,dark,8,'rubber',dir*.26);
    s.box(-386,-137+dir*29,31,110,13,5,yellow,2,'plastic',dir*.26);
  }
  s.box(-273,-137,25,101,96,25,graphite,10,'metal');
  s.box(-258,-137,38,37,40,3,dark);
  s.screw(-298,-137,41,10);
  s.label('8P',-259,-137,42,14);
  s.box(207,-184,11,167,35,19,yellow,7);
  s.loop(122,-184,16,22,yellow);
  s.box(235,-180,24,25,25,6,steel,3,'metal');
  s.screw(254,-184,28,5);
  for(let i=0;i<3;i++) smallPlug(s,347+i*43,-178);
  s.ao(-67,-76,226,226);
  for(let k=0;k<5;k++) s.loop(-67,-79,11+k*7,85+k*4,blue);
  s.ao(319,-68,128,89);
  s.box(319,-68,9,128,89,16,graphite,8,'metal');
  for(const dir of [-1,1]){
    s.box(319,-68+dir*27,21,110,20,21,steel,4,'metal');
    for(const hx of [-1,1])s.screw(319+hx*42,-68+dir*27,33,4);
  }
  s.label('UTP',319,-67,18,14);
  const placing=m.drag?.action==='pick';
  const p=placing?{...m.drag!.p}:point(78,-79);
  if(placing && Math.abs(p.x-319)<91 && Math.abs(p.y+76)<86){
    p.x=319; p.y=-76;
  }
  s.tube([[-146,-122,12],[-88,-171,23],[5,-137,38],[47,-89,42],[p.x,p.y,51]],8,blue);
  s.disc(p.x,p.y,56,7,5,chalk);
  if(m.guided){
    marks(s,319,-62,144,100);
    arrow(s,200,-65);
    marks(s,78,-70,65,60,yellow);
  }
}
const graphite='#344049';
function stripper(s:Surface,m:Practice){
  const d=m.drag;
  const loose=m.stage==='strip';
  const peel=m.stage==='peel'?m.amount:0;
  const shift=peel*252;
  const press=m.stage==='score'?m.amount:m.stage==='peel'?.67:0;
  const x=loose?(d?d.p.x-d.start.x-250:-250):shift;
  const offsetY=loose?(d?d.p.y-d.start.y+126:126):0;
  s.ao(-154,0,662,63);
  s.tube([[-1140,-174,32],[-540,-59,32],[-363,-9,32],[-184,0,32],[0,0,32]],30,blue);
  s.label('CAT 5e   •   U/UTP    24 AWG',-265,-6,62,14,'#bdd8ee');
  if(peel>0){
    for(let pair=0;pair<4;pair++)for(let j=0;j<2;j++){
      const p:Vec[]=[];
      for(let n=0;n<=26;n++){
        const a=n*.75+j*Math.PI;
        p.push([n*9.12,(pair-1.5)*12+4*Math.sin(a),32+4*Math.cos(a)]);
      }
      conductor(s,2*pair+j,p,4);
    }
  }
  s.tube([[shift,0,32],[shift+238,0,32]],30,blue,6);
  s.box(shift+237,0,35,3,47,24,'#153953');
  if(loose) {
    s.box(0,0,63,4,58,1,chalk);
    if(m.guided) {marks(s,0,0,86,102);arrow(s,-57,82,-.65);}
  }
  const snapped=loose&&d!==null&&Math.abs(x+91)<115&&Math.abs(offsetY)<68;
  const y=snapped?0:offsetY;
  const cx=snapped?0:x+(loose?91:0);
  const gap=press*81;
  const bodyZ=loose?78:68;
  s.ao(cx-106,y,321,140);
  s.box(cx-116,y-44,bodyZ,343,47,25,yellow,11);
  s.box(cx-120,y-45,bodyZ+14,242,26,4,graphite,2);
  s.label('STRIP   /   CAT 5e',cx-119,y-45,bodyZ+17,15,chalk);
  s.box(cx,y-33,bodyZ+16,60,30,9,steel,4,'metal');
  s.box(cx,y+57-gap,bodyZ+9,36,27,12,steel,3,'metal');
  s.box(cx-111,y+90-gap,bodyZ+18,348,52,31,yellow,12);
  for(let i=0;i<9;i++)s.box(cx-248+13*i,y+91-gap,bodyZ+34,6,27,3,dark,1,'rubber');
  s.screw(cx+20,y+89-gap,bodyZ+36,9);
  if(!loose){
    s.box(cx-44,y+17,bodyZ+25,14,132,8,steel,3,'metal');
    s.box(cx+43,y+17,bodyZ+25,14,132,8,steel,3,'metal');
  }
  if(m.stage==='score'){
    s.label('KEDALAMAN PISAU',299,138,2,17);
    for(const [from,to,color] of [[0,SCORE,steel],[SCORE,NICK,m.guided?mint:steel],[NICK,1,m.guided?red:steel]] as const)
      s.box(318,94-(from+to)*105,3,19,210*(to-from)-2,3,color,0,'ink');
    for(let i=0;i<=10;i++)s.box(340,94-i*21,3,i%5?9:21,2,1,chalk);
    arrow(s,289,94-210*press,0,yellow);
    if(m.guided) arrow(s,-190,-102,-Math.PI/2);
  }
  if(m.stage==='peel' && m.guided)for(const dx of [100,125,150])arrow(s,dx+shift,-102);
  if(loose)s.label('30 mm',119,-66,2,18);
}
const tips=[174,184,167,183,174,181,192,166];
function comb(s:Surface,m:Practice){
  const progress=m.drag?.action==='trim'?m.amount:0;
  s.ao(0,110,815,78);
  s.box(0,112,10,777,72,16,graphite,6);
  for(let i=0;i<8;i++){
    const x=pinX(i);
    s.box(x,112,20,42,72,8,dark,4);
    s.box(x-28,112,21,12,72,9,steel,3,'metal');
    s.box(x+28,112,21,12,72,9,steel,3,'metal');
    s.label(String(i+1),x,224,1,23,chalk);
    if(m.guided && m.end.pins[i]<0)arrow(s,x,118,Math.PI/2,mint,26);
  }
  const bladeX=-396+progress*798;
  for(let i=0;i<8;i++){
    const pin=m.end.pins.indexOf(i);
    const p=m.wire(i);
    const held=m.drag?.action==='sort'&&m.drag.id===i;
    const lift=held?81:pin>=0?33:28;
    const blend=held?clamp((p.y+21)/130):pin<0?0:1;
    const broken=m.end.cut===i;
    const points:Vec[]=[];
    for(let j=0;j<=19;j++){
      const u=j/19, t=u*u*(3-2*u);
      const twist=(1-blend)*Math.min(1,(1-u)*4)*11;
      const phase=i*Math.PI+u*15;
      const spread=(i%2?37:-37)*(1-blend)*t*(1-clamp((u-.74)/.26));
      points.push([(Math.floor(i/2)-1.5)*27*(1-t)+p.x*t-spread+twist*Math.sin(phase), -196+(p.y+196)*u, 43+(lift-43)*t+twist*Math.cos(phase)+i*1.4]);
    }
    const tip=pin>=0 && !held ? (bladeX>p.x?155:tips[i]) : p.y+15;
    if(!held)points.push([p.x,tip,lift+i*1.4]);
    conductor(s,i,broken?points.slice(4):points,10);
    if(broken)conductor(s,i,points.slice(0,3),10);
    s.disc(p.x,tip,lift+i*1.4+2,6,6,copper,'metal');
    s.disc(p.x,p.y,lift+i*1.4+13,24,6,dark,'rubber');
    s.label(CODES[i],p.x,p.y,lift+i*1.4+17,18,chalk);
  }
  s.tube([[0,-940,52],[0,-194,52]],56,blue,6);
  if(m.canTrim){
    s.box(bladeX,155,68,28,45,9,steel,3,'metal');
    s.box(bladeX,184,82,81,49,22,yellow,7);
    s.box(bladeX,175,95,37,12,3,dark,2);
    if(m.guided)arrow(s,bladeX+1,193,0,dark,95);
  }
}
function connector(s:Surface,m:Practice){
  const proc=m.stage==='crimp', done=m.stage==='done';
  const pressure=done?m.end.pressure:proc?m.amount:0;
  const tip=-22+218*m.depth;
  const base=tip-143;
  s.ao(0,105,296,232);
  s.box(0,113,10,255,219,15,'#699491',6);
  s.box(0,126,18,216,177,4,'#103135');
  s.box(0,-1,12,91,53,12,glass,4,'clear');
  s.tube([[0,-940,54],[0,base,54]],67,blue,7);
  s.label('CAT 5e',0,base-67,123,20,'#c8e6f4');
  for(let i=0;i<8;i++){
    const x=(i-3.5)*25;
    const id=m.end.pins[i], damaged=m.end.cut===id;
    if(i<7)s.box(x+12.5,131,31,2,164,25,'#9daeb4');
    conductor(s,id,[[x*.55,base+(damaged?22:0),46],[x,base+54,44],[x,base+104,44],[x,tip,44]],10);
    s.box(x,tip,46,11,5,4,copper,1,'metal');
    const latched=pressure>=PRESSED-(7-i)*.055;
    const z=latched?59:73-pressure*10;
    s.box(x,latched?197:205,z,15,43,9,gold,3,'metal');
    s.box(x,latched?180:188,z,8,15,6,latched?'#be741d':gold,1,'metal');
    if(!proc)s.label(String(i+1),x,248,31,15);
  }
  s.box(0,119,69,248,226,9,glass,4,'clear');
  for(const side of [-1,1]){
    s.box(side*122,119,51,17,234,71,glass,6,'clear');
    s.box(side*127,115,84,3,226,2,'#ddf1fc');
    s.box(side*93,56,72,28,51,14,glass,4,'clear');
  }
  s.box(0,227,69,250,8,11,glass,3,'clear');
  s.box(0,22,126,206,26,10,glass,4,'clear');
  s.box(0,24,132,200,3,3,'#daeeff');
  if(!proc && !done && m.guided){
    arrow(s,-159,SEATED*218-22,0,mint);
    arrow(s,-158,tip,0,yellow);
    if(m.depth<.96)arrow(s,1,-180,Math.PI/2,chalk,131);
  }
  if(done){
    s.label('8P8C',-301,123,2,19);
    s.label('RJ45',-301,87,2,25);
    return;
  }
  if(!proc && m.depth<.54)return;
  const dragging=m.drag?.action==='tool';
  const approach=dragging?clamp(1-Math.abs(m.drag!.p.x)/300):0;
  const dx=proc?0:dragging?m.drag!.p.x*.68:209;
  const dy=proc?0:dragging?(m.drag!.p.y-92)*.6:0;
  const k=proc?1:.57+.43*approach;
  const bx=(x:number)=>dx+x*k,by=(y:number)=>dy+y*k;
  const bar=(x:number,y:number,z:number,w:number,h:number,d:number,col:string,a=0)=>{
    s.box(bx(x),by(y),z,w*k,h*k,d,col,6,col===steel?'metal':'plastic',a);
  };
  // Opposing dies with a clear inspection slot. Handles share the pivot.
  bar(6,97,128,343,44,27,graphite);
  bar(-147,155,125,39,154,31,graphite);
  bar(149,155,126,43,154,32,graphite);
  bar(0,227-pressure*38,129,276,39,22,steel);
  for(let i=0;i<8;i++)bar((i-3.5)*25,201-pressure*38,130,12,20,10,steel);
  bar(163,55,129,78,126,29,graphite);
  s.screw(bx(165),by(54),149,17*k);
  s.disc(bx(165),by(9),148,7*k,4,pressure>=PRESSED?mint:'#121712','led');
  s.label('8P   •   CAT 5e / 6',bx(0),by(91),143,18*k);
  for(const top of [true,false]){
    const a=top?.16:-.72+pressure*.64;
    const grip=(d:number,z:number,w:number,h:number,c:string)=>bar(167+d*Math.cos(a),54+d*Math.sin(a),z,w,h,20,c,a);
    grip(142,114,294,39,steel);
    grip(183,129,205,58,dark);
    grip(185,140,179,33,top?'#196bb5':yellow);
    for(let i=0;i<5;i++)grip(207+i*12,151,5,24,dark);
  }
  if(m.guided && !proc)arrow(s,176,82,Math.PI,yellow);
  if(m.guided && proc)arrow(s,359,-176,Math.PI/2);
}
export function drawBench(s:Surface,m:Practice){
  s.begin();
  switch(m.stage){
    case 'pick':inventory(s,m);break;
    case 'strip':case 'score':case 'peel':stripper(s,m);break;
    case 'sort':case 'trim':comb(s,m);break;
    case 'insert':case 'crimp':case 'done':connector(s,m);break;
    case 'test':instruments(s,m);break;
  }
  s.finish();
}
