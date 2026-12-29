import { CODES, INKS } from './cable';
import { Practice, socket } from './practice';
import { blue, chalk, dark, mint, steel, Surface, yellow } from './workSurface';

const housing='#ede9d9';
function led(s:Surface,x:number,y:number,z:number,on:boolean){
  s.disc(x,y,z,7,3,'#091516');
  s.disc(x,y,z+3,5.4,3,on?'#64ff78':'#235242',on?'led':'plastic');
  if(on)s.disc(x-1,y+1,z+5,2.4,1,'#e1ffd5','led');
}
function jack(s:Surface,x:number){
  s.box(x,32,41,76,51,15,steel,5,'metal');
  s.box(x,30,48,63,39,8,'#090f11',3);
  s.box(x,9,51,24,12,6,dark);
  for(let i=0;i<8;i++)s.box(x-22.75+i*6.5,41,53,3,16,3,yellow,1,'metal');
}
function toggle(s:Surface,x:number,y:number,on:boolean){
  s.box(x,y,41,62,19,7,dark,4);
  s.box(x+(on?15:-15),y,47,27,19,9,on?mint:steel,4);
  for(let i=-1;i<=1;i++)s.box(x+(on?15:-15)+5*i,y,52,2,13,1,dark);
  s.label('0',x-45,y,44,15);
  s.label('I',x+45,y,44,15);
}
export function instruments(s:Surface,m:Practice) {
  const dragging=m.drag?.action==='plug';
  const active=m.powered&&m.onTester&&!dragging;
  const link=m.linked&&!dragging;
  for (const remote of [false,true]){
    const x=remote?socket.remote:socket.master, w=remote?158:208;
    s.ao(x,116,w,244);
    s.box(x,117,21,w,238,39,housing,13);
    s.box(x,134,39,w-26,181,6,'#273238',4);
    s.label(remote?'REMOTE':'MASTER',x,207,44,15);
    if(!remote)toggle(s,x,179,m.powered);
    else s.label('8P8C',x,176,44,13,steel);
    for(let i=0;i<8;i++){
      const dx=i<4?-34:29, y=143-i%4*21;
      const lit=remote?active && m.map[m.tick]===i+1:m.powered&&m.tick===i;
      s.label(String(i+1),x+dx-7,y,44,16);
      led(s,x+dx+13,y,46,lit);
    }
    jack(s,x);
  }
  const x=socket.pc;
  s.ao(x,114,195,244);
  s.box(x,117,20,193,238,36,dark,10,'metal');
  s.box(x,112,38,173,199,4,'#444d51',4,'metal');
  s.label('PC    /   LAN',x,186,43,15);
  for(let i=0;i<11;i++)s.box(x-66+i*13,150,43,6,24,5,dark,2);
  for(const j of [-1,1]){
    s.box(x+j*34,112,42,44,16,8,steel,2,'metal');
    s.box(x+j*34,112,47,38,11,4,dark);
    s.box(x+j*34,114,49,33,4,1,blue);
    s.screw(x+j*79,213,39,5);
  }
  s.label('LINK',x-16,76,43,13);led(s,x+24,76,45,link);
  jack(s,x);
  const b=socket.switch;
  s.ao(b,111,211,232);
  s.box(b,113,18,214,233,35,'#205b8a',9,'metal');
  s.label('SWITCH   /   100 TX',b,211,39,14);
  s.label('AUTO MDI-X',b,181,39,13);
  toggle(s,b,151,m.autoMdix);
  for(let i=0;i<4;i++){
    const left=b-66+44*i;
    s.box(left,111,38,35,27,5,steel,2,'metal');
    s.box(left,111,41,29,22,3,dark);
    for(let j=0;j<8;j++)s.box(left-10+j*3,117,43,1,8,2,yellow);
  }
  s.label('LINK',b-16,74,39,13);led(s,b+24,74,41,link);
  jack(s,b);
  const a=m.plug(0),c=m.plug(1);
  const bottom=-225;
  s.tube([[a.x,a.y-38,44],[a.x,a.y-95,40],[a.x*.76,bottom,15],[(a.x+c.x)/2,bottom+7,14],
    [c.x*.76,bottom,15],[c.x,c.y-95,40],[c.x,c.y-38,44]],13,blue,48);
  for(const i of [0,1] as const){
    const {x,y}=m.plug(i);
    const z=dragging && m.drag!.id===i?87:61;
    s.ao(x,y-13,60,87);
    s.box(x,y-2,z,59,85,35,'#ceeafb',6,'clear');
    s.box(x,y-43,z-7,36,44,22,blue,5);
    for(let j=0;j<8;j++){
      const wire=m.ends[i].pins[j];
      s.box(x-21+j*6,y-3,z+7,5,57,6,wire%2 ? INKS[wire>>1] : chalk);
      s.box(x-21+j*6,y+26,z+13,4,21,6,'#edb842',1,'metal');
    }
    for (const j of [-1,1])s.box(x+j*28,y,z+15,3,77,6,chalk);
    s.box(x,y-40,z+11,37,29,9,dark,4);
    s.label(String(i+1),x,y-40,z+16,17);
    if(!m.plugs[i]&&m.guided&&!dragging)s.label('↑',x,y+68,2,28,mint);
    if(!m.plugs[i]&&!dragging){
      const sx=i?347:-347;
      s.label('UJUNG '+(i+1),sx,-93,1,15,chalk);
      for(let j=0;j<8;j++){
        const id=m.ends[i].pins[j];
        s.label(CODES[id],sx-107+30*j,-128,1,14,id%2?chalk:mint);
      }
    }
  }
}
