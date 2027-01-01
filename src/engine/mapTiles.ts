import type { CameraStep, MapStyle } from '../types/video';
import { CANVAS_H, CANVAS_W } from './timelineParser';

interface TileEntry {
  img: HTMLCanvasElement | null;
  ok: boolean;
  done: Promise<void>;
}

const esri = (name: string) => (z: number, x: number, y: number) =>
  `https://server.arcgisonline.com/ArcGIS/rest/services/${name}/MapServer/tile/${z}/${y}/${x}`;

const DARK_BASE = esri('Canvas/World_Dark_Gray_Base');
const DARK_NAMES = esri('Canvas/World_Dark_Gray_Reference');
export const MAP_CREDIT = 'Tiles © Esri and its data providers';

interface MapSource {
  layers: Array<(z: number, x: number, y: number) => string>;
  credit: string;
  isLight?: boolean;
  paint?: (l: number) => [number, number, number];
}

export const MAP_SOURCES: Record<MapStyle, MapSource> = {
  esri: { layers: [DARK_BASE], credit: MAP_CREDIT },
  labels: { layers: [DARK_BASE, DARK_NAMES], credit: MAP_CREDIT },
  green: {
    layers: [DARK_BASE, DARK_NAMES],
    credit: MAP_CREDIT,
    paint: (l) => {
      const v = Math.max(0, l - 20);
      return [4 + v * 0.2, 28 + v * 1.4, 18 + v * 0.6];
    },
  },
  midnight: {
    layers: [DARK_BASE, DARK_NAMES],
    credit: MAP_CREDIT,
    paint: (l) => {
      const v = Math.max(0, l - 15);
      return [8 + v * 0.35, 16 + v * 0.65, 42 + v * 1.45];
    },
  },
  natural: { layers: [esri('World_Street_Map')], credit: MAP_CREDIT, isLight: true },
  google: { layers: [esri('World_Street_Map')], credit: MAP_CREDIT, isLight: true },
  satellite: {
    layers: [esri('World_Imagery'), esri('Reference/World_Boundaries_and_Places')],
    credit: MAP_CREDIT,
  },
  terrain: { layers: [esri('World_Topo_Map')], credit: MAP_CREDIT, isLight: true },
  'space-zoom': {
    layers: [esri('World_Imagery'), esri('Reference/World_Boundaries_and_Places')],
    credit: 'Imagery © Esri and its data providers',
  },
};

const tiles = new Map<string, TileEntry>();
const MAX_CACHED_TILES = 1200;

export function clearTileCache(): void {
  tiles.clear();
}

function compose(
  images: Array<HTMLImageElement | null>,
  paint?: (l: number) => [number, number, number]
): HTMLCanvasElement | null {
  const base = images[0];
  if (!base) return null;
  const c = document.createElement('canvas');
  c.width = base.width;
  c.height = base.height;
  const g = c.getContext('2d')!;
  images.forEach((img) => {
    if (img) g.drawImage(img, 0, 0);
  });
  if (paint) {
    const data = g.getImageData(0, 0, c.width, c.height);
    const d = data.data;
    for (let i = 0; i < d.length; i += 4) {
      const [r, gr, b] = paint(0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]);
      d[i] = r;
      d[i + 1] = gr;
      d[i + 2] = b;
    }
    g.putImageData(data, 0, 0);
  }
  return c;
}

export function getTile(
  z: number,
  x: number,
  y: number,
  style: MapStyle,
  onError?: () => void
): TileEntry {
  const key = `${style}:${z}/${x}/${y}`;
  let e = tiles.get(key);
  if (!e) {
    const src = MAP_SOURCES[style];
    e = { img: null, ok: false, done: Promise.resolve() };
    e.done = Promise.all(
      src.layers.map(
        (url, layerIdx) =>
          new Promise<HTMLImageElement | null>((res, rej) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => res(img);
            // Overlay label layers (e.g. Esri Reference) return 404 on ocean tiles;
            // resolve null for overlays so the base tile still renders cleanly.
            img.onerror = () => (layerIdx === 0 ? rej(new Error('Base tile failed')) : res(null));
            img.src = url(z, x, y);
          })
      )
    )
      .then((images) => {
        const composed = compose(images, src.paint);
        if (composed) {
          e!.img = composed;
          e!.ok = true;
        }
      })
      .catch(() => {
        onError?.();
        setTimeout(() => tiles.delete(key), 3000);
      });
    if (tiles.size >= MAX_CACHED_TILES) {
      const oldestKey = tiles.keys().next().value;
      if (oldestKey) tiles.delete(oldestKey);
    }
    tiles.set(key, e);
  }
  return e;
}

export interface VisibleTile {
  z: number;
  x: number;
  y: number;
  sx: number;
  sy: number;
  size: number;
}

export function visibleTiles(
  c: CameraStep,
  width = CANVAS_W,
  height = CANVAS_H
): VisibleTile[] {
  const z = Math.max(3, Math.min(16, Math.floor(c.z)));
  const n = 2 ** z;
  const size = 256 * 2 ** (c.z - z);
  const focusY = height * 0.48;
  const left = c.x * n - width / 2 / size;
  const top = c.y * n - focusY / size;
  const list: VisibleTile[] = [];
  for (let x = Math.floor(left); x < left + width / size; x++) {
    for (let y = Math.floor(top); y < top + height / size; y++) {
      if (x >= 0 && y >= 0 && x < n && y < n) {
        list.push({ z, x, y, sx: (x - left) * size, sy: (y - top) * size, size });
      }
    }
  }
  return list;
}

export function drawMap(
  ctx: CanvasRenderingContext2D,
  c: CameraStep,
  style: MapStyle,
  onError?: () => void,
  width = CANVAS_W,
  height = CANVAS_H
): void {
  ctx.fillStyle = '#05070f';
  ctx.fillRect(0, 0, width, height);
  for (const t of visibleTiles(c, width, height)) {
    const e = getTile(t.z, t.x, t.y, style, onError);
    if (e.ok && e.img) {
      ctx.drawImage(e.img, t.sx, t.sy, t.size + 1, t.size + 1);
      continue;
    }
    for (let up = 1; up <= 4; up++) {
      const k = 2 ** up;
      const parent = tiles.get(`${style}:${t.z - up}/${Math.floor(t.x / k)}/${Math.floor(t.y / k)}`);
      if (parent?.ok && parent.img) {
        const s = parent.img.width / k;
        ctx.drawImage(parent.img, (t.x % k) * s, (t.y % k) * s, s, s, t.sx, t.sy, t.size + 1, t.size + 1);
        break;
      }
    }
  }
  if (!MAP_SOURCES[style].isLight) {
    ctx.fillStyle = 'rgba(4, 8, 24, .25)';
    ctx.fillRect(0, 0, width, height);
  }
}

export function areVisibleTilesCached(
  c: CameraStep,
  style: MapStyle,
  width = CANVAS_W,
  height = CANVAS_H
): boolean {
  for (const t of visibleTiles(c, width, height)) {
    if (!getTile(t.z, t.x, t.y, style).ok) return false;
  }
  return true;
}

export async function ensureVisibleTilesLoaded(
  c: CameraStep,
  style: MapStyle,
  width = CANVAS_W,
  height = CANVAS_H
): Promise<void> {
  const pending: Array<Promise<void>> = [];
  for (const t of visibleTiles(c, width, height)) {
    const e = getTile(t.z, t.x, t.y, style);
    if (!e.ok) pending.push(e.done);
  }
  if (pending.length) {
    await Promise.race([Promise.all(pending), new Promise<void>((r) => setTimeout(r, 3000))]);
  }
}

export async function prefetchTilesForCamera(
  cameraPath: CameraStep[],
  style: MapStyle,
  width = CANVAS_W,
  height = CANVAS_H,
  onProgress?: (pct: number) => void
): Promise<void> {
  const needed = new Map<string, VisibleTile>();
  for (let i = 0; i < cameraPath.length; i += 2) {
    for (const t of visibleTiles(cameraPath[i], width, height)) {
      needed.set(`${t.z}/${t.x}/${t.y}`, t);
    }
  }
  const queue = [...needed.values()];
  const total = queue.length || 1;
  let doneCount = 0;
  while (queue.length) {
    const batch = queue.splice(0, 12).map((t) => getTile(t.z, t.x, t.y, style).done);
    await Promise.race([Promise.all(batch), new Promise((r) => setTimeout(r, 3500))]);
    doneCount += batch.length;
    onProgress?.(Math.min(100, Math.round((doneCount / total) * 100)));
  }
  onProgress?.(100);
}
