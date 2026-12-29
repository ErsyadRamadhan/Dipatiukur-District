import { focusDialog } from '../ui/District';
import { useEffect, useMemo, useState } from 'react';
import { ClipboardList, Minus, PenLine, Plus, Send, Trash2, X } from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import { BETUAH_NUMBERED_TABLES } from '../../lab3d/betuahLayout';
import { useMultiplayerStore } from '../../multiplayer/useMultiplayerStore';
import {
  BETUAH_MENU_ITEMS,
  computeBetuahOrderPrepMs,
  useLabStore,
  type BetuahFoodItemId,
} from '../../store/useLabStore';
import { Button } from '../ui';

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

export function BetuahOrderSlipModal() {
  const open = useLabStore((s) => s.betuahOrderSlipModalOpen);
  const heldSlip = useLabStore((s) => s.heldBetuahOrderSlip);
  const setBetuahOrderSlipModalOpen = useLabStore((s) => s.setBetuahOrderSlipModalOpen);
  const saveBetuahOrderSlipDraft = useLabStore((s) => s.saveBetuahOrderSlipDraft);
  const discardBetuahOrderSlip = useLabStore((s) => s.discardBetuahOrderSlip);
  const submitBetuahOrderSlipToCashier = useLabStore((s) => s.submitBetuahOrderSlipToCashier);
  const mpUsername = useMultiplayerStore((s) => s.username);

  const [customerName, setCustomerName] = useState('');
  const [tableNumber, setTableNumber] = useState<number>(1);
  const [items, setItems] = useState<Partial<Record<BetuahFoodItemId, number>>>({});
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open) return;
    setCustomerName(heldSlip?.customerName || mpUsername || '');
    setTableNumber(heldSlip?.tableNumber ?? 1);
    setItems(heldSlip?.items ? { ...heldSlip.items } : {});
    setNote(heldSlip?.note ?? '');
  }, [open, heldSlip, mpUsername]);

  const l1Tables = useMemo(
    () => BETUAH_NUMBERED_TABLES.filter((t) => t.floor === 1),
    []
  );
  const l2Tables = useMemo(
    () => BETUAH_NUMBERED_TABLES.filter((t) => t.floor === 2),
    []
  );

  if (!open) return null;

  let totalQty = 0;
  let totalPrice = 0;
  for (const menu of BETUAH_MENU_ITEMS) {
    const q = items[menu.id] ?? 0;
    if (q > 0) {
      totalQty += q;
      totalPrice += q * menu.priceRp;
    }
  }
  const estSeconds = totalQty > 0 ? Math.round(computeBetuahOrderPrepMs(totalQty) / 1000) : 0;

  const adjustQty = (id: BetuahFoodItemId, delta: number) => {
    soundEngine.playKeyPress();
    setItems((prev) => {
      const next = Math.max(0, Math.min(6, (prev[id] ?? 0) + delta));
      const copy = { ...prev };
      if (next <= 0) {
        delete copy[id];
      } else {
        copy[id] = next;
      }
      return copy;
    });
  };

  const handleSaveToPaper = () => {
    soundEngine.playKeyPress();
    saveBetuahOrderSlipDraft({
      customerName,
      tableNumber,
      items,
      note,
    });
  };

  const handleSubmitToCashier = () => {
    if (totalQty <= 0) return;
    soundEngine.playCashierOrder();
    submitBetuahOrderSlipToCashier({
      customerName,
      tableNumber,
      items,
      note,
    });
  };

  const handleDiscard = () => {
    soundEngine.playKeyPress();
    discardBetuahOrderSlip();
  };

  return (
    <div
      ref={focusDialog}
      className="du-overlay app-ui"
      data-testid="betuah-order-slip-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="betuah-order-slip-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setBetuahOrderSlipModalOpen(false);
        }
      }}
    >
      <div className="du-sheet max-w-2xl">
        {/* Warmindo Paper Header */}
        <div className="du-sheet-title">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClipboardList className="w-5 h-5 text-[#FDE68A] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="betuah-order-slip-title"
                className="app-display text-[15px] sm:text-[16px] font-bold leading-tight truncate"
              >
                Kertas Nota Pesanan · Warmindo Betuah
              </h2>
              <p className="text-[12px] text-[#FEE2E2] truncate">
                Isi nama, no. meja & menu lalu serahkan ke Kasir (diantar ke meja &lt; 30 detik)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBetuahOrderSlipModalOpen(false)}
            data-testid="close-order-slip-btn"
            aria-label="Tutup kertas pesanan"
            className="p-1.5 rounded-[2px] hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Ruled Paper Form Content */}
        <div className="p-3.5 sm:p-4 space-y-3 overflow-y-auto app-scroll flex-1 min-h-0 bg-[#FFFDF5]">
          {/* Customer Name & Table Number */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-[3px] border border-[#94A3B8] bg-[#FFFBEB]/75 p-3">
            <div>
              <label
                htmlFor="order-slip-name"
                className="block text-[12px] font-bold uppercase tracking-wider text-[#7F1D1D] mb-1"
              >
                Nama Pemesan
              </label>
              <input
                id="order-slip-name"
                type="text"
                maxLength={32}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Tulis nama kamu..."
                data-testid="order-slip-name-input"
                className="w-full rounded-[2px] border-b-2 border-[#64748B] bg-white/90 px-2.5 py-1.5 text-[13px] font-semibold text-[#1D4ED8] placeholder:text-[#64748B] placeholder:font-normal focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label
                htmlFor="order-slip-table"
                className="block text-[12px] font-bold uppercase tracking-wider text-[#7F1D1D] mb-1"
              >
                No. Meja Tujuan
              </label>
              <select
                id="order-slip-table"
                value={tableNumber}
                onChange={(e) => setTableNumber(Number(e.target.value))}
                data-testid="order-slip-table-select"
                className="w-full rounded-[2px] border-b-2 border-[#64748B] bg-white/90 px-2.5 py-1.5 text-[13px] font-bold text-[#1D4ED8] focus:outline-none focus:border-[#1D4ED8] cursor-pointer"
              >
                <optgroup label="Lantai 1 (Depan & Kasir)">
                  {l1Tables.map((t) => (
                    <option key={t.id} value={t.number}>
                      {t.label} (Lantai 1)
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Lantai 2 (Balkon & Smart TV)">
                  {l2Tables.map((t) => (
                    <option key={t.id} value={t.number}>
                      {t.label} (Lantai 2)
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
          </div>

          {/* Ruled Paper Table */}
          <div className="overflow-x-auto rounded-[2px] border border-[#475569] bg-white shadow-xs">
            <table className="w-full border-collapse text-[12.5px]">
              <thead>
                <tr className="bg-[#FEF3C7] text-[#7F1D1D] border-b-2 border-[#475569]">
                  <th className="py-2 px-2 border-r border-[#94A3B8] text-center w-9 font-bold">
                    No
                  </th>
                  <th className="py-2 px-2.5 border-r border-[#94A3B8] text-left font-bold">
                    Menu Pesanan
                  </th>
                  <th className="py-2 px-2 border-r border-[#94A3B8] text-right font-bold whitespace-nowrap">
                    Harga
                  </th>
                  <th className="py-2 px-2 border-r border-[#94A3B8] text-center font-bold w-28">
                    Qty
                  </th>
                  <th className="py-2 px-2.5 text-right font-bold whitespace-nowrap w-24">
                    Subtotal
                  </th>
                </tr>
              </thead>
              <tbody>
                {BETUAH_MENU_ITEMS.map((menu, index) => {
                  const qty = items[menu.id] ?? 0;
                  const subtotal = qty * menu.priceRp;
                  return (
                    <tr
                      key={menu.id}
                      data-testid={`order-slip-row-${menu.id}`}
                      className={`border-b border-[#CBD5E1] transition-colors ${
                        qty > 0 ? 'bg-[#EFF6FF]/85' : 'bg-[#FFFDF5]'
                      }`}
                    >
                      <td className="py-2 px-2 border-r border-[#CBD5E1] text-center app-mono text-[12px] text-[#64748B]">
                        {index + 1}
                      </td>
                      <td className="py-2 px-2.5 border-r border-[#CBD5E1]">
                        <div
                          className={`font-semibold leading-tight ${
                            qty > 0 ? 'text-[#1D4ED8]' : 'text-[#0F172A]'
                          }`}
                        >
                          {menu.name}
                        </div>
                        <div className="text-[12px] text-[#64748B] leading-tight mt-0.5">
                          {menu.source === 'FRIDGE' ? 'Kulkas Dingin' : 'Dapur Hangat'}
                        </div>
                      </td>
                      <td className="py-2 px-2 border-r border-[#CBD5E1] text-right app-mono text-[13px] text-[#334155] whitespace-nowrap">
                        {formatRupiah(menu.priceRp)}
                      </td>
                      <td className="py-1.5 px-2 border-r border-[#CBD5E1]">
                        <div className="inline-flex items-center justify-center gap-1.5 w-full">
                          <button
                            type="button"
                            onClick={() => adjustQty(menu.id, -1)}
                            disabled={qty <= 0}
                            data-testid={`order-slip-dec-${menu.id}`}
                            aria-label={`Kurangi ${menu.name}`}
                            className="size-7 rounded-[2px] border border-[#94A3B8] bg-white text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-35 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span
                            data-testid={`order-slip-qty-${menu.id}`}
                            className={`w-6 text-center app-mono font-bold text-[13px] ${
                              qty > 0 ? 'text-[#1D4ED8]' : 'text-[#64748B]'
                            }`}
                          >
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustQty(menu.id, 1)}
                            disabled={qty >= 6}
                            data-testid={`order-slip-inc-${menu.id}`}
                            aria-label={`Tambah ${menu.name}`}
                            className="size-7 rounded-[2px] border border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-mist disabled:opacity-35 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="py-2 px-2.5 text-right app-mono text-[13px] font-bold whitespace-nowrap">
                        <span className={qty > 0 ? 'text-[#1D4ED8]' : 'text-[#CBD5E1]'}>
                          {qty > 0 ? formatRupiah(subtotal) : '-'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-[#FEF3C7]/85 border-t-2 border-[#475569]">
                  <td colSpan={3} className="py-2 px-2.5 font-bold text-[#7F1D1D]">
                    Total Pesanan ({totalQty} item)
                  </td>
                  <td
                    colSpan={2}
                    data-testid="order-slip-total-price"
                    className="py-2 px-2.5 text-right app-mono font-bold text-[13.5px] text-[#991B1B]"
                  >
                    {formatRupiah(totalPrice)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Optional Note Field */}
          <div>
            <label
              htmlFor="order-slip-note"
              className="block text-[12px] font-bold uppercase tracking-wider text-[#475569] mb-1"
            >
              Catatan Tambahan (Opsional)
            </label>
            <input
              id="order-slip-note"
              type="text"
              maxLength={60}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: Pedas, telur setengah matang, es sedikit..."
              data-testid="order-slip-note-input"
              className="w-full rounded-[2px] border border-[#94A3B8] bg-white px-2.5 py-1.5 text-[12.5px] text-[#1D4ED8] placeholder:text-[#64748B] focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          {/* Delivery Info Callout */}
          <div className="rounded-[3px] bg-[#EFF6FF] border border-[#BFDBFE] px-3 py-2 text-[13px] text-[#1E3A8A] flex flex-wrap items-center justify-between gap-2">
            <span>
              {totalQty > 0 ? (
                <>
                  Siap diserahkan ke kasir. Estimasi pesanan diantar ke{' '}
                  <strong>Meja {String(tableNumber).padStart(2, '0')}</strong> dalam{' '}
                  <strong>~{estSeconds} detik</strong>.
                </>
              ) : (
                'Pilih minimal 1 menu di tabel di atas untuk ditulis pada kertas pesanan.'
              )}
            </span>
          </div>
        </div>

        {/* Footer Buttons */}
        <div className="px-3.5 sm:px-4 py-2.5 bg-[#F8FAFC] border-t border-[#CBD5E1] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleDiscard}
            data-testid="order-slip-discard-btn"
            className="text-[#991B1B] hover:bg-[#FEE2E2]"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Taruh Kembali</span>
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleSaveToPaper}
              data-testid="order-slip-save-btn"
            >
              <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Simpan di Kertas (Bawa ke Kasir)</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={totalQty <= 0}
              onClick={handleSubmitToCashier}
              data-testid="order-slip-submit-btn"
              className="bg-[#991B1B] hover:bg-[#7F1D1D] border-[#991B1B] disabled:opacity-45"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Serahkan ke Kasir</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
