import { useEffect, useRef, useState } from 'react';
import { Cable, X, RotateCcw, ChevronRight, Scissors, Check, ArrowRight } from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';
import { stepName } from '../../lab3d/utp/practice';
import { getDesk } from '../../lab3d/utp/desk';
import type { WorkstationId } from '../../store/workstationRegistry';
import { CODES, INKS, T568, grade, wireName, type Side, type Task } from '../../lab3d/utp/cable';
import { Surface } from '../../lab3d/utp/workSurface';
import { drawBench } from '../../lab3d/utp/drawBench';
import './CableBench.css';

const close = () => useLabStore.getState().leaveWorkstation();
const names = { straight:'Straight-through', cross:'Crossover' };
const steps = ['pick','strip','score','peel','sort','insert','crimp','done'];
export default function CableBench({pcId,readOnly}: {pcId: WorkstationId; readOnly: boolean}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const redraw=useRef<()=>void>(()=>{});
  const [,render]=useState(0);
  const [confirm,setConfirm]=useState<'new'|'cut'|null>(null);
  const [error,setError]=useState(false);
  const desk=getDesk(pcId);
  const m=desk.practice;

  useEffect(()=>{
    const modal=dialog.current!, el=canvas.current!;
    const previous=document.activeElement;
    modal.showModal();
    const keyboard=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){
        e.preventDefault();
        if(!readOnly && m.drag){m.cancel();desk.publish();redraw.current();}
        else close();
      }
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown',keyboard,true);
    let surface:Surface | undefined;
    let frame=0, pointer:number|null=null;
    const paint=()=>{
      frame=0;
      if(surface)drawBench(surface,m);
    };
    const request=()=>{if(!frame)frame=requestAnimationFrame(paint);};
    const sync=()=>{render(v=>v+1);request();};
    redraw.current=sync;
    const off=desk.subscribe(kind=>{if(kind==='remote')sync();});
    const observer=new ResizeObserver(()=>{surface?.resize();request();});
    const down=(e:PointerEvent)=>{
      if(readOnly || pointer!==null || e.button!==0 || !surface)return;
      if(m.start(surface.pointer(e))){
        e.preventDefault();
        pointer=e.pointerId; el.setPointerCapture(pointer);
        el.style.cursor='grabbing';desk.publish('preview');sync();
      }
    };
    const move=(e:PointerEvent)=>{
      if(readOnly || !surface)return;
      const p=surface.pointer(e);
      if(m.drag && e.pointerId===pointer){
        m.move(p);desk.publish('preview');request();
      } else if(pointer===null) el.style.cursor=m.hit(p)?'grab':'default';
    };
    const end=(e:PointerEvent)=>{
      if(e.pointerId!==pointer || !surface)return;
      pointer=null;
      if(e.type==='pointerup') m.release(surface.pointer(e));
      else m.cancel();
      el.style.cursor='default';desk.publish();sync();
    };
    const lost=(e:Event)=>{e.preventDefault();setError(true);};
    try{
      surface=new Surface(el);paint();observer.observe(el);
    }catch(err){
      console.error('UTP bench',err);
      setError(true);
    }
    el.addEventListener('pointerdown',down);
    el.addEventListener('pointermove',move);
    el.addEventListener('pointerup',end);
    el.addEventListener('lostpointercapture',end);
    el.addEventListener('webglcontextlost',lost);
    return ()=>{
      el.removeEventListener('pointerdown',down);
      el.removeEventListener('pointermove',move);
      el.removeEventListener('pointerup',end);
      el.removeEventListener('lostpointercapture',end);
      el.removeEventListener('webglcontextlost',lost);
      window.removeEventListener('keydown',keyboard,true);
      observer.disconnect();cancelAnimationFrame(frame);
      off();
      if(!readOnly)m.cancel();
      surface?.dispose();modal.close();
      if(previous instanceof HTMLElement) previous.focus({preventScroll:true});
    };
  },[m,desk,readOnly]);

  useEffect(()=>{
    if(readOnly||!m.testing||!m.powered)return;
    const t=window.setInterval(()=>{
      if(document.hidden || m.drag)return;
      const wasReady=m.ready;
      m.scan();desk.publish(!wasReady&&m.ready?'local':'preview');redraw.current();
    },420);
    return ()=>window.clearInterval(t);
  },[m,m.testing,m.powered,desk,readOnly]);

  const change=(fn:()=>void)=>{
    if(readOnly||m.drag)return;
    fn();desk.publish();setConfirm(null);redraw.current();
  };
  const tab=(side:Side|'test')=>change(()=>m.show(side));
  const active=m.testing?'test':m.side;
  const sorted=m.stage==='sort'&&m.canTrim;
  const pass=m.ready&&grade(m.ends,m.task);
  return <dialog className="utp" ref={dialog} aria-label="Praktikum kabel UTP dan RJ45"
    onCancel={e=>{e.preventDefault();close();}} data-testid="utp-bench">
    <header>
      <div className="utp-brand"><Cable size={26}/><div><small>LAB UNIKOM / {pcId}{readOnly?' · HANYA LIHAT':''}</small><h1>KABEL UTP <span>RJ45</span></h1></div></div>
      <div className="utp-menu">
        {!readOnly&&<button onClick={()=>desk.setMode('pc')} data-testid="desk-pc">Mode PC</button>}
        <select disabled={readOnly} aria-label="Target kabel" value={m.task} onChange={e=>change(()=>{m.task=e.target.value as Task;})}>
          <option value="straight">Straight-through</option><option value="cross">Crossover</option>
        </select>
        <select disabled={readOnly} aria-label="Mode praktikum" value={m.guided?'guide':'solo'} onChange={e=>change(()=>{m.guided=e.target.value==='guide';})}>
          <option value="guide">Panduan</option><option value="solo">Mandiri</option>
        </select>
        {!readOnly&&<button aria-label="Kabel baru" title="Kabel baru" onClick={()=>setConfirm('new')}><RotateCcw size={18}/></button>}
        <button aria-label="Kembali ke lab" title="Kembali ke lab (Esc)" onClick={close}><X size={21}/></button>
      </div>
    </header>
    <nav aria-label="Tahap pekerjaan">
      {([0,1,'test'] as const).map(k=><button key={k} aria-pressed={active===k}
        disabled={readOnly||(k==='test'?!m.complete:k===1&&m.ends[0].stage!=='done'&&m.ends[1].stage!=='done')}
        onClick={()=>tab(k)}>{k==='test'?'Tester & jaringan':'Ujung '+(k+1)}
        {k!=='test'&&m.ends[k].stage==='done'&&<Check size={15}/>}</button>)}
      {!readOnly&&!m.testing && m.stage!=='pick'&&<button className="utp-cut" onClick={()=>setConfirm('cut')}><Scissors size={16}/>Potong ulang</button>}
    </nav>
    <div className="utp-work">
      <canvas ref={canvas} aria-label="Meja kerja 3D. Seret alat, kawat, dan kepala konektor."/>
      {error&&<div className="utp-prompt">WebGL tidak tersedia. Tutup meja dan buka kembali.<button onClick={close}>Kembali</button></div>}
      {confirm&&<div role="alertdialog" aria-label="Konfirmasi" className="utp-prompt">
        <strong>{confirm==='new'?'Ganti dengan kabel baru?':'Potong dan ulangi ujung '+(m.side+1)+'?'}</strong>
        <p>{confirm==='new'?'Kedua ujung dan hasil uji akan dihapus.':'Ujung lainnya tetap utuh. Konektor bekas akan dibuang.'}</p>
        <div><button onClick={()=>setConfirm(null)}>Batal</button>
        <button className="utp-next" onClick={()=>change(()=>m.reset(confirm==='new'?undefined:m.side))}>{confirm==='new'?'Ganti kabel':'Potong'}</button></div>
      </div>}
    </div>
    <footer>
      {m.guided && m.stage!=='test' && <div className="utp-standard">
        <button title="Pilih standar ujung pertama" disabled={m.side!==0} onClick={()=>change(()=>{m.first=m.first==='B'?'A':'B';})}>
          T568{m.spec}{m.side===0&&<ChevronRight size={14}/>}</button>
        <div>{T568[m.spec].map((id,i)=><span key={id} title={wireName(id)}>
          <b>{i+1}</b><i style={{background:INKS[id>>1],borderBlock:id%2?'none':'3px solid #fff'}}/>{CODES[id]}</span>)}</div>
      </div>}
      {m.testing&&<div className="utp-readout">
        <strong>{m.result || (m.powered?'MASTER  '+(m.tick+1):'TESTER OFF')}</strong>
        <div>{m.map.map((pin,i)=><span key={i} className={m.powered&&m.onTester&&m.tick===i?'lit':''}>
          {i+1}<ArrowRight size={12}/>{m.scanned&(1<<i)?pin??'×':'–'}</span>)}</div>
      </div>}
      <div className="utp-line">
        <div className="utp-copy" aria-live="polite">
          <strong>{m.testing ? (pass?'Sesuai target':names[m.task]) :
            m.guided?String(steps.indexOf(m.stage)+1).padStart(2,'0')+' / '+stepName[sorted?'trim':m.stage]:names[m.task]+' · Ujung '+(m.side+1)}</strong>
          {m.guided&&<span>{m.testing&&m.ready?m.report+' '+m.help:m.help}</span>}
          {!m.guided&&m.testing&&m.ready&&!pass&&<span>Belum sesuai target.</span>}
        </div>
        {!readOnly&&!m.testing&&m.stage==='done'&&<button className="utp-next" onClick={()=>tab(m.complete?'test':m.side?0:1)}>
          {m.complete?'Uji kabel':'Ujung '+(m.side?1:2)} <ArrowRight size={18}/></button>}
        {!readOnly&&m.stage==='crimp'&&<button onClick={()=>change(()=>{m.end.stage='insert';m.notice='';})}>Lepas tang</button>}
      </div>
    </footer>
  </dialog>;
}
