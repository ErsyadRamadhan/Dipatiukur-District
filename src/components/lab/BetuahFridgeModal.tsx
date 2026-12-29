import { focusDialog } from '../ui/District';
import { Coffee, CupSoda, Droplets, Snowflake, X } from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import {
  BETUAH_FRIDGE_ITEMS,
  getBetuahMenuItem,
  useLabStore,
  type BetuahFoodItemId,
} from '../../store/useLabStore';
import { Button, Kbd } from '../ui';

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

export function BetuahFridgeModal() {
  const open = useLabStore((s) => s.betuahFridgeModalOpen);
  const heldFood = useLabStore((s) => s.heldBetuahFood);
  const setBetuahFridgeModalOpen = useLabStore((s) => s.setBetuahFridgeModalOpen);
  const takeFridgeDrink = useLabStore((s) => s.takeFridgeDrink);

  if (!open) return null;

  const heldSpec = getBetuahMenuItem(heldFood);

  const handleTake = (itemId: BetuahFoodItemId) => {
    soundEngine.playFridgeOpen();
    takeFridgeDrink(itemId);
  };

  return (
    <div
      ref={focusDialog}
      className="du-overlay app-ui"
      data-testid="betuah-fridge-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="betuah-fridge-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setBetuahFridgeModalOpen(false);
        }
      }}
    >
      <div className="du-sheet max-w-lg">
        <div className="du-sheet-title">
          <div className="flex items-center gap-2.5 min-w-0">
            <Snowflake className="w-5 h-5 text-[#BAE6FD] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="betuah-fridge-title"
                className="app-display text-[15px] sm:text-[16px] font-bold leading-tight truncate"
              >
                Kulkas Minuman Dingin Betuah (4°C)
              </h2>
              <p className="text-[12px] text-mist truncate">
                Ambil botol minuman dingin langsung dari showcase chiller Lantai 1
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBetuahFridgeModalOpen(false)}
            data-testid="close-betuah-fridge-btn"
            aria-label="Tutup kulkas minuman"
            className="p-1.5 rounded-[2px] hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto app-scroll flex-1 min-h-0">
          {heldSpec && (
            <div className="rounded-[3px] bg-[#FFFBEB] border border-[#FCD34D] px-3 py-2 text-[13px] text-[#92400E]">
              Sedang memegang <strong>{heldSpec.name}</strong>. Mengambil botol baru akan mengganti item di tangan.
            </div>
          )}

          <div className="space-y-2.5">
            {BETUAH_FRIDGE_ITEMS.map((item) => {
              const Icon =
                item.id === 'AIR_MINERAL'
                  ? Droplets
                  : item.id === 'KOPI_BOTOL'
                    ? Coffee
                    : CupSoda;
              const isHeld = heldFood === item.id;
              return (
                <div
                  key={item.id}
                  data-testid={`betuah-fridge-card-${item.id}`}
                  className={`rounded-[3px] border p-3 flex items-center justify-between gap-3 transition-colors ${
                    isHeld
                      ? 'bg-mist border-wayfinding'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-wayfinding'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="size-10 rounded-[3px] bg-wayfinding text-[#BAE6FD] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13.5px] font-bold text-print">
                          {item.name}
                        </span>
                        <span className="app-mono text-[12px] font-bold text-wayfinding bg-mist border border-rule px-1.5 py-0.5 rounded-[2px]">
                          {formatRupiah(item.priceRp)}
                        </span>
                      </div>
                      <p className="text-[13px] text-[#475569] leading-snug mt-0.5">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleTake(item.id)}
                    data-testid={`fridge-take-${item.id}-btn`}
                    className="shrink-0"
                  >
                    Ambil
                  </Button>
                </div>
              );
            })}
          </div>

          <div className="rounded-[3px] bg-newsprint border border-rule px-3 py-2.5 text-[13px] text-copy space-y-1">
            <div className="font-semibold text-wayfinding">Tips Minuman Kulkas:</div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <Kbd>F</Kbd> Minum Dingin
              </span>
              <span className="inline-flex items-center gap-1">
                <Kbd>Klik Meja</Kbd> Taruh di Meja (bisa diminum di meja!)
              </span>
              <span className="inline-flex items-center gap-1">
                <Kbd>Q</Kbd> Lempar
              </span>
            </div>
          </div>
        </div>

        <div className="px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between gap-2 shrink-0">
          <span className="text-[12px] text-note app-mono">
            Tekan ESC untuk menutup pintu kulkas
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setBetuahFridgeModalOpen(false)}
          >
            Tutup
          </Button>
        </div>
      </div>
    </div>
  );
}
