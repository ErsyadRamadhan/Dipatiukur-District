import { focusDialog } from '../ui/District';
import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useLabStore, WASTED_RESPAWN_DELAY_MS } from '../../store';

const FADE_TO_BLACK_LEAD_MS = 360;
const EARLY_RESPAWN_UNLOCK_MS = 900;

export function PlayerHealthOverlay() {
  const interactionMode = useLabStore((s) => s.interactionMode);
  const playerHealth = useLabStore((s) => s.playerHealth);
  const playerMaxHealth = useLabStore((s) => s.playerMaxHealth);
  const playerDamageFlashSeq = useLabStore((s) => s.playerDamageFlashSeq);
  const lastDamageAmount = useLabStore((s) => s.lastDamageAmount);
  const playerWasted = useLabStore((s) => s.playerWasted);
  const playerWastedCause = useLabStore((s) => s.playerWastedCause);
  const playerRespawnSeq = useLabStore((s) => s.playerRespawnSeq);
  const meleeHitFeedback = useLabStore((s) => s.meleeHitFeedback);
  const respawnPlayerAtInitialSpawn = useLabStore((s) => s.respawnPlayerAtInitialSpawn);

  const [damageFlashActive, setDamageFlashActive] = useState(false);
  const [hitmarkerActive, setHitmarkerActive] = useState(false);
  const [hitBadgeActive, setHitBadgeActive] = useState(false);
  const [wastedCountdownSec, setWastedCountdownSec] = useState(
    Math.ceil(WASTED_RESPAWN_DELAY_MS / 1000)
  );
  const [wastedFadingBlack, setWastedFadingBlack] = useState(false);
  const [canEarlyRespawn, setCanEarlyRespawn] = useState(false);
  const [respawnFlashActive, setRespawnFlashActive] = useState(false);

  // Brief crimson edge flash + floating -HP indicator on hit while alive
  useEffect(() => {
    if (playerDamageFlashSeq <= 0 || playerWasted) {
      setDamageFlashActive(false);
      return;
    }
    setDamageFlashActive(true);
    const id = window.setTimeout(() => {
      setDamageFlashActive(false);
    }, 560);
    return () => window.clearTimeout(id);
  }, [playerDamageFlashSeq, playerWasted]);

  // Brief fade-from-black curtain right after respawning at initial Lab spawn
  useEffect(() => {
    if (playerRespawnSeq <= 0) return;
    setDamageFlashActive(false);
    setRespawnFlashActive(true);
    const id = window.setTimeout(() => {
      setRespawnFlashActive(false);
    }, 540);
    return () => window.clearTimeout(id);
  }, [playerRespawnSeq]);

  // Brief crosshair hitmarker + damage feed badge when landing a melee punch on a peer
  useEffect(() => {
    if (!meleeHitFeedback || meleeHitFeedback.seq <= 0) return;
    setHitmarkerActive(true);
    setHitBadgeActive(true);
    const markId = window.setTimeout(() => setHitmarkerActive(false), 260);
    const badgeId = window.setTimeout(() => setHitBadgeActive(false), 950);
    return () => {
      window.clearTimeout(markId);
      window.clearTimeout(badgeId);
    };
  }, [meleeHitFeedback]);

  // Classic GTA WASTED countdown, fade-to-black, auto-respawn & optional Space/Enter shortcut
  useEffect(() => {
    if (!playerWasted) {
      setWastedFadingBlack(false);
      setCanEarlyRespawn(false);
      setWastedCountdownSec(Math.ceil(WASTED_RESPAWN_DELAY_MS / 1000));
      return;
    }

    const startedAt = Date.now();
    setWastedFadingBlack(false);
    setCanEarlyRespawn(false);
    setWastedCountdownSec(Math.ceil(WASTED_RESPAWN_DELAY_MS / 1000));

    const unlockId = window.setTimeout(() => {
      setCanEarlyRespawn(true);
    }, EARLY_RESPAWN_UNLOCK_MS);

    const fadeId = window.setTimeout(() => {
      setWastedFadingBlack(true);
    }, Math.max(0, WASTED_RESPAWN_DELAY_MS - FADE_TO_BLACK_LEAD_MS));

    const respawnId = window.setTimeout(() => {
      respawnPlayerAtInitialSpawn();
    }, WASTED_RESPAWN_DELAY_MS);

    const tickId = window.setInterval(() => {
      const remainingMs = Math.max(0, WASTED_RESPAWN_DELAY_MS - (Date.now() - startedAt));
      setWastedCountdownSec(Math.max(1, Math.ceil(remainingMs / 1000)));
    }, 200);

    return () => {
      window.clearTimeout(unlockId);
      window.clearTimeout(fadeId);
      window.clearTimeout(respawnId);
      window.clearInterval(tickId);
    };
  }, [playerWasted, respawnPlayerAtInitialSpawn]);

  useEffect(() => {
    if (!playerWasted || !canEarlyRespawn) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        respawnPlayerAtInitialSpawn();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canEarlyRespawn, playerWasted, respawnPlayerAtInitialSpawn]);

  const hpRatio = playerHealth / Math.max(1, playerMaxHealth);
  const showLowHealthPulse =
    !playerWasted &&
    playerHealth > 0 &&
    hpRatio <= 0.25 &&
    interactionMode === 'ROAMING';

  return (
    <>
      {/* 1. Red radial damage flash + floating -HP feedback on vehicle impact */}
      {damageFlashActive && !playerWasted && (
        <div
          key={`dmg-${playerDamageFlashSeq}`}
          data-testid="player-damage-flash"
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-30 damage-vignette-flash"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(220,38,38,0) 46%, rgba(185,28,28,0.52) 100%)',
          }}
        >
          {lastDamageAmount > 0 && (
            <div className="absolute left-1/2 bottom-28 -translate-x-1/2 rounded-[3px] bg-[#7f1d1d]/90 border border-[#f87171]/60 px-2.5 py-1 app-mono text-xs font-extrabold tracking-wider text-[#fecaca] shadow-lg">
              -{lastDamageAmount} HP
            </div>
          )}
        </div>
      )}

      {/* 2. Subtle pulsing critical-HP vignette when <= 25% HP */}
      {showLowHealthPulse && (
        <div
          data-testid="player-low-health-vignette"
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-20 motion-safe:animate-pulse"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(185,28,28,0) 58%, rgba(153,27,27,0.34) 100%)',
          }}
        />
      )}

      {/* 3. Authentic GTA V WASTED death screen overlay (grayscale slow-mo + PNG banner) */}
      {playerWasted && (
        <div
          data-testid="wasted-overlay"
          ref={focusDialog}
          role="alertdialog"
          aria-modal="true"
          aria-label="WASTED"
          className="pointer-events-auto fixed inset-0 z-45 flex items-center justify-center select-none"
        >
          {/* Animated grayscale ("efek abu") cinematic desaturation backdrop */}
          <div
            aria-hidden="true"
            className="absolute inset-0 wasted-gray-desaturate bg-[#0b0e14]/38"
            style={{
              backgroundImage:
                'radial-gradient(ellipse at center, rgba(16,18,22,0.08) 34%, rgba(6,8,12,0.72) 100%)',
            }}
          />

          {/* Brief monochrome impact shock flash on lethal hit */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-white/20 wasted-shock-flash"
          />

          <div className="du-respawn app-ui">
            <img
              src="/images/wasted-banner.png"
              alt="WASTED"
              width={900}
              height={260}
              data-testid="wasted-banner-img"
              draggable={false}
              className="du-out"
            />
            <span className="sr-only">WASTED</span>

            {playerWastedCause && (
              <p className="mt-2.5 app-ui text-xs sm:text-sm font-medium text-[#e2e8f0]/90">
                {playerWastedCause}
              </p>
            )}

            <p className="du-countdown">
              Kembali ke distrik dalam {wastedCountdownSec} detik
            </p>

            {canEarlyRespawn && (
              <button
                type="button"
                data-testid="wasted-respawn-btn"
                onClick={() => respawnPlayerAtInitialSpawn()}
                className="du-alt"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#f87171]" aria-hidden="true" />
                <span>Respawn Sekarang (Spasi)</span>
              </button>
            )}
          </div>

          {/* Smooth fade-to-black cut right before respawning */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-20 bg-black transition-opacity duration-350 ${
              wastedFadingBlack ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </div>
      )}

      {/* 4. Brief black wake-up fade-out when spawning back at Lab UNIKOM */}
      {respawnFlashActive && !playerWasted && (
        <div
          key={`respawn-${playerRespawnSeq}`}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 bg-black respawn-fade-in"
        />
      )}

      {/* 5. Crosshair hitmarker & compact combat feed when landing a melee punch */}
      {hitmarkerActive && !playerWasted && meleeHitFeedback && (
        <div
          key={`hm-${meleeHitFeedback.seq}`}
          data-testid="melee-hitmarker"
          aria-hidden="true"
          className="pointer-events-none fixed left-1/2 top-1/2 z-35 -translate-x-1/2 -translate-y-1/2"
        >
          <svg
            viewBox="0 0 28 28"
            className={`w-7 h-7 drop-shadow-[0_0_4px_rgba(0,0,0,0.9)] ${
              meleeHitFeedback.combo === 2 ? 'text-[#ef4444]' : 'text-white'
            }`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="square"
          >
            <path d="M5 5l5 5M23 5l-5 5M5 23l5-5M23 23l-5-5" />
          </svg>
        </div>
      )}

      {hitBadgeActive && !playerWasted && meleeHitFeedback && (
        <div
          key={`hb-${meleeHitFeedback.seq}`}
          data-testid="melee-hit-badge"
          aria-hidden="true"
          className="pointer-events-none fixed left-1/2 top-[calc(50%+26px)] z-35 -translate-x-1/2 rounded-[3px] bg-[#090d16]/88 border border-[#f87171]/60 px-2.5 py-0.5 app-mono text-[11px] font-extrabold text-[#fecaca] shadow-lg whitespace-nowrap"
        >
          {meleeHitFeedback.combo === 2 ? 'HOOK! ' : ''}-{meleeHitFeedback.damage} HP →{' '}
          {meleeHitFeedback.targetName}
        </div>
      )}
    </>
  );
}
