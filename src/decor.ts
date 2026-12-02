import { smooth, type P } from './draw';
import { rng } from './rng';
import type { Decor, DecorId } from './state';

export interface DecorType {
  id: DecorId;
  name: string;
  blurb: string;
  size: [number, number];
}

export const DECOR: readonly DecorType[] = [
  { id: 'seiryu', name: 'Seiryu stone', blurb: 'Blue-grey angular stone with white veins.', size: [170, 120] },
  { id: 'dragon', name: 'Dragon stone', blurb: 'Light clay-brown stone full of holes. Fish love to poke around it.', size: [170, 110] },
  { id: 'wood', name: 'Spider wood', blurb: 'Branching driftwood. Tie java fern or anubias to it.', size: [320, 260] },
];

export const decorType = (id: DecorId): DecorType => DECOR.find((d) => d.id === id)!;

interface Shape {
  outline: Path2D;
  facets: { path: Path2D; shade: number }[];
  veins: Path2D;
  holes: [number, number, number, number][];
  branches: { pts: P[]; w0: number; w1: number }[];
}

const cache = new Map<string, Shape>();

const build = (d: Decor): Shape => {
  const r = rng(d.seed);
  const { w, h } = d;
  const shape: Shape = { outline: new Path2D(), facets: [], veins: new Path2D(), holes: [], branches: [] };
  if (d.type === 'wood') {
    const grow = (x: number, y: number, a: number, len: number, wd: number, depth: number) => {
      const pts: P[] = [[x, y]];
      let ang = a;
      const steps = 6;
      for (let i = 0; i < steps; i++) {
        ang += (r() - 0.5) * 0.35;
        x += Math.sin(ang) * (len / steps);
        y -= Math.cos(ang) * (len / steps);
        pts.push([x, y]);
      }
      shape.branches.push({ pts, w0: wd, w1: wd * 0.6 });
      if (depth > 0) {
        const kids = 2 + (r() < 0.4 ? 1 : 0);
        for (let k = 0; k < kids; k++) {
          const at = pts[3 + Math.floor(r() * 3)]!;
          grow(at[0], at[1], ang + (r() - 0.5) * 1.6, len * (0.55 + r() * 0.2), wd * 0.6, depth - 1);
        }
      }
    };
    const lean = r() < 0.5 ? -1 : 1;
    grow(-w * 0.25 * lean, 4, lean * (0.35 + r() * 0.3), h * 0.55, 20, 3);
    grow(w * 0.1 * lean, 4, -lean * (0.5 + r() * 0.3), h * 0.4, 14, 2);
    shape.branches.push({ pts: [[-w * 0.45, 6], [-w * 0.1, 0], [w * 0.35, 4]], w0: 16, w1: 10 });
    return shape;
  }
  const n = d.type === 'seiryu' ? 7 + Math.floor(r() * 4) : 10 + Math.floor(r() * 4);
  const top: P[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const x = (u - 0.5) * w + (i > 0 && i < n ? (r() - 0.5) * (w / n) * 0.6 : 0);
    const peak = Math.pow(Math.sin(Math.PI * (0.06 + u * 0.88)), d.type === 'seiryu' ? 0.55 : 0.8);
    const y = -h * peak * (0.7 + 0.45 * r());
    top.push([x, i === 0 || i === n ? Math.min(0, y * 0.15) : y]);
  }
  const pts: P[] = [...top, [w * 0.48, 8], [-w * 0.48, 8]];
  if (d.type === 'seiryu') {
    const outline = new Path2D();
    pts.forEach(([x, y], i) => (i === 0 ? outline.moveTo(x, y) : outline.lineTo(x, y)));
    outline.closePath();
    shape.outline = outline;
    const base: P = [(r() - 0.5) * w * 0.3, -h * 0.15];
    for (let i = 0; i < top.length - 1; i++) {
      const a = top[i]!;
      const b = top[i + 1]!;
      const facet = new Path2D();
      facet.moveTo(a[0], a[1]);
      facet.lineTo(b[0], b[1]);
      facet.lineTo(base[0], base[1]);
      facet.closePath();
      const slope = (b[1] - a[1]) / Math.max(1, b[0] - a[0]);
      shade(shape, facet, slope);
    }
    for (let k = 0; k < 3; k++) {
      let x = (r() - 0.5) * w * 0.7;
      let y = -h * (0.2 + r() * 0.5);
      shape.veins.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (r() - 0.3) * w * 0.15;
        y += (r() - 0.5) * h * 0.2;
        shape.veins.lineTo(x, y);
      }
    }
  } else {
    shape.outline = smooth(pts);
    for (let k = 0; k < 26; k++) {
      shape.holes.push([(r() - 0.5) * w * 0.8, -h * (0.1 + r() * 0.75), 3 + r() * 9, 2 + r() * 5]);
    }
  }
  return shape;
};

const shade = (shape: Shape, facet: Path2D, slope: number) => {
  shape.facets.push({ path: facet, shade: Math.max(-1, Math.min(1, slope * 1.5)) });
};

const shapeOf = (d: Decor): Shape => {
  const key = `${d.id}:${d.seed}:${d.w}:${d.h}`;
  let s = cache.get(key);
  if (!s) {
    s = build(d);
    cache.set(key, s);
  }
  return s;
};

export const drawDecor = (ctx: CanvasRenderingContext2D, d: Decor, algae: number): void => {
  const s = shapeOf(d);
  if (d.type === 'wood') {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const b of s.branches) {
      const n = b.pts.length;
      for (let i = 0; i < n - 1; i++) {
        const a = b.pts[i]!;
        const c = b.pts[i + 1]!;
        const w = b.w0 + (b.w1 - b.w0) * (i / (n - 1));
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(c[0], c[1]);
        ctx.strokeStyle = '#3b2617';
        ctx.lineWidth = w;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(140,100,65,0.55)';
        ctx.lineWidth = w * 0.35;
        ctx.beginPath();
        ctx.moveTo(a[0] - w * 0.15, a[1] - w * 0.1);
        ctx.lineTo(c[0] - w * 0.15, c[1] - w * 0.1);
        ctx.stroke();
      }
    }
    if (algae > 0.05) {
      ctx.globalAlpha = Math.min(0.6, algae);
      for (const b of s.branches) {
        ctx.beginPath();
        b.pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.strokeStyle = '#4f7a2a';
        ctx.lineWidth = b.w1 * 0.6;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    return;
  }
  const { w, h } = d;
  const grad = ctx.createLinearGradient(-w * 0.3, -h, w * 0.3, 0);
  if (d.type === 'seiryu') {
    grad.addColorStop(0, '#aab2b8');
    grad.addColorStop(0.5, '#7d858c');
    grad.addColorStop(1, '#474d54');
  } else {
    grad.addColorStop(0, '#b38f68');
    grad.addColorStop(0.5, '#8c6a48');
    grad.addColorStop(1, '#55402a');
  }
  ctx.fillStyle = grad;
  ctx.fill(s.outline);
  ctx.save();
  ctx.clip(s.outline);
  for (const f of s.facets) {
    ctx.fillStyle = f.shade < 0 ? `rgba(255,255,255,${-f.shade * 0.16})` : `rgba(0,0,0,${f.shade * 0.22})`;
    ctx.fill(f.path);
    ctx.strokeStyle = 'rgba(30,34,38,0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke(f.path);
  }
  ctx.strokeStyle = 'rgba(240,240,235,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke(s.veins);
  for (const [x, y, rx, ry] of s.holes) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(45,30,18,0.75)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x - 1, y + ry * 0.6, rx * 0.8, 1.4, 0, 0, Math.PI);
    ctx.strokeStyle = 'rgba(220,190,150,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  const sh = ctx.createLinearGradient(0, -h, 0, 8);
  sh.addColorStop(0, 'rgba(255,255,255,0.08)');
  sh.addColorStop(0.7, 'rgba(0,0,0,0)');
  sh.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = sh;
  ctx.fillRect(-w, -h * 1.5, w * 2, h * 1.6);
  if (algae > 0.05) {
    const ag = ctx.createLinearGradient(0, -h, 0, 0);
    ag.addColorStop(0, `rgba(80,130,40,${Math.min(0.6, algae * 0.8)})`);
    ag.addColorStop(1, 'rgba(80,130,40,0)');
    ctx.fillStyle = ag;
    ctx.fillRect(-w, -h * 1.5, w * 2, h * 1.6);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(20,22,25,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke(s.outline);
};

// Where fish must not swim: a rock is a squashed ellipsoid sitting on the floor.
export const obstacle = (d: Decor): { cx: number; cy: number; cz: number; rx: number; ry: number; rz: number } | null => {
  if (d.type === 'wood') return null;
  return { cx: d.x, cy: -d.h * 0.42, cz: d.z, rx: d.w * 0.5, ry: d.h * 0.55, rz: d.w * 0.32 };
};
