import type {
  PlaceSpot,
  PreparedTrip,
  ThemeName,
  TravelLocation,
} from '../types/video';
import { INTRO, km, merc, OUTRO, THEMES } from './timelineParser';

export interface SearchPlaceResult {
  name: string;
  displayName: string;
  lat: number;
  lng: number;
}

export async function searchLocations(query: string): Promise<SearchPlaceResult[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}&limit=6`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const data = (await res.json()) as Array<{
    name?: string;
    display_name: string;
    lat: string;
    lon: string;
  }>;
  return data
    .map((item) => ({
      name: item.name || item.display_name.split(',')[0].trim(),
      displayName: item.display_name,
      lat: parseFloat(item.lat),
      lng: parseFloat(item.lon),
    }))
    .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));
}

export function sortLocations(locations: TravelLocation[]): TravelLocation[] {
  return [...locations].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    return dateCmp !== 0 ? dateCmp : a.order - b.order;
  });
}

export function groupLocationsByDate(
  locations: TravelLocation[]
): Array<{ date: string; items: TravelLocation[] }> {
  const sorted = sortLocations(locations);
  const map = new Map<string, TravelLocation[]>();
  for (const loc of sorted) {
    const key = loc.date || 'Unscheduled';
    const list = map.get(key) || [];
    list.push(loc);
    map.set(key, list);
  }
  return Array.from(map.entries()).map(([date, items]) => ({ date, items }));
}

export function buildRouteFromLocations(
  locations: TravelLocation[],
  theme: ThemeName,
  solidColor: string
): {
  trips: PreparedTrip[];
  places: PlaceSpot[];
  dayColors: Record<string, string>;
} {
  const sorted = sortLocations(locations);
  if (!sorted.length) {
    return { trips: [], places: [], dayColors: {} };
  }

  const palette = theme === 'solid' ? [solidColor] : THEMES[theme];
  const dayColors: Record<string, string> = {};
  let colorIdx = 0;
  for (const loc of sorted) {
    if (!dayColors[loc.date]) {
      dayColors[loc.date] = palette[colorIdx % palette.length];
      colorIdx++;
    }
  }

  // Single location case: create a zero-distance anchor trip so camera frames it
  if (sorted.length === 1) {
    const only = sorted[0];
    const m = merc(only);
    const color = dayColors[only.date];
    const trip: PreparedTrip = {
      id: 1,
      date: only.date,
      points: [
        { lat: only.lat, lng: only.lng },
        { lat: only.lat, lng: only.lng },
      ],
      km: 0.1,
      type: 'IN_PASSENGER_VEHICLE',
      color,
      m: [m, m],
      cum: [0, 0],
      from: INTRO,
      to: 1 - OUTRO,
    };
    const place: PlaceSpot = {
      name: only.name,
      m,
      at: INTRO,
      visits: 1,
      date: only.date,
      color,
      description: only.description,
      media: only.media,
    };
    return { trips: [trip], places: [place], dayColors };
  }

  const rawSegments: PreparedTrip[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    const dist = km({ lat: prev.lat, lng: prev.lng }, { lat: curr.lat, lng: curr.lng });
    const mPrev = merc(prev);
    const mCurr = merc(curr);
    const segLen = Math.hypot(mCurr.x - mPrev.x, mCurr.y - mPrev.y);
    rawSegments.push({
      id: i,
      date: curr.date,
      points: [
        { lat: prev.lat, lng: prev.lng },
        { lat: curr.lat, lng: curr.lng },
      ],
      km: Math.max(0.1, dist),
      type: 'IN_PASSENGER_VEHICLE',
      color: dayColors[curr.date],
      m: [mPrev, mCurr],
      cum: [0, segLen],
      from: 0,
      to: 1,
    });
  }

  const weights = rawSegments.map((t) => Math.sqrt(t.km + 1));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  rawSegments.forEach((t, i) => {
    t.from = INTRO + (acc / total) * (1 - INTRO - OUTRO);
    acc += weights[i];
    t.to = INTRO + (acc / total) * (1 - INTRO - OUTRO);
  });

  const places: PlaceSpot[] = sorted.map((loc, idx) => ({
    name: loc.name,
    m: merc(loc),
    at: idx === 0 ? INTRO : rawSegments[idx - 1].to,
    visits: 1,
    date: loc.date,
    color: dayColors[loc.date],
    description: loc.description,
    media: loc.media,
  }));

  return { trips: rawSegments, places, dayColors };
}

export interface TravelRouteJson {
  version: 1;
  type: 'travel-route';
  locations: TravelLocation[];
}

export function exportLocationsToJson(locations: TravelLocation[]): string {
  const payload: TravelRouteJson = {
    version: 1,
    type: 'travel-route',
    locations: sortLocations(locations),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseLocationsJson(json: unknown): TravelLocation[] | null {
  if (!json || typeof json !== 'object') return null;
  const obj = json as Record<string, unknown>;
  if (!Array.isArray(obj.locations)) return null;
  const valid: TravelLocation[] = [];
  obj.locations.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const r = raw as Record<string, unknown>;
    const lat = Number(r.lat);
    const lng = Number(r.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || typeof r.name !== 'string') return;
    valid.push({
      id: typeof r.id === 'string' ? r.id : `loc-${Date.now()}-${idx}`,
      name: r.name,
      lat,
      lng,
      date: typeof r.date === 'string' ? r.date : new Date().toISOString().slice(0, 10),
      order: typeof r.order === 'number' ? r.order : idx,
      description: typeof r.description === 'string' ? r.description : undefined,
      media:
        r.media && typeof r.media === 'object'
          ? (r.media as TravelLocation['media'])
          : undefined,
    });
  });
  return valid.length ? valid : null;
}
