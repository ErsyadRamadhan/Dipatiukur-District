import { soundEngine } from '../../audio/soundEngine';
import {
  newCable, newEnd, putWire, scoreJacket, wireMap, standard, faults, grade, hasLink, target, PRESSED, SEATED,
  type Side, type Standard, type Task, type Stage,
} from './cable';

export interface XY { x: number; y: number }
export const point = (x: number, y: number): XY => ({ x, y });
export const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n));
export const pinX = (i: number) => (i - 3.5) * 91;
export const wireHome = (i: number) => point((Math.floor(i / 2) - 1.5) * 201 + (i % 2 ? 37 : -37), i % 2 ? -18 : 6);
export const ports = ['pc', 'master', 'remote', 'switch'] as const;
export type Port = typeof ports[number];
export const socket: Record<Port, number> = { pc: -372, master: -111, remote: 111, switch: 372 };
const near = (a: XY, b: XY, radius: number) => Math.hypot(a.x - b.x, a.y - b.y) <= radius;
const inside = (p: XY, x: number, y: number, w: number, h: number) => Math.abs(x-p.x) <= w/2 && Math.abs(y-p.y) <= h/2;
const sound = (kind: 'snap' | 'cut' | 'strip' | 'crimp') => soundEngine.playCableTool(kind);
export const stepName = {
  pick: 'Ambil kabel', strip: 'Pasang stripper', score: 'Sayat mantel', peel: 'Kupas mantel',
  sort: 'Urai & susun', trim: 'Ratakan ujung', insert: 'Pasang RJ45', crimp: 'Tekan tang',
  done: 'Periksa konektor', test: 'Uji kabel',
};
type Action = Stage | 'plug' | 'power' | 'mdix' | 'tool';
interface Drag { action: Action; start: XY; p: XY; id: number; base: number }

export class Practice {
  guided = true;
  task: Task = 'straight';
  first: Standard = 'B';
  ends = newCable();
  side: Side = 0;
  testing = false;
  plugs: [Port | null, Port | null] = [null, null];
  powered = false;
  autoMdix = true;
  tick = 0;
  scanned = 0;
  scanMaster: Side = 0;
  drag: Drag | null = null;
  notice = '';
  get end() { return this.ends[this.side]; }
  get stage() { return this.testing ? 'test' : this.end.stage; }
  get spec() { return target(this.task, this.ends, this.side, this.first); }
  get canTrim() { return !this.end.pins.includes(-1); }
  get complete() { return this.ends.every(e => e.stage === 'done'); }
  get amount() {
    const d = this.drag;
    if (!d) return 0;
    switch (d.action) {
      case 'score': return clamp((d.start.y - d.p.y) / 125);
      case 'peel': return clamp((d.p.x - d.start.x) / 252);
      case 'trim': return clamp((d.p.x - d.start.x) / 788);
      case 'insert': return clamp(d.base + (d.p.y - d.start.y) / 218);
      case 'crimp': return clamp((d.p.y - d.start.y) / 148);
      default: return 0;
    }
  }
  get depth() { return this.drag?.action === 'insert' ? this.amount : this.end.depth; }
  get onTester() { return this.plugs.includes('master') && this.plugs.includes('remote'); }
  get connected() { return this.plugs.includes('pc') && this.plugs.includes('switch'); }
  get linked() { return this.connected && hasLink(this.ends, this.autoMdix); }
  get map() { return wireMap(this.ends, this.scanMaster); }
  get ready() { return this.scanned === 255; }
  get result() {
    if (this.connected) return this.linked ? 'LINK  •  100 Mb/s' : 'LINK DOWN';
    if (!this.ready) return '';
    const bad = this.map.map((p,i) => p === null ? i+1 : null).filter(Boolean);
    if (bad.length) return 'OPEN  •  Pin ' + bad.join(', ');
    const a = standard(this.ends[0]), b = standard(this.ends[1]);
    if (!a || !b) return 'Kontinuitas lengkap · di luar standar';
    return a === b ? 'Straight-through' : 'Crossover';
  }
  get report() {
    if (!this.ready) return '';
    const issues = this.ends.map((end,i) => {
      const problems = faults(end);
      return problems.length ? 'Ujung ' + (i+1) + ' — ' + problems.join(', ') : '';
    }).filter(Boolean);
    return issues.length ? issues.join(' · ')+'.' : (grade(this.ends, this.task) ? 'Susunan sesuai target.' : 'Jenis kabel berbeda dari target.');
  }
  get help(): string {
    if (this.notice) return this.notice;
    switch (this.stage) {
      case 'pick': return 'Tarik ujung kabel biru dari gulungan ke penjepit di kanan.';
      case 'strip': return 'Geser stripper kuning ke tanda potong pada mantel kabel.';
      case 'score': return 'Tarik gagang atas ke bawah. Lepas di zona hijau. Terlalu dalam bisa memutus inti.';
      case 'peel': return 'Tarik stripper ke kanan sampai mantel terlepas.';
      case 'sort': return this.canTrim ? 'Periksa urutan. Tukar inti dengan menyeretnya, lalu tarik pemotong dari kiri ke kanan.' :
        'Tarik setiap ujung inti ke alur 1–8. Seret lagi untuk menukar. P berarti putih bergaris.';
      case 'trim': return 'Tarik bilah sampai melewati inti terakhir.';
      case 'insert': return 'Klip di bawah, pin 1 di kiri. Dorong kabel ke kontak emas, lalu geser tang dari kanan ke konektor.';
      case 'crimp': return 'Tarik gagang bawah ke atas sampai ratchet mengunci. Dilepas terlalu awal, kontak bisa gagal.';
      case 'done': return this.complete ? 'Periksa kontak, lalu buka pengujian untuk memasang kabel.' : 'Lanjutkan ke ujung kedua atau potong ulang bila perlu.';
      case 'test':
        if (this.connected) return !this.linked ? 'Periksa kontak pin 1, 2, 3, 6 dan posisi Auto MDI-X pada switch.' :
          this.ready ? 'Link aktif. Periksa hasil delapan pin untuk memastikan semua inti tersambung.' : 'Link aktif. Pindahkan kedua konektor ke tester untuk memeriksa delapan pin.';
        if (this.ready) return grade(this.ends,this.task)?'Tarik konektor ke port LAN komputer dan switch. Periksa indikator LINK.':'Pilih ujung untuk dipotong ulang atau lanjutkan uji PC dan switch.';
        if (!this.onTester) return 'Colokkan kedua ujung ke MASTER dan REMOTE. Tarik kepala konektor hingga masuk ke soket.';
        return this.powered ? 'Amati LED MASTER dan REMOTE selama satu siklus.' : 'Geser sakelar MASTER ke ON.';
    }
  }
  reset(side?: Side) {
    this.cancel();
    this.plugs = [null, null];
    this.tick = this.scanned = 0;
    this.powered = this.testing = false;
    this.side = side ?? 0;
    if (side === undefined) this.ends = newCable();
    else this.ends[side] = newEnd();
    this.notice = '';
  }
  show(side: Side | 'test') {
    this.cancel();
    this.notice = '';
    this.testing = side === 'test';
    if (side !== 'test') this.side = side;
  }
  wire(i: number) {
    if (this.drag?.action === 'sort' && this.drag.id === i) return this.drag.p;
    const pin = this.end.pins.indexOf(i);
    return pin === -1 ? wireHome(i) : point(pinX(pin), 121);
  }
  plug(i: Side) {
    const port = this.plugs[i];
    const initial = port ? point(socket[port], 1) : point(i ? 158 : -158, -119);
    const d = this.drag;
    if (d?.action !== 'plug' || i !== d.id) return initial;
    const p = point(clamp(initial.x + d.p.x - d.start.x,-447,447), clamp(initial.y + d.p.y - d.start.y,-172,22));
    const target = this.snapPort(p, i);
    return target ? point(socket[target],1) : p;
  }
  snapPort(p: XY, i: Side) {
    return ports.find(name => this.plugs[1-i] !== name && near(p,point(socket[name],1),46));
  }
  hit(p: XY): [Action, number] | undefined {
    switch (this.stage) {
      case 'pick': if (inside(p,-63,-83,356,278)) return ['pick',0]; break;
      case 'strip': if (inside(p,-251,129,363,144)) return ['strip',0]; break;
      case 'score': if (inside(p,-109,92,329,112)) return ['score',0]; break;
      case 'peel': if (inside(p,-109,7,343,210)) return ['peel',0]; break;
      case 'sort':
        if (this.canTrim && inside(p,-402,184,131,117)) return ['trim',0];
        for (let i=0;i<8;i++) if (near(this.wire(i),p,39)) return ['sort',i];
        break;
      case 'insert':
        if (this.depth >= .54 && inside(p,341,57,275,280)) return ['tool',0];
        if (inside(p,0,-180+this.depth*105,259,370)) return ['insert',0];
        break;
      case 'crimp': if (inside(p,316,-61,230,138)) return ['crimp',0]; break;
      case 'test':
        for (const i of [0,1] as const) {
          const head = this.plug(i);
          if (inside(p,head.x,head.y-18,90,119)) return ['plug',i];
        }
        if (inside(p,-111,187,142,57)) return ['power',0];
        if (inside(p,371,161,130,65)) return ['mdix',0];
        break;
    }
    return undefined;
  }
  start(p: XY) {
    const hit = this.hit(p);
    if (!hit) return false;
    this.notice = '';
    this.drag = { action: hit[0], id: hit[1], p, start:p, base:this.end.depth };
    return true;
  }
  cancel() { this.drag = null; }
  move(p: XY) {
    const d=this.drag;
    if (!d) return;
    // A ratchet cannot undo its stroke. Backing the blade out cannot mend
    // a cut or put insulation back, either.
    if (d.action==='crimp') p.y=Math.max(p.y,d.p.y);
    if (d.action==='score') p.y=Math.min(p.y,d.p.y);
    if (d.action==='trim') p.x=Math.max(p.x,d.p.x);
    const before=this.amount;
    d.p=p;
    if (d.action==='crimp') {
      if (before<PRESSED && this.amount>=PRESSED) sound('crimp');
      else if (Math.floor(before*5)<Math.floor(this.amount*5) && this.amount<PRESSED) sound('snap');
    }
    if (d.action==='insert' && before<SEATED && this.amount>=SEATED) sound('snap');
  }
  release(p: XY) {
    const d = this.drag;
    if (!d) return;
    this.move(p);
    const delta = p.x-d.start.x;
    const v = this.amount;
    const end = this.end;
    let effect: Parameters<typeof sound>[0] = 'snap';
    switch (d.action) {
      case 'pick':
        if (!inside(p,319,-76,183,172)) return this.miss('Tarik kabel ke lingkaran di kanan.');
        end.stage = 'strip'; break;
      case 'strip':
        if (Math.abs(p.x - d.start.x - 159)>115 || Math.abs(p.y-d.start.y+126)>68)
          return this.miss('Sejajarkan rahang dengan penanda putih.');
        end.stage = 'score'; break;
      case 'score':
        scoreJacket(end,v);
        if (end.stage !== 'peel') return this.miss('Sayatan belum menembus mantel.');
        if (end.cut !== null) this.notice = 'Bilah mengenai inti. Potong ulang atau lanjutkan untuk menguji kerusakan.';
        effect='cut'; break;
      case 'peel':
        if (v < .92) return this.miss('Tarik hingga melewati ujung kabel.');
        end.stage = 'sort'; effect = 'strip'; break;
      case 'sort': {
        const pin = Math.round(p.x / 91 + 3.5);
        if (p.y < 43 && end.pins.includes(d.id)) putWire(end,d.id,-1);
        else if (pin >= 0 && pin < 8 && Math.abs(p.y-121) < 68) putWire(end,d.id,pin);
        else return this.miss('Tarik ujung inti sampai masuk ke alur bernomor.');
        break;
      }
      case 'trim':
        if (v < .94) return this.miss('Lewati seluruh deret inti untuk meratakan ujungnya.');
        end.stage = 'insert'; effect='cut'; break;
      case 'insert':
        end.depth = v > .96 ? 1 : v;
        if (end.depth < .54) this.notice='Dorong kabel lebih dalam sebelum memasang tang.';
        break;
      case 'tool':
        if (!inside(p,0,87,343,338)) return this.miss('Pasang mulut tang pada konektor.');
        end.stage='crimp'; break;
      case 'crimp':
        if (v < .26) return this.miss('Gagang belum menekan kontak.');
        end.pressure=v;
        end.stage='done'; break;
      case 'plug': {
        const i=d.id as Side;
        const port=this.snapPort(this.plug(i),i);
        if (!port && this.plugs[i] && Math.hypot(delta,p.y-d.start.y) < 12) break;
        this.plugs[i]=port ?? null;
        if (this.onTester) {
          const master=this.plugs[0]==='master'?0:1;
          if (!this.ready || master!==this.scanMaster) { this.tick=0; this.scanned=0; }
          this.scanMaster=master;
        }
        if (this.powered && this.onTester) this.scanned|=1<<this.tick;
        if (!port) return this.miss('Arahkan klip ke dalam soket hingga terkunci.');
        break;
      }
      case 'power':
        this.powered = Math.abs(delta)<10 ? !this.powered : delta > 0;
        this.tick=0;
        if (!this.ready) this.scanned=this.powered&&this.onTester?1:0;
        break;
      case 'mdix': this.autoMdix = Math.abs(delta)<10 ? !this.autoMdix : delta > 0; break;
    }
    this.cancel();
    sound(effect);
  }
  private miss(reason: string) { this.notice=reason; this.cancel(); }
  scan() {
    if (!this.testing || !this.powered || this.drag) return;
    this.tick = (this.tick + 1) % 8;
    if (this.onTester) this.scanned |= 1 << this.tick;
  }
}
