import type {
  BackgroundConfig,
  CameraStep,
  PlaceSpot,
  PreparedTrip,
  Scene,
  TextLayer,
  TimelineSettings,
} from '../types/video';
import { drawMap, MAP_SOURCES } from './mapTiles';
import { drawPlaces } from './placeNames';
import {
  cameraAt,
  CANVAS_H,
  CANVAS_W,
  ease,
  FOCUS_Y,
  INTRO,
  niceDate,
  OUTRO,
  partial,
} from './timelineParser';
import { drawVehicle } from './vehicles';

const imageCache = new Map<string, HTMLImageElement>();
const videoCache = new Map<string, HTMLVideoElement>();

function getImage(src: string): HTMLImageElement | null {
  if (!src) return null;
  let img = imageCache.get(src);
  if (!img) {
    img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = src;
    imageCache.set(src, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

function getVideo(src: string): HTMLVideoElement | null {
  if (!src) return null;
  let vid = videoCache.get(src);
  if (!vid) {
    vid = document.createElement('video');
    vid.crossOrigin = 'anonymous';
    vid.src = src;
    vid.muted = true;
    vid.loop = true;
    vid.playsInline = true;
    void vid.play().catch(() => {});
    videoCache.set(src, vid);
  }
  if (vid.paused && vid.readyState >= 2) {
    void vid.play().catch(() => {});
  }
  return vid.readyState >= 2 ? vid : null;
}

function stroke(
  ctx: CanvasRenderingContext2D,
  pts: Array<{ x: number; y: number }>,
  color: string,
  width: number,
  alpha: number,
  blur = 0
) {
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
}

function disc(
  ctx: CanvasRenderingContext2D,
  p: { x: number; y: number },
  r: number,
  color: string,
  alpha = 1,
  blur = 0
) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawRoutes(
  ctx: CanvasRenderingContext2D,
  c: CameraStep,
  p: number,
  seconds: number,
  trips: PreparedTrip[],
  vehicleChoice: TimelineSettings['vehicle']
) {
  const s = 256 * 2 ** c.z;
  const screen = (m: { x: number; y: number }) => ({
    x: (m.x - c.x) * s + CANVAS_W / 2,
    y: (m.y - c.y) * s + FOCUS_Y,
  });
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const t of trips) {
    if (p <= t.from) continue;
    const f = Math.min(1, (p - t.from) / Math.max(1e-6, t.to - t.from));
    const pts = partial(t, ease(f)).map(screen);
    const live = f < 1;
    ctx.globalCompositeOperation = 'lighter';
    stroke(ctx, pts, t.color, 30, live ? 0.14 : 0.07);
    stroke(ctx, pts, t.color, 12, live ? 0.75 : 0.5, live ? 36 : 18);
    ctx.globalCompositeOperation = 'source-over';
    stroke(ctx, pts, t.color, 7, 1);
    stroke(ctx, pts, '#ffffff', 2.5, live ? 0.95 : 0.6);
    disc(ctx, screen(t.m[0]), 9, t.color, 1, 18);
    const head = pts[pts.length - 1];
    if (live && vehicleChoice !== 'none') continue;
    if (live) {
      const pulse = (seconds * 1.6) % 1;
      ctx.globalAlpha = 1 - pulse;
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(head.x, head.y, 18 + pulse * 46, 0, Math.PI * 2);
      ctx.stroke();
      disc(ctx, head, 17, t.color, 1, 45);
      disc(ctx, head, 9, '#ffffff', 1, 20);
    } else {
      disc(ctx, head, 9, t.color, 1, 18);
      disc(ctx, head, 4, '#ffffff');
    }
  }
  ctx.restore();
}

function drawText(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  size: number,
  color: string,
  weight = 700,
  glow = 0,
  align: CanvasTextAlign = 'left'
) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = glow;
  ctx.fillText(str, x, y);
  ctx.shadowBlur = 0;
}

function drawFade(ctx: CanvasRenderingContext2D, y: number, h: number, down: boolean) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(down ? 0 : 1, 'rgba(3,5,14,.96)');
  g.addColorStop(down ? 1 : 0, 'rgba(3,5,14,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y, CANVAS_W, h);
}

function drawTimelineOverlay(
  ctx: CanvasRenderingContext2D,
  p: number,
  trips: PreparedTrip[],
  settings: TimelineSettings
) {
  drawFade(ctx, 0, 330, true);
  drawFade(ctx, CANVAS_H - 520, 520, false);

  drawText(ctx, settings.title.toUpperCase(), 70, 150, 68, '#ffffff', 900, 24);
  drawText(
    ctx,
    settings.year === 'all' ? 'ALL TIME' : `${settings.year} TIMELINE`,
    70,
    208,
    30,
    '#7df9ff',
    700,
    12
  );

  let done = 0;
  let count = 0;
  let current = trips[0];
  for (const t of trips) {
    if (p <= t.from) break;
    done += t.km * ease(Math.min(1, (p - t.from) / Math.max(1e-6, t.to - t.from)));
    current = t;
    count++;
  }
  const color = current?.color || '#00e5ff';
  drawText(ctx, done.toFixed(1), 70, CANVAS_H - 270, 140, '#ffffff', 900, 30);
  const numberWidth = ctx.measureText(done.toFixed(1)).width;
  drawText(ctx, 'km', 90 + numberWidth, CANVAS_H - 270, 52, color, 800, 18);
  drawText(ctx, `${count} / ${trips.length} trips`, CANVAS_W - 70, CANVAS_H - 270, 34, '#94a3b8', 600, 0, 'right');

  const x = 70;
  const w = CANVAS_W - 140;
  const y = CANVAS_H - 190;
  ctx.fillStyle = 'rgba(148,163,184,.2)';
  ctx.fillRect(x, y, w, 8);
  const span = 1 - INTRO - OUTRO;
  for (const t of trips) {
    if (p <= t.from) break;
    const a = (t.from - INTRO) / span;
    const b = (Math.min(p, t.to) - INTRO) / span;
    ctx.fillStyle = ctx.shadowColor = t.color;
    ctx.shadowBlur = 16;
    ctx.fillRect(x + a * w, y, Math.max(1, (b - a) * w - (trips.length < 60 ? 4 : 0)), 8);
  }
  ctx.shadowBlur = 0;
  const knob = Math.max(0, Math.min(1, (p - INTRO) / span));
  ctx.save();
  disc(ctx, { x: x + knob * w, y: y + 4 }, 13, '#ffffff', 1, 24);
  ctx.restore();

  if (current) drawText(ctx, niceDate(current.date), 70, CANVAS_H - 112, 40, '#e2e8f0', 700);
  else drawText(ctx, 'No trips', 70, CANVAS_H - 112, 40, '#e2e8f0');
  drawText(ctx, MAP_SOURCES[settings.mapStyle].credit, CANVAS_W - 70, CANVAS_H - 36, 22, '#64748b', 500, 0, 'right');
}

function drawBackground(ctx: CanvasRenderingContext2D, bg: BackgroundConfig, progress: number) {
  if (bg.type === 'solid') {
    ctx.fillStyle = bg.color;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    return;
  }
  if (bg.type === 'gradient') {
    const rad = ((bg.angle || 180) * Math.PI) / 180;
    const cx = CANVAS_W / 2;
    const cy = CANVAS_H / 2;
    const dx = Math.sin(rad) * cx;
    const dy = -Math.cos(rad) * cy;
    const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    grad.addColorStop(0, bg.colors[0] || '#0f172a');
    grad.addColorStop(1, bg.colors[1] || '#03050b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    return;
  }
  if (bg.type === 'image') {
    ctx.fillStyle = '#03050b';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    const img = getImage(bg.src);
    if (img) {
      const baseScale = Math.max(CANVAS_W / img.naturalWidth, CANVAS_H / img.naturalHeight);
      const zoom = bg.kenBurns ? 1 + progress * 0.08 : 1;
      const scale = baseScale * zoom;
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      ctx.drawImage(img, (CANVAS_W - w) / 2, (CANVAS_H - h) / 2, w, h);
    }
    if ((bg.overlayOpacity ?? 0.35) > 0) {
      ctx.fillStyle = `rgba(3, 5, 14, ${bg.overlayOpacity ?? 0.35})`;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }
  }
}

function drawTextLayers(ctx: CanvasRenderingContext2D, texts: TextLayer[]) {
  ctx.save();
  for (const t of texts) {
    if (!t.content) continue;
    const lines = t.content.split('\n');
    const lineHeight = t.size * 1.25;
    const startY = t.y - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, idx) => {
      drawText(
        ctx,
        line,
        t.x,
        startY + idx * lineHeight,
        t.size,
        t.color,
        t.weight ?? 800,
        t.glow ?? 0,
        t.align ?? 'center'
      );
    });
  }
  ctx.restore();
}

export interface RenderRuntime {
  trips: PreparedTrip[];
  cameraPath: CameraStep[];
  places: PlaceSpot[];
  hiddenPlaces: Set<string>;
  timelineSettings: TimelineSettings;
  onMapError?: () => void;
}

function renderSingleScene(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  localTime: number,
  runtime: RenderRuntime
) {
  const p = Math.max(0, Math.min(1, localTime / Math.max(0.01, scene.duration)));
  if (scene.type === 'timeline') {
    if (runtime.cameraPath.length) {
      const c = cameraAt(runtime.cameraPath, p);
      drawMap(ctx, c, runtime.timelineSettings.mapStyle, runtime.onMapError);
      drawRoutes(ctx, c, p, localTime, runtime.trips, runtime.timelineSettings.vehicle);
      drawPlaces(ctx, c, p, runtime.places, runtime.hiddenPlaces);
      drawVehicle(
        ctx,
        c,
        p,
        localTime,
        runtime.trips,
        runtime.timelineSettings.vehicle,
        runtime.timelineSettings.vehicleSize
      );
      drawTimelineOverlay(ctx, p, runtime.trips, runtime.timelineSettings);
      drawActiveLocationMedia(ctx, p, runtime.places, runtime.hiddenPlaces);
    } else {
      drawBackground(ctx, { type: 'solid', color: '#05070f' }, p);
    }
  } else {
    drawBackground(ctx, scene.background, p);
  }
  drawTextLayers(ctx, scene.texts);
}

function drawActiveLocationMedia(
  ctx: CanvasRenderingContext2D,
  p: number,
  places: PlaceSpot[],
  hiddenPlaces: Set<string>
) {
  const withMedia = places.filter((q) => q.media?.src && !hiddenPlaces.has(q.name) && p >= q.at);
  if (!withMedia.length) return;
  const active = withMedia[withMedia.length - 1];
  const media = active.media!;
  const el = media.type === 'video' ? getVideo(media.src) : getImage(media.src);
  if (!el) return;

  const mw = media.type === 'video' ? (el as HTMLVideoElement).videoWidth : (el as HTMLImageElement).naturalWidth;
  const mh = media.type === 'video' ? (el as HTMLVideoElement).videoHeight : (el as HTMLImageElement).naturalHeight;
  if (!mw || !mh) return;

  const cardW = 360;
  const cardH = 260;
  const x = CANVAS_W - cardW - 60;
  const y = 250;
  const accent = active.color || '#00e5ff';

  ctx.save();
  ctx.globalAlpha = Math.min(1, (p - active.at) / 0.03 + 0.15);
  ctx.fillStyle = 'rgba(5, 9, 22, 0.92)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.shadowColor = accent;
  ctx.shadowBlur = 22;

  ctx.beginPath();
  ctx.roundRect(x, y, cardW, cardH + 64, 18);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 8, y + 8, cardW - 16, cardH - 12, 12);
  ctx.clip();
  const scale = Math.max((cardW - 16) / mw, (cardH - 12) / mh);
  const dw = mw * scale;
  const dh = mh * scale;
  ctx.drawImage(el, x + 8 + (cardW - 16 - dw) / 2, y + 8 + (cardH - 12 - dh) / 2, dw, dh);
  ctx.restore();

  drawText(ctx, active.name, x + 16, y + cardH + 24, 24, '#ffffff', 800, 0, 'left');
  if (active.date) {
    drawText(ctx, niceDate(active.date), x + 16, y + cardH + 50, 18, accent, 700, 0, 'left');
  }
  ctx.restore();
}

export interface SceneTiming {
  scene: Scene;
  start: number;
  end: number;
}

export function computeSceneTimings(scenes: Scene[]): { timings: SceneTiming[]; totalDuration: number } {
  let acc = 0;
  const timings: SceneTiming[] = scenes.map((scene) => {
    const start = acc;
    const end = acc + Math.max(0.5, scene.duration);
    acc = end;
    return { scene, start, end };
  });
  return { timings, totalDuration: Math.max(0.5, acc) };
}

export function renderCompositionFrame(
  ctx: CanvasRenderingContext2D,
  scenes: Scene[],
  clock: number,
  runtime: RenderRuntime
): void {
  if (!scenes.length) {
    ctx.fillStyle = '#03050b';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    return;
  }

  const { timings } = computeSceneTimings(scenes);
  const clamped = Math.max(0, clock);
  let activeIdx = timings.findIndex((t) => clamped < t.end);
  if (activeIdx === -1) activeIdx = timings.length - 1;

  const active = timings[activeIdx];
  const localTime = clamped - active.start;
  const transDur = active.scene.transition.duration;
  const transType = active.scene.transition.type;

  // Render transition from previous scene if inside transition window
  if (activeIdx > 0 && transType !== 'none' && transDur > 0 && localTime < transDur) {
    const prev = timings[activeIdx - 1];
    const t = ease(Math.max(0, Math.min(1, localTime / transDur)));

    renderSingleScene(ctx, prev.scene, prev.scene.duration, runtime);

    ctx.save();
    if (transType === 'fade') {
      ctx.globalAlpha = t;
      renderSingleScene(ctx, active.scene, localTime, runtime);
    } else if (transType === 'slide-left') {
      ctx.translate((1 - t) * CANVAS_W, 0);
      renderSingleScene(ctx, active.scene, localTime, runtime);
    } else if (transType === 'zoom') {
      ctx.globalAlpha = t;
      const scale = 0.85 + 0.15 * t;
      ctx.translate(CANVAS_W / 2, CANVAS_H / 2);
      ctx.scale(scale, scale);
      ctx.translate(-CANVAS_W / 2, -CANVAS_H / 2);
      renderSingleScene(ctx, active.scene, localTime, runtime);
    }
    ctx.restore();
    return;
  }

  renderSingleScene(ctx, active.scene, localTime, runtime);
}
