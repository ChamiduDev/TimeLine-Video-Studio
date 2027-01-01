import type { CameraStep, LatLng, PlaceNameLang, PlaceSpot, PreparedTrip } from '../types/video';
import { CANVAS_H, CANVAS_W, km } from './timelineParser';

const TOWNS: Array<[string, number, number]> = [
  ['Colombo', 6.934, 79.85],
  ['Negombo', 7.209, 79.838],
  ['Katunayake', 7.17, 79.873],
  ['Gampaha', 7.092, 79.999],
  ['Kalutara', 6.583, 79.961],
  ['Kandy', 7.291, 80.636],
  ['Matale', 7.467, 80.623],
  ['Nuwara Eliya', 6.95, 80.789],
  ['Galle', 6.033, 80.217],
  ['Matara', 5.949, 80.535],
  ['Hambantota', 6.124, 81.119],
  ['Ratnapura', 6.683, 80.399],
  ['Kegalle', 7.251, 80.346],
  ['Kurunegala', 7.487, 80.365],
  ['Puttalam', 8.036, 79.828],
  ['Chilaw', 7.576, 79.795],
  ['Anuradhapura', 8.311, 80.404],
  ['Mihintale', 8.351, 80.503],
  ['Nochchiyagama', 8.267, 80.208],
  ['Kekirawa', 8.04, 80.598],
  ['Medawachchiya', 8.539, 80.494],
  ['Thambuttegama', 8.153, 80.298],
  ['Dambulla', 7.86, 80.652],
  ['Sigiriya', 7.957, 80.76],
  ['Polonnaruwa', 7.94, 81.0],
  ['Vavuniya', 8.751, 80.497],
  ['Mannar', 8.981, 79.904],
  ['Kilinochchi', 9.383, 80.4],
  ['Jaffna', 9.662, 80.026],
  ['Mullaitivu', 9.267, 80.814],
  ['Trincomalee', 8.587, 81.215],
  ['Batticaloa', 7.717, 81.7],
  ['Ampara', 7.297, 81.682],
  ['Badulla', 6.993, 81.055],
  ['Bandarawela', 6.829, 80.988],
  ['Ella', 6.867, 81.047],
  ['Monaragala', 6.873, 81.351],
  ['Kataragama', 6.414, 81.333],
];

const cache = new Map<string, string>();
try {
  const saved = JSON.parse(localStorage.getItem('placeNames') || '[]');
  if (Array.isArray(saved)) {
    for (const [k, v] of saved) cache.set(k, v);
  }
} catch {
  // ignore
}

function nearestTown(p: LatLng): string | null {
  let best: string | null = null;
  let d = 6;
  for (const [name, lat, lng] of TOWNS) {
    const x = km(p, { lat, lng });
    if (x < d) {
      d = x;
      best = name;
    }
  }
  return best;
}

async function lookupPlace(p: LatLng, lang: string): Promise<string | null> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&lat=${p.lat}&lon=${p.lng}&accept-language=${lang}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(String(res.status));
  const a = ((await res.json()) as { address?: Record<string, string> }).address || {};
  return a.city || a.town || a.village || a.suburb || a.hamlet || a.county || null;
}

export async function findPlacesForTrips(
  trips: PreparedTrip[],
  lang: PlaceNameLang,
  isCancelled: () => boolean,
  onProgress: (places: PlaceSpot[], status: string) => void
): Promise<void> {
  if (lang === 'off') {
    onProgress([], '');
    return;
  }

  const spots: Array<{ p: LatLng; m: { x: number; y: number }; at: number; visits: number }> = [];
  for (const t of trips) {
    for (const [i, at] of [
      [0, t.from],
      [t.points.length - 1, t.to],
    ] as const) {
      const p = t.points[i];
      const near = spots.find((q) => km({ lat: q.p.lat, lng: q.p.lng }, p) < 1.5);
      if (near) near.visits++;
      else spots.push({ p, m: t.m[i], at, visits: 1 });
    }
  }
  spots.sort((a, b) => b.visits - a.visits);
  const list = spots.slice(0, 80);

  let online = true;
  let n = 0;
  const places: PlaceSpot[] = [];

  for (const spot of list) {
    const key = `${lang}:${spot.p.lat.toFixed(3)},${spot.p.lng.toFixed(3)}`;
    let name: string | null | undefined = cache.get(key);
    if (!name && online) {
      try {
        name = await lookupPlace(spot.p, lang);
        if (name) cache.set(key, name);
        await new Promise((r) => setTimeout(r, 1100));
      } catch {
        online = false;
      }
    }
    if (isCancelled()) return;
    name = name || nearestTown(spot.p);
    n++;
    if (name) {
      const same = places.find((q) => q.name === name);
      if (same) {
        same.visits += spot.visits;
        same.at = Math.min(same.at, spot.at);
      } else {
        places.push({ name, m: spot.m, at: spot.at, visits: spot.visits });
      }
      places.sort((a, b) => b.visits - a.visits);
    }
    onProgress([...places], `Finding names ${n}/${list.length}`);
  }

  try {
    localStorage.setItem('placeNames', JSON.stringify([...cache]));
  } catch {
    // ignore
  }
  onProgress(
    places,
    online ? `${places.length} places. Tap a name to hide it.` : 'Could not get names online. Showing main towns only.'
  );
}

export function dedupePlacesForDisplay(
  places: PlaceSpot[],
  progress: number,
  hidden: Set<string>
): PlaceSpot[] {
  const seen = new Set<string>();
  const result: PlaceSpot[] = [];
  // Sort by earliest appearance so the first visit wins
  const ordered = [...places].sort((a, b) => a.at - b.at);
  for (const q of ordered) {
    if (hidden.has(q.name) || progress < q.at) continue;
    const key = q.name.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(q);
  }
  return result;
}

export function drawPlaces(
  ctx: CanvasRenderingContext2D,
  c: CameraStep,
  p: number,
  places: PlaceSpot[],
  hidden: Set<string>,
  width = CANVAS_W,
  height = CANVAS_H,
  isGoogleUi = false
): void {
  const s = 256 * 2 ** c.z;
  const focusY = height * 0.48;
  const used: Array<{ x: number; y: number; w: number }> = [];
  const visiblePlaces = dedupePlacesForDisplay(places, p, hidden);
  ctx.save();
  ctx.font = isGoogleUi ? '700 30px system-ui, sans-serif' : '800 34px system-ui, sans-serif';
  ctx.textAlign = 'left';

  for (const q of visiblePlaces) {
    const x = (q.m.x - c.x) * s + width / 2;
    const y = (q.m.y - c.y) * s + focusY;
    if (x < 0 || x > width || y < height * 0.14 || y > height - height * 0.22) continue;
    const w = ctx.measureText(q.name).width + 36;
    const left = x + 22 + w > width - 20 ? x - 22 - w : x + 22;
    const top = [-28, -92, 36]
      .map((o) => y + o)
      .find((t) => !used.some((r) => left < r.x + r.w && left + w > r.x && t < r.y + 56 && t + 56 > r.y));
    if (top === undefined) continue;
    used.push({ x: left, y: top, w });

    const alpha = Math.min(1, (p - q.at) / 0.02 + 0.2);
    const accent = isGoogleUi ? '#ea4335' : q.color || '#00e5ff';
    ctx.globalAlpha = alpha;

    if (isGoogleUi) {
      // Classic Google Maps red pin dot with white ring
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.22)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.roundRect(left, top, w, 52, 26);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#1e293b';
      ctx.fillText(q.name, left + 18, top + 36);
    } else {
      ctx.fillStyle = accent;
      ctx.shadowColor = accent;
      ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(5,9,22,.88)';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.rect(left, top, w, 56);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.fillText(q.name, left + 18, top + 40);
    }
  }
  ctx.restore();
}
