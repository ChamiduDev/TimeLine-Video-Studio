import type {
  CameraMode,
  CameraStep,
  DetectedJson,
  LatLng,
  MercPoint,
  PreparedTrip,
  RawTimelineTrip,
  Scene,
  ThemeName,
  VideoProjectJson,
} from '../types/video';

export const CANVAS_W = 1080;
export const CANVAS_H = 1920;
export const INTRO = 0.10;
export const OUTRO = 0.14;
export const FOCUS_Y = CANVAS_H * 0.48;
export const CAMERA_STEPS = 600;

export const ISLAND: LatLng[] = [
  { lat: 5.85, lng: 79.55 },
  { lat: 9.92, lng: 82.0 },
];

export const THEMES: Record<Exclude<ThemeName, 'solid'>, string[]> = {
  rainbow: ['#00e5ff', '#ff2bd6', '#39ff14', '#ffe600', '#ff6a00', '#a855ff', '#00ffa3', '#ff3864'],
  cyber: ['#00f0ff', '#ff2bd6', '#7b5cff'],
  sunset: ['#ff3864', '#ff7a18', '#ffd319', '#ff2bd6'],
};

export const SAMPLE_TIMELINE_JSON = {
  semanticSegments: [
    ['2026-10-07T08:41:07+05:30', '8.2948237°, 80.303198°', '8.3953949°, 80.3121535°', 13899.89],
    ['2026-10-07T10:47:01+05:30', '8.3954976°, 80.3120611°', '8.2922666°, 80.29084°', 15180.72],
    ['2026-10-14T07:45:30+05:30', '8.2936609°, 80.2925814°', '8.2948333°, 80.3031372°', 3757.61],
    ['2026-10-18T11:00:17+05:30', '8.2948602°, 80.3031733°', '8.2926215°, 80.2915366°', 6511.73],
  ].map(([startTime, a, b, distanceMeters]) => ({
    startTime,
    activity: { start: { latLng: a }, end: { latLng: b }, distanceMeters },
  })),
};

export function parsePoint(v: unknown): LatLng | null {
  if (!v) return null;
  const obj = v as Record<string, unknown>;
  if (typeof obj.lat === 'number' && typeof obj.lng === 'number') {
    return { lat: obj.lat, lng: obj.lng };
  }
  const s = typeof v === 'string' ? v : (obj.latLng || obj.point);
  if (typeof s !== 'string') return null;
  const [lat, lng] = s.replace(/geo:|°/g, '').split(',').map(parseFloat);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

export function km(a: LatLng, b: LatLng): number {
  const r = Math.PI / 180;
  const s =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(s));
}

export const pathLengthKm = (pts: LatLng[]): number =>
  pts.reduce((sum, p, i) => (i ? sum + km(pts[i - 1], p) : 0), 0);

// Web Mercator, 0..1
export function merc(p: LatLng): MercPoint {
  const r = (p.lat * Math.PI) / 180;
  return {
    x: (p.lng + 180) / 360,
    y: (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2,
  };
}

export const ease = (t: number): number =>
  t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;

export function partial(t: PreparedTrip, f: number): MercPoint[] {
  const goal = t.cum[t.cum.length - 1] * f;
  const out: MercPoint[] = [t.m[0]];
  for (let i = 1; i < t.m.length; i++) {
    if (t.cum[i] <= goal) {
      out.push(t.m[i]);
      continue;
    }
    const denom = t.cum[i] - t.cum[i - 1];
    const r = denom > 0 ? (goal - t.cum[i - 1]) / denom : 0;
    const a = t.m[i - 1];
    const b = t.m[i];
    out.push({ x: a.x + (b.x - a.x) * r, y: a.y + (b.y - a.y) * r });
    break;
  }
  return out;
}

export function extractTimelineTrips(json: unknown): RawTimelineTrip[] {
  const data = json as { semanticSegments?: unknown[] } | unknown[];
  const segs = Array.isArray(data) ? data : data?.semanticSegments || [];
  if (!Array.isArray(segs)) return [];

  const path: Array<LatLng & { t: number }> = [];
  for (const rawSeg of segs) {
    const s = rawSeg as Record<string, unknown>;
    const tPath = (s.timelinePath as unknown[]) || [];
    for (const rawQ of tPath) {
      const q = rawQ as Record<string, unknown>;
      const p = parsePoint(q);
      let t = Date.parse(String(q.time || ''));
      if (!Number.isFinite(t)) {
        t = Date.parse(String(s.startTime || '')) + Number(q.durationMinutesOffsetFromStartTime || 0) * 60000;
      }
      if (p && Number.isFinite(t)) path.push({ ...p, t });
    }
  }
  path.sort((a, b) => a.t - b.t);
  const firstAfter = (t: number) => {
    let lo = 0;
    let hi = path.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (path[m].t < t) lo = m + 1;
      else hi = m;
    }
    return lo;
  };

  const out: RawTimelineTrip[] = [];
  for (const rawSeg of segs) {
    const s = rawSeg as Record<string, unknown>;
    const act = s.activity as Record<string, unknown> | undefined;
    const a = parsePoint(act?.start);
    const b = parsePoint(act?.end);
    if (!a || !b) continue;
    const t0 = Date.parse(String(s.startTime || ''));
    const t1 = Date.parse(String(s.endTime || ''));
    const mid: LatLng[] = [];
    if (Number.isFinite(t0) && Number.isFinite(t1)) {
      for (let i = firstAfter(t0); i < path.length && path[i].t <= t1; i++) {
        mid.push(path[i]);
      }
    }
    const points = [a, ...mid, b];
    const d = Number(act?.distanceMeters);
    const top = act?.topCandidate as Record<string, unknown> | undefined;
    out.push({
      date: String(s.startTime || '').slice(0, 10),
      points,
      km: d > 0 ? d / 1000 : pathLengthKm(points),
      type: String(top?.type || ''),
    });
  }

  if (!out.length) {
    for (const rawSeg of segs) {
      const s = rawSeg as Record<string, unknown>;
      const tPath = (s.timelinePath as unknown[]) || [];
      const points = tPath.map(parsePoint).filter((x): x is LatLng => x !== null);
      if (points.length > 1) {
        out.push({
          date: String(s.startTime || '').slice(0, 10),
          points,
          km: pathLengthKm(points),
        });
      }
    }
  }

  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function prepareTrips(
  allTrips: RawTimelineTrip[],
  year: string,
  minKm: number,
  theme: ThemeName,
  solidColor: string,
  dateRangeStart?: string,
  dateRangeEnd?: string
): PreparedTrip[] {
  const colors = theme === 'solid' ? [solidColor] : THEMES[theme];
  const filtered = allTrips
    .filter((t) => {
      if (t.km < minKm) return false;
      if (year === 'all') return true;
      if (year === 'custom') {
        if (dateRangeStart && t.date < dateRangeStart) return false;
        if (dateRangeEnd && t.date > dateRangeEnd) return false;
        return true;
      }
      return t.date.startsWith(year);
    })
    .map((t, i) => {
      const m = t.points.map(merc);
      const cum = [0];
      for (let k = 1; k < m.length; k++) {
        cum.push(cum[k - 1] + Math.hypot(m[k].x - m[k - 1].x, m[k].y - m[k - 1].y));
      }
      return { ...t, id: i + 1, color: colors[i % colors.length], m, cum, from: 0, to: 1 };
    });

  const weights = filtered.map((t) => Math.sqrt(t.km + 1));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  filtered.forEach((t, i) => {
    t.from = INTRO + (acc / total) * (1 - INTRO - OUTRO);
    acc += weights[i];
    t.to = INTRO + (acc / total) * (1 - INTRO - OUTRO);
  });

  return filtered;
}

export function framePoints(
  points: MercPoint[],
  maxZoom: number,
  width = CANVAS_W,
  height = CANVAS_H
): CameraStep {
  let x0 = 1;
  let x1 = 0;
  let y0 = 1;
  let y1 = 0;
  for (const p of points) {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  }
  const padX = Math.min(200, width * 0.18);
  const padY = Math.min(800, height * 0.42);
  const zoom = Math.log2(
    Math.min(
      (width - padX) / Math.max(x1 - x0, 1e-9),
      (height - padY) / Math.max(y1 - y0, 1e-9)
    ) / 256
  );
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.min(zoom, maxZoom) };
}

export function buildCameraPath(
  trips: PreparedTrip[],
  mode: CameraMode,
  width = CANVAS_W,
  height = CANVAS_H
): CameraStep[] {
  const island = framePoints(ISLAND.map(merc), 12, width, height);
  const fit = trips.length ? framePoints(trips.flatMap((t) => t.m), 14, width, height) : island;
  const overview: CameraStep = trips.length
    ? { x: fit.x, y: fit.y, z: Math.max(2, fit.z - 0.7) }
    : island;
  const targets: CameraStep[] = [];

  for (let i = 0; i <= CAMERA_STEPS; i++) {
    const p = i / CAMERA_STEPS;
    let c = mode === 'island' ? island : fit;
    if (mode === 'chase' && trips.length) {
      if (p < INTRO) {
        const first = trips[0];
        const startPt = first.m[0];
        const startZoom =
          first.type === 'IN_FLIGHT'
            ? Math.max(3, Math.min(9, framePoints(first.m, 10, width, height).z))
            : Math.max(9, Math.min(13.5, framePoints(first.m, 14, width, height).z + 0.6));
        const t = ease(p / INTRO);
        c = {
          x: overview.x + (startPt.x - overview.x) * t,
          y: overview.y + (startPt.y - overview.y) * t,
          z: overview.z + (startZoom - overview.z) * t,
        };
      } else if (p > 1 - OUTRO * 0.8) {
        c = fit;
      } else {
        const t = trips.find((q) => p <= q.to) || trips[trips.length - 1];
        const f = Math.max(0, Math.min(1, (p - t.from) / Math.max(1e-6, t.to - t.from)));
        const pts = partial(t, ease(f));
        const at = pts[pts.length - 1];
        const targetZoom = t.type === 'IN_FLIGHT'
          ? Math.max(3, Math.min(9, framePoints(t.m, 10, width, height).z))
          : Math.max(9, Math.min(13.5, framePoints(t.m, 14, width, height).z + 0.6));
        c = { x: at.x, y: at.y, z: targetZoom };
      }
    } else if (mode === 'follow') {
      if (p < INTRO && trips.length) {
        const startFrame = framePoints(trips[0].m, 14, width, height);
        const t = ease(p / INTRO);
        c = {
          x: overview.x + (startFrame.x - overview.x) * t,
          y: overview.y + (startFrame.y - overview.y) * t,
          z: overview.z + (startFrame.z - overview.z) * t,
        };
      } else if (p > 1 - OUTRO * 0.8) {
        c = fit;
      } else {
        const near = trips.filter((t) => t.to >= p - 0.025 && t.from <= p + 0.06);
        if (near.length) c = framePoints(near.flatMap((t) => t.m), 14, width, height);
        else if (trips.length) c = framePoints(trips[p < 0.5 ? 0 : trips.length - 1].m, 14, width, height);
      }
    }
    targets.push(c);
  }

  const smooth = (arr: CameraStep[], r = 16): CameraStep[] =>
    arr.map((_, i) => {
      const sum = { x: 0, y: 0, z: 0 };
      for (let k = -r; k <= r; k++) {
        const c = arr[Math.max(0, Math.min(CAMERA_STEPS, i + k))];
        sum.x += c.x;
        sum.y += c.y;
        sum.z += c.z;
      }
      const n = 2 * r + 1;
      return { x: sum.x / n, y: sum.y / n, z: sum.z / n };
    });

  return mode === 'chase' ? smooth(targets, 9) : smooth(smooth(targets));
}

export function cameraAt(cameraPath: CameraStep[], p: number): CameraStep {
  if (!cameraPath.length) return { x: 0.5, y: 0.5, z: 2 };
  const idx = Math.round(Math.max(0, Math.min(1, p)) * (cameraPath.length - 1));
  return cameraPath[idx];
}

export function niceDate(d: string): string {
  const x = new Date(d + 'T00:00:00');
  return Number.isNaN(x.getTime())
    ? d
    : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function detectJsonType(json: unknown): DetectedJson {
  if (!json || typeof json !== 'object') {
    return { kind: 'unknown', error: 'JSON root must be an object or array.' };
  }
  const obj = json as Record<string, unknown>;
  if (obj.type === 'travel-route' && Array.isArray(obj.locations)) {
    const locs = obj.locations.filter(
      (l): l is import('../types/video').TravelLocation =>
        Boolean(
          l &&
            typeof l === 'object' &&
            typeof (l as Record<string, unknown>).name === 'string' &&
            Number.isFinite(Number((l as Record<string, unknown>).lat)) &&
            Number.isFinite(Number((l as Record<string, unknown>).lng))
        )
    );
    if (locs.length) return { kind: 'route', locations: locs };
  }
  if (Array.isArray(obj.scenes)) {
    const valid = obj.scenes.every(
      (s) =>
        s &&
        typeof s === 'object' &&
        typeof (s as Record<string, unknown>).duration === 'number' &&
        ['title', 'image', 'timeline'].includes(String((s as Record<string, unknown>).type))
    );
    if (!valid) {
      return {
        kind: 'unknown',
        error: 'Project JSON scenes must each have a valid "type" (title | image | timeline) and numeric "duration".',
      };
    }
    return { kind: 'project', config: json as VideoProjectJson };
  }
  const trips = extractTimelineTrips(json);
  if (trips.length > 0) {
    return { kind: 'timeline', trips };
  }
  return { kind: 'unknown', error: 'No Google Timeline trips or Video Project scenes found in this JSON.' };
}

export function normalizeScenesFromJson(config: VideoProjectJson): Scene[] {
  return config.scenes.map((s, idx) => ({
    id: s.id || `scene-${Date.now()}-${idx}`,
    name: s.name || `Scene ${idx + 1}`,
    type: s.type,
    duration: Math.max(1, Math.min(180, Number(s.duration) || 5)),
    background: s.background || { type: 'gradient', colors: ['#0f172a', '#03050b'], angle: 180 },
    texts: (s.texts || []).map((t, tIdx) => ({
      id: t.id || `text-${idx}-${tIdx}`,
      content: t.content || '',
      x: t.x ?? 540,
      y: t.y ?? 900 + tIdx * 80,
      size: t.size ?? 56,
      color: t.color || '#ffffff',
      weight: t.weight ?? 800,
      align: t.align || 'center',
      glow: t.glow ?? 16,
    })),
    transition: {
      type: s.transition?.type || 'fade',
      duration: Math.max(0, Math.min(2, s.transition?.duration ?? 0.5)),
    },
  }));
}
