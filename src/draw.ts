// Drawing helpers for fish, in a unit space where the fish is 1 long and faces +x (nose at x = 0.5).
export type P = [number, number];

export interface Side {
  h: number; // greatest half-height
  m: number; // where along the body (0 nose, 1 peduncle) it is greatest
  n: number; // nose roundness: smaller is blunter
  k: number; // taper towards the tail
  p: number; // half-height at the peduncle
}

export interface Shape {
  nose: number;
  ped: number;
  top: Side;
  bot: Side;
  mid?: (t: number) => number;
}

export const sideY = (s: Side, t: number): number => {
  if (t < s.m) return s.h * Math.pow(Math.max(0, 1 - Math.pow(1 - t / s.m, 2)), s.n);
  const u = (t - s.m) / (1 - s.m);
  return s.p + (s.h - s.p) * Math.pow(Math.max(0, 1 - u * u), s.k);
};

const tAt = (sh: Shape, x: number): number => Math.min(1, Math.max(0, (sh.nose - x) / (sh.nose - sh.ped)));
export const topAt = (sh: Shape, x: number): number => {
  const t = tAt(sh, x);
  return (sh.mid?.(t) ?? 0) - sideY(sh.top, t);
};
export const botAt = (sh: Shape, x: number): number => {
  const t = tAt(sh, x);
  return (sh.mid?.(t) ?? 0) + sideY(sh.bot, t);
};

const bodyCache = new WeakMap<Shape, Path2D>();
export const bodyPath = (sh: Shape): Path2D => {
  const cached = bodyCache.get(sh);
  if (cached) return cached;
  const path = new Path2D();
  const steps = 32;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = sh.nose - t * (sh.nose - sh.ped);
    const y = (sh.mid?.(t) ?? 0) - sideY(sh.top, t);
    if (i === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const x = sh.nose - t * (sh.nose - sh.ped);
    path.lineTo(x, (sh.mid?.(t) ?? 0) + sideY(sh.bot, t));
  }
  path.closePath();
  bodyCache.set(sh, path);
  return path;
};

export const smooth = (pts: readonly P[]): Path2D => {
  const path = new Path2D();
  const n = pts.length;
  const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(pts[n - 1]!, pts[0]!);
  path.moveTo(start[0], start[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const m = mid(p, pts[(i + 1) % n]!);
    path.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  path.closePath();
  return path;
};

const finCache = new Map<string, Path2D>();
// Straight along the body from the last point back to the first, curved through the points in between.
const finPath = (pts: readonly P[]): Path2D => {
  const key = pts.map((p) => p.join(',')).join(';');
  let path = finCache.get(key);
  if (!path) {
    path = new Path2D();
    const first = pts[0]!;
    path.moveTo(first[0], first[1]);
    if (pts.length === 3) {
      path.quadraticCurveTo(pts[1]![0], pts[1]![1], pts[2]![0], pts[2]![1]);
    } else {
      const second = pts[1]!;
      path.lineTo((first[0] + second[0] * 3) / 4, (first[1] + second[1] * 3) / 4);
      for (let i = 1; i < pts.length - 2; i++) {
        const p = pts[i]!;
        const q = pts[i + 1]!;
        path.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      }
      const a = pts[pts.length - 2]!;
      const b = pts[pts.length - 1]!;
      path.quadraticCurveTo(a[0], a[1], b[0], b[1]);
    }
    path.closePath();
    finCache.set(key, path);
  }
  return path;
};

// A fin: a soft translucent membrane with rays fanning from its first point.
export const fin = (
  ctx: CanvasRenderingContext2D,
  pts: readonly P[],
  fill: string,
  opts: { rays?: number; ray?: string; edge?: string; edgeW?: number } = {},
): Path2D => {
  const path = finPath(pts);
  ctx.fillStyle = fill;
  ctx.fill(path);
  const rays = opts.rays ?? 5;
  if (rays > 0) {
    ctx.save();
    ctx.clip(path);
    ctx.strokeStyle = opts.ray ?? 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 0.004;
    const base = pts[0]!;
    const base2 = pts[pts.length - 1]!;
    ctx.beginPath();
    for (let i = 1; i <= rays; i++) {
      const f = i / (rays + 1);
      const target = along(pts, 0.15 + f * 0.7);
      const bx = base[0] + (base2[0] - base[0]) * f;
      const by = base[1] + (base2[1] - base[1]) * f;
      ctx.moveTo(bx, by);
      ctx.lineTo(target[0], target[1]);
    }
    ctx.stroke();
    ctx.restore();
  }
  if (opts.edge) {
    ctx.strokeStyle = opts.edge;
    ctx.lineWidth = opts.edgeW ?? 0.012;
    ctx.stroke(path);
  }
  return path;
};

const along = (pts: readonly P[], f: number): P => {
  let total = 0;
  const lens: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    lens.push(l);
    total += l;
  }
  let d = f * total;
  for (let i = 0; i < lens.length; i++) {
    const l = lens[i]!;
    if (d <= l) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      const u = l === 0 ? 0 : d / l;
      return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    }
    d -= l;
  }
  return pts[pts.length - 1]!;
};

export type TailType = 'fork' | 'round' | 'delta' | 'lyre' | 'trunc';
export interface Tail {
  type: TailType;
  len: number;
  spread: number;
  fork?: number;
}

export const tailPath = (t: Tail, p: number): Path2D => {
  const { len, spread } = t;
  const path = new Path2D();
  path.moveTo(0.015, -p);
  switch (t.type) {
    case 'fork': {
      const notch = -len * (1 - (t.fork ?? 0.5));
      path.quadraticCurveTo(-len * 0.45, -p * 1.2, -len, -spread);
      path.quadraticCurveTo(-len * 0.8, -spread * 0.35, notch, 0);
      path.quadraticCurveTo(-len * 0.8, spread * 0.35, -len, spread);
      path.quadraticCurveTo(-len * 0.45, p * 1.2, 0.015, p);
      break;
    }
    case 'lyre': {
      const notch = -len * 0.55;
      path.quadraticCurveTo(-len * 0.5, -spread * 0.9, -len * 1.55, -spread * 1.35);
      path.quadraticCurveTo(-len * 0.9, -spread * 0.75, notch, 0);
      path.quadraticCurveTo(-len * 0.9, spread * 0.75, -len * 1.55, spread * 1.35);
      path.quadraticCurveTo(-len * 0.5, spread * 0.9, 0.015, p);
      break;
    }
    case 'round':
      path.bezierCurveTo(-len * 0.45, -spread * 1.05, -len * 1.08, -spread * 0.8, -len, 0);
      path.bezierCurveTo(-len * 1.08, spread * 0.8, -len * 0.45, spread * 1.05, 0.015, p);
      break;
    case 'delta':
      path.quadraticCurveTo(-len * 0.45, -spread * 0.55, -len, -spread);
      path.quadraticCurveTo(-len * 1.14, 0, -len, spread);
      path.quadraticCurveTo(-len * 0.45, spread * 0.55, 0.015, p);
      break;
    case 'trunc':
      path.quadraticCurveTo(-len * 0.5, -spread * 0.95, -len * 0.92, -spread);
      path.quadraticCurveTo(-len * 1.02, 0, -len * 1.06, spread * 1.08);
      path.quadraticCurveTo(-len * 0.5, spread * 0.95, 0.015, p);
      break;
  }
  path.closePath();
  return path;
};

// Draws the tail at the peduncle, sweeping as it beats. `paint` adds markings inside the tail.
export const drawTail = (
  ctx: CanvasRenderingContext2D,
  x: number,
  p: number,
  t: Tail,
  phase: number,
  fill: string,
  paint?: (path: Path2D) => void,
  rays = 9,
): void => {
  ctx.save();
  ctx.translate(x, 0);
  ctx.scale(0.8 + 0.2 * Math.cos(phase * 2), 1);
  ctx.transform(1, Math.sin(phase) * 0.12, 0, 1, 0, 0);
  const path = tailPath(t, p);
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.save();
  ctx.clip(path);
  if (paint) paint(path);
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 0.004;
  ctx.beginPath();
  for (let i = 0; i < rays; i++) {
    const f = rays === 1 ? 0 : i / (rays - 1) - 0.5;
    ctx.moveTo(0, f * p * 1.6);
    ctx.lineTo(-t.len * 1.3, f * t.spread * 2.4);
  }
  ctx.stroke();
  ctx.restore();
  ctx.restore();
};

export const eye = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, iris: string): void => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = iris;
  ctx.fill();
  ctx.lineWidth = r * 0.18;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + r * 0.08, y, r * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = '#0a0b0d';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + r * 0.32, y - r * 0.3, r * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fill();
};

// Base colour of the body: darker back, lighter belly.
export const fillBody = (
  ctx: CanvasRenderingContext2D,
  path: Path2D,
  back: string,
  flank: string,
  belly: string,
  top: number,
  bot: number,
): void => {
  const g = ctx.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, back);
  g.addColorStop(0.5, flank);
  g.addColorStop(1, belly);
  ctx.fillStyle = g;
  ctx.fill(path);
};

// Roundness: shadow along the back and belly, a sheen on the upper flank, and a gill cover line. Call inside the body clip.
export const shadeBody = (
  ctx: CanvasRenderingContext2D,
  sh: Shape,
  gillX: number,
  pale: number,
): void => {
  const top = topAt(sh, sh.nose - (sh.nose - sh.ped) * sh.top.m);
  const bot = botAt(sh, sh.nose - (sh.nose - sh.ped) * sh.bot.m);
  const g = ctx.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, 'rgba(0,0,0,0.3)');
  g.addColorStop(0.28, 'rgba(0,0,0,0)');
  g.addColorStop(0.78, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = g;
  ctx.fillRect(sh.ped - 0.05, top - 0.05, sh.nose - sh.ped + 0.1, bot - top + 0.1);

  const cx = (sh.nose + sh.ped) / 2 + 0.05;
  const cy = top * 0.45;
  const r = ctx.createRadialGradient(cx, cy, 0, cx, cy, 0.3);
  r.addColorStop(0, 'rgba(255,255,255,0.22)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = r;
  ctx.fillRect(sh.ped, top, sh.nose - sh.ped, bot - top);

  const tail = ctx.createLinearGradient(sh.ped, 0, sh.ped + 0.15, 0);
  tail.addColorStop(0, 'rgba(0,0,0,0.12)');
  tail.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = tail;
  ctx.fillRect(sh.ped, top, 0.15, bot - top);

  const gt = topAt(sh, gillX);
  const gb = botAt(sh, gillX);
  ctx.beginPath();
  ctx.moveTo(gillX + 0.01, gt * 0.55);
  ctx.quadraticCurveTo(gillX - 0.035, (gt + gb) / 2, gillX + 0.01, gb * 0.7);
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = 0.006;
  ctx.stroke();

  if (pale > 0.01) {
    ctx.fillStyle = `rgba(214,218,212,${Math.min(0.75, pale * 0.7)})`;
    ctx.fillRect(sh.ped - 0.05, top - 0.05, sh.nose - sh.ped + 0.1, bot - top + 0.1);
  }
};

export const outlineBody = (ctx: CanvasRenderingContext2D, path: Path2D): void => {
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 0.006;
  ctx.stroke(path);
};

// A band that follows the body outline: `f` is where across the body (-1 back, 1 belly) its centre sits at each x.
export const bodyBand = (
  ctx: CanvasRenderingContext2D,
  sh: Shape,
  x0: number,
  x1: number,
  f: number,
  thick: number,
  fill: string | CanvasGradient,
): void => {
  const steps = 20;
  const up: P[] = [];
  const down: P[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps;
    const t = topAt(sh, x);
    const b = botAt(sh, x);
    const c = (t + b) / 2 + ((b - t) / 2) * f;
    const half = ((b - t) / 2) * thick;
    up.push([x, c - half]);
    down.push([x, c + half]);
  }
  ctx.beginPath();
  up.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  down.reverse().forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
};

// A vertical bar across the body, leaning `lean` towards the tail at the top.
export const bar = (
  ctx: CanvasRenderingContext2D,
  x: number,
  w: number,
  lean: number,
  fill: string | CanvasGradient,
  top = -1,
  bot = 1,
): void => {
  ctx.beginPath();
  ctx.moveTo(x - w / 2 - lean, top);
  ctx.lineTo(x + w / 2 - lean, top);
  ctx.lineTo(x + w / 2 + lean, bot);
  ctx.lineTo(x - w / 2 + lean, bot);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
};

export const dot = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
};

export const ellipse = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string | CanvasGradient,
  rot = 0,
): void => {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
};
