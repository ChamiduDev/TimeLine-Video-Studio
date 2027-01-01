import type {
  BackgroundConfig,
  CameraStep,
  PlaceSpot,
  PreparedTrip,
  Scene,
  TextLayer,
  TimelineSettings,
} from '../types/video';
import { sharedEarth3D } from './earthRenderer';
import { drawMap, MAP_SOURCES } from './mapTiles';
import { drawPlaces } from './placeNames';
import {
  cameraAt,
  CANVAS_H,
  CANVAS_W,
  ease,
  INTRO,
  niceDate,
  OUTRO,
  partial,
} from './timelineParser';
import { drawVehicle } from './vehicles';

const imageCache = new Map<string, HTMLImageElement>();
const videoCache = new Map<string, HTMLVideoElement>();
let fadeBufferCanvas: HTMLCanvasElement | null = null;

function getFadeBuffer(width: number, height: number): CanvasRenderingContext2D | null {
  if (!fadeBufferCanvas) {
    fadeBufferCanvas = document.createElement('canvas');
  }
  if (fadeBufferCanvas.width !== width || fadeBufferCanvas.height !== height) {
    fadeBufferCanvas.width = width;
    fadeBufferCanvas.height = height;
  }
  return fadeBufferCanvas.getContext('2d');
}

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
  vehicleChoice: TimelineSettings['vehicle'],
  width: number,
  height: number,
  isGoogleUi = false
) {
  const s = 256 * 2 ** c.z;
  const focusY = height * 0.48;
  const screen = (m: { x: number; y: number }) => ({
    x: (m.x - c.x) * s + width / 2,
    y: (m.y - c.y) * s + focusY,
  });
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const t of trips) {
    if (p <= t.from) continue;
    const f = Math.min(1, (p - t.from) / Math.max(1e-6, t.to - t.from));
    const pts = partial(t, ease(f)).map(screen);
    const live = f < 1;
    const isFlight = t.type === 'IN_FLIGHT';
    ctx.setLineDash(isFlight ? [20, 14] : []);

    if (isGoogleUi) {
      // Light UI route with dark casing so selected theme/solid colors remain clearly visible
      stroke(ctx, pts, 'rgba(15, 23, 42, 0.35)', isFlight ? 10 : 13, 0.9);
      stroke(ctx, pts, t.color || '#4285F4', isFlight ? 6 : 9, 1);
      ctx.setLineDash([]);
      disc(ctx, screen(t.m[0]), 9, '#ffffff', 1);
      disc(ctx, screen(t.m[0]), 5, t.color || '#1967D2', 1);
    } else {
      ctx.globalCompositeOperation = 'lighter';
      stroke(ctx, pts, t.color, isFlight ? 18 : 30, live ? 0.14 : 0.06);
      stroke(ctx, pts, t.color, isFlight ? 8 : 12, live ? 0.75 : 0.5, live ? 28 : 0);
      ctx.globalCompositeOperation = 'source-over';
      stroke(ctx, pts, t.color, isFlight ? 5 : 7, 1);
      stroke(ctx, pts, '#ffffff', isFlight ? 2 : 2.5, live ? 0.95 : 0.6);
      ctx.setLineDash([]);
      disc(ctx, screen(t.m[0]), 9, t.color, 1, live ? 16 : 0);
    }

    const head = pts[pts.length - 1];
    if (live && vehicleChoice !== 'none') continue;
    if (live) {
      const pulse = (seconds * 1.6) % 1;
      ctx.globalAlpha = 1 - pulse;
      ctx.strokeStyle = isGoogleUi ? '#4285F4' : t.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(head.x, head.y, 18 + pulse * 46, 0, Math.PI * 2);
      ctx.stroke();
      disc(ctx, head, 17, isGoogleUi ? '#4285F4' : t.color, 1, isGoogleUi ? 0 : 36);
      disc(ctx, head, 9, '#ffffff', 1, 0);
    } else {
      disc(ctx, head, 9, isGoogleUi ? '#1967D2' : t.color, 1, 0);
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

function drawFade(ctx: CanvasRenderingContext2D, y: number, h: number, down: boolean, width: number) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(down ? 0 : 1, 'rgba(3,5,14,.96)');
  g.addColorStop(down ? 1 : 0, 'rgba(3,5,14,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y, width, h);
}

function drawTimelineOverlay(
  ctx: CanvasRenderingContext2D,
  p: number,
  trips: PreparedTrip[],
  settings: TimelineSettings,
  width: number,
  height: number
) {
  const uiScale = Math.min(width, height) / 1080;
  const isGoogleUi = settings.mapStyle === 'google';

  let done = 0;
  let count = 0;
  let current = trips[0];
  for (const t of trips) {
    if (p <= t.from) break;
    done += t.km * ease(Math.min(1, (p - t.from) / Math.max(1e-6, t.to - t.from)));
    current = t;
    count++;
  }

  const yearSubtitle =
    settings.year === 'all'
      ? 'ALL TIME'
      : settings.year === 'custom'
        ? settings.dateRangeStart || settings.dateRangeEnd
          ? `${settings.dateRangeStart ? niceDate(settings.dateRangeStart) : '...'} – ${settings.dateRangeEnd ? niceDate(settings.dateRangeEnd) : '...'}`
          : 'CUSTOM RANGE'
        : `${settings.year} TIMELINE`;

  if (isGoogleUi) {
    const margin = Math.round(48 * uiScale);
    // Top floating Google Maps search-style pill
    const pillH = Math.round(108 * uiScale);
    const pillY = Math.round(48 * uiScale);
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.roundRect(margin, pillY, width - margin * 2, pillH, pillH / 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Google pin icon dot
    disc(ctx, { x: margin + Math.round(52 * uiScale), y: pillY + pillH / 2 }, Math.round(14 * uiScale), '#ea4335', 1);
    drawText(
      ctx,
      settings.title.toUpperCase(),
      margin + Math.round(92 * uiScale),
      pillY + Math.round(52 * uiScale),
      Math.round(38 * uiScale),
      '#1e293b',
      800,
      0,
      'left'
    );
    drawText(
      ctx,
      yearSubtitle,
      margin + Math.round(92 * uiScale),
      pillY + Math.round(86 * uiScale),
      Math.round(22 * uiScale),
      '#64748b',
      600,
      0,
      'left'
    );

    // Bottom Google Maps trip sheet card
    const cardH = Math.round(260 * uiScale);
    const cardY = height - cardH - Math.round(42 * uiScale);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.24)';
    ctx.shadowBlur = 28;
    ctx.beginPath();
    ctx.roundRect(margin, cardY, width - margin * 2, cardH, Math.round(28 * uiScale));
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Drag handle
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.roundRect(width / 2 - Math.round(36 * uiScale), cardY + Math.round(16 * uiScale), Math.round(72 * uiScale), 6, 3);
    ctx.fill();

    const innerX = margin + Math.round(36 * uiScale);
    const innerRight = width - margin - Math.round(36 * uiScale);
    drawText(ctx, `${done.toFixed(1)} km`, innerX, cardY + Math.round(108 * uiScale), Math.round(72 * uiScale), '#1a73e8', 800, 0, 'left');
    drawText(ctx, `${count} / ${trips.length} stops`, innerRight, cardY + Math.round(98 * uiScale), Math.round(28 * uiScale), '#475569', 700, 0, 'right');

    // Progress bar
    const barW = innerRight - innerX;
    const barY = cardY + Math.round(145 * uiScale);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.roundRect(innerX, barY, barW, 10, 5);
    ctx.fill();
    const span = 1 - INTRO - OUTRO;
    const knob = Math.max(0, Math.min(1, (p - INTRO) / span));
    ctx.fillStyle = '#1a73e8';
    ctx.beginPath();
    ctx.roundRect(innerX, barY, Math.max(10, knob * barW), 10, 5);
    ctx.fill();

    const dateStr = current ? niceDate(current.date) : 'No trips';
    drawText(ctx, dateStr, innerX, cardY + Math.round(212 * uiScale), Math.round(30 * uiScale), '#334155', 700, 0, 'left');
    drawText(ctx, MAP_SOURCES[settings.mapStyle].credit, innerRight, cardY + Math.round(212 * uiScale), Math.round(18 * uiScale), '#94a3b8', 500, 0, 'right');
    ctx.restore();
    return;
  }

  const topFade = Math.round(280 * uiScale);
  const botFade = Math.round(440 * uiScale);
  drawFade(ctx, 0, topFade, true, width);
  drawFade(ctx, height - botFade, botFade, false, width);

  const margin = Math.round(64 * uiScale);
  drawText(ctx, settings.title.toUpperCase(), margin, Math.round(135 * uiScale), Math.round(64 * uiScale), '#ffffff', 900, 20);
  drawText(
    ctx,
    yearSubtitle,
    margin,
    Math.round(190 * uiScale),
    Math.round(28 * uiScale),
    '#7df9ff',
    700,
    10
  );

  const color = current?.color || '#00e5ff';
  const statY = height - Math.round(230 * uiScale);
  drawText(ctx, done.toFixed(1), margin, statY, Math.round(124 * uiScale), '#ffffff', 900, 24);
  const numberWidth = ctx.measureText(done.toFixed(1)).width;
  drawText(ctx, 'km', margin + 18 + numberWidth, statY, Math.round(48 * uiScale), color, 800, 14);
  drawText(ctx, `${count} / ${trips.length} trips`, width - margin, statY, Math.round(32 * uiScale), '#94a3b8', 600, 0, 'right');

  const x = margin;
  const w = width - margin * 2;
  const y = height - Math.round(165 * uiScale);
  ctx.fillStyle = 'rgba(148,163,184,.2)';
  ctx.fillRect(x, y, w, 8);
  const span = 1 - INTRO - OUTRO;
  for (const t of trips) {
    if (p <= t.from) break;
    const a = (t.from - INTRO) / span;
    const b = (Math.min(p, t.to) - INTRO) / span;
    ctx.fillStyle = t.color;
    ctx.fillRect(x + a * w, y, Math.max(1, (b - a) * w - (trips.length < 60 ? 4 : 0)), 8);
  }
  const knob = Math.max(0, Math.min(1, (p - INTRO) / span));
  ctx.save();
  disc(ctx, { x: x + knob * w, y: y + 4 }, 12, '#ffffff', 1, 18);
  ctx.restore();

  const dateY = height - Math.round(96 * uiScale);
  if (current) drawText(ctx, niceDate(current.date), margin, dateY, Math.round(36 * uiScale), '#e2e8f0', 700);
  else drawText(ctx, 'No trips', margin, dateY, Math.round(36 * uiScale), '#e2e8f0');
  drawText(ctx, MAP_SOURCES[settings.mapStyle].credit, width - margin, height - Math.round(32 * uiScale), Math.round(20 * uiScale), '#64748b', 500, 0, 'right');
}

function drawBackground(ctx: CanvasRenderingContext2D, bg: BackgroundConfig, progress: number, width: number, height: number) {
  if (bg.type === 'solid') {
    ctx.fillStyle = bg.color;
    ctx.fillRect(0, 0, width, height);
    return;
  }
  if (bg.type === 'gradient') {
    const rad = ((bg.angle || 180) * Math.PI) / 180;
    const cx = width / 2;
    const cy = height / 2;
    const dx = Math.sin(rad) * cx;
    const dy = -Math.cos(rad) * cy;
    const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    grad.addColorStop(0, bg.colors[0] || '#0f172a');
    grad.addColorStop(1, bg.colors[1] || '#03050b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    return;
  }
  if (bg.type === 'image') {
    ctx.fillStyle = '#03050b';
    ctx.fillRect(0, 0, width, height);
    const img = getImage(bg.src);
    if (img) {
      const baseScale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
      const zoom = bg.kenBurns ? 1 + progress * 0.08 : 1;
      const scale = baseScale * zoom;
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      ctx.drawImage(img, (width - w) / 2, (height - h) / 2, w, h);
    }
    if ((bg.overlayOpacity ?? 0.35) > 0) {
      ctx.fillStyle = `rgba(3, 5, 14, ${bg.overlayOpacity ?? 0.35})`;
      ctx.fillRect(0, 0, width, height);
    }
  }
}

function drawTextLayers(ctx: CanvasRenderingContext2D, texts: TextLayer[], width: number, height: number) {
  ctx.save();
  const sx = width / CANVAS_W;
  const sy = height / CANVAS_H;
  const sFont = Math.min(sx, sy);
  for (const t of texts) {
    if (!t.content) continue;
    const lines = t.content.split('\n');
    const fontSize = Math.round(t.size * sFont);
    const lineHeight = fontSize * 1.25;
    const startY = t.y * sy - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, idx) => {
      drawText(
        ctx,
        line,
        t.x * sx,
        startY + idx * lineHeight,
        fontSize,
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
  width?: number;
  height?: number;
  mapPreloading?: boolean;
  mapPreloadProgress?: number;
  onMapError?: () => void;
}

function renderSingleScene(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  localTime: number,
  runtime: RenderRuntime
) {
  const width = runtime.width ?? CANVAS_W;
  const height = runtime.height ?? CANVAS_H;
  const p = Math.max(0, Math.min(1, localTime / Math.max(0.01, scene.duration)));
  if (scene.type === 'timeline') {
    const mapStyle = runtime.timelineSettings.mapStyle;
    if (runtime.mapPreloading) {
      drawBackground(ctx, { type: 'solid', color: '#03060f' }, p, width, height);
      const cx = width / 2;
      const cy = height / 2;
      const pct = Math.max(0.08, (runtime.mapPreloadProgress ?? 0) / 100);
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, 52, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, 52, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
      ctx.stroke();

      drawText(ctx, 'Loading Map...', cx, cy + 108, 30, '#e2e8f0', 700, 0, 'center');
      drawText(ctx, `${runtime.mapPreloadProgress ?? 0}%`, cx, cy + 146, 22, '#38bdf8', 600, 0, 'center');
      ctx.restore();
      drawTextLayers(ctx, scene.texts, width, height);
      return;
    }

    if (runtime.cameraPath.length) {
      const c = cameraAt(runtime.cameraPath, p);
      const SPACE_END = 0.22;
      const FADE_START = 0.16;

      if (mapStyle === 'space-zoom' && p < SPACE_END) {
        // Phase 1: Realistic 3D Earth Globe zoom-in from space
        const targetCam = cameraAt(runtime.cameraPath, SPACE_END);
        const drewGlobe = sharedEarth3D.renderGlobeIntro(
          ctx,
          p / SPACE_END,
          targetCam,
          runtime.trips,
          width,
          height
        );
        if (!drewGlobe) {
          drawBackground(ctx, { type: 'solid', color: '#03060f' }, p, width, height);
        }

        // Smooth cross-fade into Satellite Hybrid as camera reaches the starting location
        if (p > FADE_START) {
          const fade = ease((p - FADE_START) / (SPACE_END - FADE_START));
          const bufCtx = getFadeBuffer(width, height);
          if (bufCtx && fadeBufferCanvas) {
            drawMap(bufCtx, c, 'satellite', runtime.onMapError, width, height);
            drawRoutes(bufCtx, c, p, localTime, runtime.trips, runtime.timelineSettings.vehicle, width, height, false);
            drawPlaces(bufCtx, c, p, runtime.places, runtime.hiddenPlaces, width, height, false);
            drawVehicle(
              bufCtx,
              c,
              p,
              localTime,
              runtime.trips,
              runtime.timelineSettings.vehicle,
              runtime.timelineSettings.vehicleSize,
              width,
              height
            );
            ctx.save();
            ctx.globalAlpha = fade;
            ctx.drawImage(fadeBufferCanvas, 0, 0, width, height);
            ctx.restore();
          }
        }

        drawTimelineOverlay(ctx, p, runtime.trips, runtime.timelineSettings, width, height);
        drawTextLayers(ctx, scene.texts, width, height);
        return;
      }

      // For space-zoom after intro, use Satellite Hybrid for smooth, high-FPS vehicle journey
      const active2DStyle = mapStyle === 'space-zoom' ? 'satellite' : mapStyle;
      const isGoogleUi = active2DStyle === 'google';
      drawMap(ctx, c, active2DStyle, runtime.onMapError, width, height);
      drawRoutes(ctx, c, p, localTime, runtime.trips, runtime.timelineSettings.vehicle, width, height, isGoogleUi);
      drawPlaces(ctx, c, p, runtime.places, runtime.hiddenPlaces, width, height, isGoogleUi);
      drawVehicle(
        ctx,
        c,
        p,
        localTime,
        runtime.trips,
        runtime.timelineSettings.vehicle,
        runtime.timelineSettings.vehicleSize,
        width,
        height
      );
      drawTimelineOverlay(ctx, p, runtime.trips, runtime.timelineSettings, width, height);
      drawActiveLocationMedia(ctx, p, runtime.places, runtime.hiddenPlaces, width, height);
    } else {
      drawBackground(ctx, { type: 'solid', color: '#05070f' }, p, width, height);
    }
  } else {
    drawBackground(ctx, scene.background, p, width, height);
  }
  drawTextLayers(ctx, scene.texts, width, height);
}

function drawActiveLocationMedia(
  ctx: CanvasRenderingContext2D,
  p: number,
  places: PlaceSpot[],
  hiddenPlaces: Set<string>,
  width: number,
  height: number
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

  const uiScale = Math.min(width, height) / 1080;
  const cardW = Math.round(340 * uiScale);
  const cardH = Math.round(240 * uiScale);
  const x = width - cardW - Math.round(56 * uiScale);
  const y = Math.round(220 * uiScale);
  const accent = active.color || '#00e5ff';

  ctx.save();
  ctx.globalAlpha = Math.min(1, (p - active.at) / 0.03 + 0.15);
  ctx.fillStyle = 'rgba(5, 9, 22, 0.92)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.shadowColor = accent;
  ctx.shadowBlur = 18;

  ctx.beginPath();
  ctx.roundRect(x, y, cardW, cardH + Math.round(60 * uiScale), 18);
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

  drawText(ctx, active.name, x + 16, y + cardH + Math.round(22 * uiScale), Math.round(22 * uiScale), '#ffffff', 800, 0, 'left');
  if (active.date) {
    drawText(ctx, niceDate(active.date), x + 16, y + cardH + Math.round(46 * uiScale), Math.round(17 * uiScale), accent, 700, 0, 'left');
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
  const width = runtime.width ?? CANVAS_W;
  const height = runtime.height ?? CANVAS_H;
  if (!scenes.length) {
    ctx.fillStyle = '#03050b';
    ctx.fillRect(0, 0, width, height);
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
      ctx.translate((1 - t) * width, 0);
      renderSingleScene(ctx, active.scene, localTime, runtime);
    } else if (transType === 'zoom') {
      ctx.globalAlpha = t;
      const scale = 0.85 + 0.15 * t;
      ctx.translate(width / 2, height / 2);
      ctx.scale(scale, scale);
      ctx.translate(-width / 2, -height / 2);
      renderSingleScene(ctx, active.scene, localTime, runtime);
    }
    ctx.restore();
    return;
  }

  renderSingleScene(ctx, active.scene, localTime, runtime);
}
