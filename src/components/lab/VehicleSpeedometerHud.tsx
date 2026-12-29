import { useFuelStore } from '../../store/useFuelStore';
import { FuelDialog, VehicleFuelHud } from './VehicleFuelHud';
import { useId, useMemo } from 'react';
import { soundEngine } from '../../audio/soundEngine';
import type { RidingMotorcycleHudState } from '../../store/useLabStore';

export interface VehicleSpeedometerHudProps {
  vehicle: RidingMotorcycleHudState;
  showTouchControls: boolean;
  onRepairCar: () => void;
  onDismount: () => void;
}

const DIAL_CX = 92;
const DIAL_CY = 82;
const TRACK_RADIUS = 66;
const START_ANGLE_DEG = 150; // 8 o'clock (0 km/h)
const SWEEP_DEG = 240; // 150 deg -> 390 deg (4 o'clock)
const FULL_ARC_LEN = (SWEEP_DEG / 360) * 2 * Math.PI * TRACK_RADIUS;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const start = polarToCartesian(cx, cy, r, startDeg);
  const end = polarToCartesian(cx, cy, r, endDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export function computeSpeedometerMetrics(vehicle: RidingMotorcycleHudState): {
  isCar: boolean;
  maxKmh: number;
  redlineKmh: number;
  clampedKmh: number;
  speedRatio: number;
  needleDeg: number;
  inRedline: boolean;
} {
  const isCar = vehicle.vehicleKind === 'CAR';
  const maxKmh = isCar ? 120 : 90;
  const redlineKmh = isCar ? 90 : 70;
  const rawKmh = Number.isFinite(vehicle.speedKmh) ? Math.max(0, vehicle.speedKmh) : 0;
  const clampedKmh = Math.min(maxKmh, rawKmh);
  const speedRatio = clampedKmh / maxKmh;
  const needleDeg = -120 + speedRatio * SWEEP_DEG;
  const inRedline = rawKmh >= redlineKmh;
  return { isCar, maxKmh, redlineKmh, clampedKmh, speedRatio, needleDeg, inRedline };
}

interface DialTick {
  key: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  labelX: number;
  labelY: number;
  value: number;
  major: boolean;
  redline: boolean;
}

export function VehicleSpeedometerHud({
  vehicle,
  showTouchControls,
  onRepairCar,
  onDismount,
}: VehicleSpeedometerHudProps) {
  const uid = useId();
  const scrimGradientId = `speedo-scrim-${uid.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const { isCar, maxKmh, redlineKmh, speedRatio, needleDeg, inRedline } =
    computeSpeedometerMetrics(vehicle);

  const majorStep = isCar ? 20 : 15;
  const minorStep = 5;

  const dialGeometry = useMemo(() => {
    const outerBezelPath = describeArc(
      DIAL_CX,
      DIAL_CY,
      TRACK_RADIUS + 6,
      START_ANGLE_DEG - 4,
      START_ANGLE_DEG + SWEEP_DEG + 4
    );
    const innerRingPath = describeArc(
      DIAL_CX,
      DIAL_CY,
      TRACK_RADIUS - 15,
      START_ANGLE_DEG,
      START_ANGLE_DEG + SWEEP_DEG
    );
    const trackPath = describeArc(
      DIAL_CX,
      DIAL_CY,
      TRACK_RADIUS,
      START_ANGLE_DEG,
      START_ANGLE_DEG + SWEEP_DEG
    );
    const redlineStartDeg = START_ANGLE_DEG + (redlineKmh / maxKmh) * SWEEP_DEG;
    const redlinePath = describeArc(
      DIAL_CX,
      DIAL_CY,
      TRACK_RADIUS,
      redlineStartDeg,
      START_ANGLE_DEG + SWEEP_DEG
    );

    const ticks: DialTick[] = [];
    for (let v = 0; v <= maxKmh; v += minorStep) {
      const major = v % majorStep === 0;
      const angle = START_ANGLE_DEG + (v / maxKmh) * SWEEP_DEG;
      const outerR = TRACK_RADIUS - 4;
      const innerR = major ? TRACK_RADIUS - 13 : TRACK_RADIUS - 8.5;
      const labelR = TRACK_RADIUS - 22.5;
      const p1 = polarToCartesian(DIAL_CX, DIAL_CY, outerR, angle);
      const p2 = polarToCartesian(DIAL_CX, DIAL_CY, innerR, angle);
      const lp = polarToCartesian(DIAL_CX, DIAL_CY, labelR, angle);
      ticks.push({
        key: v,
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        labelX: lp.x,
        labelY: lp.y,
        value: v,
        major,
        redline: v >= redlineKmh,
      });
    }
    return { outerBezelPath, innerRingPath, trackPath, redlinePath, ticks };
  }, [maxKmh, majorStep, minorStep, redlineKmh]);

  const servicing = useFuelStore(s => !!s.service);
  if (servicing) return <FuelDialog label={vehicle.label} />;

  const integrity = isCar
    ? Math.max(0, Math.min(100, Math.round(vehicle.integrity ?? 100)))
    : 100;
  const showRepair = isCar && integrity < 100;

  const integrityBarClass =
    integrity >= 60
      ? 'bg-[#22c55e]'
      : integrity >= 30
        ? 'bg-traffic'
        : 'bg-[#ef4444]';
  const integrityTextClass =
    integrity >= 60
      ? 'text-[#f1f5f9]'
      : integrity >= 30
        ? 'text-[#fde68a]'
        : 'text-[#fecaca]';

  const activeStrokeColor = vehicle.boosting
    ? 'var(--du-yellow)'
    : inRedline
      ? '#ef4444'
      : 'var(--du-mint)';

  const dashOffset = FULL_ARC_LEN * (1 - speedRatio);
  const actionClass = showTouchControls ? 'min-h-[40px]' : 'min-h-[34px]';

  return (
    <aside
      data-testid="motorcycle-riding-hud"
      aria-label={isCar ? 'Speedometer Mobil' : 'Speedometer Motor'}
      className="du-driving-dial app-ui"
      data-touch={showTouchControls}
      style={{
        right: showTouchControls
          ? 'max(0.75rem, env(safe-area-inset-right))'
          : '1rem',
        bottom: showTouchControls
          ? 'max(4.75rem, calc(env(safe-area-inset-bottom) + 4.35rem))'
          : '1rem',
      }}
    >
      <div className="du-cluster bg-transparent">
        <div className="du-instruments">
          <div className="du-car-title">
            <span>{vehicle.label}</span>
            <span data-testid="vehicle-boost-telltale" data-boost={vehicle.boosting}>
              {isCar ? 'TURBO' : 'BOOST'}
            </span>
          </div>
          <svg
            viewBox="0 0 184 140"
            className="w-full h-auto block overflow-visible"
            role="img"
            aria-label={`Kecepatan ${vehicle.speedKmh} kilometer per jam`}
          >
            <defs>
              <radialGradient id={scrimGradientId} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#020e10" stopOpacity="0.68" />
                <stop offset="56%" stopColor="#020e10" stopOpacity="0.42" />
                <stop offset="84%" stopColor="#020e10" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#020e10" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Feathered optical smoke scrim so 3D street remains visible behind dial */}
            <circle cx={DIAL_CX} cy={DIAL_CY} r={TRACK_RADIUS + 14} fill={`url(#${scrimGradientId})`} />

            {/* Open outer hairline optical bezel & inner guide ring */}
            <path
              d={dialGeometry.outerBezelPath}
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1"
            />
            <path
              d={dialGeometry.innerRingPath}
              fill="none"
              stroke="rgba(255,255,255,0.10)"
              strokeWidth="0.75"
            />

            {/* Base 240-deg translucent track */}
            <path
              d={dialGeometry.trackPath}
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="5.5"
              strokeLinecap="butt"
            />

            {/* Redline threshold arc */}
            <path
              d={dialGeometry.redlinePath}
              fill="none"
              stroke="rgba(239,68,68,0.48)"
              strokeWidth="5.5"
              strokeLinecap="butt"
            />

            {/* Active live speed arc */}
            <path
              d={dialGeometry.trackPath}
              fill="none"
              stroke={activeStrokeColor}
              strokeWidth="5.5"
              strokeLinecap="butt"
              strokeDasharray={FULL_ARC_LEN}
              strokeDashoffset={dashOffset}
              className="motion-reduce:!transition-none"
              style={{
                transition: 'stroke-dashoffset 95ms linear, stroke 120ms ease-out',
              }}
            />

            {/* Precision calibration ticks & halo-stroked numerals */}
            {dialGeometry.ticks.map((t) => (
              <g key={t.key}>
                <line
                  x1={t.x1}
                  y1={t.y1}
                  x2={t.x2}
                  y2={t.y2}
                  stroke={
                    t.redline
                      ? t.major
                        ? '#fecaca'
                        : 'rgba(254,202,202,0.58)'
                      : t.major
                        ? 'rgba(248,250,252,0.94)'
                        : 'rgba(203,213,225,0.46)'
                  }
                  strokeWidth={t.major ? '1.6' : '1'}
                />
                {t.major && (
                  <text
                    x={t.labelX}
                    y={t.labelY + 3}
                    textAnchor="middle"
                    className="app-mono"
                    fontSize="11"
                    fontWeight="700"
                    fill={t.redline ? '#fecaca' : '#f1f5f9'}
                    stroke="rgba(5,7,11,0.92)"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                    paintOrder="stroke"
                  >
                    {t.value}
                  </text>
                )}
              </g>
            ))}

            {/* Tapered mechanical backlit needle */}
            <g
              data-testid="speedometer-needle"
              className="motion-reduce:!transition-none"
              style={{
                transform: `rotate(${needleDeg.toFixed(1)}deg)`,
                transformOrigin: `${DIAL_CX}px ${DIAL_CY}px`,
                transition: 'transform 95ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <polygon
                points={`${DIAL_CX - 2.3},${DIAL_CY + 10} ${DIAL_CX + 2.3},${DIAL_CY + 10} ${DIAL_CX + 0.65},${DIAL_CY - 54} ${DIAL_CX - 0.65},${DIAL_CY - 54}`}
                fill={vehicle.boosting ? '#fbbf24' : '#ef4444'}
              />
              <line
                x1={DIAL_CX}
                y1={DIAL_CY + 4}
                x2={DIAL_CX}
                y2={DIAL_CY - 50}
                stroke="rgba(255,255,255,0.45)"
                strokeWidth="0.6"
              />
            </g>

            {/* Open machined center hub ring */}
            <circle
              cx={DIAL_CX}
              cy={DIAL_CY}
              r="6"
              fill="rgba(9,12,17,0.78)"
              stroke="rgba(255,255,255,0.30)"
              strokeWidth="1.2"
            />
            <circle cx={DIAL_CX} cy={DIAL_CY} r="2" fill="#f8fafc" />
          </svg>

          <div className="du-speed">
            <span data-testid="motorcycle-speed-readout" data-fast={inRedline}>
              <b>{vehicle.speedKmh}</b> km/h
            </span>
            {isCar && vehicle.gear && (
              <span data-testid="car-gear-readout" className="du-gear">{vehicle.gear}</span>
            )}
          </div>
        </div>
        <VehicleFuelHud touch={showTouchControls} />
        {isCar && (
          <div className="du-integrity">
            <div className="flex items-center justify-between gap-2">
              <span
                data-testid="car-integrity-readout"
                className={`app-mono text-[12px] font-semibold uppercase tracking-[0.05em] tabular-nums ${integrityTextClass}`}
              >
                Bodi {integrity}%
              </span>
              {integrity < 60 && (
                <span className="app-mono text-[11px] font-bold uppercase tracking-[0.06em] text-[#fecaca]">
                  {integrity < 30 ? 'KRITIS' : 'PENYOK'}
                </span>
              )}
            </div>
            <div
              role="progressbar"
              aria-label="Integritas bodi mobil"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={integrity}
              className="h-1 w-full rounded-[1px] bg-white/15 overflow-hidden"
            >
              <div
                className={`h-full transition-[width,background-color] duration-150 motion-reduce:!transition-none ${integrityBarClass}`}
                style={{ width: `${integrity}%` }}
              />
            </div>
          </div>
        )}

        <div className="du-car-buttons">
          {showRepair && (
            <button
              type="button"
              onClick={onRepairCar}
              data-testid="car-repair-btn"
              title="Perbaiki bodi dan roda mobil (R)"
              aria-label="Perbaiki bodi dan roda mobil"
              className={actionClass}
            >
              <span>Perbaiki</span>
              {!showTouchControls && <kbd>R</kbd>}
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              isCar ? soundEngine.playCarHorn() : soundEngine.playBikeHorn()
            }
            data-testid="motorcycle-horn-btn"
            title="Bunyikan klakson (H)"
            aria-label="Bunyikan klakson"
            className={actionClass}
          >
            <span>Klakson</span>
            {!showTouchControls && <kbd>H</kbd>}
          </button>
          <button
            type="button"
            onClick={onDismount}
            data-testid="motorcycle-dismount-btn"
            title={isCar ? 'Keluar dari mobil (E)' : 'Turun dari motor (E)'}
            aria-label={isCar ? 'Keluar dari mobil' : 'Turun dari motor'}
            className={actionClass}
          >
            <span>{isCar ? 'Keluar' : 'Turun'}</span>
            {!showTouchControls && <kbd>E</kbd>}
          </button>
        </div>
      </div>
    </aside>
  );
}
