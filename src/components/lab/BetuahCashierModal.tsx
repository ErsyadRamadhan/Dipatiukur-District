import { focusDialog } from '../ui/District';
import { ClipboardList, CupSoda, ShoppingBag, Soup, Utensils, X } from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import { useMultiplayerStore } from '../../multiplayer/useMultiplayerStore';
import {
  BETUAH_CASHIER_ITEMS,
  getBetuahMenuItem,
  useLabStore,
  type BetuahFoodItemId,
} from '../../store/useLabStore';
import { Button, Kbd } from '../ui';

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

export function BetuahCashierModal() {
  const open = useLabStore((s) => s.betuahCashierModalOpen);
  const heldFood = useLabStore((s) => s.heldBetuahFood);
  const setBetuahCashierModalOpen = useLabStore((s) => s.setBetuahCashierModalOpen);
  const orderBetuahFood = useLabStore((s) => s.orderBetuahFood);
  const pickupBetuahOrderSlip = useLabStore((s) => s.pickupBetuahOrderSlip);
  const mpUsername = useMultiplayerStore((s) => s.username);

  if (!open) return null;

  const heldSpec = getBetuahMenuItem(heldFood);

  const handleOrder = (itemId: BetuahFoodItemId) => {
    soundEngine.playCashierOrder();
    orderBetuahFood(itemId);
  };

  const handleTakeOrderSlip = () => {
    soundEngine.playKeyPress();
    pickupBetuahOrderSlip(mpUsername || '', 1, true);
  };

  return (
    <div
      ref={focusDialog}
      className="du-overlay app-ui"
      data-testid="betuah-cashier-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="betuah-cashier-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setBetuahCashierModalOpen(false);
        }
      }}
    >
      <div className="du-sheet max-w-lg">
        <div className="du-sheet-title">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShoppingBag className="w-5 h-5 text-[#FDE68A] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="betuah-cashier-title"
                className="app-display text-[15px] sm:text-[16px] font-bold leading-tight truncate"
              >
                Kasir Warmindo Betuah (Lantai 1)
              </h2>
              <p className="text-[12px] text-[#FEE2E2] truncate">
                Pesan Indomie hangat atau Es Teh Manis, bawa jalan atau duduk di L1/L2
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBetuahCashierModalOpen(false)}
            data-testid="close-betuah-cashier-btn"
            aria-label="Tutup kasir Betuah"
            className="p-1.5 rounded-[2px] hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto app-scroll flex-1 min-h-0">
          <div className="rounded-[3px] bg-[#FFFDF5] border border-[#D97706] p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <div className="size-9 rounded-[3px] bg-[#FEF3C7] border border-traffic text-[#991B1B] flex items-center justify-center shrink-0">
                <ClipboardList className="w-4.5 h-4.5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-[12.5px] font-bold text-[#7F1D1D]">
                  Kertas Nota Pesanan Bergaris (Antar ke Meja &lt; 30 dtk)
                </div>
                <p className="text-[12px] text-[#78350F] leading-snug">
                  Ambil kertas kosong bergaris tabel, tulis nama, no. meja &amp; menu lalu serahkan ke kasir.
                </p>
              </div>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={handleTakeOrderSlip}
              data-testid="cashier-take-order-slip-btn"
              className="shrink-0 bg-[#B45309] hover:bg-[#92400E] border-[#B45309]"
            >
              Ambil Kertas Nota
            </Button>
          </div>

          {heldSpec && (
            <div className="rounded-[3px] bg-[#FFFBEB] border border-[#FCD34D] px-3 py-2 text-[13px] text-[#92400E] flex items-center justify-between gap-2">
              <span>
                Sedang memegang <strong>{heldSpec.name}</strong>. Pesanan baru akan mengganti item di tangan.
              </span>
            </div>
          )}

          <div className="space-y-2.5">
            {BETUAH_CASHIER_ITEMS.map((item) => {
              const Icon =
                item.id === 'ES_TEH'
                  ? CupSoda
                  : item.id === 'INDOMIE_REBUS'
                    ? Soup
                    : Utensils;
              const isHeld = heldFood === item.id;
              return (
                <div
                  key={item.id}
                  data-testid={`betuah-menu-card-${item.id}`}
                  className={`rounded-[3px] border p-3 flex items-center justify-between gap-3 transition-colors ${
                    isHeld
                      ? 'bg-[#FEF2F2] border-[#DC2626]'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#991B1B]'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="size-10 rounded-[3px] bg-[#991B1B] text-[#FDE68A] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13.5px] font-bold text-print">
                          {item.name}
                        </span>
                        <span className="app-mono text-[12px] font-bold text-[#991B1B] bg-[#FEE2E2] border border-[#FECACA] px-1.5 py-0.5 rounded-[2px]">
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
                    onClick={() => handleOrder(item.id)}
                    data-testid={`order-${item.id}-btn`}
                    className="shrink-0 bg-[#991B1B] hover:bg-[#7F1D1D] border-[#991B1B]"
                  >
                    Pesan
                  </Button>
                </div>
              );
            })}
          </div>

          <div className="rounded-[3px] bg-newsprint border border-rule px-3 py-2.5 text-[13px] text-copy space-y-1">
            <div className="font-semibold text-wayfinding">Cara Menikmati Pesanan:</div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <Kbd>F</Kbd> Makan / Minum
              </span>
              <span className="inline-flex items-center gap-1">
                <Kbd>Klik Meja</Kbd> Taruh di Meja
              </span>
              <span className="inline-flex items-center gap-1">
                <Kbd>Q</Kbd> Lempar
              </span>
              <span className="inline-flex items-center gap-1">
                <Kbd>Klik Kursi</Kbd> Duduk sambil pegang
              </span>
            </div>
          </div>
        </div>

        <div className="px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between gap-2 shrink-0">
          <span className="text-[12px] text-note app-mono">
            Tekan ESC untuk kembali ke Warmindo
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setBetuahCashierModalOpen(false)}
          >
            Tutup
          </Button>
        </div>
      </div>
    </div>
  );
}
