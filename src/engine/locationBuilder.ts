import type {
  LatLng,
  PlaceSpot,
  PreparedTrip,
  ThemeName,
  TravelLocation,
} from '../types/video';
import { INTRO, km, merc, OUTRO, pathLengthKm, THEMES } from './timelineParser';

const roadCache = new Map<string, LatLng[]>();

export function segmentRouteKey(from: LatLng, to: LatLng): string {
  return `${from.lat.toFixed(5)},${from.lng.toFixed(5)}->${to.lat.toFixed(5)},${to.lng.toFixed(5)}`;
}

export async function fetchRoadPath(from: LatLng, to: LatLng): Promise<{ points: LatLng[]; snapped: boolean }> {
  const key = segmentRouteKey(from, to);
  const cached = roadCache.get(key);
  if (cached) return { points: cached, snapped: cached.length > 2 };

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`OSRM ${res.status}`);
    const data = (await res.json()) as {
      code?: string;
      routes?: Array<{ geometry?: { coordinates?: Array<[number, number]> } }>;
    };
    const coords = data.routes?.[0]?.geometry?.coordinates;
    if (!coords || coords.length < 2) {
      return { points: [from, to], snapped: false };
    }
    const pts: LatLng[] = [
      from,
      ...coords.map(([lng, lat]) => ({ lat, lng })),
      to,
    ];
    roadCache.set(key, pts);
    return { points: pts, snapped: true };
  } catch {
    return { points: [from, to], snapped: false };
  }
}

export async function fetchRoadPathsForLocations(
  locations: TravelLocation[]
): Promise<{ paths: Map<string, RoadSegmentResult>; allSnapped: boolean }> {
  const sorted = sortLocations(locations);
  const paths = new Map<string, RoadSegmentResult>();
  if (sorted.length < 2) return { paths, allSnapped: true };

  let allSnapped = true;
  const pairs: Array<[TravelLocation, TravelLocation]> = [];
  for (let i = 1; i < sorted.length; i++) {
    pairs.push([sorted[i - 1], sorted[i]]);
  }

  // Fetch in small batches to be polite to the public OSRM server
  for (let i = 0; i < pairs.length; i += 4) {
    const batch = pairs.slice(i, i + 4);
    const results = await Promise.all(
      batch.map(async ([a, b]) => {
        const key = segmentRouteKey(a, b);
        if (isDifferentCountry(a, b)) {
          return { key, points: buildFlightArc(a, b), snapped: true, isFlight: true };
        }
        const res = await fetchRoadPath(a, b);
        if (!res.snapped && km(a, b) > 400) {
          return { key, points: buildFlightArc(a, b), snapped: true, isFlight: true };
        }
        return { key, ...res, isFlight: false };
      })
    );
    for (const r of results) {
      paths.set(r.key, { points: r.points, snapped: r.snapped, isFlight: r.isFlight });
      if (!r.snapped) allSnapped = false;
    }
  }

  return { paths, allSnapped };
}

export interface SearchPlaceResult {
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  country?: string;
  city?: string;
  region?: string;
  countryName?: string;
  placeType?: string;
}

export interface RoadSegmentResult {
  points: LatLng[];
  snapped: boolean;
  isFlight: boolean;
}

export function buildFlightArc(from: LatLng, to: LatLng, steps = 40): LatLng[] {
  const pts: LatLng[] = [];
  const dLat = to.lat - from.lat;
  const dLng = to.lng - from.lng;
  const dist = Math.hypot(dLat, dLng);
  // Subtle perpendicular arc bow for airline route aesthetics
  const bow = Math.min(12, dist * 0.16);
  const nx = dist > 0 ? -dLat / dist : 0;
  const ny = dist > 0 ? dLng / dist : 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const lift = Math.sin(t * Math.PI) * bow;
    pts.push({
      lat: from.lat + dLat * t + ny * lift * 0.5,
      lng: from.lng + dLng * t + nx * lift * 0.5,
    });
  }
  return pts;
}

export function isDifferentCountry(a: TravelLocation, b: TravelLocation): boolean {
  if (!a.country || !b.country) return false;
  return a.country.trim().toLowerCase() !== b.country.trim().toLowerCase();
}

export async function searchLocations(query: string): Promise<SearchPlaceResult[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&q=${encodeURIComponent(q)}&limit=8`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const data = (await res.json()) as Array<{
    name?: string;
    display_name: string;
    lat: string;
    lon: string;
    type?: string;
    address?: {
      city?: string;
      town?: string;
      village?: string;
      municipality?: string;
      state?: string;
      county?: string;
      province?: string;
      country_code?: string;
      country?: string;
    };
  }>;
  return data
    .map((item) => {
      const addr = item.address || {};
      const city = addr.city || addr.town || addr.village || addr.municipality;
      const region = addr.state || addr.province || addr.county;
      const countryName = addr.country;
      return {
        name: item.name || item.display_name.split(',')[0].trim(),
        displayName: item.display_name,
        lat: parseFloat(item.lat),
        lng: parseFloat(item.lon),
        country: addr.country_code?.toUpperCase() || addr.country,
        city,
        region,
        countryName,
        placeType: item.type?.replace(/_/g, ' '),
      };
    })
    .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));
}

export function cloneSingleLocation(loc: TravelLocation, order: number): TravelLocation {
  return {
    ...loc,
    id: `loc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    order,
    media: loc.media ? { ...loc.media } : undefined,
  };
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
  solidColor: string,
  roadPaths?: Map<string, RoadSegmentResult>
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
    const key = segmentRouteKey(prev, curr);
    const seg = roadPaths?.get(key);
    const crossCountry = isDifferentCountry(prev, curr);
    const isFlight = seg ? seg.isFlight : crossCountry;
    const points: LatLng[] =
      seg && seg.points.length >= 2
        ? seg.points
        : crossCountry
          ? buildFlightArc(prev, curr)
          : [
              { lat: prev.lat, lng: prev.lng },
              { lat: curr.lat, lng: curr.lng },
            ];
    const dist =
      points.length > 2
        ? pathLengthKm(points)
        : km({ lat: prev.lat, lng: prev.lng }, { lat: curr.lat, lng: curr.lng });
    const m = points.map(merc);
    const cum = [0];
    for (let k = 1; k < m.length; k++) {
      cum.push(cum[k - 1] + Math.hypot(m[k].x - m[k - 1].x, m[k].y - m[k - 1].y));
    }
    const segColor = theme === 'solid' ? solidColor : palette[(i - 1) % palette.length];
    rawSegments.push({
      id: i,
      date: curr.date,
      points,
      km: Math.max(0.1, dist),
      type: isFlight ? 'IN_FLIGHT' : 'IN_PASSENGER_VEHICLE',
      color: segColor,
      m,
      cum,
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
    color: theme === 'solid' ? solidColor : idx === 0 ? palette[0] : rawSegments[idx - 1].color,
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
      country: typeof r.country === 'string' ? r.country : undefined,
      description: typeof r.description === 'string' ? r.description : undefined,
      media:
        r.media && typeof r.media === 'object'
          ? (r.media as TravelLocation['media'])
          : undefined,
    });
  });
  return valid.length ? valid : null;
}
