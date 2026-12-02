import './style.css';
import { DECOR, decorType, drawDecor } from './decor';
import { startle, updateFish, updateFood } from './fish';
import { PLANTS, drawPlant, plantType } from './plants';
import { computeView, decorAt, fishAt, plantAt, render, toWorld, type View } from './render';
import { newSeed, rand } from './rng';
import { clearSave, load, save } from './save';
import { algaeCover, seedAlgae, simulate, waterChange, type SimEvent } from './sim';
import { SPECIES, species, UNITS_PER_CM, type SpeciesId } from './species';
import {
  ALGAE_COLS,
  ALGAE_ROWS,
  bioloadOf,
  CAPACITY,
  emptyTank,
  lightLevel,
  makeFish,
  starterTank,
  stocking,
  type DecorId,
  type Fish,
  type Lights,
  type PlantId,
  type Tank,
} from './state';
import { el, paintDecor, paintFish, paintPlant, svg, tubeColor } from './ui';
import { DEPTH, SURF, W, floorAt, project, subY, unproject } from './world';

type Tool = 'look' | 'fish' | 'plants' | 'decor' | 'feed' | 'scrape' | 'vacuum' | 'remove';

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

const canvas = el('canvas', { id: 'tank', 'aria-label': 'An aquarium. Pick a tool below, then click in the tank.' });
const hud = el('section', { id: 'hud', class: 'panel', 'aria-label': 'Water readings' });
const toasts = el('div', { id: 'toasts', 'aria-live': 'polite' });
const info = el('section', { id: 'info', class: 'panel', hidden: '' });
const dock = el('div', { id: 'dock' });
const drawer = el('div', { id: 'drawer', class: 'panel', hidden: '' });
const hint = el('div', { id: 'hint' });
const tools = el('nav', { id: 'tools', class: 'panel', 'aria-label': 'Tools' });
const menu = el('div', { id: 'menu', class: 'panel', hidden: '' });
dock.append(drawer, hint, tools);
app.append(canvas, hud, toasts, info, dock, menu);
const ctx = canvas.getContext('2d')!;

let tank: Tank;
const loaded = load();
const startup: SimEvent[] = [];
if (loaded) {
  tank = loaded.tank;
  const hours = Math.min(24, loaded.away / 15);
  if (hours > 0.5) {
    for (let h = 0; h < hours; h += 0.25) simulate(tank, Math.min(0.25, hours - h), startup);
    startup.unshift({ text: `While you were away, ${Math.round(hours)} hours passed in the tank.`, tone: 'info' });
  }
} else {
  tank = starterTank();
  seedAlgae(tank, 0.22);
  startup.push({
    text: 'Welcome to your tank. Feed the fish, keep the water clean, and watch the nitrate.',
    tone: 'info',
  });
}

let tool: Tool = 'look';
let selected: Fish | null = null;
let pointer = { x: 0, y: 0, inside: false, down: false };
let pan = 0;
let drag: { x: number; pan: number; moved: boolean } | null = null;
let view: View = computeView(innerWidth, innerHeight, 0, 0);
const choice = {
  fish: 'neon' as SpeciesId,
  variant: -1,
  count: species('neon').minGroup,
  plant: 'vallis' as PlantId,
  decor: 'seiryu' as DecorId,
  size: 1,
  food: 'flake' as 'flake' | 'pellet',
};
let vacuumed = 0;

const TOOLS: [Tool, string][] = [
  ['look', 'Look'],
  ['fish', 'Fish'],
  ['plants', 'Plants'],
  ['decor', 'Rocks'],
  ['feed', 'Feed'],
  ['scrape', 'Scrape'],
  ['vacuum', 'Gravel vac'],
  ['remove', 'Remove'],
];

for (const [id, label] of TOOLS) {
  const b = el('button', { class: 'tool', 'data-tool': id, 'aria-pressed': 'false', title: label }, `${svg(id)}<span>${label}</span>`);
  b.addEventListener('click', () => setTool(tool === id && id !== 'look' ? 'look' : id));
  tools.append(b);
}
tools.append(el('div', { class: 'sep' }));
const changeBtn = el('button', { class: 'tool', title: 'Change 25% of the water' }, `${svg('water')}<span>Water change</span>`);
changeBtn.addEventListener('click', () => {
  waterChange(tank, 0.25);
  toast({ text: 'Changed 25% of the water with fresh, dechlorinated water.', tone: 'good' });
  updateHud();
});
const moreBtn = el('button', { class: 'tool', title: 'More' }, `${svg('more')}<span>More</span>`);
moreBtn.addEventListener('click', () => (menu.hidden = !menu.hidden));
tools.append(changeBtn, moreBtn);

const menuItem = (label: string, run: () => void) => {
  const b = el('button', {}, label);
  b.addEventListener('click', () => {
    menu.hidden = true;
    run();
  });
  menu.append(b);
};
menuItem('Start again with the starter tank', () => {
  if (!confirm('Replace this tank with the starter tank?')) return;
  tank = starterTank();
  seedAlgae(tank, 0.22);
  selected = null;
  save(tank);
});
menuItem('Start again with an empty tank', () => {
  if (!confirm('Empty the tank and start from bare sand?')) return;
  tank = emptyTank();
  selected = null;
  save(tank);
});
menuItem('Forget this tank', () => {
  if (!confirm('Delete the saved tank from this browser?')) return;
  clearSave();
  tank = starterTank();
  seedAlgae(tank, 0.22);
  selected = null;
});

const setTool = (t: Tool) => {
  tool = t;
  for (const b of tools.querySelectorAll<HTMLButtonElement>('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === t));
  menu.hidden = true;
  buildDrawer();
  updateHint();
  layout();
};

const hpLabel = (hp: number) => (hp > 0.85 ? 'Healthy' : hp > 0.6 ? 'A little stressed' : hp > 0.3 ? 'Stressed' : 'Very ill');

const stockAfter = () => {
  const sp = species(choice.fish);
  return stocking(tank) + (sp.bioload * 0.85 * choice.count) / CAPACITY;
};

const fishDetail = () => {
  const sp = species(choice.fish);
  const have = tank.fish.filter((f) => f.sp === sp.id && f.mode !== 'dead').length;
  const after = stockAfter();
  const cls = after > 1 ? 'bad' : after > 0.85 ? 'warn' : '';
  const group =
    sp.school === 'none'
      ? 'Best kept alone or as a pair.'
      : `Feels safe in groups of ${sp.minGroup}+${have ? ` (you have ${have})` : ''}.`;
  return `<p><b>${sp.name}</b> <i class="latin">${sp.latin}</i>. ${sp.blurb} ${group} Lives: ${sp.level.toLowerCase()}.</p>
    <div class="opts">
      ${
        sp.variants.length > 1
          ? `<div class="seg" role="group" aria-label="Colour">${['Mixed', ...sp.variants]
              .map((v, i) => `<button data-variant="${i - 1}" aria-pressed="${choice.variant === i - 1}">${v}</button>`)
              .join('')}</div>`
          : ''
      }
      <div class="stepper" role="group" aria-label="How many"><button data-step="-1" aria-label="Fewer">−</button><output>${choice.count}</output><button data-step="1" aria-label="More">+</button></div>
      <span class="impact">Stocking after: <b class="${cls}">${Math.round(after * 100)}%</b></span>
    </div>`;
};

const buildDrawer = () => {
  drawer.innerHTML = '';
  const cards = el('div', { class: 'cards' });
  const detail = el('div', { class: 'detail' });
  const card = (key: string, name: string, meta: string, pressed: boolean, paint: (c: HTMLCanvasElement) => void, pick: () => void) => {
    const b = el('button', { class: 'card', 'aria-pressed': String(pressed), 'data-key': key });
    const c = el('canvas', { width: '212', height: '100' });
    paint(c);
    b.append(c, el('span', { class: 'name' }, name), el('span', { class: 'meta' }, meta));
    b.addEventListener('click', () => {
      pick();
      for (const o of cards.querySelectorAll('.card')) o.setAttribute('aria-pressed', String(o === b));
      renderDetail();
      updateHint();
    });
    cards.append(b);
  };
  let renderDetail = () => {};
  if (tool === 'fish') {
    for (const sp of SPECIES) {
      card(
        sp.id,
        sp.name,
        `${sp.level} · ${sp.school === 'none' ? 'solo' : `${sp.minGroup}+`}`,
        choice.fish === sp.id,
        (c) => paintFish(c, sp.id, 0, 'm'),
        () => {
          choice.fish = sp.id;
          choice.variant = -1;
          choice.count = sp.minGroup;
        },
      );
    }
    renderDetail = () => {
      detail.innerHTML = fishDetail();
      for (const b of detail.querySelectorAll<HTMLButtonElement>('[data-variant]'))
        b.addEventListener('click', () => {
          choice.variant = Number(b.dataset.variant);
          renderDetail();
        });
      for (const b of detail.querySelectorAll<HTMLButtonElement>('[data-step]'))
        b.addEventListener('click', () => {
          choice.count = Math.max(1, Math.min(20, choice.count + Number(b.dataset.step)));
          renderDetail();
          updateHint();
        });
    };
  } else if (tool === 'plants') {
    for (const p of PLANTS) {
      const where = p.place === 'epiphyte' ? 'On rock or wood' : p.place === 'floating' ? 'Floats' : 'In the sand';
      card(p.id, p.name, where, choice.plant === p.id, (c) => paintPlant(c, p.id), () => (choice.plant = p.id));
    }
    renderDetail = () => {
      const p = plantType(choice.plant);
      detail.innerHTML = `<p><b>${p.name}</b> <i class="latin">${p.latin}</i>. ${p.blurb}</p>`;
    };
  } else if (tool === 'decor') {
    for (const d of DECOR) card(d.id, d.name, 'Hardscape', choice.decor === d.id, (c) => paintDecor(c, d.id), () => (choice.decor = d.id));
    renderDetail = () => {
      const d = decorType(choice.decor);
      detail.innerHTML = `<p><b>${d.name}</b>. ${d.blurb}</p><div class="seg" role="group" aria-label="Size">${['Small', 'Medium', 'Large']
        .map((s, i) => `<button data-size="${i}" aria-pressed="${choice.size === i}">${s}</button>`)
        .join('')}</div>`;
      for (const b of detail.querySelectorAll<HTMLButtonElement>('[data-size]'))
        b.addEventListener('click', () => {
          choice.size = Number(b.dataset.size);
          renderDetail();
        });
    };
  } else if (tool === 'feed') {
    const paintFood = (kind: 'flake' | 'pellet') => (c: HTMLCanvasElement) => {
      const x = c.getContext('2d')!;
      const colors = ['#e2672a', '#c9302a', '#7aa63a', '#e8b23a'];
      for (let i = 0; i < 26; i++) {
        const px = 40 + Math.random() * 132;
        const py = 30 + Math.random() * 60;
        if (kind === 'pellet') {
          x.beginPath();
          x.arc(px, py, 6, 0, Math.PI * 2);
          x.fillStyle = '#7a4a22';
          x.fill();
        } else {
          x.save();
          x.translate(px, py);
          x.rotate(Math.random() * 3);
          x.fillStyle = colors[i % 4]!;
          x.fillRect(-7, -4, 14, 8);
          x.restore();
        }
      }
    };
    card('flake', 'Flakes', 'Float, then drift down', choice.food === 'flake', paintFood('flake'), () => (choice.food = 'flake'));
    card('pellet', 'Sinking pellets', 'For the bottom', choice.food === 'pellet', paintFood('pellet'), () => (choice.food = 'pellet'));
    renderDetail = () => {
      detail.innerHTML =
        choice.food === 'flake'
          ? '<p>Flakes float for a while and feed the top and middle of the tank. A pinch the fish finish in a couple of minutes is plenty; whatever reaches the sand rots into ammonia.</p>'
          : '<p>Pellets sink straight to the sand for corydoras, loaches and the pleco, which rarely get flakes. Uneaten ones rot.</p>';
    };
  } else {
    drawer.hidden = true;
    return;
  }
  drawer.hidden = false;
  drawer.append(cards, detail);
  renderDetail();
};

const updateHint = () => {
  const sp = species(choice.fish);
  const text: Record<Tool, string> = {
    look:
      view.spare > 0
        ? 'Tap a fish to see how it is doing. Drag to look around the tank.'
        : 'Click a fish to see how it is doing. Click the water to tap the glass.',
    fish: `Click in the water to release ${choice.count} ${choice.count === 1 ? sp.name.toLowerCase() : `${sp.name.toLowerCase()}${sp.name.endsWith('h') ? 'es' : 's'}`}.`,
    plants:
      plantType(choice.plant).place === 'epiphyte'
        ? 'Click a rock or wood to tie it on, or the sand.'
        : plantType(choice.plant).place === 'floating'
          ? 'Click the water to float it.'
          : 'Click the sand to plant it.',
    decor: 'Click the sand to place it.',
    feed: 'Click above the water to drop a pinch.',
    scrape: 'Drag across the front glass to scrape off algae.',
    vacuum: `Drag over the sand to siphon out waste. Each pass also changes a little water.${vacuumed > 0.005 ? ` Changed so far: ${Math.round(vacuumed * 100)}%.` : ''}`,
    remove: 'Click a fish to net it out, or a plant or rock to take it out.',
  };
  hint.textContent = text[tool];
};

const toast = (e: SimEvent) => {
  const t = el('div', { class: `toast panel ${e.tone}` });
  t.textContent = e.text;
  toasts.prepend(t);
  while (toasts.children.length > 4) toasts.lastElementChild?.remove();
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 450);
  }, e.tone === 'bad' ? 9000 : 6500);
};

hud.innerHTML = `
  <div class="head">
    <div><h1>Community tank</h1><div class="sub">120 litres · 25 °C · cycled filter</div></div>
    <span class="mini" data-mini></span>
    <button class="icon-btn toggle" aria-label="Show readings">▾</button>
  </div>
  <div class="body">
    <div class="clock"><strong data-clock></strong><span class="sub" data-light></span></div>
    <div class="controls">
      <div class="seg" role="group" aria-label="Lights">${(['auto', 'on', 'off'] as Lights[])
        .map((l) => `<button data-lights="${l}">${l === 'auto' ? 'Timer' : l === 'on' ? 'On' : 'Off'}</button>`)
        .join('')}</div>
      <div class="seg" role="group" aria-label="Speed">${[1, 5, 20].map((s) => `<button data-speed="${s}">${s}×</button>`).join('')}</div>
    </div>
    <div class="tests">
      <div class="test"><span class="tube" data-tube="nh3"></span><span>Ammonia</span><b data-val="nh3"></b></div>
      <div class="test"><span class="tube" data-tube="no2"></span><span>Nitrite</span><b data-val="no2"></b></div>
      <div class="test"><span class="tube" data-tube="no3"></span><span>Nitrate</span><b data-val="no3"></b></div>
    </div>
    <div class="meter"><div class="row"><span>Stocking</span><b data-stock></b></div><div class="bar"><i data-stockbar></i></div></div>
    <div class="meter"><div class="row"><span>Algae on glass</span><b data-algae></b></div><div class="bar"><i data-algaebar></i></div></div>
    <div class="meter"><div class="row"><span>Fish fed</span><b data-fed></b></div><div class="bar"><i data-fedbar></i></div></div>
    <div class="counts" data-counts></div>
  </div>`;
if (innerWidth <= 1000) hud.classList.add('collapsed');
const q = <T extends HTMLElement>(s: string) => hud.querySelector<T>(s)!;
q('.toggle').addEventListener('click', () => {
  hud.classList.toggle('collapsed');
  layout();
});
for (const b of hud.querySelectorAll<HTMLButtonElement>('[data-lights]'))
  b.addEventListener('click', () => {
    tank.lights = b.dataset.lights as Lights;
    updateHud();
  });
for (const b of hud.querySelectorAll<HTMLButtonElement>('[data-speed]'))
  b.addEventListener('click', () => {
    tank.speed = Number(b.dataset.speed);
    updateHud();
  });

const fmt = (v: number) => (v < 0.005 ? '0' : v < 10 ? v.toFixed(2) : v.toFixed(0));

const updateHud = () => {
  const w = tank.water;
  const day = Math.floor(tank.hours / 24) + 1;
  const hh = Math.floor(tank.hours % 24);
  const mm = Math.floor((tank.hours % 1) * 60);
  q('[data-clock]').textContent = `Day ${day} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  const light = lightLevel(tank);
  q('[data-light]').textContent = light > 0.5 ? 'Lights on' : light > 0 ? 'Dimming' : 'Lights off';
  for (const b of hud.querySelectorAll<HTMLButtonElement>('[data-lights]')) b.setAttribute('aria-pressed', String(b.dataset.lights === tank.lights));
  for (const b of hud.querySelectorAll<HTMLButtonElement>('[data-speed]')) b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === tank.speed));
  const readings = { nh3: w.nh3, no2: w.no2, no3: w.no3 };
  const limits: Record<'nh3' | 'no2' | 'no3', [number, number]> = { nh3: [0.1, 0.25], no2: [0.1, 0.25], no3: [30, 60] };
  for (const k of ['nh3', 'no2', 'no3'] as const) {
    q(`[data-tube="${k}"]`).style.background = tubeColor[k](readings[k]);
    const val = q(`[data-val="${k}"]`);
    val.textContent = `${fmt(readings[k])} ppm`;
    val.className = readings[k] > limits[k][1] ? 'bad' : readings[k] > limits[k][0] ? 'warn' : '';
  }
  const stock = stocking(tank);
  q('[data-stock]').textContent = `${Math.round(stock * 100)}%`;
  const sb = q('[data-stockbar]');
  sb.style.transform = `scaleX(${Math.min(1, stock)})`;
  sb.style.background = stock > 1 ? 'var(--bad)' : stock > 0.85 ? 'var(--warn)' : 'var(--accent)';
  const cover = algaeCover(tank);
  q('[data-algae]').textContent = `${Math.round(cover * 100)}%`;
  const ab = q('[data-algaebar]');
  ab.style.transform = `scaleX(${Math.min(1, cover)})`;
  ab.style.background = '#79a84a';
  const alive = tank.fish.filter((f) => f.mode !== 'dead');
  const fed = alive.length ? 1 - alive.reduce((s, f) => s + f.hunger, 0) / alive.length : 1;
  q('[data-fed]').textContent = alive.length ? (fed > 0.7 ? 'Well fed' : fed > 0.35 ? 'Peckish' : 'Hungry') : '–';
  const fb = q('[data-fedbar]');
  fb.style.transform = `scaleX(${fed})`;
  fb.style.background = fed > 0.35 ? 'var(--accent)' : 'var(--warn)';
  const kinds = new Set(alive.map((f) => f.sp)).size;
  q('[data-counts]').textContent = `${alive.length} fish of ${kinds} ${kinds === 1 ? 'kind' : 'kinds'} · ${tank.plants.length} plants`;
  q('[data-mini]').textContent = `NO₃ ${fmt(w.no3)} · NH₃ ${fmt(w.nh3)} · ${Math.round(stock * 100)}%`;
  if (selected) updateInfo();
};

const infoCanvas = el('canvas', { width: '520', height: '220' });
const showInfo = (f: Fish | null) => {
  selected = f;
  if (!f) {
    info.hidden = true;
    return;
  }
  const sp = species(f.sp);
  info.innerHTML = `<header><div><h2>${sp.name}</h2><div class="latin">${sp.latin}</div></div><button class="icon-btn" aria-label="Close">✕</button></header>`;
  info.append(infoCanvas);
  const body = el('div', { 'data-body': '' });
  info.append(body);
  const actions = el('div', { class: 'actions' });
  const net = el('button', { class: 'btn' }, 'Net it out');
  net.addEventListener('click', () => {
    if (selected) removeFish(selected);
  });
  actions.append(net);
  info.append(actions);
  info.querySelector('header button')!.addEventListener('click', () => showInfo(null));
  info.hidden = false;
  updateInfo();
};

const updateInfo = () => {
  const f = selected;
  if (!f) return;
  if (f.mode === 'dead' || !tank.fish.includes(f)) {
    showInfo(null);
    return;
  }
  const sp = species(f.sp);
  paintFish(infoCanvas, f.sp, f.variant, f.sex, { hp: f.hp, seed: f.seed % 1000 });
  const group = tank.fish.filter((o) => o.sp === f.sp && o.mode !== 'dead').length;
  const look = [sp.variants.length > 1 ? sp.variants[f.variant] : '', sp.sexed ? (f.sex === 'm' ? 'male' : 'female') : '', f.size < 0.7 ? 'juvenile' : '']
    .filter(Boolean)
    .join(', ');
  const body = info.querySelector('[data-body]')!;
  body.innerHTML = `<dl>
      ${look ? `<dt>Looks</dt><dd>${look}</dd>` : ''}
      <dt>Health</dt><dd>${hpLabel(f.hp)} <div class="bar"><i style="transform:scaleX(${Math.max(0, f.hp)});background:${f.hp > 0.6 ? 'var(--accent)' : f.hp > 0.3 ? 'var(--warn)' : 'var(--bad)'}"></i></div></dd>
      <dt>Hunger</dt><dd>${f.hunger < 0.35 ? 'Full' : f.hunger < 0.7 ? 'Peckish' : 'Hungry'}</dd>
      <dt>Swims</dt><dd>${sp.level}</dd>
      <dt>Group</dt><dd>${group} in tank${sp.school === 'none' ? '' : ` · likes ${sp.minGroup}+`}</dd>
      <dt>Bioload</dt><dd>${Math.round((bioloadOf(f) / CAPACITY) * 100)}% of the tank</dd>
    </dl><p>${sp.blurb}</p>`;
};

const removeFish = (f: Fish) => {
  tank.fish.splice(tank.fish.indexOf(f), 1);
  toast({ text: `Netted out a ${species(f.sp).name.toLowerCase()}.`, tone: 'info' });
  if (selected === f) showInfo(null);
};

const layout = () => {
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  const bottom = innerHeight - dock.getBoundingClientRect().top + 6;
  const wide = innerWidth > 1000;
  const top = wide ? 14 : hud.getBoundingClientRect().bottom + 6;
  if (wide) {
    const v = computeView(innerWidth - 270, innerHeight, top, bottom);
    v.ox += 260;
    view = v;
  } else {
    const v = computeView(innerWidth, innerHeight, top, bottom, pan);
    pan = Math.max(-v.spare, Math.min(v.spare, pan));
    view = v;
  }
};
addEventListener('resize', layout);
new ResizeObserver(layout).observe(dock);

const point = (e: PointerEvent) => {
  const r = canvas.getBoundingClientRect();
  return toWorld(view, e.clientX - r.left, e.clientY - r.top);
};

const releaseFish = (wx: number, wy: number) => {
  const sp = species(choice.fish);
  for (let i = 0; i < choice.count; i++) {
    const z = rand(120, 470);
    const p = unproject(wx, wy, z);
    const variant = choice.variant >= 0 ? choice.variant : Math.floor(Math.random() * sp.variants.length);
    const sex = sp.sexed ? (i % 2 === 0 ? 'm' : 'f') : 'm';
    const f = makeFish(tank, sp.id, p.x + rand(-40, 40), Math.max(SURF + 30, p.y + rand(-30, 30)), z, { variant, sex });
    tank.fish.push(f);
  }
  const after = stocking(tank);
  const have = tank.fish.filter((f) => f.sp === sp.id && f.mode !== 'dead').length;
  if (after > 1) toast({ text: `That takes the tank to ${Math.round(after * 100)}% stocked. Ammonia will start to climb.`, tone: 'warn' });
  else if (sp.school !== 'none' && have < sp.minGroup)
    toast({ text: `${sp.name}s feel exposed in a group of ${have}. They are happier with ${sp.minGroup} or more.`, tone: 'warn' });
  else if (sp.school === 'none' && have > 1 && (sp.id === 'gourami' || sp.id === 'pleco'))
    toast({ text: `Two ${sp.name.toLowerCase()}s may squabble over territory.`, tone: 'info' });
};

const placePlant = (wx: number, wy: number) => {
  const type = plantType(choice.plant);
  const add = (x: number, z: number, y: number) =>
    tank.plants.push({ id: tank.nextId++, type: type.id, x, z, y, mass: type.maxMass * type.start, seed: newSeed() });
  if (type.place === 'floating') {
    const p = unproject(wx, wy, 300);
    add(Math.max(40, Math.min(W - 40, p.x)), rand(100, 500), SURF);
    return;
  }
  if (type.place === 'epiphyte') {
    const d = decorAt(tank, wx, wy);
    if (d) {
      const z = Math.max(5, d.z - d.w * 0.15);
      const p = unproject(wx, wy, z);
      add(p.x, z, Math.min(subY(z), p.y + 6));
      return;
    }
  }
  const f = floorAt(wx, wy);
  if (!f) {
    toast({ text: 'Plant it in the sand along the bottom.', tone: 'info' });
    return;
  }
  add(f.x, f.z, subY(f.z));
  if (type.place === 'epiphyte') toast({ text: `${type.name} does best tied to rock or wood; buried, its rhizome can rot.`, tone: 'info' });
};

const placeDecor = (wx: number, wy: number) => {
  const f = floorAt(wx, wy);
  if (!f) {
    toast({ text: 'Rocks and wood go on the sand.', tone: 'info' });
    return;
  }
  const d = decorType(choice.decor);
  const k = [0.65, 1, 1.4][choice.size]!;
  tank.decor.push({ id: tank.nextId++, type: d.id, x: f.x, z: f.z, w: d.size[0] * k * rand(0.9, 1.1), h: d.size[1] * k * rand(0.85, 1.15), seed: newSeed() });
};

const feed = (wx: number) => {
  const z = rand(150, 420);
  const x = unproject(wx, SURF, z).x;
  const n = choice.food === 'flake' ? 16 : 8;
  for (let i = 0; i < n; i++) {
    const fz = Math.max(30, Math.min(DEPTH - 40, z + rand(-50, 50)));
    tank.food.push({
      x: Math.max(30, Math.min(W - 30, x + rand(-60, 60))),
      y: SURF + 3,
      z: fz,
      vy: 0,
      kind: choice.food,
      float: choice.food === 'flake' ? rand(14, 34) : 0,
      rest: -1,
      seed: Math.floor(Math.random() * 1000),
    });
  }
  if (tank.food.length > 220) toast({ text: 'That is a lot of food. Whatever the fish leave will rot into ammonia.', tone: 'warn' });
};

const scrape = (wx: number, wy: number) => {
  const front = subY(0);
  const col = (wx / W) * ALGAE_COLS;
  const row = ((wy - SURF + 10) / (front - SURF + 20)) * ALGAE_ROWS;
  const rad = 4;
  for (let r = Math.floor(row - rad); r <= row + rad; r++) {
    if (r < 0 || r >= ALGAE_ROWS) continue;
    for (let c = Math.floor(col - rad * 2); c <= col + rad * 2; c++) {
      if (c < 0 || c >= ALGAE_COLS) continue;
      const d = Math.hypot((c - col) / 2, r - row);
      if (d > rad) continue;
      const i = r * ALGAE_COLS + c;
      tank.algae[i] = tank.algae[i]! * (0.35 + 0.5 * (d / rad));
    }
  }
};

let lastVac = 0;
const vacuum = (wx: number, wy: number, dt: number) => {
  const f = floorAt(wx, wy);
  if (!f) return;
  tank.specks = tank.specks.filter((s) => Math.hypot(s.x - f.x, (s.z - f.z) * 1.4) > 55);
  tank.food = tank.food.filter((s) => s.rest < 0 || Math.hypot(s.x - f.x, (s.z - f.z) * 1.4) > 55);
  const frac = Math.min(0.5 - vacuumed, dt * 0.012);
  if (frac > 0) {
    waterChange(tank, frac);
    vacuumed += frac;
  }
  if (performance.now() - lastVac > 300) {
    lastVac = performance.now();
    updateHint();
  }
};

const removeAt = (wx: number, wy: number) => {
  const f = fishAt(tank, wx, wy);
  if (f) {
    removeFish(f);
    return;
  }
  const p = plantAt(tank, wx, wy);
  if (p) {
    tank.plants.splice(tank.plants.indexOf(p), 1);
    return;
  }
  const d = decorAt(tank, wx, wy);
  if (d) tank.decor.splice(tank.decor.indexOf(d), 1);
};

canvas.addEventListener('pointerdown', (e) => {
  menu.hidden = true;
  const { x, y } = point(e);
  pointer = { x, y, inside: true, down: true };
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    // Synthetic or already-released pointers can't be captured.
  }
  if (tool === 'look') {
    const f = fishAt(tank, x, y);
    if (f) showInfo(f);
    else drag = { x: e.clientX, pan, moved: false };
  } else if (tool === 'fish') {
    if (y < SURF || y > subY(0) || x < 0 || x > W) toast({ text: 'Release them into the water.', tone: 'info' });
    else releaseFish(x, y);
  } else if (tool === 'plants') placePlant(x, y);
  else if (tool === 'decor') placeDecor(x, y);
  else if (tool === 'feed') {
    if (x > 0 && x < W) feed(x);
  } else if (tool === 'scrape') scrape(x, y);
  else if (tool === 'vacuum') vacuumed = 0;
  else if (tool === 'remove') removeAt(x, y);
});
canvas.addEventListener('pointermove', (e) => {
  const { x, y } = point(e);
  pointer.x = x;
  pointer.y = y;
  pointer.inside = true;
  if (drag && Math.abs(e.clientX - drag.x) > 8) {
    drag.moved = true;
    pan = drag.pan + (e.clientX - drag.x);
    layout();
  }
  if (pointer.down && tool === 'scrape') scrape(x, y);
  if (tool === 'look') canvas.style.cursor = fishAt(tank, x, y) ? 'pointer' : 'default';
});
const up = () => {
  if (pointer.down && tool === 'vacuum' && vacuumed > 0.005)
    toast({ text: `Siphoned the sand and changed ${Math.round(vacuumed * 100)}% of the water.`, tone: 'good' });
  if (drag && !drag.moved && tool === 'look') {
    const { x, y } = pointer;
    if (y > SURF && y < subY(0) && x > 0 && x < W) startle(tank, unproject(x, y, 250).x, unproject(x, y, 250).y);
  }
  drag = null;
  pointer.down = false;
  updateHint();
};
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('pointerleave', () => (pointer.inside = false));
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    setTool('look');
    showInfo(null);
  }
});

const ghost = (g: CanvasRenderingContext2D, time: number) => {
  if (!pointer.inside) return;
  const { x, y } = pointer;
  g.save();
  if (tool === 'plants' || tool === 'decor') {
    const type = tool === 'plants' ? plantType(choice.plant) : null;
    let at: { x: number; y: number; s: number } | null = null;
    if (type?.place === 'floating') at = { x, y: project(0, SURF, 300).y, s: project(0, SURF, 300).s };
    else {
      const d = type?.place === 'epiphyte' ? decorAt(tank, x, y) : null;
      if (d) at = { x, y: y + 6, s: project(d.x, 0, d.z).s };
      else {
        const f = floorAt(x, y);
        if (f) at = project(f.x, subY(f.z), f.z);
      }
    }
    if (at) {
      g.globalAlpha = 0.55;
      g.translate(at.x, at.y);
      g.scale(at.s, at.s);
      if (type) drawPlant(g, { id: 0, type: type.id, x: 0, z: 0, y: at.y, mass: type.maxMass * type.start, seed: 99 }, time);
      else {
        const d = decorType(choice.decor);
        const k = [0.65, 1, 1.4][choice.size]!;
        drawDecor(g, { id: -1, type: d.id, x: 0, z: 0, w: d.size[0] * k, h: d.size[1] * k, seed: 99 }, 0);
      }
    }
  } else if (tool === 'fish') {
    const sp = species(choice.fish);
    const s = project(0, 0, 300).s;
    g.globalAlpha = 0.6;
    g.translate(x, y);
    const L = sp.lengthCm * UNITS_PER_CM * s;
    g.scale(L, L);
    sp.draw(g, { variant: Math.max(0, choice.variant), sex: 'm', phase: time * 6, hp: 1, pale: 0, t: time, seed: 3 });
  } else if (tool === 'feed') {
    g.translate(x, SURF - 34);
    g.fillStyle = 'rgba(240,240,235,0.85)';
    g.beginPath();
    g.roundRect(-14, -26, 28, 34, 4);
    g.fill();
    g.fillStyle = '#d0482a';
    g.fillRect(-14, -12, 28, 12);
    g.fillStyle = '#e8e8e2';
    g.fillRect(-16, -32, 32, 8);
  } else if (tool === 'scrape') {
    g.translate(x, y);
    g.rotate(-0.5);
    g.fillStyle = 'rgba(230,240,240,0.85)';
    g.fillRect(-36, -6, 72, 12);
    g.fillStyle = '#2f3a40';
    g.fillRect(-10, 6, 20, 70);
  } else if (tool === 'vacuum') {
    const f = floorAt(x, y);
    const p = f ? project(f.x, subY(f.z), f.z) : { x, y, s: 1 };
    const w = 46 * p.s;
    g.fillStyle = 'rgba(220,235,240,0.18)';
    g.strokeStyle = 'rgba(230,245,250,0.6)';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(p.x - w / 2, p.y - 150 * p.s, w, 150 * p.s, 6);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(p.x, p.y - 150 * p.s);
    g.lineTo(p.x, -20);
    g.lineWidth = 9 * p.s;
    g.strokeStyle = 'rgba(200,220,225,0.45)';
    g.stroke();
    if (pointer.down && f) {
      g.fillStyle = 'rgba(120,90,50,0.6)';
      for (let i = 0; i < 6; i++) g.fillRect(p.x - 6 + Math.random() * 12, p.y - Math.random() * 140 * p.s, 3, 3);
    }
  } else if (tool === 'remove') {
    g.translate(x, y);
    g.strokeStyle = 'rgba(240,240,235,0.9)';
    g.lineWidth = 2.5;
    g.beginPath();
    g.ellipse(0, 0, 34, 26, 0, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(240,240,235,0.45)';
    g.beginPath();
    for (let i = -30; i <= 30; i += 10) {
      g.moveTo(i, -24);
      g.lineTo(i, 24);
      g.moveTo(-32, i * 0.8);
      g.lineTo(32, i * 0.8);
    }
    g.stroke();
    g.strokeStyle = '#7a5a3a';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(26, 18);
    g.lineTo(80, 70);
    g.stroke();
  }
  g.restore();
};

const cursorFor: Record<Tool, string> = {
  look: 'default',
  fish: 'none',
  plants: 'crosshair',
  decor: 'crosshair',
  feed: 'none',
  scrape: 'none',
  vacuum: 'none',
  remove: 'none',
};

let time = 0;
let last = performance.now();
let hudT = 0;
let saveT = 0;
const events: SimEvent[] = [];
const deaths: SimEvent[] = [];
let deathT = 0;

const frame = (now: number) => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  const hours = (dt * tank.speed) / 15;
  simulate(tank, hours, events);
  updateFood(tank, dt, time);
  updateFish(tank, dt, time, lightLevel(tank));
  if (pointer.down && tool === 'vacuum') vacuum(pointer.x, pointer.y, dt);
  while (events.length) {
    const e = events.shift()!;
    if (e.death) {
      deaths.push(e);
      deathT ||= 1.5;
    } else toast(e);
  }
  if (deathT > 0 && (deathT -= dt) <= 0) {
    deathT = 0;
    if (deaths.length === 1) toast(deaths[0]!);
    else if (deaths.length > 1) {
      const causes = [...new Set(deaths.map((d) => d.death))].join(', ');
      toast({ text: `${deaths.length} fish died (${causes}).`, tone: 'bad' });
    }
    deaths.length = 0;
  }
  if (tool !== 'look') canvas.style.cursor = cursorFor[tool];
  render(ctx, innerWidth, innerHeight, tank, view, time, lightLevel(tank), { selected, ghost: (g) => ghost(g, time) });
  hudT -= dt;
  if (hudT <= 0) {
    hudT = 0.25;
    updateHud();
  }
  saveT -= dt;
  if (saveT <= 0) {
    saveT = 10;
    save(tank);
  }
  requestAnimationFrame(frame);
};

addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') save(tank);
  last = performance.now();
});
addEventListener('pagehide', () => save(tank));

if (import.meta.env.DEV) Object.assign(window, { debugTank: () => tank });

setTool('look');
updateHud();
layout();
requestAnimationFrame(frame);
setTimeout(() => {
  for (const e of startup.slice(0, 4)) toast(e);
}, 300);
