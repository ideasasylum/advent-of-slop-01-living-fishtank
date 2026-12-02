import { ALGAE_COLS, ALGAE_ROWS, emptyTank, type Tank } from './state';

const KEY = 'living-fishtank-v1';

interface Saved {
  v: 1;
  at: number;
  tank: Omit<Tank, 'algae'> & { algae: number[] };
}

export const save = (t: Tank): void => {
  try {
    const data: Saved = {
      v: 1,
      at: Date.now(),
      tank: { ...t, food: t.food.filter((f) => f.rest >= 0), algae: Array.from(t.algae, (v) => Math.round(v * 255)) },
    };
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Private windows and full storage: the tank just won't be remembered.
  }
};

export const load = (): { tank: Tank; away: number } | null => {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Saved;
    if (data.v !== 1 || !Array.isArray(data.tank.fish)) return null;
    const base = emptyTank();
    const algae = new Float32Array(ALGAE_COLS * ALGAE_ROWS);
    data.tank.algae.forEach((v, i) => {
      if (i < algae.length) algae[i] = v / 255;
    });
    const tank: Tank = { ...base, ...data.tank, algae };
    return { tank, away: Math.max(0, (Date.now() - data.at) / 1000) };
  } catch {
    return null;
  }
};

export const clearSave = (): void => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
};
