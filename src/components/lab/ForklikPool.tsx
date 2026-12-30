import { useEffect, useRef } from 'react';
import { multiplayerService } from '../../multiplayer/multiplayerService';
import { soundEngine } from '../../audio/soundEngine';
import { usePool } from '../../lab3d/ForklikRoom';
import { colors, poolTables, type PoolMode, type TableId } from '../../lab3d/forklikPool';
import { PoolView } from './pool/PoolView';
import { tipLimit } from '../../lab3d/forklikMotion';
import { delivery, Pull } from './pool/stroke';
import './ForklikPool.css';

function close() {
  usePool.setState({table: undefined});
}

export default function ForklikPool({id}: {id: TableId}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const ui = dialog.current!;
    const surface = ui.querySelector<HTMLElement>('.fk-aim')!;
    const power = ui.querySelector<HTMLButtonElement>('.fk-pull')!;
    const track = ui.querySelector<HTMLElement>('.fk-track')!;
    const amount = ui.querySelector<HTMLElement>('.fk-pull b')!;
    const shoot = ui.querySelector<HTMLButtonElement>('.fk-shot')!;
    const camera = ui.querySelector<HTMLButtonElement>('.fk-camera')!;
    const place = ui.querySelector<HTMLButtonElement>('.fk-place')!;
    const status = ui.querySelector('output')!;
    const hint = ui.querySelector('footer')!;
    const count = ui.querySelector('small')!;
    const duel = ui.querySelector<HTMLElement>('.fk-duel')!;
    const names = duel.querySelectorAll<HTMLElement>('bdi');
    const badges = ui.querySelectorAll<HTMLElement>('.fk-balls span');
    const modes = ui.querySelectorAll<HTMLButtonElement>('.fk-modes button');
    const table = poolTables[id - 1];
    const view = new PoolView(table);
    const tip = ui.querySelector<HTMLButtonElement>('.fk-tip')!;
    let allowed = false, placing = false, refresh = true;
    let confirmMode: PoolMode | undefined;
    let previous = table.last, moving = table.moving, seat = '', checkSeatsAt = 0;
    let stroke: {start: number; previous: typeof table.last; speed: number; reach: number; duration: number} | undefined;
    let pull: Pull | undefined;
    let axis: {id: number; x: number; y: number; dx: number; dy: number; range: number; onRail: boolean} | undefined;
    let pointer: {id: number; x: number; y: number; angle: number; elevation: number;
      moved: boolean; place: boolean} | undefined;
    const abort = new AbortController();
    const events = {signal: abort.signal};
    if (!multiplayerService.setPoolSeat(id)) {
      view.dispose();
      close();
      return;
    }
    ui.showModal();
    surface.focus();
    table.sound = (speed, pocket) => soundEngine.playPoolHit(speed, pocket);

    function play(speed: number) {
      const {me, turn, next, seats, online} = multiplayerService.poolMatch(id);
      const player = seats.find(p => p.id === me);
      if (!player || table.moving || table.over || turn !== me) return;
      const shot = table.makeShot(me, next, player.name, view.angle, speed, view.side, view.top);
      if (table.apply(shot) && online) multiplayerService.sendPoolShot(shot);
    }

    function rack(mode: PoolMode) {
      const {me, host, seats, online} = multiplayerService.poolMatch(id);
      if (host !== me || table.moving || stroke || pull) return;
      if (table.last?.count && !table.over) {
        if (seats.length > 1 || mode === table.mode) return;
        if (confirmMode !== mode) {
          confirmMode = mode;
          refresh = true;
          return;
        }
      }
      const shot = table.newRack(mode, me, seats[0].name);
      if (table.apply(shot) && online) multiplayerService.sendPoolShot(shot);
      updateUI();
      surface.focus();
    }

    function release(strength = 0) {
      if (!pull) return;
      if (strength && allowed && !placing && !table.moving && !table.over && previous === table.last) {
        stroke = {start: performance.now(), previous: table.last,
          ...delivery(strength, pull.amount, view.side, view.top, view.tilt)};
      }
      axis = pull = undefined;
      ui.classList.remove('fk-pulling');
      refresh = true;
    }

    function changeView() {
      if (stroke || pull) return;
      view.overview = !view.overview;
      placing = false;
      pointer = undefined;
      refresh = true;
      surface.focus();
    }

    function changePlacement() {
      if (!table.foul || !allowed || stroke || pull) return;
      placing = !placing;
      view.overview = true;
      refresh = true;
      surface.focus();
    }

    function pick(e: PointerEvent) {
      const rect = surface.getBoundingClientRect();
      return view.pick((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height);
    }

    function point(e: PointerEvent, moveBall: boolean) {
      const p = pick(e);
      if (!p) return;
      const cue = table.balls[0];
      if (moveBall && table.foul) {
        if (table.canPlace(p.x, p.y)) {
          cue.x = p.x;
          cue.y = p.y;
        }
      } else if (Math.hypot(p.x - cue.x, p.y - cue.y) > .02) {
        view.angle = Math.atan2(p.y - cue.y, p.x - cue.x);
      }
    }

    function tilt(value: number) {
      view.elevation = Math.max(.16, Math.min(.95, value));
    }

    function startPull(e: PointerEvent, dx: number, dy: number) {
      if (!allowed || pull || pointer || stroke || placing || e.button !== 0) return;
      const onRail = e.currentTarget === power;
      const element = onRail ? power : surface;
      element.setPointerCapture(e.pointerId);
      const bounds = surface.getBoundingClientRect();
      // Allow a full backswing even when grabbing near the edge of the screen.
      const freeX = dx > 0 ? bounds.right - e.clientX : e.clientX - bounds.left;
      const freeY = dy > 0 ? bounds.bottom - e.clientY : e.clientY - bounds.top;
      const available = Math.min(freeX / Math.abs(dx || .0001), freeY / Math.abs(dy || .0001));
      const range = onRail ? track.clientHeight : Math.max(40, Math.min(bounds.height * .26, available - 10));
      axis = {id: e.pointerId, x: e.clientX, y: e.clientY, dx, dy, range, onRail};
      pull = new Pull(e.timeStamp, onRail ? 'rail' : 'cue');
      ui.classList.add('fk-pulling');
      refresh = true;
      surface.focus();
    }
    power.addEventListener('pointerdown', e => startPull(e, 0, 1), events);
    ui.addEventListener('pointermove', e => {
      if (!pull || !axis || e.pointerId !== axis.id) return;
      const along = (e.clientX - axis.x) * axis.dx + (e.clientY - axis.y) * axis.dy;
      if (pull.cancelled) return;
      const hit = pull.move(along / axis.range, e.timeStamp);
      if (hit) release(hit);
      else if (pull.cancelled) refresh = true;
    }, events);
    ui.addEventListener('pointerup', e => {
      if (!axis || axis.id !== e.pointerId || !pull) return;
      if (axis.onRail) pull.move((e.clientY - axis.y) / axis.range, e.timeStamp);
      release(pull.release());
    }, events);
    ui.addEventListener('pointercancel', e => {
      if (axis?.id === e.pointerId) release();
    }, events);
    ui.addEventListener('lostpointercapture', e => {
      if (axis?.id === e.pointerId) release();
    }, events);
    window.addEventListener('blur', () => { release(); pointer = undefined; }, events);
    surface.addEventListener('pointerdown', e => {
      if (!allowed || stroke || pull || pointer || e.button !== 0) return;
      const p = pick(e), cue = table.balls[0];
      const move = !!table.foul && (placing || e.shiftKey || (view.overview && !!p &&
        Math.hypot(p.x - cue.x, p.y - cue.y) < .075));
      const rect = surface.getBoundingClientRect();
      const handle = view.strokeAxis(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height);
      if (!move && handle) {
        startPull(e, handle.x, handle.y);
        return;
      }
      surface.setPointerCapture(e.pointerId);
      surface.focus();
      pointer = {id: e.pointerId, x: e.clientX, y: e.clientY, angle: view.angle,
        elevation: view.elevation, moved: false, place: move};
      if (move) point(e, true);
    }, events);
    surface.addEventListener('pointermove', e => {
      if (!allowed || !pointer || e.pointerId !== pointer.id || stroke) return;
      const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
      if (!pointer.moved && Math.hypot(dx, dy) < 4) return;
      pointer.moved = true;
      if (pointer.place || view.overview) point(e, pointer.place);
      else {
        view.angle = pointer.angle + dx * (e.shiftKey ? .0004 : .0035);
        tilt(pointer.elevation + dy * .0025);
      }
    }, events);
    surface.addEventListener('pointerup', e => {
      if (!pointer || pointer.id !== e.pointerId) return;
      if (allowed && !stroke && !pointer.moved) point(e, pointer.place);
      pointer = undefined;
    }, events);
    surface.addEventListener('lostpointercapture', () => { pointer = undefined; }, events);
    surface.addEventListener('wheel', e => {
      e.preventDefault();
      if (allowed && !stroke && !pull && !view.overview) tilt(view.elevation + e.deltaY * .00085);
    }, {...events, passive: false});
    shoot.addEventListener('click', () => { if (table.over) rack(table.mode); }, events);
    modes.forEach((el, i) => el.addEventListener('click', () => rack(i ? 9 : 8), events));
    ui.addEventListener('pointerdown', e => {
      if (confirmMode && !(e.target as HTMLElement).closest('.fk-modes')) {
        confirmMode = undefined;
        refresh = true;
      }
    }, events);
    camera.addEventListener('click', changeView, events);
    place.addEventListener('click', changePlacement, events);

    function setTip(x: number, y: number) {
      const offset = Math.hypot(x,y);
      const ratio = offset < .04 ? 0 : Math.min(1, tipLimit / offset);
      view.side = x * ratio;
      view.top = y * ratio;
      tip.style.setProperty('--x', (50 + 38 * view.side / tipLimit) + '%');
      tip.style.setProperty('--y', (50 - 38 * view.top / tipLimit) + '%');
      const direction = (view.top > .03 ? 'Atas' : view.top < -.03 ? 'Bawah' : '') +
        (view.side > .03 ? ' kanan' : view.side < -.03 ? ' kiri' : '');
      tip.setAttribute('aria-label', 'Titik pukul ' + (direction || 'tengah') + '. WASD untuk geser, X untuk reset.');
    }
    function touchTip(e: PointerEvent) {
      if (!allowed || pull || stroke || placing) return;
      const r = tip.getBoundingClientRect();
      setTip(((e.clientX-r.left)/r.width - .5) * tipLimit/.38, (.5 - (e.clientY-r.top)/r.height) * tipLimit/.38);
    }
    tip.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      tip.setPointerCapture(e.pointerId);
      touchTip(e);
    }, events);
    tip.addEventListener('pointermove', e => {
      if (tip.hasPointerCapture(e.pointerId)) touchTip(e);
    }, events);
    tip.addEventListener('click', e => { if (e.detail === 0) setTip(0, 0); }, events);

    window.addEventListener('keydown', e => {
      if (e.key === 'Tab') return;
      e.stopImmediatePropagation();
      if (e.key === 'Escape') { e.preventDefault(); if (pull) release(); else close(); return; }
      if (e.code === 'KeyC' && !e.repeat) { changeView(); return; }
      if (e.target instanceof HTMLButtonElement && e.target !== power && e.key === 'Enter') return;
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        if (allowed && !placing && !stroke && !pointer && !pull && !e.repeat) {
          pull = new Pull(performance.now());
          ui.classList.add('fk-pulling');
          refresh = true;
        }
        return;
      }
      if (!allowed || stroke || pull || placing) return;
      if (e.code === 'KeyX') setTip(0,0);
      if (e.code === 'KeyW' || e.code === 'KeyS') setTip(view.side,view.top+(e.code==='KeyW' ? .06 : -.06));
      if (e.code === 'KeyD' || e.code === 'KeyA') setTip(view.side+(e.code==='KeyD' ? .06 : -.06),view.top);
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        view.angle += (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? .001 : .012);
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        tilt(view.elevation + (e.key === 'ArrowUp' ? .025 : -.025));
      }
    }, {...events, capture: true});
    window.addEventListener('keyup', e => {
      if ((e.code === 'Space' || e.key === 'Enter') && pull && !axis) {
        e.preventDefault();
        e.stopImmediatePropagation();
        pull.hold(performance.now());
        release(pull.release());
      }
    }, {...events, capture: true});

    function updateUI() {
      const {me, host, turn, next, seats, seated, online} = multiplayerService.poolMatch(id);
      // Two guests may press E in the same network tick. Only the first stays.
      if (!seated) { allowed = false; close(); return; }
      const key = JSON.stringify([turn, me, online, seats]);
      if (!refresh && key === seat && moving === table.moving && previous === table.last) return;
      if (previous !== table.last || table.moving || me !== turn) release();
      if (previous !== table.last || seats.length > 1 || pull) confirmMode = undefined;
      if (previous !== table.last && !table.last?.count) {
        view.angle = 0;
        view.overview = false;
        view.elevation = .23;
      }
      if (previous !== table.last) setTip(0,0);
      seat = key;
      view.player = me;
      view.opponent = seats.find(p => p.id !== me)?.id;
      previous = table.last;
      moving = table.moving;
      allowed = !moving && !table.over && me === turn && !stroke;
      if (!allowed || !table.foul) placing = false;
      if (!allowed) pointer = undefined;
      duel.hidden = !online;
      names.forEach((el, i) => {
        const player = seats[i];
        el.textContent = player?.name ?? 'Kursi kosong';
        el.classList.toggle('active', !table.over && player?.id === turn);
        el.classList.toggle('empty', !player);
      });
      const who = seats.length < 2 ? '' : turn === me ? 'Giliranmu  ·  ' : 'Giliran lawan  ·  ';
      const group = table.groupFor(turn, next);
      const instruction = table.mode === 9 ? 'Bidik bola ' + table.target + ' dulu' :
        table.canHit(8, turn, next) ? 'Masukkan bola 8' :
        group === 'solid' ? 'Bola polos 1–7' : group === 'stripe' ? 'Bola garis 9–15' :
        table.last?.count ? 'Meja terbuka' : 'Pukulan pembuka';
      status.textContent = confirmMode ? 'Tekan lagi untuk memulai ulang' :
        table.loser ? table.loser + ' kalah · ' + table.foul :
        table.winner ? table.winner + ' menang!' :
        moving ? 'Pukulan ' + table.last?.name :
        placing ? 'Pilih posisi bola putih' :
        who + (table.foul || instruction);
      count.textContent = (table.last?.count ?? 0) + ' pukulan';
      shoot.hidden = !table.over || host !== me;
      modes.forEach((el, i) => {
        const mode = i ? 9 : 8;
        el.setAttribute('aria-pressed', String(table.mode === mode));
        el.disabled = host !== me || moving || !!stroke || !!pull || (!!table.last?.count && seats.length > 1 && !table.over);
        el.textContent = confirmMode === mode ? 'Ulang?' : mode + '-Ball';
      });
      power.disabled = !allowed || placing;
      tip.disabled = !!pull || !!stroke || !allowed || placing;
      camera.disabled = !!stroke || !!pull;
      camera.setAttribute('aria-pressed', String(view.overview));
      camera.querySelector('span')!.textContent = view.overview ? 'Kamera stik' : 'Lihat meja';
      place.hidden = !(allowed && table.foul);
      place.textContent = placing ? 'Selesai' : 'Geser putih';
      hint.textContent = placing ? 'Pilih area kosong' : !allowed ? '' :
        pull?.cancelled ? 'Pukulan dibatalkan' :
        axis?.onRail ? 'Lepas untuk memukul  ·  Geser ke atas untuk batal' :
        pull ? 'Lepas untuk memukul' :
        view.overview ? 'Ketuk untuk membidik' : 'Geser untuk bidik  ·  Tarik stik atau tahan Spasi';
      ui.classList.toggle('fk-busy', moving || table.over || (me !== turn && !stroke));
      ui.classList.toggle('fk-eight', table.mode === 8);
      ui.classList.toggle('fk-placing', placing);
      badges.forEach((el, i) => {
        el.hidden = !table.balls[i + 1];
        el.classList.toggle('sunk', !!table.balls[i + 1]?.out);
        el.classList.toggle('target', !moving && !table.over && table.canHit(i + 1, turn, next) &&
          (table.mode === 9 || !!group || i === 7));
      });
      refresh = false;
    }

    const updateView: NonNullable<ReturnType<typeof usePool.getState>['updateView']> = (scene, camera3D, now, players) => {
      let offset = .012;
      if (stroke) {
        const t = Math.max(0, (now - stroke.start) / stroke.duration);
        // Invalidate a pending wind-up if a remote shot arrived in the meantime.
        if (stroke.previous !== table.last || t >= 1) {
          if (stroke.previous === table.last) play(stroke.speed);
          stroke = undefined;
          refresh = true;
        } else {
          offset = stroke.reach * (1 - t * t);
        }
      }
      if (refresh || previous !== table.last || moving !== table.moving || now >= checkSeatsAt) {
        checkSeatsAt = now + 200;
        updateUI();
      }
      if (pull && !axis) pull.hold(now);
      if (pull) offset += .245 * pull.amount;
      const value = Math.round((pull?.amount ?? 0) * 100);
      const caption = pull?.cancelled ? 'Batal' : value ? value + '%' : 'Tarik';
      if (amount.textContent !== caption) {
        amount.textContent = caption;
        ui.style.setProperty('--pull', value + '%');
      }
      const opponent = view.opponent ? players?.get(view.opponent) : undefined;
      const stance = view.update(scene, camera3D, now, allowed && !placing, offset, !!stroke, opponent);
      const {x,y} = table.balls[0];
      multiplayerService.setPoolCue(allowed || stroke ? {
        revision: table.last?.revision ?? 0, angle: view.angle, pull: offset,
        side: view.side, top: view.top, x, y,
      } : undefined);
      return stance;
    };
    usePool.setState({updateView});
    return () => {
      abort.abort();
      if (usePool.getState().updateView === updateView) usePool.setState({updateView: undefined});
      multiplayerService.setPoolSeat();
      table.sound = undefined;
      view.dispose();
      ui.close();
    };
  }, [id]);

  return <dialog ref={dialog} className="fk-pool" aria-label="Biliar Forklik" onCancel={close}>
    <div tabIndex={-1} className="fk-aim" role="application"
      aria-label="Meja biliar 3D. Panah kiri dan kanan untuk membidik, Shift untuk gerakan halus. Panah atas dan bawah untuk sudut kamera. Tahan lalu lepas Spasi untuk memukul. C untuk kamera."/>
    <header>
      <div className="fk-console">
        <div className="fk-brand"><strong>Forklik</strong><span>L{2 + Math.floor((id-1)/4)} · Meja 0{1 + (id-1)%4}</span></div>
        <div className="fk-modes" role="group" aria-label="Mode biliar">
          <button>8-Ball</button><button>9-Ball</button>
        </div>
      </div>
      <section>
        <div className="fk-duel" hidden aria-live="polite" aria-atomic="true">
          <bdi/><span>VS</span><bdi/>
        </div>
        <div className="fk-balls">{colors.slice(1).map((color, i) =>
          <span key={i} style={{backgroundColor: color}}>{i + 1}</span>)}</div>
        <div className="fk-state"><output aria-live="polite"/><small/></div>
      </section>
      <button type="button" className="fk-exit" onClick={close} title="Keluar (Esc)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5"/></svg>
        Keluar
      </button>
    </header>
    <div className="fk-views">
      <button className="fk-camera" title="Ganti kamera (C)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 7h5l2-3h6l2 3h5v13H2z"/><circle cx="12" cy="13" r="4"/></svg>
        <span>Lihat meja</span>
      </button>
      <button className="fk-place" hidden>Geser putih</button>
    </div>
    <button type="button" className="fk-tip" aria-label="Titik pukul tengah. WASD untuk geser, X untuk reset."
      title="Geser titik pukul · WASD untuk efek · X untuk tengah"><i/></button>
    <div className="fk-strike">
      <button className="fk-pull" title="Tarik ke bawah lalu lepas untuk memukul · Geser ke atas untuk batal"
        aria-label="Tarik ke bawah lalu lepas untuk memukul. Kembalikan ke atas untuk batal. Atau tahan dan lepas Spasi.">
        <b>Tarik</b>
        <span className="fk-track"><i/><span className="fk-grip"/></span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l6 6 6-6M6 12l6 6 6-6"/></svg>
      </button>
      <button className="fk-shot" hidden>Main lagi</button>
    </div>
    <footer/>
  </dialog>;
}
