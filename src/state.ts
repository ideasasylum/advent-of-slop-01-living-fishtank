import { newSeed, rand } from './rng';
import { species, UNITS_PER_CM, type Sex, type SpeciesId } from './species';
import { DEPTH, SURF, W, clamp, subY } from './world';

export type Mode = 'swim' | 'food' | 'rest' | 'air' | 'glass' | 'chase' | 'flee' | 'dead';

export interface Fish {
  id: number;
  sp: SpeciesId;
  variant: number;
  sex: Sex;
  seed: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  face: number;
  phase: number;
  size: number;
  hp: number;
  hunger: number;
  waste: number;
  tx: number;
  ty: number;
  tz: number;
  tt: number;
  mode: Mode;
  modeT: number;
  prey: number;
  nipT: number;
  dash: number;
  dead: number;
  cause: string;
}

export interface Food {
  x: number;
  y: number;
  z: number;
  vy: number;
  kind: 'flake' | 'pellet';
  float: number;
  rest: number;
  seed: number;
}

export interface Speck {
  x: number;
  z: number;
  a: number;
  seed: number;
}

export type PlantId = 'vallis' | 'sword' | 'javafern' | 'anubias' | 'crypt' | 'rotala' | 'hairgrass' | 'frogbit';

export interface Plant {
  id: number;
  type: PlantId;
  x: number;
  z: number;
  y: number;
  mass: number;
  seed: number;
}

export type DecorId = 'seiryu' | 'dragon' | 'wood';

export interface Decor {
  id: number;
  type: DecorId;
  x: number;
  z: number;
  w: number;
  h: number;
  seed: number;
}

export interface Water {
  nh3: number;
  no2: number;
  no3: number;
  bacA: number;
  bacN: number;
  prod: number;
}

export type Lights = 'auto' | 'on' | 'off';

export const ALGAE_COLS = 128;
export const ALGAE_ROWS = 60;

export interface Tank {
  fish: Fish[];
  food: Food[];
  specks: Speck[];
  plants: Plant[];
  decor: Decor[];
  water: Water;
  algae: Float32Array;
  hours: number;
  nextId: number;
  lights: Lights;
  speed: number;
}

export const CAPACITY = 60;
export const TAP_NITRATE = 5;

export const lengthOf = (f: Fish): number => {
  const sp = species(f.sp);
  const cm = f.sex === 'f' && sp.lengthCmF ? sp.lengthCmF : sp.lengthCm;
  return cm * UNITS_PER_CM * f.size;
};

export const bioloadOf = (f: Fish): number => species(f.sp).bioload * f.size * f.size;

export const stocking = (t: Tank): number =>
  t.fish.reduce((sum, f) => sum + (f.mode === 'dead' ? 0 : bioloadOf(f)), 0) / CAPACITY;

export const bandY = (sp: SpeciesId, z: number): [number, number] => {
  const s = species(sp);
  const floor = subY(z);
  return [SURF + 12 + s.band[0] * (floor - SURF - 24), SURF + 12 + s.band[1] * (floor - SURF - 24)];
};

export const makeFish = (t: Tank, sp: SpeciesId, x: number, y: number, z: number, opts: Partial<Fish> = {}): Fish => {
  const s = species(sp);
  const variant = opts.variant ?? 0;
  const [top, bot] = bandY(sp, z);
  const fy = s.ground ? subY(z) - 8 : clamp(y, top, bot);
  return {
    id: t.nextId++,
    sp,
    variant,
    sex: opts.sex ?? (s.sexed && Math.random() < 0.5 ? 'f' : 'm'),
    seed: newSeed(),
    x: clamp(x, 60, W - 60),
    y: fy,
    z: clamp(z, 40, DEPTH - 40),
    vx: rand(-20, 20),
    vy: 0,
    vz: rand(-10, 10),
    face: Math.random() < 0.5 ? -1 : 1,
    phase: Math.random() * 10,
    size: opts.size ?? rand(0.85, 1),
    hp: 1,
    hunger: 0.3,
    waste: 0,
    tx: x,
    ty: fy,
    tz: z,
    tt: 0,
    mode: 'swim',
    modeT: 0,
    prey: -1,
    nipT: rand(5, 20),
    dash: 0,
    dead: 0,
    cause: '',
  };
};

export const emptyTank = (): Tank => ({
  fish: [],
  food: [],
  specks: [],
  plants: [],
  decor: [],
  water: { nh3: 0, no2: 0, no3: 10, bacA: 0.07, bacN: 0.07, prod: 0.04 },
  algae: new Float32Array(ALGAE_COLS * ALGAE_ROWS),
  hours: 9,
  nextId: 1,
  lights: 'auto',
  speed: 1,
});

export const starterTank = (): Tank => {
  const t = emptyTank();
  const decor = (type: DecorId, x: number, z: number, w: number, h: number) =>
    t.decor.push({ id: t.nextId++, type, x, z, w, h, seed: newSeed() });
  decor('wood', 1060, 380, 420, 300);
  decor('seiryu', 420, 330, 230, 170);
  decor('seiryu', 560, 220, 130, 90);
  decor('seiryu', 1300, 160, 120, 80);
  const plant = (type: PlantId, x: number, z: number, mass: number, y?: number) =>
    t.plants.push({ id: t.nextId++, type, x, z, y: y ?? subY(z), mass, seed: newSeed() });
  plant('vallis', 140, 540, 1.1);
  plant('vallis', 260, 560, 1.0);
  plant('vallis', 1480, 540, 1.1);
  plant('rotala', 1360, 500, 0.9);
  plant('rotala', 1240, 520, 0.8);
  plant('sword', 760, 470, 1.6);
  plant('crypt', 330, 200, 0.6);
  plant('crypt', 640, 120, 0.5);
  plant('anubias', 480, 300, 0.4);
  plant('javafern', 1000, 340, 0.6, subY(340) - 120);
  plant('hairgrass', 860, 70, 0.4);
  plant('hairgrass', 960, 110, 0.4);
  plant('hairgrass', 1120, 60, 0.35);
  plant('frogbit', 300, 300, 0.4, SURF);
  const add = (sp: SpeciesId, n: number, x: number, y: number, opts: Partial<Fish> = {}) => {
    for (let i = 0; i < n; i++) t.fish.push(makeFish(t, sp, x + rand(-80, 80), y + rand(-40, 40), rand(150, 450), opts));
  };
  add('neon', 9, 700, 420);
  add('rummy', 8, 1000, 380);
  add('cory', 6, 600, 760);
  add('pleco', 1, 1100, 760, { sex: 'm' });
  add('platy', 2, 500, 260, { variant: 1, sex: 'f' });
  add('platy', 1, 500, 260, { variant: 1, sex: 'm' });
  add('gourami', 1, 900, 220);
  t.water.prod = 0.03;
  return t;
};

export const lightLevel = (t: Tank): number => {
  if (t.lights === 'on') return 1;
  if (t.lights === 'off') return 0;
  const h = t.hours % 24;
  if (h < 8 || h >= 21) return 0;
  if (h < 9) return h - 8;
  if (h >= 20) return 21 - h;
  return 1;
};
