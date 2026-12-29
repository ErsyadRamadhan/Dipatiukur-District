import { useEffect, useRef } from 'react';
import { multiplayerService } from '../../multiplayer/multiplayerService';
import { useMultiplayerStore } from '../../multiplayer/useMultiplayerStore';
import { soundEngine } from '../../audio/soundEngine';
import { usePool } from '../../lab3d/ForklikRoom';
import { colors, poolTables, type TableId } from '../../lab3d/forklikPool';
import { boardH, boardW, drawPool, rail, surface } from './drawPool';
import './ForklikPool.css';

export default function ForklikPool({id}:{id:TableId}) {
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const ui=dialog.current!;
    const canvas=ui.querySelector('canvas')!;
    const pen=canvas.getContext('2d')!;
    const power=ui.querySelector('input')!;
    const shoot=ui.querySelector<HTMLButtonElement>('.fk-shot')!;
    const status=ui.querySelector('output')!;
    const count=ui.querySelector('small')!;
    const table=poolTables[id-1];
    const bed=document.createElement('canvas');
    const badges=ui.querySelectorAll<HTMLElement>('.fk-balls span');
    let angle=0, frame=0, dirty=true, moving=false, previous=table.last;
    let allowed=false, previousSeat='', checkSeatsAt=0;
    const close=()=>usePool.setState({table:undefined});
    ui.showModal();
    multiplayerService.setPoolSeat(id);
    table.sound=(speed,pocket)=>soundEngine.playPoolHit(speed,pocket);
    const resize=new ResizeObserver(()=>{
      const w=Math.min(2400,Math.round(canvas.clientWidth*Math.min(2,devicePixelRatio)));
      if (!w) return;
      canvas.width=bed.width=w;
      canvas.height=bed.height=Math.round(w*boardH/boardW);
      surface(bed);
      dirty=true;
    });
    resize.observe(canvas);

    function players() {
      const mp=useMultiplayerStore.getState();
      const me=mp.playerId || 'local';
      const seats=[me];
      if(mp.connectionState==='connected') {
        const now=Date.now();
        for(const key in mp.remoteStates) {
          const player=mp.remoteStates[key];
          if(key!==me && player.poolSeat===id &&
              (mp.onlinePlayerIds.includes(key) || now-player.sent_at<6500)) seats.push(key);
        }
      }
      seats.sort();
      const turn=seats.includes(table.turn)?table.turn:seats[0];
      return {me,turn,seats,mp};
    }

    function play() {
      const {me,turn,seats,mp}=players();
      if(table.moving || (!table.winner && turn!==me)) return;
      const next=seats[(seats.indexOf(me)+1)%seats.length];
      const shot=table.makeShot(me,next,mp.username || 'Pemain',angle,Number(power.value)*.055);
      if(table.apply(shot)) {
        if(mp.connectionState==='connected') multiplayerService.sendPoolShot(shot);
        dirty=true;
      }
    }

    function point(e:PointerEvent) {
      if(!allowed) return;
      const rect=canvas.getBoundingClientRect();
      const x=(e.clientX-rect.left)/rect.width*boardW-rail;
      const y=(e.clientY-rect.top)/rect.height*boardH-rail;
      const cue=table.balls[0];
      if(table.foul && (e.shiftKey || placing)) {
        if(table.canPlace(x,y)) {
          cue.x=x;
          cue.y=y;
        }
      } else angle=Math.atan2(y-cue.y,x-cue.x);
      dirty=true;
    }
    let placing=false;
    canvas.onpointerdown=e=>{
      canvas.setPointerCapture(e.pointerId);
      const r=canvas.getBoundingClientRect();
      const cue=table.balls[0];
      placing=!!table.foul && Math.hypot((e.clientX-r.left)/r.width*boardW-rail-cue.x,
        (e.clientY-r.top)/r.height*boardH-rail-cue.y)<.085;
      point(e);
    };
    canvas.onpointermove=e=>{ if(canvas.hasPointerCapture(e.pointerId)) point(e); };
    canvas.onlostpointercapture=()=>{placing=false;};
    shoot.onclick=play;
    power.oninput=()=>{dirty=true;};
    const keys=(e:KeyboardEvent)=>{
      if(e.key==='Tab') return;
      e.stopImmediatePropagation();
      if(e.key==='Escape') { e.preventDefault(); close(); return; }
      if(e.key==='Enter' && e.target instanceof HTMLButtonElement) return;
      if(e.code==='Space' || e.key==='Enter') {
        e.preventDefault();
        if(!e.repeat) play();
      }
      if(!allowed || e.target===power) return;
      if(e.key==='ArrowLeft' || e.key==='ArrowRight') {
        angle+=(e.key==='ArrowLeft' ? -1 : 1)*(e.shiftKey ? .001 : .012);
        dirty=true;
      }
      if(e.key==='ArrowUp' || e.key==='ArrowDown') {
        power.value=String(Number(power.value)+(e.key==='ArrowUp'?2:-2));
        dirty=true;
      }
    };
    window.addEventListener('keydown',keys,true);

    function render(now=0) {
      frame=requestAnimationFrame(render);
      if (!dirty && previous===table.last && moving===table.moving && now<checkSeatsAt) {
        if (moving) drawPool(pen,bed,table,angle,Number(power.value)/100,false);
        return;
      }
      checkSeatsAt=now+180;
      const {me,turn,seats,mp}=players();
      const seat=turn+'|'+seats.length;
      if(previous!==table.last || moving!==table.moving || seat!==previousSeat || dirty) {
        previous=table.last;
        moving=table.moving;
        previousSeat=seat;
        allowed=!moving && !table.winner && turn===me;
        const turnText=turn===me ? (seats.length>1?'Giliranmu · ':'') :
          'Giliran '+(mp.remoteStates[turn]?.username || 'pemain lain')+' · ';
        status.textContent=table.winner ? table.winner+' menang!' :
          moving ? 'Pukulan '+table.last?.name :
          turnText+(table.foul ? table.foul+' · Geser bola putih' : 'Bidik bola '+table.target+' dulu');
        count.textContent=(table.last?.count ?? 0)+' pukulan';
        shoot.disabled=!allowed && !table.winner;
        power.disabled=!allowed;
        shoot.textContent=table.winner?'Main lagi':'Pukul';
        ui.querySelector('b')!.textContent=power.value+'%';
        badges.forEach((el,i)=>{
          el.classList.toggle('sunk',table.balls[i+1].out);
          el.classList.toggle('target',!moving && table.target===i+1);
        });
        dirty=true;
      }
      if(dirty || moving) {
        drawPool(pen,bed,table,angle,Number(power.value)/100,allowed);
        dirty=false;
      }
    }
    render();
    return ()=>{
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener('keydown',keys,true);
      multiplayerService.setPoolSeat();
      table.sound=undefined;
      ui.close();
    };
  },[id]);
  return <dialog ref={dialog} className="fk-pool" aria-label="Biliar Forklik" onCancel={()=>usePool.setState({table:undefined})}>
    <header>
      <strong>Forklik <i>9-BALL</i></strong>
      <div className="fk-balls">{colors.slice(1).map((color,i)=>
        <span key={i} style={{backgroundColor:color}}>{i+1}</span>)}</div>
      <button onClick={()=>usePool.setState({table:undefined})}>Keluar</button>
    </header>
    <section><span>Meja 0{id}</span><output aria-live="polite"/><small/></section>
    <canvas aria-label="Sentuh meja untuk membidik. Panah kiri dan kanan mengatur arah."/>
    <footer>
      <label>Daya <input type="range" min="4" max="100" defaultValue="72"/><b/></label>
      <button className="fk-shot">Pukul</button>
    </footer>
    <p>Ketuk meja untuk membidik · Masukkan bola 9 dengan pukulan sah untuk menang</p>
  </dialog>;
}
