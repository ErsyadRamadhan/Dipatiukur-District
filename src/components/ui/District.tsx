import { useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight, Camera, Monitor, MonitorCog, Volume2, X } from 'lucide-react';

export function DistrictMark({ className = '' }: { className?: string }) {
  return (
    <svg className={className} aria-hidden="true" viewBox="0 0 48 32" fill="currentColor">
      <path fillRule="evenodd" d="M7 2h13q12 0 9 14T13 30H1zm6 7-3 14h4q6 0 7.5-7T17 9z" />
      <path d="M29 2h8q12 0 9 14T30 30h-7l1.6-7H31q6 0 7.5-7T34 9h-2q0-4-3-7" />
    </svg>
  );
}

export function Direction({ children }: { children: ReactNode }) {
  return <span className="du-direction"><span>{children}</span><ArrowRight aria-hidden="true" /></span>;
}

// A game dialog owns Tab while open. Escape stays with the engine and its modal stack.
export function focusDialog(node: HTMLElement | null) {
  if (!node) return;
  const previous = document.activeElement;
  const stops = () => Array.from(node.querySelectorAll<HTMLElement>(
    'button:enabled, a[href], input:enabled, select:enabled, textarea:enabled, [tabindex="0"]'
  )).filter(el => el.tabIndex >= 0 && el.getClientRects().length > 0 && !el.closest('[inert]'));
  const onTab = (event: KeyboardEvent) => {
    if (event.key !== 'Tab' || event.defaultPrevented) return;
    const items = stops();
    const position = items.indexOf(document.activeElement as HTMLElement);
    if (position < 0 || (event.shiftKey ? position === 0 : position === items.length - 1)) {
      event.preventDefault();
      items[event.shiftKey ? items.length - 1 : 0]?.focus();
    }
    event.stopPropagation();
  };
  node.addEventListener('keydown', onTab);
  if (!node.contains(previous)) {
    node.tabIndex = -1;
    (node.querySelector<HTMLElement>('[data-initial-focus]') ?? node).focus({ preventScroll: true });
  }
  return () => {
    node.removeEventListener('keydown', onTab);
    if (previous instanceof HTMLElement && previous.isConnected && node.contains(document.activeElement)) {
      previous.focus({ preventScroll: true });
    }
  };
}

const desktopHints = [['WASD', 'Gerak'], ['E', 'Interaksi'], ['M', 'Peta'], ['Esc', 'Menu']];
const touchHints = [['Joystick', 'Gerak'], ['Geser', 'Lihat'], ['Ketuk', 'Interaksi']];

export function DistrictEntry({ touch, name, error, edit, enter }: {
  touch: boolean;
  name: string;
  error: string | null;
  edit: (value: string) => void;
  enter: (event: FormEvent) => void;
}) {
  return (
    <div className="du-start app-ui" data-testid="lab-start-screen">
      <div className="du-scene" aria-hidden="true">
        <img className="du-street" src="/images/loading/bg-unikom-dipatiukur.jpg" alt=""
          width={1920} height={1080} draggable={false} />
        <img className="du-scooter" src="/images/loading/char-scoopy-duo.png" alt=""
          width={900} height={1200} draggable={false} />
      </div>
      <div className="du-entry">
        <header className="du-city"><DistrictMark />Bandung <i /> Jawa Barat</header>
        <div className="du-entry-content">
          <h1 className="du-wordmark" data-testid="start-brand-logo">
            <span>Dipatiukur</span>{' '}<span>District</span>
          </h1>
          <form onSubmit={enter}>
            <label htmlFor="player-username-input">Nama pemain</label>
            <input id="player-username-input" data-testid="player-username-input"
              type="text" maxLength={24} value={name} autoComplete="nickname" spellCheck={false}
              aria-invalid={!!error} aria-describedby={error ? 'du-name-error' : undefined}
              onChange={e => edit(e.target.value)} placeholder="Nama panggilan" />
            {error && <p role="alert" id="du-name-error" data-testid="username-error">{error}</p>}
            <button className="du-go" type="submit" data-testid="enter-lab-btn">
              <Direction>Masuk Distrik</Direction>
            </button>
          </form>
        </div>
        <footer className="du-hints">
          {(touch ? touchHints : desktopHints).map(([key, label]) =>
            <span key={key}><kbd>{key}</kbd>{label}</span>)}
        </footer>
      </div>
    </div>
  );
}

const categories = [
  { name: 'Kamera & Kontrol', icon: Camera },
  { name: 'Grafis & Performa', icon: MonitorCog },
  { name: 'Audio & Voice Chat 3D', icon: Volume2 },
];

export function DistrictPause({ resume, locate, panels }: {
  resume: () => void;
  locate?: () => void;
  panels: [ReactNode, ReactNode, ReactNode];
}) {
  const [active, setActive] = useState(0);
  return (
    <div ref={focusDialog} className="du-overlay app-ui" data-testid="lab-pause-menu"
      role="dialog" aria-modal="true" aria-labelledby="pause-modal-title"
      onClick={e => { if (e.target === e.currentTarget) resume(); }}>
      <div className="du-pause bg-[#0a0d12]">
        <header>
          <div>
            <span className="du-kicker"><DistrictMark /> Dipatiukur District</span>
            <h2 id="pause-modal-title">Jeda &amp; Pengaturan</h2>
          </div>
          <button className="du-close" type="button" onClick={resume} aria-label="Tutup menu">
            <kbd>Esc</kbd><X aria-hidden="true" />
          </button>
        </header>
        <div role="tablist" aria-label="Pengaturan" className="du-tabs"
          onKeyDown={event => {
            const delta = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
            if (!delta) return;
            event.preventDefault();
            const next = (active + delta + categories.length) % categories.length;
            setActive(next);
            event.currentTarget.querySelectorAll('button')[next].focus();
          }}>
          {categories.map(({ name, icon: Icon }, i) => (
            <button role="tab" type="button" key={name} id={`settings-tab-${i}`}
              aria-selected={active === i} aria-controls={`settings-panel-${i}`}
              tabIndex={active === i ? 0 : -1} onClick={() => setActive(i)}>
              <Icon aria-hidden="true" /><span>{name}</span>
            </button>
          ))}
        </div>
        {panels.map((content, i) => (
          <section role="tabpanel" key={i} hidden={i !== active} id={`settings-panel-${i}`}
            aria-labelledby={`settings-tab-${i}`} className="du-settings app-scroll-dark">
            {content}
          </section>
        ))}
        <footer>
          {locate && <small data-testid="pause-reset-pc-safety">Reset PC hanya berlaku di meja yang dipilih.</small>}
          {locate && <button type="button" className="du-alt" onClick={locate}>
            <Monitor aria-hidden="true" /> Buka Denah PC
          </button>}
          <button type="button" onClick={resume} data-testid="pause-resume-btn" className="du-go">
            <Direction>Lanjutkan Simulasi</Direction>
          </button>
        </footer>
      </div>
    </div>
  );
}
