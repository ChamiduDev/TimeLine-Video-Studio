import type { CameraStep, PreparedTrip, VehicleType } from '../types/video';
import { CANVAS_H, CANVAS_W, ease, partial } from './timelineParser';

interface PartDef {
  side: Array<[number, number]>;
  y0: number;
  y1: number;
  color: string;
  deco?: PartDef[];
}

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string): PartDef => ({
  side: [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ],
  y0,
  y1,
  color,
});

const shape = (side: Array<[number, number]>, y0: number, y1: number, color: string): PartDef => ({
  side,
  y0,
  y1,
  color,
});

const deco = (part: PartDef, ...extra: PartDef[]): PartDef => ({ ...part, deco: extra });

const round = (x: number, z: number, r: number): Array<[number, number]> =>
  Array.from({ length: 14 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 7), z + r * Math.sin((i * Math.PI) / 7)]);

const GLASS = '#8fdcff';
const LAMP = '#fff6a8';
const TAIL = '#ff2b4a';
const DARK = '#2a3350';
const SKIN = '#e8b48c';
const WHITE = '#f4f8ff';
const CHROME = '#b8c4dc';

const wheel = (x: number, y: number, r: number, w = 10): PartDef => {
  const caps = (y === 0 ? [-1, 1] : [Math.sign(y)]).flatMap((k) => {
    const face = y + (k * w) / 2;
    return [
      shape(round(x, r, r * 0.6), face, face + k, '#dbe7ff'),
      shape(round(x, r, r * 0.22), face + k, face + k * 2, DARK),
    ];
  });
  return deco(shape(round(x, r, r), y - w / 2, y + w / 2, '#141a29'), ...caps);
};

const wheels = (xs: number[], y: number, r: number): PartDef[] =>
  xs.flatMap((x) => [wheel(x, -y, r), wheel(x, y, r)]);

const sides = (w: number, make: (a: number, b: number) => PartDef): PartDef[] => [
  make(-w - 1, -w),
  make(w, w + 1),
];

const lights = (front: number, back: number, w: number, z: number): PartDef[] =>
  [-1, 1].flatMap((k) => [
    box(front, front + 3, k * w - 6, k * w + 6, z, z + 7, LAMP),
    box(back - 3, back, k * w - 6, k * w + 6, z, z + 7, TAIL),
  ]);

const MODELS: Record<Exclude<VehicleType, 'auto' | 'none'> | 'walk' | 'plane', (c: string) => PartDef[]> = {
  car: (c) => [
    ...wheels([-34, 35], 27, 14),
    deco(
      shape(
        [
          [-56, 12],
          [54, 12],
          [59, 21],
          [54, 29],
          [34, 33],
          [-50, 35],
          [-58, 28],
        ],
        -26,
        26,
        c
      ),
      ...sides(26, (a, b) => box(-52, 52, a, b, 22, 25, WHITE))
    ),
    deco(
      shape(
        [
          [-36, 34],
          [27, 33],
          [8, 52],
          [-23, 53],
        ],
        -23,
        23,
        GLASS
      ),
      ...sides(23, (a, b) => box(-9, -5, a, b, 34, 52, c))
    ),
    shape(
      [
        [-25, 52],
        [9, 52],
        [3, 57],
        [-20, 57],
      ],
      -22,
      22,
      c
    ),
    box(-58, -46, -24, 24, 39, 43, DARK),
    ...lights(55, -55, 16, 19),
  ],
  van: (c) => [
    ...wheels([-35, 36], 27, 14),
    deco(
      shape(
        [
          [-56, 12],
          [55, 12],
          [59, 22],
          [55, 33],
          [38, 39],
          [-56, 39],
        ],
        -26,
        26,
        c
      ),
      ...sides(26, (a, b) => box(-52, 50, a, b, 26, 29, WHITE))
    ),
    deco(
      shape(
        [
          [-55, 39],
          [38, 39],
          [26, 62],
          [-55, 62],
        ],
        -25,
        25,
        GLASS
      ),
      ...[-34, -6].flatMap((x) => sides(25, (a, b) => box(x, x + 4, a, b, 39, 62, c)))
    ),
    shape(
      [
        [-57, 62],
        [27, 62],
        [21, 69],
        [-52, 69],
      ],
      -26,
      26,
      c
    ),
    ...lights(56, -56, 16, 19),
  ],
  bus: (c) => [
    ...wheels([-48, 46], 30, 15),
    deco(box(-74, 74, -29, 29, 14, 40, c), ...sides(29, (a, b) => box(-72, 72, a, b, 25, 30, WHITE))),
    deco(
      box(-72, 72, -28, 28, 40, 64, GLASS),
      ...[-46, -18, 10, 38].flatMap((x) => sides(28, (a, b) => box(x, x + 5, a, b, 40, 64, c)))
    ),
    deco(
      shape(
        [
          [-74, 64],
          [74, 64],
          [68, 74],
          [-68, 74],
        ],
        -29,
        29,
        c
      ),
      box(-30, 30, -16, 16, 74, 79, CHROME)
    ),
    ...lights(74, -74, 18, 19),
  ],
  tuk: (c) => [
    wheel(38, 0, 13),
    ...wheels([-26], 25, 13),
    deco(
      shape(
        [
          [-42, 13],
          [28, 13],
          [46, 25],
          [36, 36],
          [-42, 36],
        ],
        -23,
        23,
        c
      ),
      ...sides(23, (a, b) => box(-40, 28, a, b, 24, 28, WHITE))
    ),
    box(-42, -31, -22, 22, 36, 60, c),
    box(13, 18, -21, 21, 36, 59, GLASS),
    box(-12, -2, -10, 10, 36, 52, DARK),
    shape(
      [
        [-46, 59],
        [28, 59],
        [17, 70],
        [-38, 70],
      ],
      -25,
      25,
      DARK
    ),
    box(43, 48, -6, 6, 23, 31, LAMP),
    box(-45, -42, -18, -9, 24, 31, TAIL),
    box(-45, -42, 9, 18, 24, 31, TAIL),
  ],
  bike: (c) => [
    wheel(-31, 0, 17, 9),
    wheel(33, 0, 17, 9),
    box(-44, -8, 7, 12, 14, 19, CHROME),
    deco(
      shape(
        [
          [-34, 24],
          [16, 18],
          [33, 38],
          [10, 44],
          [-36, 36],
        ],
        -9,
        9,
        c
      ),
      ...sides(9, (a, b) => box(-22, 14, a, b, 29, 32, WHITE))
    ),
    box(-30, -4, -7, 7, 39, 43, DARK),
    box(24, 31, -18, 18, 44, 48, CHROME),
    shape(
      [
        [-18, 42],
        [-1, 42],
        [14, 64],
        [-3, 68],
      ],
      -10,
      10,
      DARK
    ),
    box(3, 25, -13, -8, 53, 58, DARK),
    box(3, 25, 8, 13, 53, 58, DARK),
    deco(shape(round(5, 76, 12), -10, 10, c), box(12, 18, -8, 8, 73, 79, GLASS)),
    box(36, 42, -6, 6, 33, 42, LAMP),
  ],
  walk: (c) => [
    box(-7, 7, -12, -3, 0, 28, DARK),
    box(-7, 7, 3, 12, 0, 28, DARK),
    box(-9, 9, -15, 15, 28, 58, c),
    box(-18, -9, -11, 11, 34, 54, WHITE),
    shape(round(0, 70, 11), -10, 10, SKIN),
  ],
  plane: (c) => [
    // Fuselage
    deco(
      shape(
        [
          [-64, 24],
          [52, 22],
          [72, 28],
          [58, 38],
          [-56, 38],
        ],
        -12,
        12,
        WHITE
      ),
      ...sides(12, (a, b) => box(-46, 48, a, b, 30, 34, c))
    ),
    // Cockpit glass
    shape(
      [
        [44, 34],
        [66, 30],
        [54, 41],
        [40, 41],
      ],
      -9,
      9,
      GLASS
    ),
    // Main swept wings
    box(-14, 18, -76, 76, 26, 30, c),
    box(-18, -6, -72, -52, 24, 29, DARK),
    box(-18, -6, 52, 72, 24, 29, DARK),
    // Tail stabilizer & vertical fin
    box(-62, -44, -30, 30, 32, 35, c),
    shape(
      [
        [-64, 36],
        [-42, 36],
        [-54, 66],
        [-68, 66],
      ],
      -3,
      3,
      c
    ),
  ],
};

const AUTO: Record<string, keyof typeof MODELS> = {
  MOTORCYCLING: 'bike',
  CYCLING: 'bike',
  ON_BICYCLE: 'bike',
  WALKING: 'walk',
  RUNNING: 'walk',
  ON_FOOT: 'walk',
  IN_BUS: 'bus',
  IN_TRAIN: 'bus',
  IN_SUBWAY: 'bus',
  IN_TRAM: 'bus',
  IN_PASSENGER_VEHICLE: 'car',
  IN_VEHICLE: 'car',
  DRIVING: 'car',
  CAR: 'car',
  IN_FLIGHT: 'plane',
  FLYING: 'plane',
  IN_AIRPLANE: 'plane',
  TUK_TUK: 'tuk',
  AUTO_RICKSHAW: 'tuk',
};

const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${[16, 8, 0].map((b) => Math.min(255, Math.max(0, Math.round(((n >> b) & 255) * k)))).join(',')})`;
};

function drawModel(
  ctx: CanvasRenderingContext2D,
  parts: PartDef[],
  x: number,
  y: number,
  angle: number,
  scale: number
): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const world = (mx: number, my: number, mz: number): [number, number, number] => [
    mx * cos - my * sin,
    mx * sin + my * cos,
    mz,
  ];
  const depth = (v: [number, number, number]) => v[1] * 0.8 + v[2] * 0.6;
  const screen = (v: [number, number, number]): [number, number] => [
    x + v[0] * scale,
    y + (v[1] * 0.6 - v[2] * 0.8) * scale,
  ];
  const mean = (vs: Array<[number, number, number]>): [number, number, number] => [
    vs.reduce((a, v) => a + v[0], 0) / vs.length,
    vs.reduce((a, v) => a + v[1], 0) / vs.length,
    vs.reduce((a, v) => a + v[2], 0) / vs.length,
  ];

  interface RenderFace {
    pts: Array<[number, number]>;
    fill: string;
    stroke: string;
    zDepth: number;
  }

  const allFaces: RenderFace[] = [];

  const collect = (part: PartDef, depthBias = 0) => {
    const a = part.side.map(([px, pz]) => world(px, part.y0, pz));
    const b = part.side.map(([px, pz]) => world(px, part.y1, pz));
    const partMid = mean([...a, ...b]);
    const faces = [
      a,
      b,
      ...a.map((v, i) => {
        const j = (i + 1) % a.length;
        return [v, a[j], b[j], b[i]];
      }),
    ];

    const isGlass = part.color === GLASS;
    const isTire = part.color === '#141a29';

    for (const f of faces) {
      const u = [f[1][0] - f[0][0], f[1][1] - f[0][1], f[1][2] - f[0][2]];
      const w = [f[2][0] - f[0][0], f[2][1] - f[0][1], f[2][2] - f[0][2]];
      let n: [number, number, number] = [
        u[1] * w[2] - u[2] * w[1],
        u[2] * w[0] - u[0] * w[2],
        u[0] * w[1] - u[1] * w[0],
      ];
      const fMean = mean(f);
      const out = [fMean[0] - partMid[0], fMean[1] - partMid[1], fMean[2] - partMid[2]];
      if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = [-n[0], -n[1], -n[2]];
      const len = Math.hypot(...n) || 1;
      if (depth(n) / len <= 0.001) continue;

      // Two-light shading: warm key light + soft sky fill + specular shine
      const keyDot = Math.max(0, (-0.42 * n[0] + 0.32 * n[1] + 0.85 * n[2]) / len);
      const fillDot = Math.max(0, (0.35 * n[0] - 0.25 * n[1] + 0.5 * n[2]) / len);
      const spec = isGlass ? 0.45 * keyDot ** 6 : 0.22 * keyDot ** 8;
      const light = 0.48 + 0.52 * keyDot + 0.14 * fillDot + spec;

      const edgeFactor = isTire ? 0.85 : f.length > 4 ? 0.92 : 1.08;
      allFaces.push({
        pts: f.map(screen),
        fill: shade(part.color, light),
        stroke: shade(part.color, light * edgeFactor),
        zDepth: depth(fMean) + depthBias,
      });
    }

    for (const d of part.deco || []) {
      // Tiny bias keeps decals/rims/windows cleanly on top of their host surface without Z-fighting
      collect(d, depthBias + 0.35);
    }
  };

  for (const p of parts) collect(p, 0);
  allFaces.sort((m, n) => m.zDepth - n.zDepth);

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = 1;
  for (const face of allFaces) {
    ctx.fillStyle = face.fill;
    ctx.strokeStyle = face.stroke;
    ctx.beginPath();
    face.pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawVehicleAtPoint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  isFlight: boolean,
  color: string,
  flightProgress: number,
  seconds: number,
  choice: VehicleType,
  scale: number,
  tripType?: string
): void {
  if (choice === 'none') return;
  const modelKey = isFlight ? 'plane' : choice === 'auto' ? AUTO[tripType || ''] || 'car' : choice;
  const altitude = isFlight ? Math.sin(flightProgress * Math.PI) * 70 * scale : 0;

  if (isFlight && altitude > 2) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 34 * scale, 14 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (!isFlight) {
    ctx.save();
    ctx.translate(x, y + 4 * scale);
    ctx.scale(1, 0.6);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    const shadowLen = modelKey === 'bus' ? 76 : modelKey === 'walk' ? 18 : 58;
    const shadowWid = modelKey === 'bike' ? 18 : modelKey === 'walk' ? 16 : 32;
    ctx.ellipse(0, 0, shadowLen * scale, shadowWid * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const bounce = !isFlight ? Math.abs(Math.sin(seconds * 14)) * 2.5 : 0;
  ctx.save();
  ctx.lineJoin = 'round';
  drawModel(ctx, MODELS[modelKey](color), x, y - altitude - bounce, angle, scale);
  ctx.restore();
}

export function drawVehicle(
  ctx: CanvasRenderingContext2D,
  c: CameraStep,
  p: number,
  seconds: number,
  trips: PreparedTrip[],
  choice: VehicleType,
  scale: number,
  width = CANVAS_W,
  height = CANVAS_H
): void {
  if (choice === 'none' || !trips.length) return;
  const t = trips.find((q) => p <= q.to) || trips[trips.length - 1];
  const f = ease(Math.max(0, Math.min(1, (p - t.from) / Math.max(1e-6, t.to - t.from))));
  const s = 256 * 2 ** c.z;
  const focusY = height * 0.48;
  const at = (g: number) => {
    const pts = partial(t, g);
    const m = pts[pts.length - 1];
    return { x: (m.x - c.x) * s + width / 2, y: (m.y - c.y) * s + focusY };
  };
  const here = at(f);
  const a = at(Math.max(0, f - 0.03));
  const b = at(Math.min(1, f + 0.03));
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const isFlight = t.type === 'IN_FLIGHT';
  // Automatically use plane for cross-country flight segments even if a ground vehicle is selected
  const modelKey = isFlight ? 'plane' : choice === 'auto' ? AUTO[t.type || ''] || 'car' : choice;
  const altitude = isFlight ? Math.sin(f * Math.PI) * 75 * scale : 0;

  if (isFlight && altitude > 2) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(here.x, here.y + 12, 34 * scale, 14 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (!isFlight) {
    // Ground contact shadow for realistic grounding on the map
    ctx.save();
    ctx.translate(here.x, here.y + 4 * scale);
    ctx.scale(1, 0.6);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    const shadowLen = modelKey === 'bus' ? 76 : modelKey === 'walk' ? 18 : 58;
    const shadowWid = modelKey === 'bike' ? 18 : modelKey === 'walk' ? 16 : 32;
    ctx.ellipse(0, 0, shadowLen * scale, shadowWid * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(here.x, here.y - altitude);
  ctx.scale(1, 0.6);
  ctx.rotate(angle);
  ctx.globalCompositeOperation = 'lighter';
  if (!isFlight) {
    const beam = ctx.createLinearGradient(40 * scale, 0, 230 * scale, 0);
    beam.addColorStop(0, 'rgba(255,246,168,.45)');
    beam.addColorStop(1, 'rgba(255,246,168,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(40 * scale, 0);
    ctx.lineTo(230 * scale, -60 * scale);
    ctx.lineTo(230 * scale, 60 * scale);
    ctx.fill();
  }
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 95 * scale);
  glow.addColorStop(0, t.color + 'cc');
  glow.addColorStop(1, t.color + '00');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 95 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const bounce = !isFlight && f > 0 && f < 1 ? Math.abs(Math.sin(seconds * 14)) * 2.5 : 0;
  ctx.save();
  ctx.lineJoin = 'round';
  drawModel(ctx, MODELS[modelKey](t.color), here.x, here.y - altitude - bounce, angle, scale);
  ctx.restore();
}
