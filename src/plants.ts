import type { P } from './draw';
import { rng, type Rng } from './rng';
import type { Plant, PlantId } from './state';
import { SURF } from './world';

export interface PlantType {
  id: PlantId;
  name: string;
  latin: string;
  blurb: string;
  maxMass: number;
  start: number;
  rate: number;
  place: 'substrate' | 'epiphyte' | 'floating';
  draw: (ctx: CanvasRenderingContext2D, p: Plant, time: number, g: number, room: number) => void;
}

// A strip that follows a centre line, `width(u)` wide at each point along it.
const strip = (ctx: CanvasRenderingContext2D, pts: P[], width: (u: number) => number): void => {
  const left: P[] = [];
  const right: P[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(n - 1, i + 1)]!;
    let dx = b[0] - a[0];
    let dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const w = width(i / (n - 1)) / 2;
    const p = pts[i]!;
    left.push([p[0] - dy * w, p[1] + dx * w]);
    right.push([p[0] + dy * w, p[1] - dx * w]);
  }
  ctx.beginPath();
  left.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i]![0], right[i]![1]);
  ctx.closePath();
};

// A curving centre line starting at (x, y), heading `angle` from straight up and bending further by `bend` along it.
const curve = (x: number, y: number, angle: number, len: number, bend: number, steps = 10): P[] => {
  const pts: P[] = [[x, y]];
  let a = angle;
  const seg = len / steps;
  for (let i = 0; i < steps; i++) {
    a += bend / steps;
    x += Math.sin(a) * seg;
    y -= Math.cos(a) * seg;
    pts.push([x, y]);
  }
  return pts;
};

const leafWidth = (w: number, pointy = 0.7) => (u: number) => w * Math.pow(Math.sin(Math.PI * Math.min(1, u)), pointy);

const rib = (ctx: CanvasRenderingContext2D, pts: P[], color: string, w: number) => {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
};

const count = (r: Rng, base: number, extra: number, g: number) => Math.round(base + extra * g + r() * 2);

const vallis: PlantType = {
  id: 'vallis',
  name: 'Vallisneria',
  latin: 'Vallisneria spiralis',
  blurb: 'Tall ribbon leaves that reach the surface and trail along it. Fast growing, a strong nitrate sponge.',
  maxMass: 1.6,
  start: 0.6,
  rate: 0.03,
  place: 'substrate',
  draw: (ctx, p, time, g, room) => {
    const r = rng(p.seed);
    const n = count(r, 5, 9, g);
    for (let i = 0; i < n; i++) {
      const bx = (r() - 0.5) * 40;
      const len = room * (0.45 + 0.6 * r()) * (0.4 + 0.6 * g);
      const dir = r() < 0.5 ? -1 : 1;
      const top = room - 6;
      const pts: P[] = [];
      const N = 16;
      for (let j = 0; j <= N; j++) {
        const u = j / N;
        const along = u * len;
        const sway = Math.sin(time * 0.7 + p.seed + i * 0.9 - u * 2.2) * 16 * Math.pow(u, 1.4);
        if (along < top) pts.push([bx + sway + dir * along * 0.08, -along]);
        else pts.push([bx + sway + dir * (top * 0.08 + (along - top)), -top + Math.sin(along * 0.05 + time) * 2]);
      }
      strip(ctx, pts, (u) => 8 * (1 - 0.55 * u));
      const shade = 0.75 + r() * 0.25;
      const grad = ctx.createLinearGradient(0, 0, 0, -len);
      grad.addColorStop(0, `rgba(${70 * shade},${140 * shade},${48 * shade},0.95)`);
      grad.addColorStop(1, `rgba(${130 * shade},${200 * shade},${80 * shade},0.85)`);
      ctx.fillStyle = grad;
      ctx.fill();
    }
  },
};

const sword: PlantType = {
  id: 'sword',
  name: 'Amazon sword',
  latin: 'Echinodorus grisebachii',
  blurb: 'Big rosette of broad leaves for the middle of the tank. A heavy root feeder.',
  maxMass: 2.2,
  start: 0.8,
  rate: 0.02,
  place: 'substrate',
  draw: (ctx, p, time, g) => {
    const r = rng(p.seed);
    const n = count(r, 6, 10, g);
    const leaves = [];
    for (let i = 0; i < n; i++) leaves.push({ a: (r() - 0.5) * 1.9, k: r(), s: r() });
    leaves.sort((a, b) => Math.abs(b.a) - Math.abs(a.a));
    for (const l of leaves) {
      const sway = Math.sin(time * 0.6 + p.seed + l.k * 6) * 0.05;
      const stem = (50 + 70 * l.k) * (0.5 + 0.5 * g);
      const blade = (110 + 70 * l.s) * (0.5 + 0.5 * g);
      const a = l.a + sway;
      const pts = curve(0, 0, a, stem + blade, a * 0.6, 14);
      const split = Math.round((stem / (stem + blade)) * 14);
      const stemPts = pts.slice(0, split + 1);
      const bladePts = pts.slice(split);
      rib(ctx, stemPts, '#4c8a34', 3.5);
      strip(ctx, bladePts, leafWidth((26 + 12 * l.s) * (0.6 + 0.4 * g)));
      const shade = 0.8 + l.s * 0.3;
      ctx.fillStyle = `rgb(${60 * shade},${135 * shade},${45 * shade})`;
      ctx.fill();
      rib(ctx, bladePts, 'rgba(170,220,120,0.55)', 1.5);
    }
  },
};

const javafern: PlantType = {
  id: 'javafern',
  name: 'Java fern',
  latin: 'Microsorum pteropus',
  blurb: 'Tough, slow fern. Tie it to rock or wood: its rhizome rots if buried. Nothing eats it.',
  maxMass: 1.2,
  start: 0.5,
  rate: 0.008,
  place: 'epiphyte',
  draw: (ctx, p, time, g) => {
    const r = rng(p.seed);
    rib(ctx, [[-22, 2], [0, 0], [22, 3]], '#5a4630', 5);
    const n = count(r, 4, 7, g);
    for (let i = 0; i < n; i++) {
      const a = (r() - 0.5) * 2.2 + Math.sin(time * 0.5 + i + p.seed) * 0.04;
      const len = (80 + 80 * r()) * (0.55 + 0.45 * g);
      const pts = curve((r() - 0.5) * 36, 0, a, len, a * 0.8, 14);
      strip(ctx, pts, (u) => leafWidth(18 * (0.7 + 0.3 * g), 0.6)(u) * (1 + 0.14 * Math.sin(u * 30)));
      const d = 0.8 + r() * 0.3;
      ctx.fillStyle = `rgb(${45 * d},${102 * d},${40 * d})`;
      ctx.fill();
      rib(ctx, pts, 'rgba(20,50,20,0.6)', 1.4);
    }
  },
};

const anubias: PlantType = {
  id: 'anubias',
  name: 'Anubias nana',
  latin: 'Anubias barteri var. nana',
  blurb: 'Low, dark, glossy leaves. Grows very slowly and copes with almost anything.',
  maxMass: 0.8,
  start: 0.35,
  rate: 0.006,
  place: 'epiphyte',
  draw: (ctx, p, _time, g) => {
    const r = rng(p.seed);
    rib(ctx, [[-18, 2], [0, 0], [18, 2]], '#4a5a2a', 6);
    const n = count(r, 4, 8, g);
    for (let i = 0; i < n; i++) {
      const a = (r() - 0.5) * 2.4;
      const stem = 12 + 26 * r() * g;
      const len = (34 + 18 * r()) * (0.6 + 0.4 * g);
      const pts = curve((r() - 0.5) * 30, 0, a, stem + len, a * 0.3, 12);
      const split = Math.round((stem / (stem + len)) * 12);
      rib(ctx, pts.slice(0, split + 1), '#3a6a2a', 2.5);
      const blade = pts.slice(split);
      strip(ctx, blade, leafWidth(30 * (0.7 + 0.3 * g), 0.45));
      const grad = ctx.createLinearGradient(blade[0]![0], blade[0]![1], blade[blade.length - 1]![0], blade[blade.length - 1]![1]);
      grad.addColorStop(0, '#1b4f22');
      grad.addColorStop(0.6, '#2c7234');
      grad.addColorStop(1, '#1f5a26');
      ctx.fillStyle = grad;
      ctx.fill();
      rib(ctx, blade, 'rgba(160,210,140,0.35)', 1.2);
    }
  },
};

const crypt: PlantType = {
  id: 'crypt',
  name: 'Cryptocoryne wendtii',
  latin: 'Cryptocoryne wendtii',
  blurb: 'Low rosette of wavy bronze-green leaves for the foreground. Melts if moved, then bounces back.',
  maxMass: 1,
  start: 0.4,
  rate: 0.012,
  place: 'substrate',
  draw: (ctx, p, time, g) => {
    const r = rng(p.seed);
    const n = count(r, 6, 9, g);
    for (let i = 0; i < n; i++) {
      const a = (r() - 0.5) * 2.2 + Math.sin(time * 0.5 + i + p.seed) * 0.03;
      const len = (45 + 45 * r()) * (0.55 + 0.45 * g);
      const pts = curve((r() - 0.5) * 16, 0, a, len, a * 0.9, 12);
      strip(ctx, pts, (u) => leafWidth(17, 0.6)(u) * (1 + 0.18 * Math.sin(u * 26)));
      const bronze = r();
      ctx.fillStyle = `rgb(${80 + 50 * bronze},${100 - 10 * bronze},${40})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,60,50,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      rib(ctx, pts, 'rgba(40,40,20,0.4)', 1);
    }
  },
};

const rotala: PlantType = {
  id: 'rotala',
  name: 'Rotala',
  latin: 'Rotala rotundifolia',
  blurb: 'Bushy stem plant whose tips turn pink under strong light. Grows fast and drinks nitrate.',
  maxMass: 1.4,
  start: 0.5,
  rate: 0.032,
  place: 'substrate',
  draw: (ctx, p, time, g, room) => {
    const r = rng(p.seed);
    const n = count(r, 3, 7, g);
    for (let i = 0; i < n; i++) {
      const bx = (r() - 0.5) * 50;
      const h = Math.min(room - 20, room * (0.3 + 0.35 * r()) * (0.35 + 0.65 * g));
      const lean = (r() - 0.5) * 0.25;
      const pts: P[] = [];
      const N = Math.max(4, Math.round(h / 12));
      for (let j = 0; j <= N; j++) {
        const u = j / N;
        const sway = Math.sin(time * 0.6 + p.seed + i - u) * 8 * u * u;
        pts.push([bx + lean * u * h + sway, -u * h]);
      }
      rib(ctx, pts, '#5d8a3a', 1.8);
      const green = new Path2D();
      const pink = new Path2D();
      for (let j = 1; j <= N; j++) {
        const [x, y] = pts[j]!;
        const u = j / N;
        const target = u > 0.72 ? pink : green;
        const size = 7 * (1 - 0.35 * u);
        for (const side of [-1, 1]) {
          const ang = side * (0.9 - 0.3 * u) - Math.PI / 2;
          const cx = x + Math.cos(ang) * size;
          const cy = y + Math.sin(ang) * size * 0.6;
          target.moveTo(cx + size, cy);
          target.ellipse(cx, cy, size, size * 0.45, ang, 0, Math.PI * 2);
        }
      }
      ctx.fillStyle = '#6fae48';
      ctx.fill(green);
      ctx.fillStyle = '#e48a8c';
      ctx.fill(pink);
    }
  },
};

const hairgrass: PlantType = {
  id: 'hairgrass',
  name: 'Dwarf hairgrass',
  latin: 'Eleocharis acicularis',
  blurb: 'Fine grass that spreads into a lawn across the front. Debris gets trapped in it.',
  maxMass: 0.9,
  start: 0.3,
  rate: 0.022,
  place: 'substrate',
  draw: (ctx, p, time, g) => {
    const r = rng(p.seed);
    const width = 30 + 90 * g;
    const n = Math.round(18 + 50 * g);
    const a = new Path2D();
    const b = new Path2D();
    for (let i = 0; i < n; i++) {
      const bx = (r() - 0.5) * width;
      const h = (30 + 40 * r()) * (0.6 + 0.4 * g);
      const sway = Math.sin(time * 0.9 + bx * 0.05 + p.seed) * 5;
      const target = r() < 0.5 ? a : b;
      target.moveTo(bx, 0);
      target.quadraticCurveTo(bx + (r() - 0.5) * 10, -h * 0.5, bx + sway + (r() - 0.5) * 12, -h);
    }
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#5aa83c';
    ctx.stroke(a);
    ctx.strokeStyle = '#86cc5a';
    ctx.stroke(b);
  },
};

const frogbit: PlantType = {
  id: 'frogbit',
  name: 'Amazon frogbit',
  latin: 'Limnobium laevigatum',
  blurb: 'Floating rosettes that shade the tank and soak up nutrients, starving algae. Roots dangle below.',
  maxMass: 1.5,
  start: 0.3,
  rate: 0.03,
  place: 'floating',
  draw: (ctx, p, time, g) => {
    const r = rng(p.seed);
    const n = count(r, 2, 6, g);
    const drift = Math.sin(time * 0.05 + p.seed) * 30;
    ctx.strokeStyle = 'rgba(225,225,205,0.45)';
    ctx.lineWidth = 1;
    const spots: P[] = [];
    for (let i = 0; i < n; i++) spots.push([drift + (r() - 0.5) * (40 + 140 * g), r() * 3]);
    for (const [x, y] of spots) {
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const rx = x + (r() - 0.5) * 12;
        ctx.moveTo(rx, y + 3);
        ctx.quadraticCurveTo(rx + Math.sin(time + k) * 4, y + 30, rx + (r() - 0.5) * 10, y + 30 + 60 * r() * g);
      }
      ctx.stroke();
    }
    for (const [x, y] of spots) {
      for (let k = 0; k < 4; k++) {
        const lx = x + (k - 1.5) * 9 + (r() - 0.5) * 4;
        ctx.beginPath();
        ctx.ellipse(lx, y, 11, 3.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = k % 2 ? '#5aa83a' : '#4c9532';
        ctx.fill();
      }
    }
  },
};

export const PLANTS: readonly PlantType[] = [vallis, sword, rotala, crypt, hairgrass, javafern, anubias, frogbit];
export const plantType = (id: PlantId): PlantType => PLANTS.find((p) => p.id === id)!;

export const plantGrowth = (p: Plant): number => {
  const t = plantType(p.type);
  return Math.min(1, p.mass / t.maxMass);
};

export const drawPlant = (ctx: CanvasRenderingContext2D, p: Plant, time: number): void => {
  const t = plantType(p.type);
  t.draw(ctx, p, time, plantGrowth(p), p.y - SURF);
};
