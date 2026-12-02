import {
  bar,
  bodyBand,
  bodyPath,
  botAt,
  dot,
  drawTail,
  ellipse,
  eye,
  fillBody,
  fin,
  outlineBody,
  shadeBody,
  topAt,
  type P,
  type Shape,
  type Tail,
} from './draw';
import { rng } from './rng';

export type SpeciesId =
  | 'neon'
  | 'rummy'
  | 'harlequin'
  | 'danio'
  | 'tigerbarb'
  | 'cherrybarb'
  | 'guppy'
  | 'platy'
  | 'molly'
  | 'swordtail'
  | 'gourami'
  | 'angelfish'
  | 'cory'
  | 'pleco'
  | 'kuhli';

export type Sex = 'm' | 'f';

export interface DrawState {
  variant: number;
  sex: Sex;
  phase: number;
  hp: number;
  pale: number;
  t: number;
  seed: number;
}

export interface Species {
  id: SpeciesId;
  name: string;
  latin: string;
  blurb: string;
  lengthCm: number;
  lengthCmF?: number;
  aspect: number;
  level: 'Top' | 'Upper middle' | 'Middle' | 'Lower middle' | 'Bottom';
  band: [number, number];
  reach: [number, number];
  school: 'tight' | 'loose' | 'none';
  minGroup: number;
  cruise: number;
  bioload: number;
  sensitivity: number;
  appetite: number;
  ground?: boolean;
  laps?: boolean;
  dash?: number;
  nipper?: boolean;
  livebearer?: boolean;
  grazer?: boolean;
  sexed: boolean;
  variants: string[];
  draw: (ctx: CanvasRenderingContext2D, d: DrawState) => void;
}

interface Std {
  shape: Shape;
  tail: Tail;
  tailFill: string;
  tailPaint?: (path: Path2D) => void;
  colors: [string, string, string];
  back?: () => void;
  paint?: () => void;
  front?: () => void;
  eye: [number, number, number, string];
  gillX: number;
}

const std = (ctx: CanvasRenderingContext2D, d: DrawState, o: Std): void => {
  o.back?.();
  const p = (o.shape.top.p + o.shape.bot.p) / 2;
  ctx.save();
  ctx.translate(0, (o.shape.bot.p - o.shape.top.p) / 2);
  drawTail(ctx, o.shape.ped, p, o.tail, d.phase, o.tailFill, o.tailPaint);
  ctx.restore();
  const path = bodyPath(o.shape);
  const top = topAt(o.shape, o.shape.nose - (o.shape.nose - o.shape.ped) * o.shape.top.m);
  const bot = botAt(o.shape, o.shape.nose - (o.shape.nose - o.shape.ped) * o.shape.bot.m);
  fillBody(ctx, path, o.colors[0], o.colors[1], o.colors[2], top, bot);
  ctx.save();
  ctx.clip(path);
  o.paint?.();
  shadeBody(ctx, o.shape, o.gillX, d.pale);
  ctx.restore();
  outlineBody(ctx, path);
  o.front?.();
  eye(ctx, o.eye[0], o.eye[1], o.eye[2], o.eye[3]);
};

// Pectoral fins beat back and forth around their root.
const flutter = (ctx: CanvasRenderingContext2D, d: DrawState, base: P, pts: P[], fill: string, speed = 1.3): void => {
  ctx.save();
  ctx.translate(base[0], base[1]);
  ctx.rotate(Math.sin(d.t * 6 * speed + d.seed) * 0.35);
  ctx.translate(-base[0], -base[1]);
  fin(ctx, pts, fill, { rays: 3 });
  ctx.restore();
};

const lin = (ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) => {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
};

const rad = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, stops: [number, string][]) => {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
};

const CLEAR = 'rgba(225,230,225,0.32)';

const neonShape: Shape = {
  nose: 0.5,
  ped: -0.22,
  top: { h: 0.105, m: 0.42, n: 0.55, k: 1.15, p: 0.042 },
  bot: { h: 0.1, m: 0.48, n: 0.5, k: 1.05, p: 0.038 },
};
const rummyShape: Shape = {
  nose: 0.5,
  ped: -0.22,
  top: { h: 0.092, m: 0.42, n: 0.55, k: 1.1, p: 0.04 },
  bot: { h: 0.086, m: 0.48, n: 0.5, k: 1.0, p: 0.036 },
};
const harleShape: Shape = {
  nose: 0.5,
  ped: -0.22,
  top: { h: 0.15, m: 0.45, n: 0.6, k: 1.15, p: 0.055 },
  bot: { h: 0.13, m: 0.5, n: 0.55, k: 1.0, p: 0.05 },
};
const danioShape: Shape = {
  nose: 0.5,
  ped: -0.22,
  top: { h: 0.095, m: 0.45, n: 0.5, k: 1.0, p: 0.045 },
  bot: { h: 0.1, m: 0.5, n: 0.5, k: 1.0, p: 0.042 },
};
const tigerShape: Shape = {
  nose: 0.5,
  ped: -0.22,
  top: { h: 0.2, m: 0.4, n: 0.55, k: 1.35, p: 0.06 },
  bot: { h: 0.15, m: 0.5, n: 0.6, k: 1.15, p: 0.055 },
};
const cherryShape: Shape = {
  nose: 0.5,
  ped: -0.22,
  top: { h: 0.14, m: 0.42, n: 0.55, k: 1.15, p: 0.055 },
  bot: { h: 0.12, m: 0.5, n: 0.55, k: 1.05, p: 0.05 },
};
const guppyM: Shape = {
  nose: 0.5,
  ped: -0.02,
  top: { h: 0.085, m: 0.33, n: 0.55, k: 1.0, p: 0.05 },
  bot: { h: 0.095, m: 0.42, n: 0.55, k: 1.0, p: 0.045 },
};
const guppyF: Shape = {
  nose: 0.5,
  ped: -0.2,
  top: { h: 0.12, m: 0.42, n: 0.55, k: 1.15, p: 0.05 },
  bot: { h: 0.155, m: 0.52, n: 0.55, k: 1.2, p: 0.045 },
};
const platyShape: Shape = {
  nose: 0.5,
  ped: -0.2,
  top: { h: 0.16, m: 0.4, n: 0.6, k: 1.05, p: 0.085 },
  bot: { h: 0.155, m: 0.48, n: 0.6, k: 1.05, p: 0.08 },
};
const mollyShape: Shape = {
  nose: 0.5,
  ped: -0.2,
  top: { h: 0.17, m: 0.42, n: 0.6, k: 1.1, p: 0.09 },
  bot: { h: 0.17, m: 0.55, n: 0.6, k: 1.1, p: 0.085 },
};
const swordShape: Shape = {
  nose: 0.5,
  ped: -0.18,
  top: { h: 0.13, m: 0.4, n: 0.6, k: 1.1, p: 0.07 },
  bot: { h: 0.13, m: 0.5, n: 0.6, k: 1.1, p: 0.065 },
};
const gouramiShape: Shape = {
  nose: 0.5,
  ped: -0.22,
  top: { h: 0.21, m: 0.45, n: 0.62, k: 1.1, p: 0.09 },
  bot: { h: 0.2, m: 0.5, n: 0.62, k: 1.1, p: 0.085 },
};
const angelShape: Shape = {
  nose: 0.5,
  ped: -0.15,
  top: { h: 0.33, m: 0.5, n: 0.95, k: 1.3, p: 0.05 },
  bot: { h: 0.31, m: 0.5, n: 0.9, k: 1.3, p: 0.05 },
};
const coryShape: Shape = {
  nose: 0.5,
  ped: -0.2,
  top: { h: 0.24, m: 0.3, n: 0.55, k: 1.1, p: 0.07 },
  bot: { h: 0.085, m: 0.35, n: 0.3, k: 0.45, p: 0.05 },
  mid: (t) => 0.04 * (1 - t) * (1 - t),
};
const plecoShape: Shape = {
  nose: 0.5,
  ped: -0.22,
  top: { h: 0.15, m: 0.3, n: 0.75, k: 0.9, p: 0.05 },
  bot: { h: 0.045, m: 0.22, n: 0.3, k: 0.4, p: 0.035 },
  mid: (t) => 0.07 * Math.pow(1 - t, 1.6),
};

const neon: Species = {
  id: 'neon',
  name: 'Neon tetra',
  latin: 'Paracheirodon innesi',
  blurb: 'Shy schooling tetra from the Amazon. The blue stripe glows; colours dull at night or when stressed.',
  lengthCm: 3.5,
  aspect: 0.28,
  level: 'Middle',
  band: [0.3, 0.68],
  reach: [0, 0.85],
  school: 'tight',
  minGroup: 6,
  cruise: 50,
  dash: 0.02,
  bioload: 1,
  sensitivity: 1.3,
  appetite: 1,
  sexed: false,
  variants: ['Wild type'],
  draw: (ctx, d) =>
    std(ctx, d, {
      shape: neonShape,
      tail: { type: 'fork', len: 0.28, spread: 0.12, fork: 0.55 },
      tailFill: CLEAR,
      colors: ['#6e6a4a', '#a9aca0', '#e8ece6'],
      back: () => {
        fin(ctx, [[0.03, -0.09], [-0.01, -0.18], [-0.06, -0.17], [-0.08, -0.085]], CLEAR);
        fin(ctx, [[-0.15, -0.05], [-0.18, -0.085], [-0.2, -0.045]], CLEAR, { rays: 0 });
        fin(ctx, [[0.03, 0.085], [-0.03, 0.15], [-0.17, 0.1], [-0.17, 0.05]], CLEAR);
      },
      paint: () => {
        const glow = 1 - d.pale * 0.55;
        const s = Math.sin(d.t * 1.7 + d.seed) * 0.15;
        bodyBand(
          ctx,
          neonShape,
          0.37,
          -0.22,
          -0.18,
          0.34,
          lin(ctx, 0.37, 0, -0.22, 0, [
            [0, `rgba(80,235,255,${0.95 * glow})`],
            [0.45 + s, `rgba(120,250,255,${glow})`],
            [1, `rgba(30,100,240,${0.9 * glow})`],
          ]),
        );
        bodyBand(
          ctx,
          neonShape,
          0.1,
          -0.24,
          0.6,
          0.62,
          lin(ctx, 0.1, 0, -0.05, 0, [
            [0, 'rgba(225,30,45,0)'],
            [1, `rgba(225,30,45,${0.95 * glow})`],
          ]),
        );
      },
      front: () => {
        fin(ctx, [[0.13, 0.09], [0.06, 0.15], [0.04, 0.095]], CLEAR, { rays: 2 });
        flutter(ctx, d, [0.29, 0.03], [[0.29, 0.03], [0.2, 0.08], [0.19, 0.04]], CLEAR);
      },
      eye: [0.38, -0.015, 0.043, '#8fb7c9'],
      gillX: 0.33,
    }),
};

const rummy: Species = {
  id: 'rummy',
  name: 'Rummy-nose tetra',
  latin: 'Hemigrammus bleheri',
  blurb: 'The tightest schooler. Its red nose fades when the water goes off, so keepers use it as an early warning.',
  lengthCm: 4.5,
  aspect: 0.24,
  level: 'Middle',
  band: [0.3, 0.7],
  reach: [0, 0.85],
  school: 'tight',
  minGroup: 8,
  cruise: 82,
  laps: true,
  dash: 0.04,
  bioload: 1.2,
  sensitivity: 1.5,
  appetite: 1,
  sexed: false,
  variants: ['Wild type'],
  draw: (ctx, d) =>
    std(ctx, d, {
      shape: rummyShape,
      tail: { type: 'fork', len: 0.28, spread: 0.13, fork: 0.55 },
      tailFill: 'rgba(240,240,232,0.75)',
      tailPaint: () => {
        ctx.fillStyle = '#121212';
        ctx.beginPath();
        ctx.moveTo(-0.01, -0.012);
        ctx.lineTo(-0.2, -0.02);
        ctx.lineTo(-0.2, 0.02);
        ctx.lineTo(-0.01, 0.012);
        ctx.fill();
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(-0.05, s * 0.04);
          ctx.lineTo(-0.3, s * 0.12);
          ctx.lineTo(-0.3, s * 0.17);
          ctx.lineTo(-0.1, s * 0.11);
          ctx.closePath();
          ctx.fill();
        }
      },
      colors: ['#8c977f', '#c6cfc6', '#e7ebe6'],
      back: () => {
        fin(ctx, [[0.03, -0.085], [-0.01, -0.17], [-0.06, -0.16], [-0.08, -0.08]], CLEAR);
        fin(ctx, [[0.02, 0.08], [-0.03, 0.14], [-0.17, 0.09], [-0.17, 0.045]], CLEAR);
      },
      paint: () => {
        const red = Math.max(0, d.hp * 1.1 - 0.15) * (1 - d.pale * 0.5);
        ctx.fillStyle = rad(ctx, 0.47, -0.005, 0.17, [
          [0, `rgba(222,20,40,${red})`],
          [0.65, `rgba(222,20,40,${red * 0.85})`],
          [1, 'rgba(222,20,40,0)'],
        ]);
        ctx.fillRect(0.25, -0.12, 0.3, 0.24);
        ctx.fillStyle = 'rgba(20,20,20,0.5)';
        ctx.fillRect(-0.23, -0.008, 0.1, 0.016);
      },
      front: () => flutter(ctx, d, [0.3, 0.03], [[0.3, 0.03], [0.21, 0.075], [0.2, 0.035]], CLEAR),
      eye: [0.385, -0.01, 0.04, '#d6a59a'],
      gillX: 0.33,
    }),
};

const harlequin: Species = {
  id: 'harlequin',
  name: 'Harlequin rasbora',
  latin: 'Trigonostigma heteromorpha',
  blurb: 'Peaceful rasbora with a black "pork chop" wedge. Schools in the upper middle of the tank.',
  lengthCm: 4.5,
  aspect: 0.32,
  level: 'Upper middle',
  band: [0.15, 0.55],
  reach: [0, 0.8],
  school: 'tight',
  minGroup: 8,
  cruise: 58,
  dash: 0.03,
  bioload: 1.2,
  sensitivity: 1,
  appetite: 1,
  sexed: false,
  variants: ['Wild type'],
  draw: (ctx, d) => {
    const fins = 'rgba(232,112,72,0.55)';
    std(ctx, d, {
      shape: harleShape,
      tail: { type: 'fork', len: 0.28, spread: 0.14, fork: 0.55 },
      tailFill: 'rgba(236,128,86,0.5)',
      colors: ['#9c5940', '#e38a62', '#f3c9a8'],
      back: () => {
        fin(ctx, [[0.05, -0.14], [0, -0.25], [-0.07, -0.22], [-0.09, -0.125]], fins);
        fin(ctx, [[0.03, 0.12], [-0.03, 0.2], [-0.13, 0.15], [-0.15, 0.075]], fins);
      },
      paint: () => {
        ctx.fillStyle = rad(ctx, 0.25, -0.05, 0.25, [
          [0, 'rgba(200,110,190,0.28)'],
          [1, 'rgba(200,110,190,0)'],
        ]);
        ctx.fillRect(0, -0.2, 0.5, 0.4);
        ctx.beginPath();
        ctx.moveTo(0.1, -0.11);
        ctx.quadraticCurveTo(-0.05, -0.07, -0.2, -0.04);
        ctx.lineTo(-0.245, 0.0);
        ctx.quadraticCurveTo(-0.08, 0.05, 0.06, 0.13);
        ctx.closePath();
        ctx.fillStyle = lin(ctx, 0.1, 0, -0.2, 0, [
          [0, '#2a1a2c'],
          [0.15, '#151014'],
          [1, '#151014'],
        ]);
        ctx.fill();
      },
      front: () => {
        fin(ctx, [[0.14, 0.12], [0.08, 0.19], [0.06, 0.12]], fins, { rays: 2 });
        flutter(ctx, d, [0.3, 0.04], [[0.3, 0.04], [0.2, 0.09], [0.19, 0.05]], CLEAR);
      },
      eye: [0.37, -0.02, 0.045, '#d99a6a'],
      gillX: 0.32,
    });
  },
};

const danio: Species = {
  id: 'danio',
  name: 'Zebra danio',
  latin: 'Danio rerio',
  blurb: 'Fast, hardy and always on the move. Zips about just under the surface.',
  lengthCm: 5,
  aspect: 0.24,
  level: 'Top',
  band: [0.02, 0.3],
  reach: [0, 0.75],
  school: 'tight',
  minGroup: 6,
  cruise: 115,
  dash: 0.08,
  bioload: 1.3,
  sensitivity: 0.6,
  appetite: 1.2,
  sexed: false,
  variants: ['Wild type'],
  draw: (ctx, d) => {
    const blue = d.pale > 0.5 ? '#4b5a8a' : '#283b8e';
    std(ctx, d, {
      shape: danioShape,
      tail: { type: 'fork', len: 0.28, spread: 0.12, fork: 0.5 },
      tailFill: 'rgba(226,216,176,0.55)',
      tailPaint: () => {
        ctx.fillStyle = blue;
        for (const y of [-0.035, 0, 0.035]) {
          ctx.beginPath();
          ctx.moveTo(0, y * 0.6 - 0.007);
          ctx.lineTo(-0.3, y * 2.2 - 0.01);
          ctx.lineTo(-0.3, y * 2.2 + 0.01);
          ctx.lineTo(0, y * 0.6 + 0.007);
          ctx.fill();
        }
      },
      colors: ['#9f9a74', '#e3dcae', '#f2eedb'],
      back: () => {
        fin(ctx, [[0.03, -0.09], [-0.02, -0.16], [-0.08, -0.15], [-0.1, -0.08]], 'rgba(226,216,176,0.45)');
        const anal = fin(ctx, [[0.04, 0.09], [-0.03, 0.16], [-0.16, 0.11], [-0.17, 0.05]], 'rgba(226,216,176,0.5)', {
          rays: 0,
        });
        ctx.save();
        ctx.clip(anal);
        ctx.fillStyle = blue;
        ctx.fillRect(-0.2, 0.1, 0.25, 0.015);
        ctx.fillRect(-0.2, 0.13, 0.25, 0.012);
        ctx.restore();
      },
      paint: () => {
        for (const f of [-0.62, -0.2, 0.22, 0.62]) bodyBand(ctx, danioShape, 0.3, -0.23, f, 0.16, blue);
      },
      front: () => flutter(ctx, d, [0.3, 0.035], [[0.3, 0.035], [0.21, 0.08], [0.2, 0.04]], CLEAR),
      eye: [0.38, -0.015, 0.04, '#d8d0a0'],
      gillX: 0.33,
    });
  },
};

const tigerLooks = [
  { back: '#b5832e', flank: '#eab651', belly: '#f7e3ad', bar: '#141414' },
  { back: '#16301e', flank: '#2c5636', belly: '#9c9c62', bar: 'rgba(10,25,15,0.6)' },
];
const tigerbarb: Species = {
  id: 'tigerbarb',
  name: 'Tiger barb',
  latin: 'Puntigrus tetrazona',
  blurb: 'Boisterous barb with four black bars. Nips the fins of slow, long-finned fish, less so in a big group.',
  lengthCm: 6,
  aspect: 0.42,
  level: 'Middle',
  band: [0.25, 0.72],
  reach: [0, 0.9],
  school: 'tight',
  minGroup: 6,
  cruise: 92,
  dash: 0.12,
  bioload: 1.8,
  sensitivity: 0.8,
  appetite: 1.3,
  nipper: true,
  sexed: false,
  variants: ['Classic', 'Green'],
  draw: (ctx, d) => {
    const c = tigerLooks[d.variant] ?? tigerLooks[0]!;
    const red = '#d8402a';
    std(ctx, d, {
      shape: tigerShape,
      tail: { type: 'fork', len: 0.26, spread: 0.15, fork: 0.55 },
      tailFill: 'rgba(236,190,100,0.45)',
      tailPaint: (path) => {
        ctx.strokeStyle = red;
        ctx.lineWidth = 0.03;
        ctx.stroke(path);
      },
      colors: [c.back, c.flank, c.belly],
      back: () => {
        fin(ctx, [[0.1, -0.19], [0.03, -0.33], [-0.06, -0.31], [-0.1, -0.16]], '#151515', {
          edge: red,
          edgeW: 0.018,
          rays: 0,
        });
        fin(ctx, [[-0.02, 0.14], [-0.07, 0.22], [-0.15, 0.15], [-0.15, 0.085]], 'rgba(230,180,90,0.5)', {
          edge: 'rgba(216,64,42,0.7)',
        });
      },
      paint: () => {
        for (const [x, w] of [
          [0.39, 0.06],
          [0.19, 0.06],
          [-0.01, 0.06],
          [-0.19, 0.05],
        ] as const) {
          bar(ctx, x, w, 0.015, c.bar);
        }
        ctx.fillStyle = rad(ctx, 0.5, 0.01, 0.1, [
          [0, 'rgba(216,64,42,0.85)'],
          [1, 'rgba(216,64,42,0)'],
        ]);
        ctx.fillRect(0.38, -0.12, 0.15, 0.24);
      },
      front: () => {
        fin(ctx, [[0.1, 0.15], [0.03, 0.27], [0, 0.15]], red, { rays: 2 });
        flutter(ctx, d, [0.3, 0.05], [[0.3, 0.05], [0.2, 0.1], [0.19, 0.06]], 'rgba(236,190,110,0.4)');
      },
      eye: [0.385, -0.04, 0.045, '#e0743a'],
      gillX: 0.33,
    });
  },
};

const cherrybarb: Species = {
  id: 'cherrybarb',
  name: 'Cherry barb',
  latin: 'Puntius titteya',
  blurb: 'Calm little barb that stays low among the plants. Males are cherry red, females tan.',
  lengthCm: 5,
  aspect: 0.3,
  level: 'Lower middle',
  band: [0.45, 0.86],
  reach: [0.05, 0.97],
  school: 'loose',
  minGroup: 5,
  cruise: 52,
  dash: 0.04,
  bioload: 1.4,
  sensitivity: 0.8,
  appetite: 1,
  sexed: true,
  variants: ['Wild type'],
  draw: (ctx, d) => {
    const m = d.sex === 'm';
    const fins = m ? 'rgba(205,40,50,0.6)' : 'rgba(220,200,150,0.4)';
    std(ctx, d, {
      shape: cherryShape,
      tail: { type: 'fork', len: 0.26, spread: 0.13, fork: 0.5 },
      tailFill: fins,
      colors: m ? ['#6d1820', '#bf2733', '#da5b5e'] : ['#7d5c3c', '#c49a6c', '#e8d3b2'],
      back: () => {
        fin(ctx, [[0.06, -0.13], [0, -0.24], [-0.06, -0.22], [-0.08, -0.115]], fins, {
          edge: 'rgba(40,10,10,0.35)',
          edgeW: 0.01,
        });
        fin(ctx, [[-0.01, 0.11], [-0.05, 0.18], [-0.13, 0.13], [-0.14, 0.075]], fins);
      },
      paint: () => {
        bodyBand(ctx, cherryShape, 0.33, -0.23, -0.05, 0.2, m ? 'rgba(60,16,21,0.45)' : 'rgba(58,42,28,0.6)');
      },
      front: () => {
        fin(ctx, [[0.12, 0.11], [0.06, 0.18], [0.04, 0.11]], fins, { rays: 2 });
        flutter(ctx, d, [0.3, 0.04], [[0.3, 0.04], [0.2, 0.085], [0.19, 0.045]], fins);
      },
      eye: [0.38, -0.02, 0.043, '#c9a070'],
      gillX: 0.33,
    });
  },
};

const guppyLooks = [
  { name: 'Red delta', tail: '#d8262d', tail2: '#ff6a4a', body: '#a7a9a3', spot: '#e2552c' },
  { name: 'Blue grass', tail: '#2e6bd8', tail2: '#7fb4ff', body: '#8da0b8', spot: '#3b7be0' },
  { name: 'Cobra', tail: '#e8b33a', tail2: '#f6dc7a', body: '#a8b06a', spot: '#2a2a1a' },
  { name: 'Tuxedo', tail: '#e85a2a', tail2: '#ffb04a', body: '#b4b6ad', spot: '#141414' },
];
const guppy: Species = {
  id: 'guppy',
  name: 'Guppy',
  latin: 'Poecilia reticulata',
  blurb: 'Livebearer. Males flaunt huge colourful tails; females are bigger and plainer. They breed readily.',
  lengthCm: 3.6,
  lengthCmF: 5,
  aspect: 0.4,
  level: 'Top',
  band: [0.03, 0.4],
  reach: [0, 0.8],
  school: 'loose',
  minGroup: 3,
  cruise: 48,
  bioload: 1.2,
  sensitivity: 0.9,
  appetite: 1,
  livebearer: true,
  sexed: true,
  variants: guppyLooks.map((l) => l.name),
  draw: (ctx, d) => {
    const c = guppyLooks[d.variant] ?? guppyLooks[0]!;
    const r = rng(d.seed);
    if (d.sex === 'm') {
      std(ctx, d, {
        shape: guppyM,
        tail: { type: 'delta', len: 0.48, spread: 0.25 },
        tailFill: c.tail,
        tailPaint: () => {
          ctx.fillStyle = lin(ctx, 0, 0, -0.5, 0, [
            [0, 'rgba(0,0,0,0.25)'],
            [0.4, 'rgba(0,0,0,0)'],
            [1, `${c.tail2}`],
          ]);
          ctx.fillRect(-0.6, -0.3, 0.62, 0.6);
          if (c.name !== 'Red delta') {
            ctx.fillStyle = c.name === 'Blue grass' ? '#0e1a30' : '#2a1d0a';
            for (let i = 0; i < 40; i++) dot(ctx, -0.08 - r() * 0.38, (r() - 0.5) * 0.4, 0.008 + r() * 0.008, ctx.fillStyle);
          }
        },
        colors: ['#6f7266', c.body, '#dedfd6'],
        back: () => {
          fin(ctx, [[0.14, -0.075], [0.04, -0.15], [-0.2, -0.2], [-0.06, -0.06]], c.tail);
          fin(ctx, [[0.08, 0.09], [0.02, 0.15], [-0.01, 0.09]], 'rgba(220,220,210,0.4)', { rays: 0 });
        },
        paint: () => {
          if (c.name === 'Tuxedo') {
            ctx.fillStyle = lin(ctx, 0.2, 0, 0.05, 0, [
              [0, 'rgba(15,15,15,0)'],
              [1, 'rgba(15,15,15,0.95)'],
            ]);
            ctx.fillRect(-0.05, -0.2, 0.28, 0.4);
          } else if (c.name === 'Cobra') {
            ctx.strokeStyle = 'rgba(40,40,20,0.55)';
            ctx.lineWidth = 0.008;
            for (let i = 0; i < 10; i++) {
              ctx.beginPath();
              ctx.arc(0.05 + r() * 0.35, (r() - 0.5) * 0.15, 0.02 + r() * 0.015, 0, Math.PI * 2);
              ctx.stroke();
            }
          } else {
            for (let i = 0; i < 3; i++) dot(ctx, 0.02 + r() * 0.2, (r() - 0.4) * 0.1, 0.02 + r() * 0.015, c.spot);
          }
          ctx.fillStyle = 'rgba(140,220,230,0.18)';
          ctx.fillRect(0.0, -0.05, 0.35, 0.04);
        },
        front: () => flutter(ctx, d, [0.3, 0.03], [[0.3, 0.03], [0.22, 0.07], [0.21, 0.035]], CLEAR),
        eye: [0.39, -0.015, 0.048, '#b7b48a'],
        gillX: 0.33,
      });
    } else {
      std(ctx, d, {
        shape: guppyF,
        tail: { type: 'round', len: 0.3, spread: 0.14 },
        tailFill: `${c.tail}66`,
        colors: ['#7c7a64', '#a9a68f', '#e2dfcc'],
        back: () => {
          fin(ctx, [[0.05, -0.115], [0, -0.2], [-0.07, -0.18], [-0.09, -0.1]], 'rgba(200,200,180,0.4)');
          fin(ctx, [[0.0, 0.13], [-0.05, 0.2], [-0.12, 0.12]], 'rgba(200,200,180,0.4)');
        },
        paint: () => {
          ellipse(ctx, 0.02, 0.08, 0.04, 0.03, 'rgba(40,35,25,0.45)');
          ctx.strokeStyle = 'rgba(60,55,40,0.18)';
          ctx.lineWidth = 0.005;
          for (let x = 0.25; x > -0.2; x -= 0.035) {
            ctx.beginPath();
            ctx.arc(x, -0.02, 0.03, -1, 1);
            ctx.stroke();
          }
        },
        front: () => flutter(ctx, d, [0.29, 0.04], [[0.29, 0.04], [0.2, 0.09], [0.19, 0.045]], CLEAR),
        eye: [0.38, -0.02, 0.045, '#b7b48a'],
        gillX: 0.32,
      });
    }
  },
};

const platyLooks = [
  { name: 'Red', c: ['#a4141a', '#e02a26', '#f06a4a'], fin: 'rgba(220,40,35,0.8)' },
  { name: 'Sunset', c: ['#c56518', '#f39a2c', '#fbd36a'], fin: 'rgba(240,130,40,0.75)' },
  { name: 'Mickey mouse', c: ['#c09a2a', '#f0cf4a', '#faeaa0'], fin: 'rgba(240,220,120,0.6)' },
  { name: 'Blue wag', c: ['#3d5d82', '#8eb0cc', '#dbe6ec'], fin: 'rgba(20,20,24,0.85)' },
] as const;
const platy: Species = {
  id: 'platy',
  name: 'Platy',
  latin: 'Xiphophorus maculatus',
  blurb: 'Hardy, peaceful livebearer in bright colours. Left to it, platies will fill the tank with fry.',
  lengthCm: 5.5,
  aspect: 0.4,
  level: 'Middle',
  band: [0.15, 0.7],
  reach: [0, 0.95],
  school: 'loose',
  minGroup: 3,
  cruise: 40,
  bioload: 2,
  sensitivity: 0.7,
  appetite: 1.1,
  livebearer: true,
  grazer: true,
  sexed: true,
  variants: platyLooks.map((l) => l.name),
  draw: (ctx, d) => {
    const c = platyLooks[d.variant] ?? platyLooks[0]!;
    std(ctx, d, {
      shape: platyShape,
      tail: { type: 'round', len: 0.3, spread: 0.17 },
      tailFill: c.fin,
      colors: [c.c[0], c.c[1], c.c[2]],
      back: () => {
        fin(ctx, [[0.08, -0.15], [0.02, -0.27], [-0.08, -0.25], [-0.1, -0.135]], c.fin);
        if (d.sex === 'm') fin(ctx, [[0.02, 0.14], [-0.1, 0.22], [-0.04, 0.13]], c.fin, { rays: 1 });
        else fin(ctx, [[0.0, 0.145], [-0.04, 0.22], [-0.11, 0.14]], c.fin);
      },
      paint: () => {
        if (c.name === 'Mickey mouse') {
          dot(ctx, -0.17, 0, 0.055, '#151515');
          dot(ctx, -0.215, -0.065, 0.03, '#151515');
          dot(ctx, -0.215, 0.065, 0.03, '#151515');
        }
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        for (let x = 0.3; x > -0.15; x -= 0.04) {
          ctx.beginPath();
          ctx.arc(x, -0.01, 0.035, -1.2, 1.2);
          ctx.fill();
        }
      },
      front: () => flutter(ctx, d, [0.29, 0.05], [[0.29, 0.05], [0.19, 0.1], [0.18, 0.055]], c.fin),
      eye: [0.37, -0.025, 0.05, '#c8b080'],
      gillX: 0.31,
    });
  },
};

const mollyLooks = [
  { name: 'Black', c: ['#0e0e12', '#1d1d24', '#2c2c34'], fin: 'rgba(24,24,30,0.92)', iris: '#7a6a40' },
  { name: 'Dalmatian', c: ['#d4d4ca', '#f1f1ea', '#fafaf5'], fin: 'rgba(235,235,228,0.7)', iris: '#c8b070' },
  { name: 'Gold', c: ['#c7861c', '#f2b23a', '#fbe08a'], fin: 'rgba(240,170,60,0.75)', iris: '#c8b070' },
] as const;
const molly: Species = {
  id: 'molly',
  name: 'Molly',
  latin: 'Poecilia sphenops',
  blurb: 'A bigger livebearer that grazes algae. Produces a lot of waste for its size; males raise a sail fin.',
  lengthCm: 8,
  aspect: 0.48,
  level: 'Upper middle',
  band: [0.06, 0.55],
  reach: [0, 0.95],
  school: 'loose',
  minGroup: 3,
  cruise: 40,
  bioload: 3.5,
  sensitivity: 0.9,
  appetite: 1.5,
  livebearer: true,
  grazer: true,
  sexed: true,
  variants: mollyLooks.map((l) => l.name),
  draw: (ctx, d) => {
    const c = mollyLooks[d.variant] ?? mollyLooks[0]!;
    const r = rng(d.seed);
    const spots = (n: number, x0: number, x1: number, y0: number, y1: number) => {
      for (let i = 0; i < n; i++)
        dot(ctx, x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), 0.008 + r() * 0.02, 'rgba(15,15,15,0.9)');
    };
    std(ctx, d, {
      shape: mollyShape,
      tail: { type: 'trunc', len: 0.3, spread: 0.19 },
      tailFill: c.fin,
      tailPaint: () => {
        if (c.name === 'Dalmatian') spots(14, -0.3, 0, -0.18, 0.18);
      },
      colors: [c.c[0], c.c[1], c.c[2]],
      back: () => {
        const sail: P[] =
          d.sex === 'm'
            ? [[0.2, -0.165], [0.12, -0.38], [-0.15, -0.37], [-0.2, -0.13]]
            : [[0.06, -0.16], [0, -0.27], [-0.1, -0.25], [-0.12, -0.14]];
        const path = fin(ctx, sail, c.fin, { rays: d.sex === 'm' ? 9 : 4 });
        if (c.name === 'Dalmatian') {
          ctx.save();
          ctx.clip(path);
          spots(10, -0.18, 0.18, -0.38, -0.15);
          ctx.restore();
        }
        fin(ctx, [[0.02, 0.16], [-0.04, 0.24], [-0.12, 0.16]], c.fin);
      },
      paint: () => {
        if (c.name === 'Dalmatian') spots(36, -0.2, 0.45, -0.17, 0.17);
        if (c.name === 'Black') {
          ctx.fillStyle = 'rgba(120,140,160,0.12)';
          ctx.fillRect(-0.2, -0.06, 0.6, 0.05);
        }
      },
      front: () => flutter(ctx, d, [0.29, 0.06], [[0.29, 0.06], [0.18, 0.11], [0.17, 0.065]], c.fin),
      eye: [0.385, -0.035, 0.045, c.iris],
      gillX: 0.31,
    });
  },
};

const swordLooks = [
  { name: 'Red', c: ['#8c1414', '#d42a22', '#ee6a48'], fin: 'rgba(210,40,30,0.75)' },
  { name: 'Red wagtail', c: ['#8c1414', '#d42a22', '#ee6a48'], fin: 'rgba(18,18,20,0.88)' },
  { name: 'Green (wild)', c: ['#4e5a2e', '#9aa868', '#e0e2c0'], fin: 'rgba(200,200,150,0.45)' },
] as const;
const swordtail: Species = {
  id: 'swordtail',
  name: 'Swordtail',
  latin: 'Xiphophorus hellerii',
  blurb: 'Active livebearer. Males grow the long "sword" on the lower edge of the tail.',
  lengthCm: 8,
  aspect: 0.32,
  level: 'Upper middle',
  band: [0.1, 0.55],
  reach: [0, 0.9],
  school: 'loose',
  minGroup: 3,
  cruise: 68,
  dash: 0.03,
  bioload: 3,
  sensitivity: 0.8,
  appetite: 1.3,
  livebearer: true,
  sexed: true,
  variants: swordLooks.map((l) => l.name),
  draw: (ctx, d) => {
    const c = swordLooks[d.variant] ?? swordLooks[0]!;
    if (d.sex === 'm') {
      ctx.save();
      ctx.translate(-0.18, 0);
      ctx.transform(1, Math.sin(d.phase) * 0.12, 0, 1, 0, 0);
      ctx.beginPath();
      ctx.moveTo(-0.05, 0.03);
      ctx.quadraticCurveTo(-0.4, 0.09, -0.72, 0.11);
      ctx.lineTo(-0.7, 0.135);
      ctx.quadraticCurveTo(-0.4, 0.12, -0.05, 0.08);
      ctx.closePath();
      ctx.fillStyle = '#f0c23a';
      ctx.fill();
      ctx.strokeStyle = '#121212';
      ctx.lineWidth = 0.009;
      ctx.stroke();
      ctx.restore();
    }
    std(ctx, d, {
      shape: swordShape,
      tail: { type: 'trunc', len: 0.26, spread: 0.14 },
      tailFill: c.fin,
      colors: [c.c[0], c.c[1], c.c[2]],
      back: () => {
        fin(ctx, [[0.06, -0.12], [0, -0.23], [-0.08, -0.21], [-0.1, -0.105]], c.fin);
        fin(ctx, [[0.0, 0.12], [-0.05, 0.19], [-0.11, 0.11]], c.fin);
      },
      paint: () => {
        if (c.name === 'Green (wild)') {
          ctx.beginPath();
          ctx.moveTo(0.36, 0);
          for (let x = 0.36; x > -0.2; x -= 0.04) ctx.lineTo(x - 0.02, ((x * 100) | 0) % 2 === 0 ? -0.012 : 0.012);
          ctx.strokeStyle = '#d23a2a';
          ctx.lineWidth = 0.018;
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.09)';
        for (let x = 0.3; x > -0.15; x -= 0.04) {
          ctx.beginPath();
          ctx.arc(x, -0.01, 0.03, -1.2, 1.2);
          ctx.fill();
        }
      },
      front: () => flutter(ctx, d, [0.3, 0.04], [[0.3, 0.04], [0.2, 0.09], [0.19, 0.045]], c.fin),
      eye: [0.38, -0.02, 0.045, '#c79060'],
      gillX: 0.32,
    });
  },
};

const gouramiLooks = [
  { name: 'Classic', red: '#e0452b', blue: '#3aa7d8', ratio: 0.5 },
  { name: 'Flame', red: '#e83a22', blue: '#2f7fc0', ratio: 0.82 },
  { name: 'Powder blue', red: '#c94a3a', blue: '#4fb0e0', ratio: 0.18 },
] as const;
const gourami: Species = {
  id: 'gourami',
  name: 'Dwarf gourami',
  latin: 'Trichogaster lalius',
  blurb: 'Labyrinth fish that sips air at the surface and feels its way with long thread-like fins. Best kept alone.',
  lengthCm: 7,
  aspect: 0.5,
  level: 'Upper middle',
  band: [0.05, 0.42],
  reach: [0, 0.8],
  school: 'none',
  minGroup: 1,
  cruise: 28,
  bioload: 3,
  sensitivity: 1.1,
  appetite: 1.2,
  sexed: false,
  variants: gouramiLooks.map((l) => l.name),
  draw: (ctx, d) => {
    const c = gouramiLooks[d.variant] ?? gouramiLooks[0]!;
    std(ctx, d, {
      shape: gouramiShape,
      tail: { type: 'round', len: 0.3, spread: 0.2 },
      tailFill: c.ratio > 0.3 ? 'rgba(220,70,45,0.7)' : 'rgba(70,170,220,0.7)',
      tailPaint: () => {
        ctx.fillStyle = 'rgba(80,190,240,0.6)';
        for (let i = 0; i < 12; i++) dot(ctx, -0.05 - (i % 4) * 0.06, ((i / 4) | 0) * 0.08 - 0.08, 0.012, ctx.fillStyle);
      },
      colors: [c.ratio > 0.5 ? '#a8301c' : '#2f6f9a', c.ratio > 0.5 ? c.red : c.blue, '#f0b080'],
      back: () => {
        ctx.save();
        ctx.globalAlpha = 0.8;
        fin(ctx, [[0.12, -0.2], [0.02, -0.29], [-0.18, -0.26], [-0.27, -0.12], [-0.18, -0.1]], c.red, {
          edge: c.blue,
          edgeW: 0.014,
        });
        fin(ctx, [[0.2, 0.19], [0, 0.29], [-0.2, 0.26], [-0.27, 0.12], [-0.15, 0.1]], c.red, {
          edge: c.blue,
          edgeW: 0.014,
        });
        ctx.restore();
      },
      paint: () => {
        for (let i = 0; i < 11; i++) {
          const x = 0.36 - i * 0.055;
          bar(ctx, x, 0.03, 0.03, c.ratio > 0.6 ? 'rgba(80,180,230,0.35)' : c.blue);
          if (c.ratio <= 0.6) bar(ctx, x - 0.027, 0.026, 0.03, c.red);
        }
        ctx.fillStyle = rad(ctx, 0.42, 0.06, 0.16, [
          [0, c.ratio > 0.3 ? 'rgba(70,170,230,0.8)' : 'rgba(230,90,60,0.4)'],
          [1, 'rgba(70,170,230,0)'],
        ]);
        ctx.fillRect(0.25, -0.15, 0.3, 0.35);
      },
      front: () => {
        ctx.strokeStyle = '#f2a040';
        ctx.lineWidth = 0.009;
        for (const k of [0, 1]) {
          const sw = Math.sin(d.t * 1.3 + k * 1.7 + d.seed) * 0.08;
          ctx.beginPath();
          ctx.moveTo(0.26, 0.15);
          ctx.quadraticCurveTo(0.15 + sw, 0.38, -0.12 + sw * 1.5 - k * 0.05, 0.5 + k * 0.03);
          ctx.stroke();
        }
        flutter(ctx, d, [0.29, 0.05], [[0.29, 0.05], [0.18, 0.11], [0.17, 0.06]], CLEAR, 0.8);
      },
      eye: [0.385, -0.035, 0.045, '#d06030'],
      gillX: 0.31,
    });
  },
};

const angelLooks = [
  { name: 'Silver', c: ['#9fa5a2', '#dfe3e2', '#eef0ee'], bar: 'rgba(18,18,20,0.85)' },
  { name: 'Marble', c: ['#d8d8d2', '#eeeeea', '#f6f6f2'], bar: '' },
  { name: 'Gold', c: ['#cc9a3a', '#f0d27c', '#f7ecc8'], bar: '' },
  { name: 'Black', c: ['#101012', '#1c1c20', '#2a2a2e'], bar: '' },
] as const;
const angelfish: Species = {
  id: 'angelfish',
  name: 'Angelfish',
  latin: 'Pterophyllum scalare',
  blurb: 'Tall, graceful cichlid that glides slowly through the middle. Big bioload, and it eats any fry it finds.',
  lengthCm: 12,
  aspect: 1.5,
  level: 'Middle',
  band: [0.25, 0.62],
  reach: [0, 0.85],
  school: 'none',
  minGroup: 1,
  cruise: 26,
  bioload: 6,
  sensitivity: 1,
  appetite: 2.5,
  sexed: false,
  variants: angelLooks.map((l) => l.name),
  draw: (ctx, d) => {
    const c = angelLooks[d.variant] ?? angelLooks[0]!;
    const finFill = c.name === 'Black' ? 'rgba(24,24,28,0.88)' : 'rgba(228,232,232,0.72)';
    const r = rng(d.seed);
    const marble = () => {
      for (let i = 0; i < 18; i++) {
        ctx.beginPath();
        const x = -0.3 + r() * 0.8;
        const y = (r() - 0.5) * 1.6;
        ctx.ellipse(x, y, 0.03 + r() * 0.08, 0.02 + r() * 0.06, r() * 3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(20,20,22,0.85)';
        ctx.fill();
      }
    };
    const fins = (path: Path2D) => {
      ctx.save();
      ctx.clip(path);
      if (c.bar) {
        bar(ctx, 0.14, 0.07, 0.0, c.bar, -1, 1);
        bar(ctx, -0.1, 0.055, 0.0, c.bar, -1, 1);
      }
      if (c.name === 'Marble') marble();
      ctx.restore();
    };
    const sway = Math.sin(d.t * 0.9 + d.seed) * 0.03;
    std(ctx, d, {
      shape: angelShape,
      tail: { type: 'lyre', len: 0.25, spread: 0.18 },
      tailFill: finFill,
      tailPaint: () => {
        if (c.name === 'Marble') marble();
      },
      colors: [c.c[0], c.c[1], c.c[2]],
      back: () => {
        fins(fin(ctx, [[0.2, -0.27], [0.05, -0.55], [-0.14 + sway, -0.98], [-0.2, -0.7], [-0.15, -0.15]], finFill, { rays: 6 }));
        fins(fin(ctx, [[0.15, 0.25], [0.0, 0.55], [-0.12 - sway, 0.98], [-0.2, 0.7], [-0.15, 0.15]], finFill, { rays: 6 }));
      },
      paint: () => {
        if (c.bar) {
          bar(ctx, 0.39, 0.05, 0.02, c.bar);
          bar(ctx, 0.14, 0.07, 0.0, c.bar);
          bar(ctx, -0.1, 0.055, 0.0, c.bar);
        }
        if (c.name === 'Marble') marble();
        if (c.name === 'Silver' || c.name === 'Gold') {
          ctx.fillStyle = rad(ctx, 0.36, -0.2, 0.15, [
            [0, 'rgba(214,140,60,0.5)'],
            [1, 'rgba(214,140,60,0)'],
          ]);
          ctx.fillRect(0.2, -0.35, 0.3, 0.3);
        }
      },
      front: () => {
        ctx.strokeStyle = c.name === 'Black' ? '#2a2a2e' : 'rgba(235,235,230,0.85)';
        ctx.lineWidth = 0.008;
        for (const k of [0, 1]) {
          ctx.beginPath();
          ctx.moveTo(0.22, 0.24);
          ctx.quadraticCurveTo(0.16 - sway, 0.6, 0.06 - k * 0.04 + sway * 2, 1.0 - k * 0.05);
          ctx.stroke();
        }
        flutter(ctx, d, [0.27, 0.06], [[0.27, 0.06], [0.16, 0.12], [0.15, 0.07]], CLEAR, 0.7);
      },
      eye: [0.39, -0.06, 0.045, '#c0302a'],
      gillX: 0.3,
    });
  },
};

const cory: Species = {
  id: 'cory',
  name: 'Panda corydoras',
  latin: 'Corydoras panda',
  blurb: 'Armoured catfish that sifts the sand in little groups, now and then darting up for a gulp of air.',
  lengthCm: 5,
  aspect: 0.32,
  level: 'Bottom',
  band: [0.9, 1],
  reach: [0.85, 1],
  school: 'loose',
  minGroup: 6,
  cruise: 32,
  bioload: 1.5,
  sensitivity: 1.1,
  appetite: 1,
  ground: true,
  sexed: false,
  variants: ['Panda'],
  draw: (ctx, d) =>
    std(ctx, d, {
      shape: coryShape,
      tail: { type: 'fork', len: 0.26, spread: 0.15, fork: 0.45 },
      tailFill: 'rgba(235,230,225,0.55)',
      colors: ['#d8c7b5', '#efe3d4', '#f7f0e6'],
      back: () => {
        fin(ctx, [[0.17, -0.18], [0.13, -0.38], [0.03, -0.32], [0.0, -0.165]], '#161616', { rays: 3 });
        fin(ctx, [[-0.1, -0.11], [-0.14, -0.16], [-0.17, -0.08]], 'rgba(220,210,200,0.6)', { rays: 0 });
        fin(ctx, [[-0.04, 0.075], [-0.1, 0.15], [-0.14, 0.075]], 'rgba(235,230,225,0.5)');
      },
      paint: () => {
        ctx.strokeStyle = 'rgba(120,100,80,0.22)';
        ctx.lineWidth = 0.006;
        for (let x = 0.24; x > -0.2; x -= 0.042) {
          ctx.beginPath();
          ctx.moveTo(x + 0.01, -0.3);
          ctx.quadraticCurveTo(x - 0.02, 0, x + 0.01, 0.3);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(0.3, 0.005);
        ctx.lineTo(-0.22, 0.0);
        ctx.stroke();
        ellipse(ctx, 0.37, -0.02, 0.065, 0.09, '#141414', 0.2);
        ellipse(ctx, -0.18, 0.0, 0.055, 0.07, '#141414');
      },
      front: () => {
        ctx.strokeStyle = 'rgba(200,180,160,0.9)';
        ctx.lineWidth = 0.006;
        ctx.beginPath();
        ctx.moveTo(0.48, 0.07);
        ctx.lineTo(0.52, 0.12);
        ctx.moveTo(0.46, 0.075);
        ctx.lineTo(0.47, 0.13);
        ctx.stroke();
        fin(ctx, [[0.1, 0.08], [0.02, 0.15], [-0.01, 0.08]], 'rgba(235,230,225,0.6)', { rays: 2 });
        flutter(ctx, d, [0.3, 0.08], [[0.3, 0.08], [0.17, 0.15], [0.15, 0.09]], 'rgba(240,232,220,0.7)', 0.6);
      },
      eye: [0.375, -0.035, 0.035, '#3a3a3a'],
      gillX: 0.3,
    }),
};

const pleco: Species = {
  id: 'pleco',
  name: 'Bristlenose pleco',
  latin: 'Ancistrus sp.',
  blurb: 'Armoured catfish that rasps algae off the glass, rocks and wood. Most active once the lights go out.',
  lengthCm: 11,
  aspect: 0.26,
  level: 'Bottom',
  band: [0.92, 1],
  reach: [0.85, 1],
  school: 'none',
  minGroup: 1,
  cruise: 16,
  bioload: 5,
  sensitivity: 0.8,
  appetite: 1.5,
  ground: true,
  grazer: true,
  sexed: true,
  variants: ['Wild type'],
  draw: (ctx, d) => {
    const r = rng(d.seed);
    const spots = (n: number, x0: number, x1: number, y0: number, y1: number) => {
      for (let i = 0; i < n; i++)
        dot(ctx, x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), 0.006 + r() * 0.006, 'rgba(205,196,160,0.7)');
    };
    std(ctx, d, {
      shape: plecoShape,
      tail: { type: 'trunc', len: 0.24, spread: 0.12 },
      tailFill: 'rgba(52,48,38,0.9)',
      tailPaint: () => spots(14, -0.26, 0, -0.12, 0.12),
      colors: ['#34312a', '#4a4638', '#6b6550'],
      back: () => {
        const sail = fin(ctx, [[0.12, -0.12], [0.08, -0.26], [-0.08, -0.24], [-0.14, -0.08]], 'rgba(56,52,40,0.9)', {
          rays: 6,
          ray: 'rgba(0,0,0,0.3)',
        });
        ctx.save();
        ctx.clip(sail);
        spots(12, -0.14, 0.12, -0.26, -0.08);
        ctx.restore();
        fin(ctx, [[-0.15, -0.06], [-0.18, -0.1], [-0.2, -0.05]], 'rgba(56,52,40,0.9)', { rays: 0 });
      },
      paint: () => {
        spots(70, -0.25, 0.48, -0.16, 0.06);
        ctx.strokeStyle = 'rgba(0,0,0,0.2)';
        ctx.lineWidth = 0.005;
        for (let x = 0.15; x > -0.2; x -= 0.045) {
          ctx.beginPath();
          ctx.moveTo(x, -0.2);
          ctx.lineTo(x - 0.02, 0.1);
          ctx.stroke();
        }
      },
      front: () => {
        ellipse(ctx, 0.43, 0.08, 0.05, 0.018, '#5b5442');
        ctx.strokeStyle = '#6a6250';
        ctx.lineWidth = 0.01;
        const n = d.sex === 'm' ? 7 : 3;
        for (let i = 0; i < n; i++) {
          const x = 0.5 - i * 0.025;
          const y = topAt(plecoShape, x) + 0.005;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + 0.01, y - 0.03, x + 0.02 - i * 0.003, y - 0.045 + (i % 2) * 0.01);
          ctx.stroke();
        }
        fin(ctx, [[0.32, 0.07], [0.12, 0.13], [0.06, 0.075]], 'rgba(62,58,46,0.92)', { rays: 4, ray: 'rgba(0,0,0,0.3)' });
        fin(ctx, [[0.02, 0.06], [-0.07, 0.11], [-0.1, 0.05]], 'rgba(62,58,46,0.9)', { rays: 2 });
      },
      eye: [0.32, -0.085, 0.024, '#a89a6a'],
      gillX: 0.26,
    });
  },
};

const kuhli: Species = {
  id: 'kuhli',
  name: 'Kuhli loach',
  latin: 'Pangio kuhlii',
  blurb: 'Eel-like loach that slithers through the sand and hides by day. Happier in a group.',
  lengthCm: 9,
  aspect: 0.1,
  level: 'Bottom',
  band: [0.94, 1],
  reach: [0.85, 1],
  school: 'loose',
  minGroup: 5,
  cruise: 20,
  bioload: 1.3,
  sensitivity: 1.2,
  appetite: 0.8,
  ground: true,
  sexed: false,
  variants: ['Wild type'],
  draw: (ctx, d) => {
    const n = 40;
    const spine: P[] = [];
    const half: number[] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const x = 0.5 - u;
      const amp = 0.012 + 0.03 * u;
      spine.push([x, Math.sin(d.phase * 0.6 - u * 7) * amp]);
      const nose = Math.sqrt(Math.min(1, u / 0.06));
      half.push(0.056 * nose * (1 - 0.55 * Math.pow(u, 1.4)));
    }
    const up = spine.map(([x, y], i): P => [x, y - half[i]!]);
    const down = spine.map(([x, y], i): P => [x, y + half[i]!]);
    const path = new Path2D();
    up.forEach(([x, y], i) => (i === 0 ? path.moveTo(x, y) : path.lineTo(x, y)));
    const end = spine[n]!;
    path.quadraticCurveTo(end[0] - 0.06, end[1], down[n]![0], down[n]![1]);
    for (let i = n; i >= 0; i--) path.lineTo(down[i]![0], down[i]![1]);
    path.closePath();
    ctx.save();
    ctx.translate(end[0], end[1]);
    ctx.fillStyle = 'rgba(232,168,90,0.55)';
    ctx.beginPath();
    ctx.ellipse(-0.03, 0, 0.045, 0.03, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const g = ctx.createLinearGradient(0, -0.05, 0, 0.05);
    g.addColorStop(0, '#d48c3c');
    g.addColorStop(0.6, '#eaa955');
    g.addColorStop(1, '#f3d39a');
    ctx.fillStyle = g;
    ctx.fill(path);
    ctx.save();
    ctx.clip(path);
    const glow = 1 - d.pale * 0.4;
    for (let b = 0; b < 13; b++) {
      const c = 0.05 + b * 0.072;
      const w = b === 0 ? 0.03 : 0.022;
      const i0 = Math.max(0, Math.floor((c - w) * n));
      const i1 = Math.min(n, Math.ceil((c + w) * n));
      ctx.beginPath();
      for (let i = i0; i <= i1; i++) ctx.lineTo(spine[i]![0], spine[i]![1] - half[i]! * 1.2);
      for (let i = i1; i >= i0; i--) ctx.lineTo(spine[i]![0], spine[i]![1] + half[i]! * (b % 2 ? 0.45 : 0.25));
      ctx.closePath();
      ctx.fillStyle = `rgba(52,32,20,${0.92 * glow})`;
      ctx.fill();
    }
    const sh = ctx.createLinearGradient(0, -0.05, 0, 0.05);
    sh.addColorStop(0, 'rgba(0,0,0,0.25)');
    sh.addColorStop(0.4, 'rgba(255,255,255,0.08)');
    sh.addColorStop(1, 'rgba(0,0,0,0.15)');
    ctx.fillStyle = sh;
    ctx.fillRect(-0.6, -0.1, 1.2, 0.2);
    if (d.pale > 0.01) {
      ctx.fillStyle = `rgba(214,218,212,${Math.min(0.6, d.pale * 0.6)})`;
      ctx.fillRect(-0.6, -0.1, 1.2, 0.2);
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(232,180,120,0.9)';
    ctx.lineWidth = 0.005;
    ctx.beginPath();
    const head = spine[0]!;
    ctx.moveTo(head[0] - 0.01, head[1] + 0.02);
    ctx.lineTo(head[0] + 0.015, head[1] + 0.045);
    ctx.moveTo(head[0] - 0.02, head[1] + 0.025);
    ctx.lineTo(head[0] - 0.01, head[1] + 0.05);
    ctx.stroke();
    eye(ctx, 0.455, spine[2]![1] - 0.012, 0.011, '#c08040');
  },
};

export const SPECIES: readonly Species[] = [
  neon,
  rummy,
  harlequin,
  danio,
  tigerbarb,
  cherrybarb,
  guppy,
  platy,
  molly,
  swordtail,
  gourami,
  angelfish,
  cory,
  pleco,
  kuhli,
];

export const species = (id: SpeciesId): Species => SPECIES.find((s) => s.id === id)!;

export const UNITS_PER_CM = 24;
