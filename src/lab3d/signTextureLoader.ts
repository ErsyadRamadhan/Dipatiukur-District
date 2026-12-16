import * as THREE from 'three';

let sharedTextureLoader: THREE.TextureLoader | null = null;

interface CachedSignTextureEntry {
  texture: THREE.Texture | null;
  refCount: number;
  waiters: Array<{
    mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
    opts?: SignTextureBindOptions;
    isDisposed: () => boolean;
    onResolved: (tex: THREE.Texture | null) => void;
  }>;
}

const sharedSignTextureCache = new Map<string, CachedSignTextureEntry>();

function getSharedTextureLoader(): THREE.TextureLoader {
  if (!sharedTextureLoader) {
    sharedTextureLoader = new THREE.TextureLoader();
  }
  return sharedTextureLoader;
}

function applySignTextureToMaterial(
  loadedTex: THREE.Texture,
  mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial,
  opts?: SignTextureBindOptions
): void {
  mat.map = loadedTex;
  if ('emissiveMap' in mat && (opts?.alsoEmissiveMap || mat.emissiveMap)) {
    mat.emissiveMap = loadedTex;
  }
  mat.needsUpdate = true;
}

function releaseCachedSignTexture(url: string): void {
  const entry = sharedSignTextureCache.get(url);
  if (!entry) return;
  entry.refCount = Math.max(0, entry.refCount - 1);
  if (entry.refCount === 0 && entry.waiters.length === 0) {
    entry.texture?.dispose();
    entry.texture = null;
    sharedSignTextureCache.delete(url);
  }
}

export function canLoadRuntimeSignTextures(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    !/jsdom/i.test(navigator.userAgent || '')
  );
}

export interface SignTextureBindOptions {
  alsoEmissiveMap?: boolean;
}

export interface SignTextureBinder {
  bind: (
    url: string,
    mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial,
    opts?: SignTextureBindOptions
  ) => void;
  markDisposed: () => void;
}

/**
 * Runtime async image texture binder for 3D street brand signboards and posters.
 * Keeps existing procedural Canvas2D textures as instant fallbacks, safely skips
 * loading under JSDOM/Vitest, deduplicates identical URLs across buildings with
 * ref-counted disposal, and swaps both `map` and `emissiveMap` (when illuminated).
 */
export function createSignTextureBinder(
  _trackTex: <T extends THREE.Texture | null>(t: T) => T
): SignTextureBinder {
  let disposed = false;
  const boundUrls: string[] = [];

  const bind = (
    url: string,
    mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial,
    opts?: SignTextureBindOptions
  ) => {
    if (disposed || !canLoadRuntimeSignTextures()) return;

    const existing = sharedSignTextureCache.get(url);
    if (existing) {
      existing.refCount += 1;
      boundUrls.push(url);
      if (existing.texture) {
        applySignTextureToMaterial(existing.texture, mat, opts);
      } else {
        existing.waiters.push({
          mat,
          opts,
          isDisposed: () => disposed,
          onResolved: () => {},
        });
      }
      return;
    }

    const entry: CachedSignTextureEntry = {
      texture: null,
      refCount: 1,
      waiters: [],
    };
    sharedSignTextureCache.set(url, entry);
    boundUrls.push(url);

    const loader = getSharedTextureLoader();
    loader.load(
      url,
      (loadedTex) => {
        loadedTex.colorSpace = THREE.SRGBColorSpace;
        loadedTex.anisotropy = 4;
        loadedTex.minFilter = THREE.LinearMipmapLinearFilter;
        loadedTex.magFilter = THREE.LinearFilter;
        loadedTex.needsUpdate = true;
        entry.texture = loadedTex;

        if (!disposed) {
          applySignTextureToMaterial(loadedTex, mat, opts);
        }
        const waiters = entry.waiters.splice(0, entry.waiters.length);
        for (let i = 0; i < waiters.length; i += 1) {
          const w = waiters[i];
          if (!w.isDisposed()) {
            applySignTextureToMaterial(loadedTex, w.mat, w.opts);
          }
          w.onResolved(loadedTex);
        }
        if (entry.refCount === 0) {
          loadedTex.dispose();
          entry.texture = null;
          sharedSignTextureCache.delete(url);
        }
      },
      undefined,
      () => {
        // Keep existing Canvas2D fallback texture on load failure
        entry.waiters.length = 0;
        if (sharedSignTextureCache.get(url) === entry) {
          sharedSignTextureCache.delete(url);
        }
      }
    );
  };

  const markDisposed = () => {
    if (disposed) return;
    disposed = true;
    for (let i = 0; i < boundUrls.length; i += 1) {
      releaseCachedSignTexture(boundUrls[i]);
    }
    boundUrls.length = 0;
  };

  return { bind, markDisposed };
}
