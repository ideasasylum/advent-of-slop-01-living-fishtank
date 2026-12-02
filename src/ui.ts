import { decorType, drawDecor } from './decor';
import { plantType } from './plants';
import type { DecorId, PlantId } from './state';
import { species, type Sex, type SpeciesId } from './species';

export const icons: Record<string, string> = {
  look: '<path d="M6 3l12 7-5.5 1.6L10 17z"/><path d="M12.5 11.6L17 19"/>',
  fish: '<path d="M2.5 12c3.5-5 9.5-6 14-2l4.5-3.5v11L16.5 14c-4.5 4-10.5 3-14-2z"/><circle cx="7" cy="11.3" r=".6" fill="currentColor"/>',
  plants: '<path d="M12 21V10"/><path d="M12 14c-4.5 0-7-3-7-7.5 4.5 0 7 3 7 7.5z"/><path d="M12 11c0-4.5 2.5-7.5 7-7.5 0 4.5-2.5 7.5-7 7.5z"/>',
  decor: '<path d="M2.5 19.5l3.5-7.5 5-4.5 4.5 3 6 9z"/><path d="M11 7.5l-1 6 5.5-3"/>',
  feed: '<path d="M8 3h8l-1.2 4H9.2z"/><path d="M9 7h6v6H9z"/><path d="M10 16.5v.01M14 18v.01M11.5 20v.01M13 15.5v.01"/>',
  scrape: '<path d="M3.5 20.5l7.5-7.5"/><path d="M9 11l7-7 4 4-7 7z"/>',
  vacuum: '<path d="M7 2.5v10.5a5 5 0 0 0 10 0V8"/><path d="M14.5 8h5v13h-5z"/>',
  remove: '<circle cx="14" cy="10" r="6"/><path d="M9.8 14.2L3 21"/><path d="M10 7l8 6M11 13.5l6-7M14 4v12"/>',
  water: '<path d="M12 3c4 5 6.5 8.2 6.5 11.3a6.5 6.5 0 0 1-13 0C5.5 11.2 8 8 12 3z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
  more: '<circle cx="5.5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18.5" cy="12" r="1.2"/>',
};

export const svg = (name: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] ?? ''}</svg>`;

type Stop = [number, [number, number, number]];

const ramp = (stops: Stop[], v: number): string => {
  if (v <= stops[0]![0]) return rgb(stops[0]![1]);
  for (let i = 1; i < stops.length; i++) {
    const [b, cb] = stops[i]!;
    const [a, ca] = stops[i - 1]!;
    if (v <= b) {
      const t = (v - a) / (b - a);
      return rgb([ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t]);
    }
  }
  return rgb(stops[stops.length - 1]![1]);
};
const rgb = (c: [number, number, number]) => `rgb(${c.map(Math.round).join(',')})`;

// The colours a liquid test kit turns at each reading.
export const tubeColor = {
  nh3: (v: number) =>
    ramp(
      [
        [0, [242, 227, 91]],
        [0.25, [214, 228, 92]],
        [0.5, [185, 220, 94]],
        [1, [150, 205, 104]],
        [2, [114, 186, 108]],
        [4, [78, 160, 104]],
        [8, [46, 130, 94]],
      ],
      v,
    ),
  no2: (v: number) =>
    ramp(
      [
        [0, [140, 205, 230]],
        [0.25, [170, 160, 214]],
        [0.5, [176, 130, 204]],
        [1, [162, 104, 190]],
        [2, [150, 86, 180]],
        [5, [134, 64, 168]],
      ],
      v,
    ),
  no3: (v: number) =>
    ramp(
      [
        [0, [246, 226, 90]],
        [5, [243, 196, 74]],
        [10, [240, 160, 64]],
        [20, [236, 126, 58]],
        [40, [226, 88, 50]],
        [80, [200, 48, 44]],
        [160, [160, 28, 42]],
      ],
      v,
    ),
};

const setup = (canvas: HTMLCanvasElement) => {
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  return ctx;
};

export const paintFish = (
  canvas: HTMLCanvasElement,
  id: SpeciesId,
  variant: number,
  sex: Sex,
  opts: { hp?: number; t?: number; seed?: number } = {},
): void => {
  const ctx = setup(canvas);
  const sp = species(id);
  const w = canvas.width;
  const h = canvas.height;
  const tall = id === 'angelfish' ? 2.1 : Math.max(0.5, sp.aspect * 1.4);
  const long = id === 'swordtail' && sex === 'm' ? 1.35 : 1.05;
  const L = Math.min((w * 0.86) / long, (h * 0.86) / tall);
  ctx.translate(w / 2 + (id === 'swordtail' && sex === 'm' ? L * 0.18 : 0), h / 2);
  ctx.scale(L, L);
  sp.draw(ctx, { variant, sex, phase: opts.t ? opts.t * 8 : 0.6, hp: opts.hp ?? 1, pale: Math.max(0, 1 - (opts.hp ?? 1)) * 0.9, t: opts.t ?? 0.4, seed: opts.seed ?? 5 });
};

export const paintPlant = (canvas: HTMLCanvasElement, id: PlantId): void => {
  const ctx = setup(canvas);
  const t = plantType(id);
  const w = canvas.width;
  const h = canvas.height;
  const floating = t.place === 'floating';
  const tall = id === 'vallis' || id === 'rotala' || id === 'sword';
  const room = floating ? 600 : tall ? 300 : 160;
  const scale = floating ? 0.55 : (h - 8) / room;
  ctx.translate(w / 2, floating ? h * 0.25 : h - 4);
  ctx.scale(scale, scale);
  t.draw(ctx, { id: 0, type: id, x: 0, z: 0, y: 0, mass: t.maxMass * 0.8, seed: 42 }, 0.5, 0.8, room);
};

export const paintDecor = (canvas: HTMLCanvasElement, id: DecorId): void => {
  const ctx = setup(canvas);
  const d = decorType(id);
  const w = canvas.width;
  const h = canvas.height;
  const scale = Math.min((w * 0.8) / d.size[0], (h * 0.8) / d.size[1]);
  ctx.translate(w / 2, h - 8);
  ctx.scale(scale, scale);
  drawDecor(ctx, { id: 0, type: id, x: 0, z: 0, w: d.size[0], h: d.size[1], seed: 77 }, 0);
};

export const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  html = '',
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (html) node.innerHTML = html;
  return node;
};
