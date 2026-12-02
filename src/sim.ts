import { plantType } from './plants';
import { newSeed, pick, rand } from './rng';
import { SPECIES, species, type SpeciesId } from './species';
import {
  ALGAE_COLS,
  ALGAE_ROWS,
  bioloadOf,
  lightLevel,
  makeFish,
  stocking,
  TAP_NITRATE,
  type Fish,
  type Tank,
} from './state';

export interface SimEvent {
  text: string;
  tone: 'info' | 'warn' | 'bad' | 'good';
  death?: string;
}

// Each glass cell gets its own appetite for algae, so it grows in patches rather than as an even film.
const patchiness = (() => {
  const w = new Float32Array(ALGAE_COLS * ALGAE_ROWS);
  const blobs = Array.from({ length: 26 }, () => [Math.random(), Math.random(), 0.05 + Math.random() * 0.12] as const);
  for (let r = 0; r < ALGAE_ROWS; r++) {
    for (let c = 0; c < ALGAE_COLS; c++) {
      const u = c / ALGAE_COLS;
      const v = r / ALGAE_ROWS;
      let s = 0.25 + 0.5 * Math.pow(1 - v, 2) + 0.6 * Math.pow(v, 6);
      for (const [bx, by, br] of blobs) {
        const d = Math.hypot((u - bx) * 1.8, v - by);
        s += Math.max(0, 1 - d / br) * 0.9;
      }
      s *= 0.6 + Math.random() * 0.8;
      if (u < 0.03 || u > 0.97) s *= 1.6;
      w[r * ALGAE_COLS + c] = s;
    }
  }
  return w;
})();

export const seedAlgae = (t: Tank, amount: number): void => {
  for (let i = 0; i < t.algae.length; i++) t.algae[i] = Math.min(1, Math.max(0, (patchiness[i]! - 0.6) * amount));
};

export const algaeCover = (t: Tank): number => {
  let s = 0;
  for (const v of t.algae) s += v;
  return s / t.algae.length;
};

const alerts = new Map<string, boolean>();
const alert = (events: SimEvent[], key: string, on: boolean, off: boolean, e: () => SimEvent) => {
  const was = alerts.get(key) ?? false;
  if (!was && on) {
    alerts.set(key, true);
    events.push(e());
  } else if (was && off) alerts.set(key, false);
};

const ppm = (v: number) => (v >= 10 ? v.toFixed(0) : v.toFixed(2));

export const kill = (t: Tank, f: Fish, cause: string, events: SimEvent[]): void => {
  if (f.mode === 'dead') return;
  f.mode = 'dead';
  f.dead = 0;
  f.cause = cause;
  const name = species(f.sp).name.toLowerCase();
  events.push({ text: `A ${f.size < 0.5 ? `${name} fry` : name} died (${cause}).`, tone: 'bad', death: cause });
  t.water.nh3 += 0.003 * bioloadOf(f);
};

export const simulate = (t: Tank, dt: number, events: SimEvent[]): void => {
  const w = t.water;
  t.hours += dt;
  const light = lightLevel(t);
  const alive = t.fish.filter((f) => f.mode !== 'dead');
  const stock = stocking(t);
  const counts = new Map<SpeciesId, number>();
  for (const f of alive) counts.set(f.sp, (counts.get(f.sp) ?? 0) + 1);

  let produced = 0;
  for (const f of alive) {
    const sp = species(f.sp);
    f.hunger = Math.min(1, f.hunger + (dt / 28) * (f.size < 1 ? 1.2 : 1));
    const fed = 1 - f.hunger;
    const p = bioloadOf(f) * 0.0015 * (0.4 + 0.6 * fed) * dt;
    produced += p * 0.7;
    f.waste += p * 0.3;
    if (f.size < 1) f.size = Math.min(1, f.size + dt * 0.006 * (fed > 0.3 ? 1 : 0.3));

    const harm: [string, number][] = [
      ['ammonia', Math.max(0, w.nh3 - 0.2) * 0.025],
      ['nitrite', Math.max(0, w.no2 - 0.3) * 0.02],
      ['high nitrate', Math.max(0, w.no3 - 50) * 0.0006],
      ['overcrowding', Math.max(0, stock - 1.3) * 0.006],
      [
        'stress from too small a group',
        sp.school !== 'none' && (counts.get(f.sp) ?? 0) < Math.ceil(sp.minGroup / 2) ? 0.0025 : 0,
      ],
    ];
    let total = 0;
    let worst = harm[0]!;
    for (const h of harm) {
      total += h[1] * sp.sensitivity;
      if (h[1] > worst[1]) worst = h;
    }
    const starving = Math.max(0, f.hunger - 0.85) * 0.06;
    total += starving;
    if (starving > worst[1] * sp.sensitivity) worst = ['starvation', starving];
    if (total > 0.0005) f.hp -= total * dt;
    else if (f.hunger < 0.75) f.hp = Math.min(1, f.hp + 0.025 * dt);
    if (f.hp <= 0) kill(t, f, worst[0], events);
  }

  breed(t, alive, stock, dt, events);
  predation(t, alive, dt, events);

  for (const s of t.specks) {
    const rel = s.a * 0.025 * dt;
    s.a -= rel;
    produced += rel;
  }
  t.specks = t.specks.filter((s) => s.a > 0.0004);

  for (let i = t.food.length - 1; i >= 0; i--) {
    const f = t.food[i]!;
    if (f.rest < 0) continue;
    f.rest += dt;
    if (f.rest > 3) {
      dropSpeck(t, f.x, f.z, f.kind === 'pellet' ? 0.006 : 0.004);
      t.food.splice(i, 1);
    }
  }

  for (const f of alive) {
    if (f.waste > 0.004) {
      dropSpeck(t, f.x, f.z, f.waste);
      f.waste = 0;
    }
  }

  w.nh3 += produced;
  w.prod += (produced / dt - w.prod) * Math.min(1, dt / 12);

  let rooted = 0;
  let floating = 0;
  let uptake = 0;
  const nutr = (w.no3 + w.nh3 * 3) / (w.no3 + w.nh3 * 3 + 4);
  for (const p of t.plants) {
    const type = plantType(p.type);
    const shade = type.place === 'floating' ? 1 : 1 / (1 + floating * 0.15);
    p.mass += type.rate * p.mass * (0.1 + 0.9 * light * shade) * nutr * (1 - p.mass / type.maxMass) * dt;
    uptake += p.mass * 0.011 * (0.3 + 0.7 * light) * nutr * (type.place === 'floating' ? 1.6 : 1) * dt;
    if (type.place === 'floating') floating += p.mass;
    else rooted += p.mass;
  }
  const fromAmmonia = Math.min(w.nh3, (uptake / 3) * 0.5);
  w.nh3 -= fromAmmonia;
  w.no3 = Math.max(0, w.no3 - (uptake - fromAmmonia * 3));

  const convA = Math.min(w.nh3, ((w.bacA * w.nh3) / (w.nh3 + 0.01)) * dt);
  w.nh3 -= convA;
  w.no2 += convA;
  const convN = Math.min(w.no2, ((w.bacN * w.no2) / (w.no2 + 0.01)) * dt);
  w.no2 -= convN;
  w.no3 += convN * 3;
  const target = Math.max(0.01, w.prod * 1.3);
  w.bacA += ((target - w.bacA) * dt) / (target > w.bacA ? 30 : 160);
  w.bacN += ((target - w.bacN) * dt) / (target > w.bacN ? 42 : 160);

  growAlgae(t, dt, light, rooted, floating, alive);

  const cover = algaeCover(t);
  const hunger = alive.length ? alive.reduce((s, f) => s + f.hunger, 0) / alive.length : 0;
  alert(events, 'nh3', w.nh3 > 0.25, w.nh3 < 0.1, () => ({
    text: `Ammonia is ${ppm(w.nh3)} ppm. The filter bacteria can't keep up: feed lightly and change some water.`,
    tone: 'bad',
  }));
  alert(events, 'no2', w.no2 > 0.25, w.no2 < 0.1, () => ({
    text: `Nitrite is ${ppm(w.no2)} ppm, the second wave of the cycle. Water changes will help.`,
    tone: 'bad',
  }));
  alert(events, 'no3', w.no3 > 40, w.no3 < 30, () => ({
    text: `Nitrate has reached ${ppm(w.no3)} ppm. Time for a water change.`,
    tone: 'warn',
  }));
  alert(events, 'no3hi', w.no3 > 80, w.no3 < 60, () => ({
    text: `Nitrate is ${ppm(w.no3)} ppm and is harming the fish.`,
    tone: 'bad',
  }));
  alert(events, 'stock', stock > 1, stock < 0.95, () => ({
    text: `The tank is overstocked (${Math.round(stock * 100)}%). Ammonia and nitrate will climb faster than the filter and plants can handle.`,
    tone: 'warn',
  }));
  alert(events, 'algae', cover > 0.22, cover < 0.12, () => ({
    text: 'Algae is building up on the glass. Scrape it, and cut nitrate or add plants to slow it.',
    tone: 'warn',
  }));
  alert(events, 'hungry', hunger > 0.72 && alive.length > 0, hunger < 0.5, () => ({
    text: 'The fish are hungry.',
    tone: 'info',
  }));
};

const dropSpeck = (t: Tank, x: number, z: number, a: number) => {
  if (t.specks.length > 260) {
    const near = t.specks.reduce((best, s) => (Math.hypot(s.x - x, s.z - z) < Math.hypot(best.x - x, best.z - z) ? s : best));
    near.a += a;
    return;
  }
  t.specks.push({ x: x + rand(-10, 10), z: Math.min(560, Math.max(20, z + rand(-10, 10))), a, seed: newSeed() });
};

const breed = (t: Tank, alive: Fish[], stock: number, dt: number, events: SimEvent[]) => {
  for (const sp of SPECIES) {
    if (!sp.livebearer) continue;
    const adults = alive.filter((f) => f.sp === sp.id && f.size > 0.75);
    const mothers = adults.filter((f) => f.sex === 'f' && f.hp > 0.7 && f.hunger < 0.6);
    if (!mothers.length || !adults.some((f) => f.sex === 'm') || stock > 1.15) continue;
    if (Math.random() > 0.01 * mothers.length * dt) continue;
    const mum = pick(mothers);
    const dad = pick(adults.filter((f) => f.sex === 'm'));
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const variant = Math.random() < 0.5 ? mum.variant : dad.variant;
      t.fish.push(makeFish(t, sp.id, mum.x + rand(-30, 30), mum.y + rand(-20, 20), mum.z, { variant, size: 0.3 }));
    }
    events.push({ text: `${n} ${sp.name.toLowerCase()} fry were born.`, tone: 'good' });
  }
};

const predation = (t: Tank, alive: Fish[], dt: number, events: SimEvent[]) => {
  const hunters = alive.filter((f) => f.sp === 'angelfish' && f.size > 0.8).length;
  if (!hunters) return;
  for (const f of alive) {
    if (f.size >= 0.45 || f.mode === 'dead') continue;
    if (Math.random() < 0.04 * hunters * dt) {
      t.fish.splice(t.fish.indexOf(f), 1);
      events.push({ text: `An angelfish ate a ${species(f.sp).name.toLowerCase()} fry.`, tone: 'info' });
    }
  }
};

const growAlgae = (t: Tank, dt: number, light: number, rooted: number, floating: number, alive: Fish[]) => {
  const w = t.water;
  const nutrients = 0.3 + w.no3 / 20 + w.nh3 * 2;
  const rate = 0.03 * light * nutrients * (1 / (1 + rooted * 0.12)) * (1 / (1 + floating * 0.6)) * dt;
  const grazers = alive.filter((f) => species(f.sp).grazer).reduce((s, f) => s + bioloadOf(f), 0);
  const graze = 0.0001 * grazers * dt;
  const a = t.algae;
  for (let i = 0; i < a.length; i++) {
    const v = a[i]!;
    a[i] = Math.max(0, Math.min(1, v + rate * patchiness[i]! * (1 - v) * (0.15 + v) * 4 - graze));
  }
};

export const waterChange = (t: Tank, fraction: number): void => {
  const w = t.water;
  w.nh3 *= 1 - fraction;
  w.no2 *= 1 - fraction;
  w.no3 = w.no3 * (1 - fraction) + TAP_NITRATE * fraction;
};
