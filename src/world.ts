// Tank coordinates: x 0..W across the front glass, y down from the rim, depth 0 (front glass) to DEPTH (back glass).
// Things further back are drawn smaller, shrinking towards a vanishing point at eye level.
export const W = 1600;
export const H = 900;
export const DEPTH = 600;
export const SURF = 70;
export const VX = 800;
export const VY = 380;
const PERSP = 0.3;
const SUB_FRONT = 800;
const SUB_BACK = 710;

export const VIEW = { x: -40, y: -90, w: 1680, h: 1060 };

export const scaleAt = (z: number): number => 1 - PERSP * (z / DEPTH);
export const subY = (z: number): number => SUB_FRONT - (SUB_FRONT - SUB_BACK) * (z / DEPTH);

export interface Pt {
  x: number;
  y: number;
}

export const project = (x: number, y: number, z: number): Pt & { s: number } => {
  const s = scaleAt(z);
  return { x: VX + (x - VX) * s, y: VY + (y - VY) * s, s };
};

export const unproject = (sx: number, sy: number, z: number): Pt => {
  const s = scaleAt(z);
  return { x: VX + (sx - VX) / s, y: VY + (sy - VY) / s };
};

// The depth at which a screen point lands on the substrate, or null when it misses the floor.
export const floorAt = (sx: number, sy: number): { x: number; z: number } | null => {
  const front = project(0, subY(0), 0).y;
  const back = project(0, subY(DEPTH), DEPTH).y;
  if (sy > front + 4 || sy < back - 4) return null;
  let lo = 0;
  let hi = DEPTH;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (project(0, subY(mid), mid).y > sy) lo = mid;
    else hi = mid;
  }
  const z = Math.min(DEPTH * 0.97, Math.max(DEPTH * 0.03, (lo + hi) / 2));
  const x = unproject(sx, sy, z).x;
  if (x < 20 || x > W - 20) return null;
  return { x, z };
};

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
