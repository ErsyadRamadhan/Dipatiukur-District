import * as THREE from 'three';

export interface SignAtlasTile {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  doubleSide: boolean;
}

export interface SignAtlasHandle {
  addTile: (
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    opts?: { doubleSide?: boolean }
  ) => SignAtlasTile;
  createSignMesh: (
    planeW: number,
    planeH: number,
    tile: SignAtlasTile,
    trackGeo?: <T extends THREE.BufferGeometry>(g: T) => T
  ) => THREE.Mesh;
  finalize: () => void;
  dispose: () => void;
  getTileCount: () => number;
  hasOverflowed: () => boolean;
  /** Returns the actual allocated texture dimensions after `finalize()` auto-trimming */
  getPackedSize: () => { width: number; height: number };
}

function nextPowerOfTwo(v: number, minVal: number, maxVal: number): number {
  const clamped = Math.max(minVal, Math.min(maxVal, Math.ceil(v)));
  let p = minVal;
  while (p < clamped && p < maxVal) {
    p <<= 1;
  }
  return Math.min(p, maxVal);
}

/**
 * Packs multiple 2D sign/banner canvases onto one shared CanvasTexture atlas so
 * static signs share a single material and merge cleanly into 1-2 draw calls.
 * On `finalize()`, unused dead space is trimmed to a power-of-two size and mapped
 * via `texture.repeat`/`texture.offset` so every UV remains pixel-identical while
 * slashing GPU VRAM and CPU backing-store RAM by 50-85%.
 */
export function createSignAtlas(atlasW = 2048, atlasH = 2048, pad = 6): SignAtlasHandle {
  const maxTileW = 384;
  const maxTileH = 192;

  let atlasCanvas: HTMLCanvasElement | null = null;
  let atlasCtx: CanvasRenderingContext2D | null = null;
  let tmpCanvas: HTMLCanvasElement | null = null;
  let tmpCtx: CanvasRenderingContext2D | null = null;
  let atlasTex: THREE.CanvasTexture | null = null;
  let packedW = atlasW;
  let packedH = atlasH;
  let finalized = false;

  if (typeof document !== 'undefined') {
    atlasCanvas = document.createElement('canvas');
    atlasCanvas.width = atlasW;
    atlasCanvas.height = atlasH;
    atlasCtx = atlasCanvas.getContext('2d');
    if (atlasCtx) {
      atlasCtx.clearRect(0, 0, atlasW, atlasH);
      atlasTex = new THREE.CanvasTexture(atlasCanvas);
      atlasTex.colorSpace = THREE.SRGBColorSpace;
      atlasTex.anisotropy = 4;
    }
    tmpCanvas = document.createElement('canvas');
    tmpCtx = tmpCanvas.getContext('2d');
  }

  let frontMat: THREE.MeshStandardMaterial | null = null;
  let doubleMat: THREE.MeshStandardMaterial | null = null;

  const getMaterial = (doubleSide: boolean): THREE.MeshStandardMaterial => {
    const texParams = atlasTex
      ? { map: atlasTex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }
      : {};
    if (doubleSide) {
      if (!doubleMat) {
        doubleMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          ...texParams,
          roughness: 0.48,
          metalness: 0.05,
          side: THREE.DoubleSide,
        });
      }
      return doubleMat;
    }
    if (!frontMat) {
      frontMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        ...texParams,
        roughness: 0.48,
        metalness: 0.05,
      });
    }
    return frontMat;
  };

  let curX = pad;
  let curY = pad;
  let rowH = 0;
  let tileCount = 0;
  let overflowed = false;

  const addTile: SignAtlasHandle['addTile'] = (w, h, draw, opts) => {
    const srcW = Math.max(1, Math.round(w));
    const srcH = Math.max(1, Math.round(h));
    const scale = Math.min(1, maxTileW / srcW, maxTileH / srcH);
    const cellW = Math.max(16, Math.round(srcW * scale));
    const cellH = Math.max(16, Math.round(srcH * scale));

    if (curX + cellW + pad > atlasW) {
      curX = pad;
      curY += rowH + pad;
      rowH = 0;
    }
    if (curY + cellH + pad > atlasH) {
      overflowed = true;
    }

    const drawX = curX;
    const drawY = Math.min(curY, Math.max(0, atlasH - cellH));

    if (atlasCtx && tmpCanvas && tmpCtx && !overflowed) {
      if (tmpCanvas.width !== srcW) tmpCanvas.width = srcW;
      if (tmpCanvas.height !== srcH) tmpCanvas.height = srcH;
      tmpCtx.setTransform(1, 0, 0, 1, 0, 0);
      tmpCtx.clearRect(0, 0, srcW, srcH);
      // Auto-guard unbounded fillText/strokeText calls so sign typography never clips past tile edges
      const rawFillText = tmpCtx.fillText.bind(tmpCtx);
      const rawStrokeText = tmpCtx.strokeText.bind(tmpCtx);
      const computeSafeMaxW = (x: number): number => {
        const align = tmpCtx!.textAlign;
        if (align === 'center') return Math.max(24, Math.min(x, srcW - x) * 2 - 8);
        if (align === 'right' || align === 'end') return Math.max(24, x - 6);
        return Math.max(24, srcW - x - 6);
      };
      tmpCtx.fillText = (text: string, x: number, y: number, maxWidth?: number) => {
        rawFillText(text, x, y, maxWidth !== undefined ? maxWidth : computeSafeMaxW(x));
      };
      tmpCtx.strokeText = (text: string, x: number, y: number, maxWidth?: number) => {
        rawStrokeText(text, x, y, maxWidth !== undefined ? maxWidth : computeSafeMaxW(x));
      };
      try {
        draw(tmpCtx, srcW, srcH);
      } finally {
        tmpCtx.fillText = rawFillText;
        tmpCtx.strokeText = rawStrokeText;
      }
      atlasCtx.drawImage(tmpCanvas, 0, 0, srcW, srcH, drawX, drawY, cellW, cellH);
    }

    const u0 = (drawX + 0.5) / atlasW;
    const u1 = (drawX + cellW - 0.5) / atlasW;
    const v1 = 1 - (drawY + 0.5) / atlasH;
    const v0 = 1 - (drawY + cellH - 0.5) / atlasH;

    curX += cellW + pad;
    if (cellH > rowH) rowH = cellH;
    tileCount += 1;

    return {
      u0,
      v0,
      u1,
      v1,
      doubleSide: Boolean(opts?.doubleSide),
    };
  };

  const createSignMesh: SignAtlasHandle['createSignMesh'] = (planeW, planeH, tile, trackGeo) => {
    const rawGeo = new THREE.PlaneGeometry(planeW, planeH);
    const geo = trackGeo ? trackGeo(rawGeo) : rawGeo;
    const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
    if (uvAttr) {
      const du = tile.u1 - tile.u0;
      const dv = tile.v1 - tile.v0;
      for (let i = 0; i < uvAttr.count; i++) {
        const u = uvAttr.getX(i);
        const v = uvAttr.getY(i);
        uvAttr.setXY(i, tile.u0 + u * du, tile.v0 + v * dv);
      }
      uvAttr.needsUpdate = true;
    }
    return new THREE.Mesh(geo, getMaterial(tile.doubleSide));
  };

  const finalize = () => {
    if (finalized) {
      if (atlasTex) atlasTex.needsUpdate = true;
      return;
    }
    finalized = true;

    // Immediately release temporary per-tile scratch canvas backing store
    if (tmpCanvas) {
      tmpCanvas.width = 0;
      tmpCanvas.height = 0;
      tmpCanvas = null;
      tmpCtx = null;
    }

    // Compute tight power-of-two packed dimensions to eliminate unused transparent VRAM
    const usedH = tileCount > 0 ? Math.min(atlasH, curY + rowH + pad) : 64;
    const usedW = tileCount > 0 && curY === pad ? Math.min(atlasW, curX) : atlasW;
    packedW = nextPowerOfTwo(usedW, 64, atlasW);
    packedH = nextPowerOfTwo(usedH, 64, atlasH);

    if (atlasTex) {
      if (atlasCanvas && (packedW < atlasW || packedH < atlasH)) {
        const trimmedCanvas = document.createElement('canvas');
        trimmedCanvas.width = packedW;
        trimmedCanvas.height = packedH;
        const trimmedCtx = trimmedCanvas.getContext('2d');
        if (trimmedCtx) {
          trimmedCtx.drawImage(atlasCanvas, 0, 0, packedW, packedH, 0, 0, packedW, packedH);
          // Release oversized full-size staging canvas from CPU RAM immediately
          atlasCanvas.width = 0;
          atlasCanvas.height = 0;
          atlasCanvas = trimmedCanvas;
          atlasCtx = trimmedCtx;
          atlasTex.image = trimmedCanvas;
          const scaleX = atlasW / packedW;
          const scaleY = atlasH / packedH;
          atlasTex.repeat.set(scaleX, scaleY);
          atlasTex.offset.set(0, 1 - scaleY);
          atlasTex.matrixAutoUpdate = true;
          atlasTex.updateMatrix();
        }
      }
      atlasTex.needsUpdate = true;
    }
  };

  const dispose = () => {
    atlasTex?.dispose();
    frontMat?.dispose();
    doubleMat?.dispose();
    if (atlasCanvas) {
      atlasCanvas.width = 0;
      atlasCanvas.height = 0;
      atlasCanvas = null;
      atlasCtx = null;
    }
    if (tmpCanvas) {
      tmpCanvas.width = 0;
      tmpCanvas.height = 0;
      tmpCanvas = null;
      tmpCtx = null;
    }
    atlasTex = null;
    frontMat = null;
    doubleMat = null;
  };

  return {
    addTile,
    createSignMesh,
    finalize,
    dispose,
    getTileCount: () => tileCount,
    hasOverflowed: () => overflowed,
    getPackedSize: () => ({ width: packedW, height: packedH }),
  };
}
