export const GTA_BLIP_SPRITE_IDS = [
  'radar_centre',
  'radar_north',
  'radar_waypoint',
  'radar_laptop',
  'radar_office',
  'radar_biker_clubhouse',
  'radar_pizza_this',
  'radar_bar',
  'radar_barber',
  'radar_crim_holdups',
  'radar_bus',
  'radar_gang_bike',
  'radar_music_studio',
  'radar_bat_club_property',
  'radar_fuel',
  'radar_high_heel',
  'radar_hospital',
  'radar_safehouse',
  'radar_level',
] as const;

export type GtaBlipSpriteId = (typeof GTA_BLIP_SPRITE_IDS)[number];

export interface BlipSpriteDrawOptions {
  tintColor?: string;
  rotationRad?: number;
  alpha?: number;
  fallback?: {
    label: string;
    color: string;
    shape: 'square' | 'diamond' | 'circle';
  };
}

const spriteImageCache = new Map<GtaBlipSpriteId, HTMLImageElement>();
const tintedSpriteCache = new Map<string, HTMLCanvasElement>();

/**
 * Internal sprite IDs map to the project's own map icon set in /public/images/map-icons
 * (original glyphs + Lucide ISC paths, see LICENSE.md there). White glyph areas are tinted at runtime.
 */
export const MAP_ICON_FILES: Readonly<Record<GtaBlipSpriteId, string>> = {
  radar_centre: 'player',
  radar_north: 'north',
  radar_waypoint: 'waypoint',
  radar_laptop: 'laptop',
  radar_office: 'office',
  radar_biker_clubhouse: 'community',
  radar_pizza_this: 'food',
  radar_bar: 'coffee',
  radar_barber: 'barber',
  radar_crim_holdups: 'store',
  radar_bus: 'bus',
  radar_gang_bike: 'bike',
  radar_music_studio: 'radio',
  radar_bat_club_property: 'portal',
  radar_fuel: 'fuel',
  radar_high_heel: 'high-heel',
  radar_hospital: 'hospital',
  radar_safehouse: 'home',
  radar_level: 'dot',
};

export function getGtaBlipUrl(spriteId: GtaBlipSpriteId): string {
  return `/images/map-icons/${MAP_ICON_FILES[spriteId]}.svg`;
}

function isBrowserImageSupported(): boolean {
  if (typeof window === 'undefined' || typeof Image !== 'function') return false;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '')) {
    return false;
  }
  return true;
}

export function getLoadedGtaBlipImage(spriteId: GtaBlipSpriteId): HTMLImageElement | null {
  if (!isBrowserImageSupported()) return null;
  let img = spriteImageCache.get(spriteId);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = getGtaBlipUrl(spriteId);
    spriteImageCache.set(spriteId, img);
  }
  if (img.complete && img.naturalWidth > 0) {
    return img;
  }
  return null;
}

export function preloadGtaBlipSprites(): void {
  if (!isBrowserImageSupported()) return;
  for (const id of GTA_BLIP_SPRITE_IDS) {
    getLoadedGtaBlipImage(id);
  }
}

function getTintedSpriteCanvas(
  spriteId: GtaBlipSpriteId,
  img: HTMLImageElement,
  tintColor: string
): HTMLCanvasElement | HTMLImageElement {
  const key = `${spriteId}:${tintColor}`;
  const existing = tintedSpriteCache.get(key);
  if (existing) return existing;
  if (typeof document === 'undefined') return img;

  const off = document.createElement('canvas');
  off.width = 64;
  off.height = 64;
  const octx = off.getContext('2d');
  if (!octx) return img;

  // Draw map icon, multiply tint onto white glyph (preserving the dark keyline), then mask by alpha
  octx.clearRect(0, 0, 64, 64);
  octx.drawImage(img, 0, 0, 64, 64);
  octx.globalCompositeOperation = 'multiply';
  octx.fillStyle = tintColor;
  octx.fillRect(0, 0, 64, 64);
  octx.globalCompositeOperation = 'destination-in';
  octx.drawImage(img, 0, 0, 64, 64);
  octx.globalCompositeOperation = 'source-over';

  tintedSpriteCache.set(key, off);
  return off;
}

export function drawGtaBlipSprite(
  ctx: CanvasRenderingContext2D,
  spriteId: GtaBlipSpriteId,
  x: number,
  y: number,
  size: number,
  options?: BlipSpriteDrawOptions
): void {
  const img = getLoadedGtaBlipImage(spriteId);
  const alpha = options?.alpha ?? 1;
  const rotationRad = options?.rotationRad ?? 0;

  ctx.save();
  if (alpha < 1) ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  if (rotationRad !== 0) ctx.rotate(rotationRad);

  if (img) {
    const source = options?.tintColor
      ? getTintedSpriteCanvas(spriteId, img, options.tintColor)
      : img;
    const aspect = img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1;
    const drawW = aspect >= 1 ? size : size * aspect;
    const drawH = aspect >= 1 ? size / aspect : size;
    ctx.drawImage(source, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
    ctx.restore();
    return;
  }

  // Graceful geometric fallback (used while sprites warm up or in headless jsdom tests)
  const fb = options?.fallback;
  const half = size * 0.36;
  ctx.fillStyle = fb?.color ?? options?.tintColor ?? '#ffffff';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2.0;

  if (spriteId === 'radar_centre') {
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.45);
    ctx.lineTo(size * 0.34, size * 0.36);
    ctx.lineTo(0, size * 0.16);
    ctx.lineTo(-size * 0.34, size * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (spriteId === 'radar_north') {
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.44, 0, Math.PI * 2);
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.max(8, Math.round(size * 0.54))}px "IBM Plex Sans", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', 0, 0.5);
  } else if (fb?.shape === 'diamond' || spriteId === 'radar_waypoint') {
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-half, -half, half * 2, half * 2);
    ctx.strokeRect(-half, -half, half * 2, half * 2);
  } else if (fb?.shape === 'circle' || spriteId === 'radar_level') {
    ctx.beginPath();
    ctx.arc(0, 0, half, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillRect(-half, -half, half * 2, half * 2);
    ctx.strokeRect(-half, -half, half * 2, half * 2);
  }

  if (fb?.label && spriteId !== 'radar_centre' && spriteId !== 'radar_north') {
    ctx.rotate(fb.shape === 'diamond' ? -Math.PI / 4 : 0);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 8px "IBM Plex Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fb.label, 0, 0.5);
  }
  ctx.restore();
}
