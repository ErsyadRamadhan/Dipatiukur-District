import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Banknote, Check, Fuel, Minus, Plus, X } from 'lucide-react';
import { formatCash, fuelCost, liters, parseLiters, RUPIAH_PER_LITER } from '../../lab3d/vehicleFuel';
import { useFuelStore } from '../../store/useFuelStore';

const button = 'inline-flex shrink-0 items-center justify-center rounded-[3px] border border-white/20 bg-white/5 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-amber-400 cursor-pointer disabled:opacity-35 disabled:cursor-default';
const stages = { prepare: 'Petugas menyiapkan pompa', fill: 'Mengisi bensin', pay: 'Membayar tunai', done: 'Lunas' };

export function FuelDialog({ label }: { label: string }) {
  const { pump, ml, capacityMl, service, cancel, confirm } = useFuelStore();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const room = capacityMl - ml;
  const [value, setValue] = useState(() => liters(Math.min(room, 1000)));
  const amount = parseLiters(value, room);
  const selecting = service?.phase === 'select';

  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal?.();
    if (!dialog.open) dialog.setAttribute('open', '');
    if (!window.matchMedia?.('(pointer: coarse)').matches) inputRef.current?.select();
    return () => dialog.close?.();
  }, []);
  useEffect(() => {
    if (!selecting) dialogRef.current?.focus();
  }, [selecting]);

  if (!service || !pump) return null;
  const { phase, deliveredMl, requestedMl } = service;
  const step = (delta: number) => setValue(liters(Math.min(room, Math.max(Math.min(1000, room), (amount ?? 0) + delta))));
  const paid = phase === 'done';
  return createPortal(
    <dialog
      ref={dialogRef}
      aria-label={selecting ? 'Isi bensin' : 'Layanan SPBU'}
      onCancel={e => { e.preventDefault(); cancel(); }}
      onKeyDown={e => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); cancel(); }
      }}
      className="fixed inset-0 z-[100] m-0 h-dvh w-screen max-w-none max-h-none overflow-y-auto border-0 p-0 bg-transparent text-slate-50 app-ui backdrop:bg-transparent focus:outline-none"
    >
      {phase === 'select' ? (
        <div className="min-h-full flex items-center justify-center p-3 bg-black/45">
          <form onSubmit={e => { e.preventDefault(); if (amount) confirm(amount); }}
            className="w-full max-w-[380px] rounded-[5px] bg-[#10141b] shadow-2xl border border-white/15 overflow-hidden">
            <div className="flex items-center justify-between pl-5 pr-2 py-1.5 border-b border-white/10">
              <span className="flex items-center gap-2 text-[11px] tracking-wider font-bold uppercase">
                <Fuel size={16} className="text-amber-400" /> Pertamina {pump.station}
                <span className="text-slate-400">· Pompa {pump.number}</span>
              </span>
              <button type="button" onClick={cancel} aria-label="Batal" className="grid size-10 place-items-center text-slate-300 hover:text-white cursor-pointer"><X size={18}/></button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-xl font-bold">Isi bensin</h2>
                  <span className="text-xs text-slate-300">{label}</span>
                </div>
                <div className="relative h-2 mt-3 mb-2 bg-white/10 rounded-sm overflow-hidden">
                  <div className="absolute h-full bg-amber-400/40" style={{width: ((ml + (amount ?? 0)) / capacityMl * 100) + '%'}}/>
                  <div className="absolute h-full bg-amber-400" style={{width: (ml / capacityMl * 100) + '%'}}/>
                </div>
                <div className="flex justify-between text-xs tabular-nums text-slate-300">
                  <span>Sisa {liters(ml)} L</span><span>Kapasitas {liters(capacityMl)} L</span>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-sm mb-2" htmlFor="fuel-liters">Berapa liter?</label>
                <div className="flex items-stretch gap-2">
                  <div className="flex flex-1 min-w-0 gap-1 rounded-[3px] bg-black/35 border border-white/20 focus-within:border-amber-400">
                    <button type="button" className={button + ' size-11 !border-0'} onClick={() => step(-1000)} disabled={!amount || amount <= 1000} aria-label="Kurangi satu liter"><Minus size={16}/></button>
                    <input id="fuel-liters" ref={inputRef} autoComplete="off" inputMode="decimal" maxLength={7}
                      aria-invalid={amount === null} aria-describedby="fuel-limit" value={value}
                      onChange={e => setValue(e.target.value)}
                      className="w-0 flex-1 selection:bg-amber-200 selection:text-black bg-transparent text-center text-xl font-bold tabular-nums focus-visible:!outline-none"/>
                    <span className="self-center mr-1 text-sm text-slate-400">L</span>
                    <button type="button" className={button + ' size-11 !border-0'} onClick={() => step(1000)} disabled={amount === room} aria-label="Tambah satu liter"><Plus size={16}/></button>
                  </div>
                  <button type="button" onClick={() => setValue(liters(room))} className={button + ' px-3 font-bold text-sm text-amber-300'}>Maks</button>
                </div>
                <p id="fuel-limit" className={'mt-1.5 text-xs ' + (amount ? 'text-slate-400' : 'text-red-300')}>
                  {amount ? 'Bisa diisi hingga ' + liters(room) + ' L' : 'Masukkan 0,001 sampai ' + liters(room) + ' L, maksimal 3 desimal.'}
                </p>
              </div>
              <div className="border-t border-white/10 pt-3 space-y-1.5 tabular-nums">
                <div className="flex justify-between text-slate-300 text-xs"><span>Harga per liter</span><span>{formatCash(RUPIAH_PER_LITER)}</span></div>
                <div className="flex items-center justify-between"><span className="flex gap-2 items-center text-sm"><Banknote size={17}/>Total tunai</span>
                  <strong className="text-xl">{amount ? formatCash(fuelCost(amount)) : '—'}</strong>
                </div>
              </div>
              <button type="submit" disabled={!amount} className="w-full bg-amber-400 rounded-[3px] min-h-11 text-[#10141b] text-sm font-bold hover:bg-amber-300 cursor-pointer disabled:opacity-40 disabled:cursor-default">
                {amount ? 'Isi ' + liters(amount) + ' liter' : 'Isi bensin'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="min-h-full flex justify-center items-end px-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="w-full max-w-[340px] bg-[#090c11]/95 rounded-[4px] overflow-hidden shadow-xl border border-white/15">
            <div className="flex items-center justify-between px-4 py-3 gap-2">
              <div>
                <div role="status" className="font-semibold text-sm flex items-center gap-1.5">
                  {paid ? <Check size={16} className="text-green-400"/> : phase === 'pay' ? <Banknote size={16} className="text-amber-400"/> : <Fuel size={15} className="text-amber-400"/>}
                  {stages[phase]}
                </div>
                <div className="mt-0.5 text-xs app-mono tabular-nums text-slate-300">{liters(deliveredMl)} / {liters(requestedMl)} L</div>
              </div>
              <strong className="text-base tabular-nums">{formatCash(fuelCost(deliveredMl))}</strong>
            </div>
            <div className="h-1 bg-white/10"><div className={paid ? 'h-full bg-green-400' : 'h-full bg-amber-400'} style={{width: (deliveredMl / requestedMl * 100) + '%'}}/></div>
          </div>
        </div>
      )}
    </dialog>, document.body
  );
}

export function VehicleFuelHud({ touch }: { touch: boolean }) {
  const { ml, capacityMl, stopped, pump, open } = useFuelStore();
  if (!capacityMl) return null;
  const pct = 100 * ml / capacityMl;
  const low = pct <= 15;
  const full = ml === capacityMl;
  return (
    <>
      <div className="rounded-[2px] px-2 py-1.5 bg-[#090c11]/80 border border-white/15 space-y-1">
        <div className={'flex items-center gap-1.5 app-mono text-[10px] font-semibold tabular-nums ' + (low ? 'text-red-300' : 'text-white')}>
          <Fuel size={13} className={low ? 'text-red-400' : 'text-amber-400'}/>
          <span>{ml === 0 ? 'Habis · Dorong' : low ? 'Menipis' : 'Bensin'}</span>
          <span className="ml-auto">{liters(ml)} / {liters(capacityMl)} L</span>
        </div>
        <div role="meter" aria-label="Bensin" aria-valuemin={0} aria-valuemax={capacityMl / 1000}
          aria-valuenow={ml / 1000} aria-valuetext={liters(ml) + ' liter'} className="h-1.5 bg-white/15"
          style={{maskImage: 'repeating-linear-gradient(90deg,black 0,black calc(10% - 2px),transparent calc(10% - 2px),transparent 10%)'}}>
          <div className={low ? 'h-full bg-red-400' : 'h-full bg-amber-400'} style={{width: pct + '%'}}/>
        </div>
      </div>
      {pump && (
        <button type="button" disabled={!stopped || full} onClick={open}
          className={'rounded-[2px] font-bold text-xs bg-amber-400 text-black hover:bg-amber-300 cursor-pointer disabled:bg-[#090c11]/85 disabled:text-slate-200 disabled:cursor-default ' + (touch ? 'min-h-11' : 'min-h-8')}>
          {full ? 'Tangki penuh' : !stopped ? 'Berhenti untuk isi bensin' : <>Isi bensin {!touch && <kbd className="ml-1 px-1.5 rounded-sm bg-black/15">F</kbd>}</>}
        </button>
      )}
    </>
  );
}
