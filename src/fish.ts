import { obstacle } from './decor';
import { rand } from './rng';
import { species, type Species } from './species';
import { ALGAE_COLS, ALGAE_ROWS, bandY, lengthOf, type Fish, type Food, type Tank } from './state';
import { DEPTH, SURF, W, clamp, subY } from './world';

const nocturnal = (sp: Species) => sp.id === 'pleco' || sp.id === 'kuhli';

const heightOf = (f: Fish) => lengthOf(f) * Math.min(0.5, species(f.sp).aspect);

const floorFor = (f: Fish) => subY(f.z) - heightOf(f) * 0.5 - 3;

const reachOf = (f: Fish, food: Food): boolean => {
  const sp = species(f.sp);
  const floor = subY(food.z);
  const frac = (food.y - SURF) / (floor - SURF);
  return frac >= sp.reach[0] - 0.02 && frac <= sp.reach[1] + 0.02;
};

const pickTarget = (f: Fish, sp: Species, light: number) => {
  const [top, bot] = bandY(f.sp, f.z);
  const lazy = light < 0.3 && !nocturnal(sp);
  if (sp.laps && !lazy) {
    f.tx = f.x < W / 2 ? rand(W - 260, W - 140) : rand(140, 260);
    f.ty = clamp(f.y + rand(-20, 20), top, bot);
    f.tz = clamp(f.z + rand(-60, 60), 60, DEPTH - 60);
    f.tt = 40;
    return;
  }
  const span = lazy ? 120 : sp.ground ? 260 : 520;
  f.tx = clamp(f.x + rand(-span, span), 90, W - 90);
  f.tz = clamp(f.z + rand(-span * 0.5, span * 0.5), 50, DEPTH - 50);
  f.ty = lazy ? rand((top + bot) / 2, bot) : rand(top, bot);
  f.tt = rand(3, 9);
};

export const startle = (t: Tank, x: number, y: number): void => {
  for (const f of t.fish) {
    if (f.mode === 'dead') continue;
    const dx = f.x - x;
    const dy = f.y - y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > 300) continue;
    const kick = 260 * (1 - d / 300) + 80;
    f.vx += (dx / d) * kick;
    f.vy += (dy / d) * kick * 0.5;
    f.mode = 'flee';
    f.modeT = rand(0.5, 1);
  }
};

const eat = (t: Tank, f: Fish, i: number) => {
  const food = t.food[i]!;
  t.food.splice(i, 1);
  const sp = species(f.sp);
  const fill = (food.kind === 'pellet' ? 0.4 : 0.26) * Math.pow(5 / (sp.lengthCm * f.size), 0.8) / sp.appetite;
  f.hunger = Math.max(0, f.hunger - fill);
  f.mode = 'swim';
};

export const updateFood = (t: Tank, dt: number, time: number): void => {
  for (const food of t.food) {
    if (food.rest >= 0) continue;
    const floor = subY(food.z) - 3;
    if (food.float > 0) {
      food.float -= dt;
      food.y = SURF + 3 + Math.sin(time * 2 + food.seed) * 1.2;
      food.x += Math.sin(time * 0.3 + food.seed) * 6 * dt;
    } else {
      food.vy = food.kind === 'pellet' ? 55 : 14;
      food.y += food.vy * dt;
      if (food.kind === 'flake') food.x += Math.sin(time * 2.5 + food.seed) * 10 * dt;
      if (food.y >= floor) {
        food.y = floor;
        food.rest = 0;
      }
    }
  }
};

export const updateFish = (t: Tank, dt: number, time: number, light: number): void => {
  const obstacles = t.decor.map(obstacle).filter((o) => o !== null);
  const leaders = new Map<string, Fish>();
  const groups = new Map<string, number>();
  for (const f of t.fish) {
    if (f.mode === 'dead') continue;
    groups.set(f.sp, (groups.get(f.sp) ?? 0) + 1);
    if (!leaders.has(f.sp)) leaders.set(f.sp, f);
  }

  for (const f of t.fish) {
    const sp = species(f.sp);
    const L = lengthOf(f);
    const h = heightOf(f);

    if (f.mode === 'dead') {
      f.dead += dt;
      f.vx *= 0.97;
      f.vz *= 0.97;
      f.vy = f.y > SURF + h ? -18 : 0;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;
      continue;
    }

    f.modeT -= dt;
    f.tt -= dt;
    f.nipT -= dt;
    f.dash = Math.max(0, (f.dash || 0) - dt);
    const night = light < 0.3;
    const active = nocturnal(sp) ? (night ? 1 : 0.45) : night ? 0.4 : 1;
    const pace = 0.88 + 0.24 * ((f.seed % 997) / 997);
    if (!night && f.mode === 'swim' && f.dash === 0 && sp.dash && Math.random() < sp.dash * dt) {
      f.dash = rand(0.4, 0.9);
      if (!sp.laps) f.tx = clamp(f.x + Math.sign(f.vx || 1) * rand(150, 320), 90, W - 90);
    }
    let cruise = sp.cruise * pace * active * (0.6 + 0.4 * f.size) * (0.55 + 0.45 * Math.max(0, f.hp)) * (f.dash > 0 ? 2 : 1);
    let maxSpeed = cruise * 1.4;
    let dx = 0;
    let dy = 0;
    let dz = 0;
    let ax = 0;
    let ay = 0;
    let az = 0;
    let holdBand = true;

    if (f.mode === 'flee' && f.modeT <= 0) f.mode = 'swim';
    if (f.mode === 'chase' && f.modeT <= 0) f.mode = 'swim';

    if (f.mode !== 'flee' && f.mode !== 'chase' && f.hunger > 0.15) {
      let best = -1;
      let bestD = (night ? 220 : 560) * (sp.ground ? 1.8 : 1);
      for (let i = 0; i < t.food.length; i++) {
        const food = t.food[i]!;
        if (!reachOf(f, food)) continue;
        const d = Math.hypot(food.x - f.x, food.y - f.y, (food.z - f.z) * 0.6);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      if (best >= 0) {
        const food = t.food[best]!;
        if (bestD < L * 0.45 + 6) {
          eat(t, f, best);
        } else {
          if (f.mode !== 'food' && f.mode !== 'air') f.mode = 'food';
          f.tx = food.x;
          f.ty = food.y;
          f.tz = food.z;
          cruise = Math.max(cruise, sp.cruise) * 1.8;
          maxSpeed = cruise * 1.3;
          holdBand = false;
        }
      } else if (f.mode === 'food') {
        f.mode = 'swim';
        f.tt = 0;
      }
    }

    if (sp.nipper && f.mode === 'swim' && f.nipT <= 0) {
      f.nipT = rand(6, 18);
      const group = groups.get(f.sp) ?? 0;
      if (Math.random() < (group >= 6 ? 0.12 : 0.6)) {
        const victims = t.fish.filter(
          (o) =>
            o.mode !== 'dead' &&
            o.sp !== f.sp &&
            !species(o.sp).ground &&
            Math.hypot(o.x - f.x, o.y - f.y) < 380,
        );
        const finny = victims.filter((o) => o.sp === 'angelfish' || o.sp === 'gourami' || (o.sp === 'guppy' && o.sex === 'm'));
        const victim = finny[0] ?? victims[0];
        if (victim) {
          f.mode = 'chase';
          f.modeT = 2.5;
          f.prey = victim.id;
        }
      }
    }

    if (f.mode === 'chase') {
      const prey = t.fish.find((o) => o.id === f.prey && o.mode !== 'dead');
      if (!prey) f.mode = 'swim';
      else {
        f.tx = prey.x;
        f.ty = prey.y;
        f.tz = prey.z;
        cruise = sp.cruise * 2.2;
        maxSpeed = cruise * 1.2;
        holdBand = false;
        if (Math.hypot(prey.x - f.x, prey.y - f.y, prey.z - f.z) < L * 0.7) {
          prey.hp -= 0.01;
          prey.cause = 'fin nipping';
          const k = 160;
          prey.vx += Math.sign(prey.x - f.x || 1) * k;
          prey.mode = 'flee';
          prey.modeT = 0.8;
          f.mode = 'swim';
          f.tt = 0;
        }
      }
    }

    if (sp.ground) {
      groundBehaviour(t, f, sp, dt, light);
      if (f.mode === 'air') {
        holdBand = false;
        cruise = sp.cruise * 2.2;
        maxSpeed = cruise * 1.3;
      }
      if (f.mode === 'rest') {
        cruise = 0;
        maxSpeed = 6;
      }
      if (f.mode === 'glass') {
        holdBand = false;
        cruise = sp.cruise * 0.5;
        maxSpeed = cruise * 1.5;
      }
    } else if (f.mode === 'swim') {
      if (f.tt <= 0 || Math.hypot(f.tx - f.x, f.ty - f.y, f.tz - f.z) < 40) pickTarget(f, sp, light);
      const lead = leaders.get(f.sp);
      if (sp.school !== 'none' && lead && lead !== f) {
        const spread = sp.school === 'tight' ? 150 : 320;
        const sx = Math.sin(f.seed) * spread;
        const sy = Math.cos(f.seed * 1.7) * spread * (sp.laps ? 0.12 : 0.35);
        const sz = Math.sin(f.seed * 2.3) * spread * 0.6;
        f.tx = clamp(lead.tx + sx, 90, W - 90);
        f.ty = lead.ty + sy;
        f.tz = clamp(lead.tz + sz, 50, DEPTH - 50);
      }
    }

    if (f.mode === 'flee') {
      cruise = 0;
      maxSpeed = sp.cruise * 4;
    }

    if (cruise > 0) {
      const tx = f.tx - f.x;
      const ty = f.ty - f.y;
      const tz = f.tz - f.z;
      const d = Math.hypot(tx, ty, tz) || 1;
      const arrive = Math.min(1, d / 60);
      dx = (tx / d) * cruise * arrive;
      dy = (ty / d) * cruise * arrive;
      dz = (tz / d) * cruise * arrive;
    }
    const agility = f.mode === 'flee' ? 0.5 : sp.ground && f.mode !== 'air' ? 3 : 1.6;
    ax += (dx - f.vx) * agility;
    ay += (dy - f.vy) * agility;
    az += (dz - f.vz) * agility;

    if (sp.school !== 'none' && !sp.ground) {
      let cx = 0;
      let cy = 0;
      let cz = 0;
      let vx = 0;
      let vy = 0;
      let vz = 0;
      let n = 0;
      for (const o of t.fish) {
        if (o === f || o.sp !== f.sp || o.mode === 'dead') continue;
        const d = Math.hypot(o.x - f.x, o.y - f.y, o.z - f.z);
        if (d > 240) continue;
        cx += o.x;
        cy += o.y;
        cz += o.z;
        vx += o.vx;
        vy += o.vy;
        vz += o.vz;
        n++;
      }
      if (n > 0 && f.mode === 'swim') {
        const pull = sp.school === 'tight' ? 0.08 : 0.025;
        const align = sp.school === 'tight' ? 0.5 : 0.2;
        ax += (cx / n - f.x) * pull + (vx / n - f.vx) * align;
        ay += (cy / n - f.y) * pull + (vy / n - f.vy) * align;
        az += (cz / n - f.z) * pull + (vz / n - f.vz) * align;
      }
    }

    if (sp.laps && f.mode === 'swim') ay -= f.vy * 1.5;

    for (const o of t.fish) {
      if (o === f || o.mode === 'dead') continue;
      const ox = f.x - o.x;
      const oy = f.y - o.y;
      const oz = f.z - o.z;
      const min = (L + lengthOf(o)) * (o.sp === f.sp && !sp.ground ? 0.5 : 0.32);
      const d = Math.hypot(ox, oy, oz);
      if (d > 0 && d < min) {
        const push = ((min - d) / min) * 260;
        ax += (ox / d) * push;
        ay += (oy / d) * push * (sp.ground ? 0 : 1);
        az += (oz / d) * push;
      }
    }

    for (const o of obstacles) {
      const cy = subY(o.cz) + o.cy;
      const ex = (f.x - o.cx) / (o.rx + L * 0.4);
      const ey = sp.ground && f.mode !== 'air' ? 0 : (f.y - cy) / (o.ry + h);
      const ez = (f.z - o.cz) / (o.rz + 25);
      const d2 = ex * ex + ey * ey + ez * ez;
      if (d2 < 1) {
        const d = Math.sqrt(d2) || 0.01;
        const push = (1 - d) * 900;
        ax += (ex / d) * push;
        ay += (ey / d) * push * 0.6;
        az += (ez / d) * push;
      }
    }

    const margin = 30 + L * 0.5;
    if (f.x < margin) ax += (margin - f.x) * 6;
    if (f.x > W - margin) ax -= (f.x - (W - margin)) * 6;
    if (f.z < 35) az += (35 - f.z) * 6;
    if (f.z > DEPTH - 35) az -= (f.z - (DEPTH - 35)) * 6;

    if (!sp.ground && holdBand) {
      const [top, bot] = bandY(f.sp, f.z);
      if (f.y < top) ay += (top - f.y) * 2.5;
      if (f.y > bot) ay -= (f.y - bot) * 2.5;
    }

    f.vx += ax * dt;
    f.vy += ay * dt;
    f.vz += az * dt;
    const speed = Math.hypot(f.vx, f.vy, f.vz);
    if (speed > maxSpeed && speed > 0) {
      const k = maxSpeed / speed;
      f.vx *= k;
      f.vy *= k;
      f.vz *= k;
    }
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.z += f.vz * dt;

    f.z = clamp(f.z, 8, DEPTH - 20);
    f.x = clamp(f.x, 12 + L * 0.3, W - 12 - L * 0.3);
    const floor = floorFor(f);
    if (sp.ground && f.mode !== 'air' && f.mode !== 'glass') {
      f.y += (floor - f.y) * Math.min(1, dt * 8);
      f.vy = 0;
    }
    f.y = clamp(f.y, SURF + h * 0.5 + 2, floor);

    if (Math.abs(f.vx) > 5) {
      const want = Math.sign(f.vx);
      f.face += clamp(want - f.face, -dt * 5, dt * 5);
    }
    const sp2 = Math.hypot(f.vx, f.vy, f.vz);
    f.phase += dt * (2.5 + (14 * sp2) / Math.max(L, 25));

    if (f.mode === 'glass') graze(t, f, dt);
  }

  t.fish = t.fish.filter((f) => f.mode !== 'dead' || f.dead < 12);
};

const groundBehaviour = (t: Tank, f: Fish, sp: Species, dt: number, light: number) => {
  const night = light < 0.3;
  if (f.mode === 'food' || f.mode === 'flee' || f.mode === 'chase') return;
  if (f.mode === 'air') {
    if (f.ty < SURF + 40 && f.y < SURF + 40) {
      f.ty = subY(f.z) - 10;
      f.modeT = 4;
    }
    if (f.modeT <= 0 || (f.ty > SURF + 60 && f.y > subY(f.z) - 40)) {
      f.mode = 'swim';
      f.tt = 0;
    }
    return;
  }
  if (f.mode === 'glass') {
    if (Math.abs(f.ty - f.y) < 10 || f.tt <= 0) {
      f.ty = clamp(f.y + rand(-140, 140), SURF + 60, subY(f.z) - 30);
      f.tx = clamp(f.x + rand(-120, 120), 80, W - 80);
      f.tt = rand(4, 9);
    }
    f.tz = 10;
    if (f.modeT <= 0) {
      f.mode = 'swim';
      f.tz = rand(150, 450);
      f.ty = subY(f.tz);
      f.tt = 6;
    }
    return;
  }
  if (f.mode === 'rest') {
    if (f.modeT <= 0) {
      f.mode = 'swim';
      f.tt = 0;
    }
    return;
  }
  if (sp.id === 'cory' && Math.random() < dt * 0.012) {
    f.mode = 'air';
    f.tx = f.x + rand(-60, 60);
    f.ty = SURF + 20;
    f.tz = f.z;
    f.modeT = 8;
    return;
  }
  if (sp.id === 'pleco' && Math.random() < dt * (night ? 0.02 : 0.008)) {
    f.mode = 'glass';
    f.modeT = rand(20, 50);
    f.tt = 0;
    return;
  }
  if (f.tt <= 0 || Math.hypot(f.tx - f.x, f.tz - f.z) < 15) {
    const restChance = sp.id === 'cory' ? 0.6 : sp.id === 'pleco' ? (night ? 0.3 : 0.85) : night ? 0.25 : 0.6;
    if (Math.random() < restChance) {
      f.mode = 'rest';
      f.modeT = sp.id === 'pleco' ? rand(8, 30) : sp.id === 'cory' ? rand(0.8, 2.5) : rand(3, 12);
      f.tt = 0.5;
      return;
    }
    const hop = sp.id === 'cory' ? 160 : 260;
    let tx = clamp(f.x + rand(-hop, hop), 70, W - 70);
    let tz = clamp(f.z + rand(-hop * 0.5, hop * 0.5), 30, DEPTH - 40);
    if (sp.id === 'kuhli' && t.decor.length && Math.random() < 0.6) {
      const d = t.decor[Math.floor(Math.random() * t.decor.length)]!;
      tx = clamp(d.x + rand(-d.w * 0.6, d.w * 0.6), 70, W - 70);
      tz = clamp(d.z - rand(20, 60), 30, DEPTH - 40);
    }
    const lead = sp.school !== 'none' ? t.fish.find((o) => o.sp === f.sp && o.mode !== 'dead') : undefined;
    if (lead && lead !== f && Math.random() < 0.7) {
      tx = clamp(lead.x + rand(-90, 90), 70, W - 70);
      tz = clamp(lead.z + rand(-60, 60), 30, DEPTH - 40);
    }
    f.tx = tx;
    f.tz = tz;
    f.ty = subY(tz);
    f.tt = rand(2, 6);
  }
};

const graze = (t: Tank, f: Fish, dt: number) => {
  if (f.z > 40) return;
  const col = Math.round((f.x / W) * ALGAE_COLS);
  const row = Math.round(((f.y - SURF) / (subY(0) - SURF)) * ALGAE_ROWS);
  const rad = 3;
  for (let r = row - rad; r <= row + rad; r++) {
    if (r < 0 || r >= ALGAE_ROWS) continue;
    for (let c = col - rad; c <= col + rad; c++) {
      if (c < 0 || c >= ALGAE_COLS) continue;
      const i = r * ALGAE_COLS + c;
      t.algae[i] = Math.max(0, t.algae[i]! - dt * 0.12);
    }
  }
};
