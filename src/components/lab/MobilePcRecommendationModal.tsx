import { focusDialog } from '../ui/District';
import { useEffect, useState } from 'react';
import { Keyboard, Monitor, Smartphone, X } from 'lucide-react';
import { useMobileLayout } from '../../hooks/useMobileLayout';
import { useLabStore } from '../../store';
import { Button } from '../ui';

export function MobilePcRecommendationModal() {
  const interactionMode = useLabStore((s) => s.interactionMode);
  const ready = useLabStore((s) => s.sceneLoadProgress.ready);
  const { isMobilePhone } = useMobileLayout();
  const [dismissed, setDismissed] = useState(false);

  const visible = ready && interactionMode === 'START' && isMobilePhone && !dismissed;

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setDismissed(true);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [visible]);

  if (!visible) {
    return null;
  }

  return (
    <div
      ref={focusDialog}
      className="du-overlay app-ui du-front"
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
      }}
      data-testid="mobile-pc-recommendation-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-pc-notice-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setDismissed(true);
        }
      }}
    >
      <div className="du-sheet max-w-[390px]">
        <div className="du-sheet-title">
          <div className="flex items-center gap-2 min-w-0">
            <Monitor className="w-4 h-4 text-mist shrink-0" aria-hidden="true" />
            <span className="app-display text-[13.5px] font-bold tracking-wide truncate">
              Saran Perangkat
            </span>
          </div>
          <Button
            variant="icon"
            size="sm"
            onClick={() => setDismissed(true)}
            data-testid="mobile-pc-notice-close-icon"
            aria-label="Tutup pemberitahuan"
            className="text-white hover:bg-white/15 hover:text-white border-transparent hover:border-white/30 size-9 shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto app-scroll flex-1 min-h-0">
          <div className="flex items-center gap-3">
            <div className="size-11 rounded-[3px] bg-mist border border-rule flex items-center justify-center shrink-0">
              <Monitor className="w-5 h-5 text-wayfinding" aria-hidden="true" />
            </div>
            <h2
              id="mobile-pc-notice-title"
              className="app-display text-[17px] font-bold text-wayfinding leading-snug tracking-tight"
            >
              PAKE PC BIAR EXPERIENCE LEBIH ENAK
            </h2>
          </div>

          <p className="text-sm text-copy leading-relaxed">
            Untuk mengatur BIOS dan partisi Windows, gunakan keyboard dan mouse jika tersedia.
          </p>

          <div className="rounded-[2px] bg-newsprint border border-rule px-3 py-2 flex items-start gap-2 text-[13px] text-copy">
            <div className="flex items-center gap-1 pt-0.5 text-wayfinding shrink-0">
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
              <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
            <span className="leading-snug">
              Di HP, gunakan joystick untuk bergerak dan keypad virtual untuk mengatur BIOS.
            </span>
          </div>
        </div>

        <div className="px-4 py-3 bg-newsprint border-t border-rule shrink-0">
          <Button
            variant="primary"
            size="lg"
            onClick={() => setDismissed(true)}
            data-testid="mobile-pc-notice-close-btn"
            className="w-full min-h-[44px]"
          >
            Lanjut di HP
          </Button>
        </div>
      </div>
    </div>
  );
}
