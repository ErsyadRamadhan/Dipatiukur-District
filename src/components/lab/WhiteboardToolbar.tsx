import { ArrowLeft, Eraser, PenTool, RotateCcw, Trash2 } from 'lucide-react';
import { useMobileLayout } from '../../hooks/useMobileLayout';
import {
  useLabStore,
  type WhiteboardBrushSize,
  type WhiteboardColor,
} from '../../store';
import { Button, Kbd } from '../ui';

const MARKER_COLORS: Array<{
  color: WhiteboardColor;
  label: string;
  testId: string;
  keyHint: string;
}> = [
  { color: '#111827', label: 'Spidol Hitam', testId: 'wb-color-black', keyHint: '1' },
  { color: '#1d4ed8', label: 'Spidol Biru', testId: 'wb-color-blue', keyHint: '2' },
  { color: '#dc2626', label: 'Spidol Merah', testId: 'wb-color-red', keyHint: '3' },
  { color: '#15803d', label: 'Spidol Hijau', testId: 'wb-color-green', keyHint: '4' },
];

const BRUSH_SIZES: Array<{ size: WhiteboardBrushSize; label: string }> = [
  { size: 'SM', label: 'S' },
  { size: 'MD', label: 'M' },
  { size: 'LG', label: 'L' },
];

export interface WhiteboardToolbarProps {
  onClear: () => void;
  onResetNotes: () => void;
}

export function WhiteboardToolbar({ onClear, onResetNotes }: WhiteboardToolbarProps) {
  const { showTouchControls } = useMobileLayout();
  const whiteboardTool = useLabStore((s) => s.whiteboardTool);
  const whiteboardColor = useLabStore((s) => s.whiteboardColor);
  const whiteboardBrushSize = useLabStore((s) => s.whiteboardBrushSize);

  const setWhiteboardTool = useLabStore((s) => s.setWhiteboardTool);
  const setWhiteboardColor = useLabStore((s) => s.setWhiteboardColor);
  const setWhiteboardBrushSize = useLabStore((s) => s.setWhiteboardBrushSize);
  const leaveWhiteboard = useLabStore((s) => s.leaveWhiteboard);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4 app-ui"
      style={{
        paddingTop: 'max(0.65rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.65rem, env(safe-area-inset-bottom))',
      }}
    >
      <div className="flex justify-center">
        <div className="du-tools-heading">
          <PenTool className="w-3.5 h-3.5 text-wayfinding shrink-0" aria-hidden="true" />
          <span className="app-display font-bold text-wayfinding shrink-0">Papan Tulis</span>
          <span className="text-rule shrink-0">/</span>
          <span className="text-copy text-[11px] sm:text-[11.5px] truncate">
            {showTouchControls
              ? 'Geser jari untuk menulis · Pilih Penghapus untuk menghapus'
              : 'Tahan klik kiri untuk menulis · Tahan klik kanan untuk menghapus cepat'}
          </span>
        </div>
      </div>

      <div className="flex justify-center max-w-full">
        <div
          data-testid="whiteboard-toolbar"
          className="du-tools"
        >
          {/* Marker Color Tray */}
          <div className="flex items-center gap-1.5 p-1 rounded-[2px] bg-newsprint border border-[#C5D9F2] shrink-0">
            {MARKER_COLORS.map((item) => {
              const active = whiteboardTool === 'MARKER' && whiteboardColor === item.color;
              return (
                <button
                  key={item.color}
                  type="button"
                  title={`${item.label} (${item.keyHint})`}
                  aria-label={item.label}
                  data-testid={item.testId}
                  onClick={() => setWhiteboardColor(item.color)}
                  className={`size-8 sm:size-6 rounded-[2px] flex items-center justify-center border transition-[transform,border-color] duration-120 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wayfinding ${
                    active
                      ? 'border-2 border-white ring-2 ring-wayfinding scale-105'
                      : 'border-rule hover:border-wayfinding'
                  }`}
                  style={{ backgroundColor: item.color }}
                >
                  <span className="text-[10px] font-bold app-mono text-white">{item.keyHint}</span>
                </button>
              );
            })}
          </div>

          {/* Eraser Toggle */}
          <Button
            variant={whiteboardTool === 'ERASER' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setWhiteboardTool('ERASER')}
            data-testid="wb-tool-eraser"
            className="min-h-[38px] sm:min-h-0"
          >
            <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Penghapus</span>
            <Kbd className="hidden sm:inline-flex">5</Kbd>
          </Button>

          {/* Brush Size */}
          <div className="flex items-center gap-1 px-2 border-l border-r border-rule shrink-0">
            {BRUSH_SIZES.map((b) => {
              const active = whiteboardBrushSize === b.size;
              return (
                <button
                  key={b.size}
                  type="button"
                  aria-label={`Ukuran kuas ${b.label}`}
                  onClick={() => setWhiteboardBrushSize(b.size)}
                  data-testid={`wb-size-${b.size.toLowerCase()}`}
                  className={`size-8 sm:w-7 sm:h-7 rounded-[2px] text-[11px] font-semibold app-mono transition-colors duration-120 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wayfinding ${
                    active
                      ? 'bg-wayfinding text-white shadow-sm'
                      : 'bg-newsprint border border-rule text-copy hover:text-wayfinding hover:bg-mist'
                  }`}
                >
                  {b.label}
                </button>
              );
            })}
          </div>

          {/* Clear All & Reset Notes */}
          <Button
            variant="destructive"
            size="sm"
            onClick={onClear}
            data-testid="wb-clear-btn"
            className="min-h-[38px] sm:min-h-0"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hapus Semua</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={onResetNotes}
            data-testid="wb-reset-notes-btn"
            className="min-h-[38px] sm:min-h-0"
          >
            <RotateCcw className="w-3.5 h-3.5 text-wayfinding" aria-hidden="true" />
            <span>Reset Catatan</span>
          </Button>

          {/* Exit */}
          <Button
            variant="ghost"
            size="sm"
            onClick={leaveWhiteboard}
            data-testid="wb-exit-btn"
            className="min-h-[38px] sm:min-h-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Kembali</span>
            <Kbd className="hidden sm:inline-flex">ESC</Kbd>
          </Button>
        </div>
      </div>
    </div>
  );
}
