import { drawDecor } from './decor';
import { plantType, drawPlant } from './plants';
import { rng } from './rng';
import { algaeCover } from './sim';
import { species } from './species';
import { ALGAE_COLS, ALGAE_ROWS, lengthOf, type Fish, type Tank } from './state';
import { DEPTH, H, SURF, VIEW, W, project, subY } from './world';

export interface View {
  scale: number;
  ox: number;
  oy: number;
  dpr: number;
  spare: number;
}

export interface Overlay {
  selected: Fish | null;
  ghost: ((ctx: CanvasRenderingContext2D) => void) | null;
}

// On a tall narrow screen the tank is shown larger than the screen is wide, and `pan` slides it sideways.
export const computeView = (cw: number, ch: number, top: number, bottom: number, pan = 0): View => {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const availH = Math.max(200, ch - top - bottom);
  const scale = Math.min(Math.max(cw / VIEW.w, Math.min(availH / VIEW.h, cw / (VIEW.w * 0.42))), availH / VIEW.h);
  const spare = Math.max(0, (VIEW.w * scale - cw) / 2);
  const ox = (cw - VIEW.w * scale) / 2 - VIEW.x * scale + Math.max(-spare, Math.min(spare, pan));
  const oy = top + (availH - VIEW.h * scale) / 2 - VIEW.y * scale;
  return { scale, ox, oy, dpr, spare };
};

export const toWorld = (v: View, px: number, py: number) => ({ x: (px - v.ox) / v.scale, y: (py - v.oy) / v.scale });

const texture = (size: number, paint: (ctx: CanvasRenderingContext2D, img?: ImageData) => void): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  paint(c.getContext('2d')!);
  return c;
};

const sand = texture(256, (ctx) => {
  const r = rng(11);
  const colors = ['#e2d3b0', '#c4ab7e', '#9c8460', '#efe6cf', '#7c6a50', '#b59b72'];
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = colors[Math.floor(r() * colors.length)]!;
    ctx.beginPath();
    ctx.arc(r() * 256, r() * 256, 0.6 + r() * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
});

const gravel = texture(256, (ctx) => {
  const r = rng(12);
  ctx.fillStyle = '#5e5040';
  ctx.fillRect(0, 0, 256, 256);
  const colors = ['#d8c8a4', '#b49a70', '#8c7452', '#e8dfca', '#6e5d45', '#a08a68', '#c9b896'];
  for (let i = 0; i < 2400; i++) {
    const x = r() * 256;
    const y = r() * 256;
    const rad = 1.4 + r() * 3.2;
    ctx.fillStyle = colors[Math.floor(r() * colors.length)]!;
    ctx.beginPath();
    ctx.ellipse(x, y, rad, rad * (0.6 + r() * 0.4), r() * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(x - rad * 0.3, y - rad * 0.3, rad * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
});

// Bright lines along the edges of Voronoi cells look a lot like the light patterns ripples throw on the floor.
const caustic = (() => {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const r = rng(5);
  const pts = Array.from({ length: 34 }, () => [r() * size, r() * size] as const);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let d1 = 1e9;
      let d2 = 1e9;
      for (const [px, py] of pts) {
        for (const ox of [-size, 0, size]) {
          for (const oy of [-size, 0, size]) {
            const d = Math.hypot(x - px - ox, y - py - oy);
            if (d < d1) {
              d2 = d1;
              d1 = d;
            } else if (d < d2) d2 = d;
          }
        }
      }
      const e = Math.max(0, 1 - (d2 - d1) / 7);
      const i = (y * size + x) * 4;
      img.data[i] = 255;
      img.data[i + 1] = 255;
      img.data[i + 2] = 230;
      img.data[i + 3] = Math.round(e * e * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
})();

const algaeCanvas = document.createElement('canvas');
algaeCanvas.width = ALGAE_COLS;
algaeCanvas.height = ALGAE_ROWS;
const algaeCtx = algaeCanvas.getContext('2d')!;
const algaeImg = algaeCtx.createImageData(ALGAE_COLS, ALGAE_ROWS);
const algaeTint = new Float32Array(ALGAE_COLS * ALGAE_ROWS).map(() => Math.random());
let algaeStamp = -1;
const algaeHi = document.createElement('canvas');
algaeHi.width = 640;
algaeHi.height = 300;
const hiCtx = algaeHi.getContext('2d')!;
// Algae grows as specks and threads rather than a smooth film.
const grain = (() => {
  const c = document.createElement('canvas');
  c.width = algaeHi.width;
  c.height = algaeHi.height;
  const g = c.getContext('2d')!;
  const img = g.createImageData(c.width, c.height);
  const r = rng(9);
  for (let i = 0; i < img.data.length; i += 4) img.data[i + 3] = 90 + r() * 165;
  g.putImageData(img, 0, 0);
  g.fillStyle = 'rgba(0,0,0,1)';
  for (let i = 0; i < 900; i++) {
    g.beginPath();
    g.arc(r() * c.width, r() * c.height, 0.6 + r() * 1.6, 0, Math.PI * 2);
    g.fill();
  }
  return c;
})();

const refreshAlgae = (t: Tank, time: number) => {
  if (time - algaeStamp < 0.25) return;
  algaeStamp = time;
  const d = algaeImg.data;
  for (let i = 0; i < t.algae.length; i++) {
    const v = t.algae[i]!;
    const k = algaeTint[i]!;
    d[i * 4] = 60 + 40 * k;
    d[i * 4 + 1] = 110 + 40 * k;
    d[i * 4 + 2] = 35 + 15 * k;
    d[i * 4 + 3] = Math.round(Math.min(0.88, v * 1.05) * 255);
  }
  algaeCtx.putImageData(algaeImg, 0, 0);
  hiCtx.globalCompositeOperation = 'copy';
  hiCtx.imageSmoothingEnabled = true;
  hiCtx.drawImage(algaeCanvas, 0, 0, algaeHi.width, algaeHi.height);
  hiCtx.globalCompositeOperation = 'destination-in';
  hiCtx.drawImage(grain, 0, 0);
  hiCtx.globalCompositeOperation = 'source-over';
};

let patterns: { sand: CanvasPattern; gravel: CanvasPattern; caustic: CanvasPattern } | null = null;

interface Item {
  z: number;
  draw: () => void;
}

export const render = (
  ctx: CanvasRenderingContext2D,
  cw: number,
  ch: number,
  t: Tank,
  v: View,
  time: number,
  light: number,
  overlay: Overlay,
): void => {
  patterns ??= {
    sand: ctx.createPattern(sand, 'repeat')!,
    gravel: ctx.createPattern(gravel, 'repeat')!,
    caustic: ctx.createPattern(caustic, 'repeat')!,
  };
  const pat = patterns;
  ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  const room = ctx.createLinearGradient(0, 0, 0, ch);
  room.addColorStop(0, '#11181c');
  room.addColorStop(1, '#07090b');
  ctx.fillStyle = room;
  ctx.fillRect(0, 0, cw, ch);
  ctx.setTransform(v.dpr * v.scale, 0, 0, v.dpr * v.scale, v.dpr * v.ox, v.dpr * v.oy);

  const glow = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, 1100);
  glow.addColorStop(0, `rgba(60,140,150,${0.18 * light + 0.04})`);
  glow.addColorStop(1, 'rgba(60,140,150,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-400, -300, W + 800, H + 600);

  drawStand(ctx);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();

  const L = 0.35 + 0.65 * light;
  const water = ctx.createLinearGradient(0, 0, 0, H);
  water.addColorStop(0, `rgb(${50 * L},${118 * L},${120 * L})`);
  water.addColorStop(1, `rgb(${18 * L},${58 * L},${64 * L})`);
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, W, H);

  const b0 = project(0, 0, DEPTH);
  const b1 = project(W, H, DEPTH);
  const back = ctx.createLinearGradient(0, b0.y, 0, b1.y);
  back.addColorStop(0, `rgb(${40 * L},${100 * L},${104 * L})`);
  back.addColorStop(1, `rgb(${14 * L},${44 * L},${50 * L})`);
  ctx.fillStyle = back;
  ctx.fillRect(b0.x, b0.y, b1.x - b0.x, b1.y - b0.y);
  const cover = algaeCover(t);
  if (cover > 0.02) {
    ctx.fillStyle = `rgba(70,120,40,${Math.min(0.5, cover * 0.8)})`;
    ctx.fillRect(b0.x, b0.y, b1.x - b0.x, b1.y - b0.y);
  }
  for (const side of [0, W]) {
    const a = project(side, 0, DEPTH);
    const b = project(side, H, DEPTH);
    ctx.beginPath();
    ctx.moveTo(side, 0);
    ctx.lineTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(side, H);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fill();
  }

  const air = ctx.createLinearGradient(0, 0, 0, SURF);
  air.addColorStop(0, `rgb(${20 + 60 * light},${26 + 60 * light},${28 + 55 * light})`);
  air.addColorStop(1, `rgb(${30 + 40 * light},${44 + 50 * light},${46 + 50 * light})`);
  ctx.fillStyle = air;
  ctx.fillRect(0, 0, W, SURF);

  const s0 = project(0, SURF, DEPTH);
  const s1 = project(W, SURF, DEPTH);
  ctx.beginPath();
  ctx.moveTo(0, SURF);
  ctx.lineTo(W, SURF);
  ctx.lineTo(s1.x, s1.y);
  ctx.lineTo(s0.x, s0.y);
  ctx.closePath();
  const sg = ctx.createLinearGradient(0, SURF, 0, s0.y);
  sg.addColorStop(0, `rgba(${150 * L},${210 * L},${205 * L},0.75)`);
  sg.addColorStop(1, `rgba(${90 * L},${160 * L},${160 * L},0.35)`);
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = `rgba(255,255,255,${0.12 + 0.18 * light})`;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 9; i++) {
    const y = SURF + ((s0.y - SURF) * (i + 0.5)) / 9;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 40) {
      const yy = y + Math.sin(x * 0.012 + time * 1.3 + i * 1.7) * 2.5;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  ctx.restore();

  if (light > 0.02) drawShafts(ctx, time, light);

  const items: Item[] = [];
  for (const p of t.plants) {
    const pp = project(p.x, p.y, p.z);
    items.push({
      z: p.z,
      draw: () => {
        ctx.save();
        ctx.translate(pp.x, pp.y);
        ctx.scale(pp.s, pp.s);
        drawPlant(ctx, p, time);
        ctx.restore();
      },
    });
  }
  for (const d of t.decor) {
    const pp = project(d.x, subY(d.z), d.z);
    items.push({
      z: d.z + d.w * 0.1,
      draw: () => {
        ctx.save();
        ctx.translate(pp.x, pp.y);
        ctx.scale(pp.s, pp.s);
        drawDecor(ctx, d, cover);
        ctx.restore();
      },
    });
  }
  for (const f of t.fish) items.push({ z: f.z, draw: () => drawFish(ctx, f, time, light, f === overlay.selected) });
  for (const food of t.food) {
    const pp = project(food.x, food.y, food.z);
    items.push({
      z: food.z,
      draw: () => {
        if (food.kind === 'pellet') {
          ctx.beginPath();
          ctx.arc(pp.x, pp.y, 3.6 * pp.s, 0, Math.PI * 2);
          ctx.fillStyle = '#7a4a22';
          ctx.fill();
        } else {
          const colors = ['#e2672a', '#c9302a', '#7aa63a', '#e8b23a'];
          ctx.fillStyle = colors[food.seed % colors.length]!;
          ctx.save();
          ctx.translate(pp.x, pp.y);
          ctx.rotate(food.seed + time * (food.rest < 0 && food.float <= 0 ? 1.5 : 0));
          ctx.fillRect(-3 * pp.s, -2 * pp.s, 6 * pp.s, 4 * pp.s);
          ctx.restore();
        }
      },
    });
  }
  items.push({ z: DEPTH * 0.88, draw: () => drawSponge(ctx, time) });
  items.push({ z: DEPTH * 0.9, draw: () => drawHeater(ctx) });
  items.sort((a, b) => b.z - a.z);

  drawFloor(ctx, t, DEPTH, 0, time, light, pat);
  const fb = project(0, subY(DEPTH), DEPTH);
  const fbr = project(W, subY(DEPTH), DEPTH);
  const fog = new Path2D();
  fog.rect(0, 0, W, H);
  fog.moveTo(fb.x, fb.y);
  fog.lineTo(0, subY(0));
  fog.lineTo(W, subY(0));
  fog.lineTo(fbr.x, fbr.y);
  fog.closePath();
  const bounds = [DEPTH, DEPTH * 0.72, DEPTH * 0.45, DEPTH * 0.2, 0];
  let k = 0;
  for (let band = 0; band < bounds.length - 1; band++) {
    const zNear = bounds[band + 1]!;
    while (k < items.length && items[k]!.z >= zNear) items[k++]!.draw();
    if (band < bounds.length - 2) {
      ctx.fillStyle = `rgba(${22 * L},${70 * L},${76 * L},0.13)`;
      ctx.fill(fog, 'evenodd');
    }
  }
  while (k < items.length) items[k++]!.draw();

  const front = subY(0);
  ctx.fillStyle = pat.gravel;
  ctx.fillRect(0, front, W, H - front);
  const fg = ctx.createLinearGradient(0, front, 0, H);
  fg.addColorStop(0, 'rgba(0,0,0,0.05)');
  fg.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = fg;
  ctx.fillRect(0, front, W, H - front);

  refreshAlgae(t, time);
  ctx.drawImage(algaeHi, 0, SURF - 10, W, front - SURF + 20);

  const dark = 1 - light;
  if (dark > 0.01) {
    ctx.globalCompositeOperation = 'multiply';
    const k2 = dark * 0.72;
    ctx.fillStyle = `rgb(${255 - k2 * 215},${255 - k2 * 205},${255 - k2 * 150})`;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }


  const glass = ctx.createLinearGradient(0, 0, W * 0.6, H);
  glass.addColorStop(0, 'rgba(255,255,255,0.07)');
  glass.addColorStop(0.35, 'rgba(255,255,255,0)');
  glass.addColorStop(0.62, 'rgba(255,255,255,0)');
  glass.addColorStop(0.7, 'rgba(255,255,255,0.04)');
  glass.addColorStop(0.78, 'rgba(255,255,255,0)');
  ctx.fillStyle = glass;
  ctx.fillRect(0, 0, W, H);

  overlay.ghost?.(ctx);
  ctx.restore();

  drawFrame(ctx, light);
};

const drawFloor = (
  ctx: CanvasRenderingContext2D,
  t: Tank,
  zFar: number,
  zNear: number,
  time: number,
  light: number,
  pat: { sand: CanvasPattern; caustic: CanvasPattern },
) => {
  const a = project(0, subY(zFar), zFar);
  const b = project(W, subY(zFar), zFar);
  const c = project(W, subY(zNear), zNear);
  const d = project(0, subY(zNear), zNear);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(a.x, a.y - 1);
  ctx.lineTo(b.x, b.y - 1);
  ctx.lineTo(c.x, c.y + 1);
  ctx.lineTo(d.x, d.y + 1);
  ctx.closePath();
  ctx.fillStyle = '#b39c74';
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = pat.sand;
  ctx.fillRect(0, a.y - 10, W, c.y - a.y + 20);
  const shade = ctx.createLinearGradient(0, project(0, subY(DEPTH), DEPTH).y, 0, subY(0));
  shade.addColorStop(0, 'rgba(14,50,56,0.62)');
  shade.addColorStop(1, 'rgba(10,40,45,0.05)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, a.y - 10, W, c.y - a.y + 20);
  if (light > 0.02) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.11 * light;
    for (const [sx, sy, sc] of [
      [18, 7, 2.2],
      [-11, 13, 3.1],
    ] as const) {
      ctx.save();
      ctx.translate((time * sx) % (256 * sc), (time * sy) % (256 * sc));
      ctx.scale(sc, sc * 0.45);
      ctx.fillStyle = pat.caustic;
      ctx.fillRect(-2000, -4000, 6000, 8000);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  for (const s of t.specks) {
    if (s.z > zFar || s.z <= zNear) continue;
    const p = project(s.x, subY(s.z) - 1, s.z);
    const r = Math.min(6, 1.5 + Math.sqrt(s.a) * 40) * p.s;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = s.seed % 3 === 0 ? 'rgba(70,50,25,0.85)' : 'rgba(95,72,40,0.8)';
    ctx.fill();
  }
  ctx.restore();
};

const drawShafts = (ctx: CanvasRenderingContext2D, time: number, light: number) => {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const x = 120 + i * 230 + Math.sin(time * 0.15 + i * 2.1) * 60;
    const w = 50 + 40 * Math.sin(i * 3.3 + time * 0.2);
    const a = (0.035 + 0.025 * Math.sin(time * 0.4 + i)) * light;
    const g = ctx.createLinearGradient(0, SURF, 0, 820);
    g.addColorStop(0, `rgba(230,255,240,${a})`);
    g.addColorStop(1, 'rgba(230,255,240,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, SURF);
    ctx.lineTo(x + w / 2, SURF);
    ctx.lineTo(x + w * 1.4 + 120, 820);
    ctx.lineTo(x - w * 0.6 + 120, 820);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
};

const bubbles = Array.from({ length: 26 }, (_, i) => ({ off: i / 26, wob: Math.random() * 6, r: 1.5 + Math.random() * 2.5 }));

const drawSponge = (ctx: CanvasRenderingContext2D, time: number) => {
  const z = DEPTH * 0.88;
  const base = project(110, subY(z), z);
  const s = base.s;
  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.scale(s, s);
  const g = ctx.createLinearGradient(-40, 0, 40, 0);
  g.addColorStop(0, '#141414');
  g.addColorStop(0.45, '#2c2c2c');
  g.addColorStop(1, '#0d0d0d');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(-38, -120, 76, 120, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  const r = rng(3);
  for (let i = 0; i < 120; i++) ctx.fillRect(-36 + r() * 70, -118 + r() * 115, 2, 2);
  ctx.fillStyle = 'rgba(200,220,225,0.35)';
  ctx.fillRect(-6, -subY(z) + SURF + 20, 12, subY(z) - SURF - 140);
  ctx.restore();
  const top = project(110, SURF + 20, z);
  for (const b of bubbles) {
    const u = (time * 0.35 + b.off) % 1;
    const y = top.y + (base.y - 120 * s - top.y) * (1 - u) * 0.15;
    ctx.beginPath();
    ctx.arc(top.x + Math.sin(time * 4 + b.wob) * 3 * s, y, b.r * s, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(230,250,250,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  const stone = project(W - 150, subY(DEPTH * 0.8), DEPTH * 0.8);
  for (const b of bubbles) {
    const u = (time * 0.22 + b.off) % 1;
    const yWorld = subY(DEPTH * 0.8) - u * (subY(DEPTH * 0.8) - SURF - 4);
    const p = project(W - 150 + Math.sin(time * 3 + b.wob * 5) * 6 + (b.off - 0.5) * 20, yWorld, DEPTH * 0.8);
    ctx.beginPath();
    ctx.arc(p.x, p.y, b.r * p.s * (0.6 + u * 0.6), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(230,250,250,0.25)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,255,255,0.65)';
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(stone.x, stone.y, 18 * stone.s, 6 * stone.s, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#5c6a6c';
  ctx.fill();
};

const drawHeater = (ctx: CanvasRenderingContext2D) => {
  const z = DEPTH * 0.9;
  const top = project(W - 60, SURF - 10, z);
  const bot = project(W - 60, SURF + 330, z);
  const w = 22 * top.s;
  const g = ctx.createLinearGradient(top.x - w / 2, 0, top.x + w / 2, 0);
  g.addColorStop(0, 'rgba(200,220,225,0.25)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(160,180,185,0.2)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(top.x - w / 2, top.y, w, bot.y - top.y, w / 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(70,60,50,0.6)';
  ctx.fillRect(top.x - w * 0.2, top.y + 40 * top.s, w * 0.4, bot.y - top.y - 60 * top.s);
  ctx.fillStyle = '#e0602a';
  ctx.beginPath();
  ctx.arc(top.x, top.y + 14 * top.s, 3 * top.s, 0, Math.PI * 2);
  ctx.fill();
};

const drawStand = (ctx: CanvasRenderingContext2D) => {
  const g = ctx.createLinearGradient(0, H, 0, H + 140);
  g.addColorStop(0, '#2a211a');
  g.addColorStop(1, '#130f0c');
  ctx.fillStyle = g;
  ctx.fillRect(-30, H + 8, W + 60, 140);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(-30, H + 8, W + 60, 3);
};

const drawFrame = (ctx: CanvasRenderingContext2D, light: number) => {
  ctx.fillStyle = '#0c0d0e';
  ctx.fillRect(-14, -70, W + 28, 62);
  const lamp = ctx.createLinearGradient(0, -14, 0, 10);
  lamp.addColorStop(0, `rgba(255,252,235,${0.15 + 0.75 * light})`);
  lamp.addColorStop(1, 'rgba(255,252,235,0)');
  ctx.fillStyle = lamp;
  ctx.fillRect(10, -12, W - 20, 22);
  ctx.fillStyle = '#16181a';
  ctx.fillRect(-10, -10, W + 20, 8);
  ctx.fillRect(-10, H, W + 20, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(-2, 0, 3, H);
  ctx.fillRect(W - 1, 0, 3, H);
};

const tetraNightPale = new Set(['neon', 'rummy', 'harlequin', 'cherrybarb']);

export const fishPose = (f: Fish) => {
  const p = project(f.x, f.y, f.z);
  const L = lengthOf(f) * p.s;
  return { p, L };
};

const drawFish = (ctx: CanvasRenderingContext2D, f: Fish, time: number, light: number, selected: boolean) => {
  const sp = species(f.sp);
  const { p, L } = fishPose(f);
  const dead = f.mode === 'dead';
  let pitch = Math.atan2(f.vy, Math.abs(f.vx) + 15);
  pitch = Math.max(-0.5, Math.min(0.5, pitch));
  if (sp.id === 'cory' && f.mode === 'rest') pitch = 0.35 + Math.sin(time * 9 + f.seed) * 0.05;
  if (f.mode === 'glass') pitch = -0.2;
  const face = Math.abs(f.face) < 0.08 ? Math.sign(f.face || 1) * 0.08 : f.face;
  let pale = Math.max(0, 1 - f.hp) * 0.9;
  if (tetraNightPale.has(f.sp)) pale = Math.max(pale, (1 - light) * 0.6);
  if (dead) pale = 1;

  if (selected) {
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, L * 0.75, L * Math.max(0.35, Math.min(0.9, sp.aspect)) * 0.9, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  if (dead) {
    ctx.globalAlpha = Math.max(0, 1 - f.dead / 12);
    ctx.rotate(Math.min(Math.PI, f.dead * 1.5) * Math.sign(face));
  } else ctx.rotate(pitch * Math.sign(face));
  ctx.scale(L * face, L);
  sp.draw(ctx, { variant: f.variant, sex: f.sex, phase: dead ? 0 : f.phase, hp: f.hp, pale, t: time, seed: f.seed % 1000 });
  ctx.restore();
};

export const plantAt = (t: Tank, wx: number, wy: number) => {
  let best = null;
  let bestD = 60;
  for (const p of t.plants) {
    const pp = project(p.x, p.y, p.z);
    const type = plantType(p.type);
    const top = type.place === 'floating' ? pp.y + 30 : pp.y - 60 * pp.s;
    const d = Math.hypot(wx - pp.x, Math.max(0, wy - pp.y - 10, top - wy));
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
};

export const decorAt = (t: Tank, wx: number, wy: number) => {
  let best = null;
  for (const d of t.decor) {
    const pp = project(d.x, subY(d.z), d.z);
    const w = d.w * pp.s * 0.5;
    const h = d.h * pp.s;
    if (wx > pp.x - w && wx < pp.x + w && wy > pp.y - h && wy < pp.y + 10) {
      if (!best || d.z < best.z) best = d;
    }
  }
  return best;
};

export const fishAt = (t: Tank, wx: number, wy: number): Fish | null => {
  let best: Fish | null = null;
  let bestZ = Infinity;
  for (const f of t.fish) {
    if (f.mode === 'dead') continue;
    const { p, L } = fishPose(f);
    const sp = species(f.sp);
    const hw = Math.max(12, L * 0.55);
    const hh = Math.max(10, L * Math.min(0.8, sp.aspect) * 0.6);
    if (Math.abs(wx - p.x) < hw && Math.abs(wy - p.y) < hh && f.z < bestZ) {
      best = f;
      bestZ = f.z;
    }
  }
  return best;
};
