'use strict';
/* ===== BrawlTank – Spiellogik ===== */
const V = { cw: 0, ch: 0, sc0: 1, dpr: 1, hudT: 0, hudB: 0 };
const S = {
  players: [], beams: [], projectiles: [], particles: [], fires: [], planes: [], timers: [], texts: [], blasts: [], fx: [], props: [], scorch: [], clouds: [],
  phase: 'idle', demo: false, W: 850, h: null, wind: 0, cur: null, time: 0, shake: 0, flash: 0, terrainDirty: true, theme: THEMES[0],
};

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rad = d => d * Math.PI / 180;
const pick = a => a[(Math.random() * a.length) | 0];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; }

function groundAt(x) {
  x = clamp(x, 0, S.W); const i = x | 0, f = x - i;
  const a = S.h[i], b = S.h[Math.min(S.W, i + 1)];
  return a + (b - a) * f;
}
function tankGround(x) { return Math.min(groundAt(x - 4), groundAt(x), groundAt(x + 4)); }

/* ---------- Match / Runde ---------- */
// Nur die ausgelosten Rollen landen im Spielstand. Die Aufstellung behält „Zufall“.
function drawPersonalities(players, previous = []) {
  const fixed = players.map(p => p.ai && Object.hasOwn(AI_TYPES, p.personality) ? p.personality : null);
  const pool = Object.keys(AI_TYPES).filter(id => !fixed.includes(id));
  const result = fixed.slice();
  function assign(i) {
    if (i === players.length) return true;
    if (!players[i].ai || players[i].personality !== 'random') return assign(i + 1);
    for (const id of shuffle(pool.slice())) {
      if (id === previous[i] || result.includes(id)) continue;
      result[i] = id;
      if (assign(i + 1)) return true;
      result[i] = null;
    }
    return false;
  }
  assign(0);
  return result;
}
function allied(a, b) { return !!a?.team && a.team === b?.team; }
function teamName(p) { return (p.team ? '[' + p.team + '] ' : '') + p.name.toUpperCase(); }
function teamResult() {
  if (!S.players[0].team) return null;
  const teams = ['A', 'B'].map(id => {
    const members = S.players.filter(p => p.team === id);
    return { id, wins: members[0].wins, score: members.reduce((sum,p) => sum + p.score, 0) };
  });
  const [a,b] = teams;
  const diff = a.wins - b.wins || a.score - b.score;
  return { winner: diff > 0 ? 'A' : diff < 0 ? 'B' : null, tally: 'A ' + a.wins + ' : ' + b.wins + ' B' };
}
function newMatch(cfg, defer, previous) {
  const roles = drawPersonalities(cfg.players, previous);
  S.cfg = cfg; S.demo = !!cfg.demo; S.resumed = false; S.round = 0; S.rounds = cfg.rounds;
  S.players = cfg.players.map((p, i) => ({
    id: i, team: p.team || null, personality: roles[i], name: p.name, country: p.country, por: p.por === undefined ? i % 8 : p.por, ai: p.ai, color: p.color, model: TANKS.find(t => t.id === p.model) || TANKS[0],
    money: cfg.money, score: 0, kills: 0, dmgTotal: 0, wins: 0, inv: { fuel: 50, he75: 99 },
  }));
  if (S.demo) S.players.forEach(p => Object.assign(p.inv, { he88: 9, katjuscha: 3, napalm: 3, cluster: 3, v2: 2, airstrike: 2, roller: 3, bunker: 3, hail: 2 }));
  if (defer) {                                              // erst ins Depot, dann die erste Runde
    for (const k of ['projectiles', 'planes', 'timers', 'blasts', 'beams']) S[k].length = 0;
    S.cur = null; S.phase = 'idle'; S.liqSrc = []; return;
  }
  startRound();
}

/* Arsenal „Alles“: jede Runde volle Munition, Abwehr bleibt knapp – sonst wird niemand mehr zerstört */
function stockAll() { S.players.forEach(p => WEAPON_LIST.forEach(w => { if (w.price > 0) p.inv[w.id] = w.id === 'fuel' ? 200 : w.id === 'auto' ? 0 : w.kind === 'item' || w.kind === 'passive' || w.kind === 'toggle' ? 2 : 99; })); }

/* Geländegenerator: Mittelpunktverschiebung + Landschaftstyp – schroffe Silhouetten mit großem Höhenunterschied */
const LANDFORMS = ['berge', 'berge', 'huegel', 'tafel', 'schlucht', 'gipfel', 'hang'];
function genTerrain() {
  const W = S.W, n = W + 1, ro = clamp(S.theme.rough, .75, 1.1);
  const type = S.cfg.terrain === 'flat' || LANDFORMS.includes(S.cfg.terrain) ? S.cfg.terrain : pick(LANDFORMS);
  S.landform = type;
  let size = 1; while (size < W) size *= 2;
  const a = new Float32Array(size + 1), rough = type === 'huegel' ? .42 : type === 'berge' ? .58 : .5;
  a[0] = rnd(-1, 1); a[size] = rnd(-1, 1);
  for (let step = size, amp = 1.6; step > 1; step /= 2, amp *= rough)
    for (let i = step / 2; i < size; i += step) a[i] = (a[i - step / 2] + a[i + step / 2]) / 2 + rnd(-1, 1) * amp;
  const off = ((size - W) * Math.random()) | 0, v = new Float32Array(n);
  const norm = () => { let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { lo = Math.min(lo, v[i]); hi = Math.max(hi, v[i]); } for (let i = 0; i < n; i++) v[i] = (v[i] - lo) / (hi - lo || 1); };
  for (let i = 0; i < n; i++) v[i] = a[i + off];
  norm();
  const dir = Math.random() < .5 ? 1 : -1, steps = 3 + ((Math.random() * 3) | 0);
  for (let i = 0; i < n; i++) {
    const u = i / W, c = Math.abs(u * 2 - 1); let y = v[i];
    if (type === 'berge') y = Math.pow(y, 1.35);
    else if (type === 'tafel') { const q = y * steps, f = q - Math.floor(q), e = clamp((f - .38) / .24, 0, 1); y = (Math.floor(q) + e * e * (3 - 2 * e)) / steps; }
    else if (type === 'schlucht') y = y * .45 + .75 * Math.pow(c, 1.6);
    else if (type === 'gipfel') y = y * .45 + .8 * Math.pow(1 - c, 1.3);
    else if (type === 'hang') y = y * .55 + .7 * (dir > 0 ? u : 1 - u);
    v[i] = y;
  }
  norm();
  const low = type === 'flat' ? 410 : rnd(505, 535), high = low - (type === 'flat' ? 28 : (low - rnd(185, 240)) * ro), h = new Float32Array(n);
  for (let pass = type === 'flat' ? 15 : type === 'berge' ? 2 : type === 'huegel' ? 8 : 4; pass-- > 0;) {
    let prev = v[0];
    for (let i = 1; i < W; i++) { const cur = v[i]; v[i] = (prev + cur * 2 + v[i + 1]) / 4; prev = cur; }
  }
  for (let i = 0; i < n; i++) h[i] = low + (high - low) * v[i];
  S.h = h;
}

function startRound() {
  S.round++;
  const want = S.cfg.theme;
  S.theme = THEMES.find(t => t.id === want) || THEMES[(S.round - 1 + (S.themeSeed || 0)) % THEMES.length];
  S.W = TABLET ? tabletWorldW() : 1100 + 180 * S.players.length;
  S.dirty = null;
  genTerrain();
  S.liq = new Float32Array(S.W + 1); S.liqSrc = []; S.liqOn = false; S.liqA = 1e9; S.liqB = -1e9; S.liqT = 0;
  if (S.cfg.unlimited) stockAll();
  S.walls = (S.cfg.walls | 0) === 4 ? (Math.random() * 4) | 0 : S.cfg.walls | 0;
  S.traces = []; S.viewer = S.players.find(p => !p.ai)?.id; S.dry = 0; S.players.forEach(p => { p.drone = null; });
  for (const k of ['projectiles', 'particles', 'fires', 'planes', 'timers', 'texts', 'blasts', 'fx', 'scorch', 'beams']) S[k].length = 0;
  const n = S.players.length, slots = shuffle(S.players.map((_, i) => i));
  const xs = []; for (let gap = (S.W - 120) / n * .5; xs.length < n; gap *= .9) { xs.length = 0; for (let k = 0; k < 400 && xs.length < n; k++) { const x = Math.round(rnd(60, S.W - 60)); if (xs.every(q => Math.abs(q - x) >= gap)) xs.push(x); } }
  S.players.forEach((p, i) => {
    p.x = xs[i];
    const gy = S.h[p.x];
    for (let x = p.x - 10; x <= p.x + 10; x++) if (x >= 0 && x <= S.W) S.h[x] = gy + (S.h[x] - gy) * clamp((Math.abs(x - p.x) - 7) / 3, 0, 1);
    Object.assign(p, {
      y: gy, vy: 0, hp: 100, alive: true, rival: null, revengeId: null, learned: null, mag: 0, magMax: 0, shield: 0, angle: p.x < S.W / 2 ? 55 : 125, power: 60, weapon: 'he75',
      falling: false, dying: 0, wreck: false, burn: 0, tilt: 0, recoil: 0, roundDmg: 0, roundKills: 0, lastHitBy: null, chuting: false, smokeT: 0,
    });
  });
  if (!S.demo) S.players.forEach(p => {                    // Gefechtsautomatik: Schutz steht, bevor der erste Schuss fällt
    if (!(p.inv.auto > 0)) return;
    const a = equip(p, 'shield3') || equip(p, 'shield2') || equip(p, 'shield'), b = equip(p, 'drone');
    const field = equip(p, 'mag2') || equip(p, 'mag');
    if (a || b || field) p.inv.auto--;
  });
  // Deko
  S.props.length = 0;
  for (let i = 0, c = Math.round(S.W / 42); i < c; i++) {
    const x = rnd(15, S.W - 15);
    if (S.players.some(p => Math.abs(p.x - x) < 18) || Math.abs(groundAt(x + 4) - groundAt(x - 4)) > 9) continue;
    const type = pick(S.theme.props); S.props.push({ x, y: groundAt(x), type, hu: PROP_SIZE[type][0], sink: PROP_SIZE[type][1], s: rnd(.8, 1.2), flip: Math.random() < .5 });
  }
  const wm = [0, 5, 10][S.cfg.wind];
  S.wind = wm ? Math.round(rnd(-wm, wm)) : 0;
  { const n = S.players.length, k = S.demo ? 0 : (S.round - 1) % n; S.order = S.players.map((_, i) => (i + k) % n); }   // feste Folge, jede Runde beginnt der Nächste
  S.turnPos = -1; S.cur = null;
  S.phase = 'intro'; S.flash = 0; S.shake = 0; S.terrainDirty = true;
  S.timers.push({ t: S.demo ? .5 : 1.6, fn: nextTurn });
  CAM.focusX = S.W / 2; snapCamera();
  X.onRoundStart(); UI.onRoundStart(); if (!S.demo) S.timers.push({ t: 2.2, fn: () => X.announceWeather() });
}

const DEAD_HP = 20;                                         // Panzerung = größte Ladung; unter 20 ist der Panzer zerstört
const maxPower = p => Math.round(clamp(p.hp, 0, 100));
function nextTurn(inVolley) {
  const wm = [0, 5, 10][S.cfg.wind];
  if (inVolley !== true) { if (wm && !S.cfg.windFix) S.wind = Math.round(clamp(S.wind + rnd(-wm * .35, wm * .35), -wm, wm)); S.players.forEach(q => q.lock = null); }
  let p, guard = 0;
  if (S.cfg.sync) p = S.order.map(i => S.players[i]).find(q => q.alive && !q.lock);
  else do { S.turnPos = (S.turnPos + 1) % S.order.length; p = S.players[S.order[S.turnPos]]; } while (!p.alive && ++guard < 20);
  if (!p) return;
  if (!p.ai) S.viewer = p.id;
  S.cur = p; S.phase = 'aim'; S.settleT = 0;
  // Ohne nutzbare Munition darf ein Zug nicht hängen bleiben.
  if (!ammo(p, p.weapon)) {
    const next = WEAPON_LIST.find(w => !['item', 'toggle', 'passive'].includes(w.kind) && ammo(p, w.id));
    if (!next) p.inv.he75 = 1;
    p.weapon = next ? next.id : 'he75';
  }
  p.power = Math.min(p.power, maxPower(p));
  if (p.ai) aiPlan(p);
  CAM.focusX = clamp(p.x + (p.angle > 90 ? -1 : 1) * 50, 0, S.W);
  UI.onTurn(p);
  if (inVolley !== true) X.onTurn(p);
}

function ammo(p, id) { return id === 'he75' && S.cfg.unlimited ? Infinity : (p.inv[id] || 0); }

/* ---------- Geometrie ---------- */
function pivotLocal(m) { const s = SPRITE_META.tanks[m.id], u = m.L / s.w; return { x: (s.px - s.w / 2) * u, y: (s.py - s.h) * u + SINK }; }
function gunLen(m) { const s = SPRITE_META.tanks[m.id]; return s.glen * m.L / s.w; }
function pivotWorld(p, angle = p.angle) {
  const f = angle > 90 ? -1 : 1, pl = pivotLocal(p.model), lx = f * pl.x, ly = pl.y, c = Math.cos(p.tilt), s = Math.sin(p.tilt);
  return { x: p.x + lx * c - ly * s, y: p.y + lx * s + ly * c };
}
function muzzlePos(p, angle = p.angle) {
  const pv = pivotWorld(p, angle), a = rad(angle), l = gunLen(p.model);
  return { x: pv.x + Math.cos(a) * l, y: pv.y - Math.sin(a) * l };
}

/* ---------- Feuern ---------- */
function fire(p) {
  if (S.phase !== 'aim' || p !== S.cur) return;
  const w = WEAPONS[p.weapon];
  if (ammo(p, w.id) !== Infinity) p.inv[w.id]--;
  if (S.cfg.trace === 4 || S.cfg.trace === 2) {
    S.traces = S.traces.filter(tr => tr.style || tr.player !== p.id);
  }
  S.dry = (S.dry || 0) + 1;
  p.power = Math.min(p.power, maxPower(p)); UI.onFire(p); X.onShot(p);
  if (S.cfg.sync) {                                         // Salve: erst legen alle fest, dann feuern alle zugleich
    p.lock = w;
    if (S.players.some(q => q.alive && !q.lock)) { nextTurn(true); return; }
    S.phase = 'firing'; S.settleT = 0;
    S.order.map(i => S.players[i]).filter(q => q.lock).forEach((q, i) => S.timers.push({ t: i * .3, fn: () => shoot(q, q.lock) }));
    return;
  }
  S.phase = 'firing'; S.settleT = 0;
  shoot(p, w);
}
function shoot(p, w) {
  if (!p.alive) return;
  if (Math.random() < .4) floatText(p.x, p.y - 44, '„' + pick(TAUNT_FIRE) + '“', '#fff');
  if (w.kind === 'laser') { fireLaser(p, w); return; }
  if (w.kind === 'ring') { fireRing(p, w); return; }
  const n = w.salvo || 1;
  for (let i = 0; i < n; i++) S.timers.push({ t: i * .14, fn: () => launch(p, w, n > 1, i === 0) });
}

/* Rundumschlag: Druckwelle wächst langsam um den eigenen Panzer. Fester Radius, das Gelände bleibt stehen */
function fireRing(p, w) {
  explode(p.x, p.y - 5, w.r, 1, p, { immune: p, noCrater: true, scale: RING_SCALE, g: 1.5 });
  for (let i = 0; i < 40; i++) { const a = rnd(0, Math.PI * 2); addP('spark', p.x, p.y - 5, Math.cos(a) * rnd(60, 190), Math.sin(a) * rnd(60, 190), rnd(.5, 1.3), 1); }
  S.flash = Math.max(S.flash, .25); p.recoil = .6;
}

/* Hochenergielaser: gerader Strahl ohne Wind und Schwerkraft, brennt einen Kanal ins Gelände */
function fireLaser(p, w) {
  const a = rad(p.angle), dx = Math.cos(a), dy = -Math.sin(a), m = muzzlePos(p), range = 80 + p.power * 6.2, hit = new Set(), wl = S.walls;
  let x = m.x, y = m.y, sx = x, sy = y, burn = 0, ux = dx; const segs = [];
  for (let d = 0; d < range && burn < 240; d += 2) {
    x += ux * 2; y += dy * 2;
    if (x < 0 || x > S.W) {
      if (wl === 1) { ux = -ux; x = clamp(x, 0, S.W); segs.push([sx, sy, x, y]); sx = x; sy = y; }
      else if (wl === 2) { segs.push([sx, sy, x, y]); x += x < 0 ? S.W : -S.W; sx = x; sy = y; }
      else if (wl === 3) { x = clamp(x, 0, S.W); for (let i = 0; i < 14; i++) addP('spark', x, y, rnd(-110, 110), rnd(-110, 110), rnd(.3, .7), 1); break; }
      else break;
    }
    if (y > FLOOR || y < -400) break;
    if (y >= groundAt(x)) { carve(x, y, w.r); burn += 2; if (d % 8 === 0) { addP('fire', x, y, rnd(-20, 20), rnd(-50, -10), rnd(.2, .5), rnd(2, 4)); addP('smoke', x, y - 2, rnd(-6, 6), rnd(-40, -15), rnd(.6, 1.4), rnd(2, 4)); } }
    for (const t of S.players) {
      if (!t.alive || t === p || hit.has(t)) continue;
      const ex = (x - t.x) / 12, ey = (y - (t.y - 5)) / 6.5;
      if (ex * ex + ey * ey < 1) { hit.add(t); damage(t, w.dmg, p); for (let i = 0; i < 14; i++) addP('spark', x, y, rnd(-110, 110), rnd(-110, 110), rnd(.3, .7), 1); }
    }
  }
  segs.push([sx, sy, x, y]);
  SFX.laser(); S.beams.push({ segs, t: 0, dur: .7 }); S.timers.push({ t: .8, fn: () => { } });
  p.recoil = .4; S.flash = Math.max(S.flash, .15);
  SFX.tone(.6, 1900, 240, .5, 'sawtooth'); SFX.noise(.5, 6000, 1500, .3, 'highpass'); haptic('medium');
}

function launch(p, w, spread, lead) {
  if (!p.alive) return;
  const ang = p.angle + (spread ? rnd(-2.2, 2.2) : 0), a = rad(ang), v = p.power * (spread ? rnd(.95, 1.05) : 1) * VEL_K;
  const m = muzzlePos(p, ang);
  S.projectiles.push({ x: m.x, y: m.y, vx: Math.cos(a) * v, vy: -Math.sin(a) * v, w, owner: p, t: 0, trail: 0, tail: [], lead, trT: 0 });
  p.recoil = 1;
  for (let i = 0; i < 10; i++) addP('fire', m.x, m.y, Math.cos(a) * rnd(20, 90) + rnd(-15, 15), -Math.sin(a) * rnd(20, 90) + rnd(-15, 15), rnd(.1, .25), rnd(2, 4));
  for (let i = 0; i < 6; i++) addP('smoke', m.x, m.y, Math.cos(a) * rnd(5, 30), -Math.sin(a) * rnd(5, 30) - 5, rnd(.5, 1.1), rnd(2, 4));
  w.rocket ? SFX.rocket() : SFX.shot(w.big);
  haptic(w.big ? 'heavy' : 'medium');
}

/* ---------- Partikel ---------- */
function addP(type, x, y, vx, vy, life, size, color) {
  if (S.particles.length > 1400) return;
  S.particles.push({ type, x, y, vx, vy, life, max: life, size, color });
}
function floatText(x, y, txt, color) { S.texts.push({ x, y, txt, color, t: 0 }); }

/* ---------- Gelände ---------- */
function carve(cx, cy, r) {
  const W = S.W, h = S.h;
  for (let i = Math.max(0, Math.ceil(cx - r)); i <= Math.min(W, Math.floor(cx + r)); i++) {
    const dx = i - cx, c = Math.sqrt(r * r - dx * dx), top = cy - c, bot = cy + c;
    if (h[i] >= bot) continue;
    if (h[i] >= top) h[i] = bot; else h[i] += 1.8 * c;   // überhängende Erde sackt nach
    if (h[i] > FLOOR) h[i] = FLOOR;
  }
  markDirty(cx - r, cx + r);
}
function addDirt(cx, cy, r) {
  for (let i = Math.max(0, Math.ceil(cx - r)); i <= Math.min(S.W, Math.floor(cx + r)); i++) {
    const dx = i - cx, c = Math.sqrt(r * r - dx * dx);
    S.h[i] = Math.max(120, S.h[i] - c * 1.25);
  }
  markDirty(cx - r, cx + r);
}

/* ---------- Explosion & Schaden ---------- */
function explode(x, y, r, dmg, owner, opt = {}) {
  S.scorch.push({ x, y, r: r * 1.25 }); if (S.scorch.length > 60) S.scorch.shift();
  // Der Feuerball dehnt sich aus: Krater und Druckwelle wachsen, Schaden trifft, sobald die Front den Panzer erreicht
  const a = Math.max(0, Math.floor(x - r) - 1), b = Math.min(S.W, Math.ceil(x + r) + 1), g = opt.g || .2 + r * .0085;
  S.blasts.push({ x, y, r, t: 0, g, dur: g + .3, rc: 0, dmg, owner, hit: new Set(), a, base: S.h.slice(a, b + 1), nuke: opt.nuke, immune: opt.immune, noCrater: opt.noCrater, scale: opt.scale || 1 });
  for (const t of S.players) if (t.drone && (owner === t || !allied(t, owner)) && t !== opt.immune && Math.hypot(t.drone.x - x, t.drone.y - y) < r + 6) droneDown(t);
  S.fx.push(opt.nuke ? { x, y, r, t: 0, dur: 6.5, nuke: true } : { x, y, r, t: 0, dur: .95 + r * .012, flip: Math.random() < .5 });
  const n = Math.min(50, 8 + r * .8), soil = S.theme.soil;
  for (let i = 0; i < n; i++) {
    const a = rnd(0, Math.PI * 2), sp = rnd(.2, 1) * (40 + r * 3);
    if (i % 4 === 0) addP('fire', x + Math.cos(a) * r * .3, y + Math.sin(a) * r * .3, Math.cos(a) * sp * .5, Math.sin(a) * sp * .5 - 20, rnd(.25, .6), rnd(r * .12, r * .3));
    if (i % 5 === 0) addP('smoke', x + rnd(-r, r) * .6, y + rnd(-r, r) * .5, rnd(-18, 18), rnd(-45, -8), rnd(1, 2.4), rnd(r * .18, r * .4));
    addP('debris', x, y, Math.cos(a) * sp, -Math.abs(Math.sin(a)) * sp * 1.3, rnd(.7, 1.8), rnd(.6, 1.7), pick(soil));
    if (i % 3 === 0) addP('spark', x, y, Math.cos(a) * sp * 1.6, Math.sin(a) * sp * 1.6 - 40, rnd(.3, .8), 1);
  }
  S.shake = Math.max(S.shake, Math.min(22, r * .22));
  if (!opt.silent) { SFX.boom(r); if (r >= 30) SFX.slide(); }
  haptic(r > 40 ? 'heavy' : r > 22 ? 'medium' : 'light');
  X.onExplode(x, y, r);
}

function damage(t, amt, owner, pierce) {
  if (owner !== t && allied(owner, t)) return;
  if (!t.alive || t.dying) return;
  amt = Math.round(amt); if (amt <= 0) return;
  if (t.shield > 0 && pierce) { t.shield = 0; floatText(t.x, t.y - 34, 'PANZERUNG ZERSTÖRT', '#ffd45c'); }
  if (t.shield > 0) {                                       // Panzerung schluckt einen festen Anteil jedes Treffers, bis sie verbraucht ist
    const a = Math.min(amt * t.shFrac, t.shield); t.shield -= a; if (a > 2) SFX.clang(); amt = Math.round(amt - a);
    if (t.shield < 20) { t.shield = 0; floatText(t.x, t.y - 34, 'PANZERUNG ZERSTÖRT', '#ffd45c'); }
    else floatText(t.x, t.y - 26, 'PANZERUNG −' + Math.round(a), '#ffd45c');
    if (amt <= 0) return;
  }
  amt = Math.min(amt, t.hp); t.hp -= amt; X.onDamage(t, amt, owner);
  floatText(t.x + rnd(-6, 6), t.y - 22, '−' + amt, '#ff5a44');
  if (owner) {
    if (owner !== t) {
      t.revengeId = owner.id;
      if (owner.personality === 'learner') owner.learned = owner.weapon;
    }
    t.lastHitBy = owner;
    if (owner !== t) { S.dry = 0; earn(owner, amt * 100); owner.roundDmg += amt; owner.dmgTotal += amt; }
  }
  if (t.hp < DEAD_HP) { t.dying = .45; X.onLethal(t); }
}
function earn(p, m) { p.money = Math.max(0, p.money + m); p.score += m; }
const bounty = t => t.ai ? [0, 10000, 20000, 30000][t.ai] : 40000;   // Kopfgeld nach Stärke des Gegners

function killTank(t) {
  t.alive = false; t.dying = 0; t.hp = 0; SFX.wreck();
  const k = t.lastHitBy, lead = X.leader() === t;
  X.onKill(t, k);
  if (lead && k && k !== t && k.alive !== undefined) { earn(k, 20000); floatText(k.x, k.y - 58, 'KOPFGELD FÜHRENDER +20.000', '#ffd45c'); }
  if (k && k !== t && k.alive !== undefined) { const b = bounty(t); earn(k, b); k.kills++; k.roundKills++; floatText(k.x, k.y - 34, 'ABSCHUSS +' + fmt(b), '#ffd45c'); }
  else if (k === t) { earn(t, -10000); floatText(t.x, t.y - 34, 'EIGENTOR −10.000', '#ff5a44'); }
  if (Math.random() < .6) floatText(t.x, t.y - 44, '„' + pick(TAUNT_DIE) + '“', '#fff');
  const fate = Math.random();                               // Abgang: normale Detonation, Munitionsbrand oder auslaufender Treibstoff
  if (fate < .6) explode(t.x, t.y - 4, 28, 26, k);
  else if (fate < .8) { explode(t.x, t.y - 4, 46, 42, k); floatText(t.x, t.y - 56, 'MUNITIONSBRAND', '#ffb34a'); }
  else { explode(t.x, t.y - 4, 22, 20, k); pourNapalm(t.x, 520, k); SFX.burn(); floatText(t.x, t.y - 56, 'TREIBSTOFF BRENNT', '#ffb34a'); }
  for (let i = 0; i < 24; i++) addP('debris', t.x, t.y - 6, rnd(-120, 120), rnd(-220, -60), rnd(1, 2.2), rnd(1, 2.4), i % 3 ? '#222' : t.color);
  S.shake = Math.max(S.shake, 12);
}

/* ---------- Update ---------- */
function update(dt) {
  S.time += dt;
  for (let i = S.timers.length - 1; i >= 0; i--) { const tm = S.timers[i]; if ((tm.t -= dt) <= 0) { S.timers.splice(i, 1); tm.fn(); } }

  const steps = 4, sdt = dt / steps;
  for (let s = 0; s < steps; s++) for (let i = S.projectiles.length - 1; i >= 0; i--) if (stepProjectile(S.projectiles[i], sdt)) S.projectiles.splice(i, 1);

  updateDrones(dt); updateFires(dt); updatePlanes(dt); updateTanks(dt); X.update(dt); updateParticles(dt);

  for (let i = S.blasts.length - 1; i >= 0; i--) { const bl = S.blasts[i]; bl.t += dt; growBlast(bl); if (bl.t > bl.dur) S.blasts.splice(i, 1); }
  for (let i = S.fx.length - 1; i >= 0; i--) if ((S.fx[i].t += dt) > S.fx[i].dur) S.fx.splice(i, 1);
  for (let i = S.beams.length - 1; i >= 0; i--) if ((S.beams[i].t += dt) > S.beams[i].dur) S.beams.splice(i, 1);
  for (let i = S.texts.length - 1; i >= 0; i--) if ((S.texts[i].t += dt) > 1.4) S.texts.splice(i, 1);
  S.shake *= Math.pow(.02, dt); S.flash = Math.max(0, S.flash - dt * .7);
  updateCamera(dt);

  if (S.phase === 'aim' && S.cur) {
    const p = S.cur; if (p.power > maxPower(p)) p.power = maxPower(p);
    if (p.ai) aiAct(p, dt);
  } else if (S.phase === 'firing') {
    const busy = S.projectiles.length || S.liqOn || S.blasts.some(q => q.rc < q.r) || S.planes.length || S.timers.length || S.players.some(t => t.alive && (t.falling || t.dying));
    if (busy) S.settleT = 0;
    else if ((S.settleT += dt) > .75) {
      const live = S.players.filter(t => t.alive);
      if (live.length <= 1 || live.every(t => allied(t, live[0]))) endRound();
      else if (S.dry > live.length * 3 + 3) {                // Patt: lange kein Treffer mehr – Verschleiß setzt allen zu
        S.dry -= live.length; S.settleT = 0; floatText(CAM.x, CAM.top + 70, 'PATT – VERSCHLEISS', '#ffb34a');
        live.forEach(t => damage(t, 8, null));
      } else nextTurn();
    }
  }
}

function recordTrace(p) {
  if (!S.cfg.trace) return false;
  if (S.cfg.trace === 2 || S.cfg.trace === 3) return !p.owner.ai;
  return true;
}
function visibleTrace(tr) {
  return tr.style || (S.cfg.trace !== 2 && S.cfg.trace !== 3) || tr.player === S.viewer;
}
function stepProjectile(p, dt) {
  const w = p.w; p.t += dt;
  if (p.dead) return true;
  if (p.mole !== undefined) {           // Wühlmaus: Bohrkopf fräst einen Graben die Oberfläche entlang
    p.x += p.dir * 75 * dt; p.y = groundAt(p.x);
    const edge = p.x < 4 || p.x > S.W - 4;
    if (!edge && (p.carveT = (p.carveT || 0) + dt) > .035) {
      p.carveT = 0; carve(p.x, groundAt(p.x + p.dir * 12) + p.deep, 10);
      addP('debris', p.x, p.y, rnd(-40, 40) - p.dir * 30, rnd(-120, -40), .7, 1.1, pick(S.theme.soil));
      if (Math.random() < .3) addP('smoke', p.x, p.y - 2, rnd(-8, 8), rnd(-20, -6), rnd(.4, .8), rnd(1.5, 3));
    }
    return (p.mole -= dt) <= 0 || edge;
  }
  if (p.dig !== undefined) {            // Bunkerbrecher im Boden
    p.x += p.dx * 150 * dt; p.y += p.dy * 150 * dt; p.dig -= 150 * dt;
    if ((p.carveT = (p.carveT || 0) + dt) > .03) { p.carveT = 0; carve(p.x, p.y, 4); addP('debris', p.x, p.y, rnd(-30, 30), rnd(-80, -20), .6, 1, pick(S.theme.soil)); }
    const hit = hitTank(p, null);
    if (hit || p.dig <= 0 || p.y > FLOOR - 4 || p.x < 2 || p.x > S.W - 2) { explode(p.x, p.y, w.r, w.dmg, p.owner); return true; }
    return false;
  }
  if (p.roll) {                         // Rollmine am Hang
    const slope = groundAt(p.x + 1.5) - groundAt(p.x - 1.5);
    p.vx += slope * 55 * dt; p.vx *= Math.pow(.55, dt); p.vx = clamp(p.vx, -150, 150);
    p.x += p.vx * dt; p.y = groundAt(p.x) - 2; p.rollT += dt; p.spin = (p.spin || 0) + p.vx * dt * .5;
    if (hitTank(p, null) || p.rollT > 5 || (p.rollT > .5 && Math.abs(p.vx) < 5) || p.x < 1 || p.x > S.W - 1) { explode(p.x, p.y, w.r, w.dmg, p.owner); return true; }
    return false;
  }
  if (w.guided && !p.spent && p.t > .45 && (p.homing || p.vy > -20)) {                // Lenkflugkörper: Suchkopf erfasst nur Ziele in der Nähe und dreht träge ein
    let tg = p.tg; if (!tg || !tg.alive) { let bd = 1e9; tg = null; for (const t of S.players) if (t.alive && t !== p.owner && !allied(t,p.owner)) { const q = Math.hypot(t.x - p.x, t.y - p.y); if (q < bd) { bd = q; tg = t; } } if (bd > 150) tg = null; p.tg = tg; }
    if (tg) {
      const sp = Math.max(170, Math.hypot(p.vx, p.vy)), cur = Math.atan2(p.vy, p.vx), W = S.W, gx = S.walls === 2 ? ((tg.x - p.x + 1.5 * W) % W + W) % W - W / 2 : tg.x - p.x, want = Math.atan2(tg.y - 5 - p.y, gx);
      let df = want - cur; while (df > Math.PI) df -= 2 * Math.PI; while (df < -Math.PI) df += 2 * Math.PI;
      const na = cur + clamp(df, -1.3 * dt, 1.3 * dt); p.vx = Math.cos(na) * sp; p.vy = Math.sin(na) * sp; p.homing = true;
      if ((p.homeT = (p.homeT || 0) + dt) > 1.6) { p.homing = false; p.spent = true; }   // Treibstoff alle: ab jetzt ballistisch
    }
  }
  if (!p.homing) { p.vy += GRAV * dt; if (!p.noWind) p.vx += S.wind * WIND_K * dt; }
  p.x += p.vx * dt; p.y += p.vy * dt;
  const wl = S.walls;                               // Feldgrenze: 1 = Prallwand, 2 = Umlauf
  if (wl === 1 && (p.x < 0 && p.vx < 0 || p.x > S.W && p.vx > 0)) { p.vx *= -.82; p.x = clamp(p.x, 0, S.W); SFX.thud(); for (let i = 0; i < 6; i++) addP('spark', p.x, p.y, rnd(-60, 60), rnd(-60, 60), .3, 1); }
  else if (wl === 3 && (p.x < 0 || p.x > S.W)) { p.x = clamp(p.x, 1, S.W - 1); if (w.kind === 'bunker' || w.kind === 'roller' || w.kind === 'mole') { explode(p.x, p.y, w.r || 10, w.dmg, p.owner); return true; } return impact(p, null, false); }
  else if (wl === 2 && (p.x < 0 || p.x > S.W)) { p.x += p.x < 0 ? S.W : -S.W; p.tail.length = 0; if (p.tr) p.tr.pts.push(null); }
  if (w.kind !== 'trace') deflectByMagnet(p);
  if (p.tail && (p.trT += dt) > .016) { p.trT = 0; p.tail.push(p.x, p.y); if (p.tail.length > 44) p.tail.splice(0, 2); 
    if (recordTrace(p) || w.kind === 'trace') {
      if (!p.tr) {
        p.tr = { player: p.owner.id, c: p.owner.color, pts: [], style: w.kind === 'trace' ? w.id : null };
        S.traces.push(p.tr);
        if (S.traces.length > 70) {
          const old = S.traces.findIndex(tr => tr.style !== 'smokeTrace');
          if (old >= 0) S.traces.splice(old, 1);
        }
      }
      if (w.id === 'tracer') p.tr.until = S.time + 5;
      if (p.tr.pts.length < 1200) p.tr.pts.push(p.x, p.y);
    }
  }
  if ((p.trail += dt) > (w.rocket ? .012 : .03) && !p.bomblet) {
    p.trail = 0;
    if (w.rocket) { addP('fire', p.x, p.y, -p.vx * .1 + rnd(-8, 8), -p.vy * .1 + rnd(-8, 8), .18, w.big ? 3 : 1.8); addP('smoke', p.x, p.y, rnd(-5, 5), rnd(-5, 5), rnd(.5, 1), w.big ? 3 : 1.6); }
    else if (w.id === 'smokeTrace') addP('smoke', p.x, p.y, 0, -3, 1.8, 2.7);
    else if (w.id !== 'tracer') addP('smoke', p.x, p.y, 0, 0, .35, w.big ? 2 : 1);
  }
  if (w.kind === 'cluster' && !p.bomblet && p.vy > 0 && p.t > .3) {
    for (let i = 0; i < w.subs; i++) S.projectiles.push({ x: p.x, y: p.y, vx: p.vx * rnd(.5, 1.5), vy: rnd(-40, 30), w, owner: p.owner, t: 0, trail: 0, bomblet: true, tail: [], trT: 0 });
    SFX.split(); for (let i = 0; i < 8; i++) addP('spark', p.x, p.y, rnd(-80, 80), rnd(-80, 80), .4, 1);
    SFX.noise(.12, 2500, 800, .3); return true;
  }
  if (p.x < -60 || p.x > S.W + 60 || p.y > WORLD_H + 40 || p.t > 40) return true;
  const tank = p.arm > p.t ? null : hitTank(p, p.t < .12 ? p.owner : null);
  const ground = p.x >= 0 && p.x <= S.W && p.y >= groundAt(p.x);
  if (!tank && !ground) return false;
  return impact(p, tank, ground);
}

// Ein Flugobjekt kann denselben Magnetschild nur einmal auslösen.
function deflectByMagnet(p) {
  for (const t of S.players) {
    if (!t.alive || !t.mag || t === p.owner || allied(t,p.owner) || p.bouncedBy?.has(t)) continue;
    const dx = p.x - t.x, dy = p.y - (t.y - 5);
    if (dx * dx + dy * dy > 24 * 24 || dx * p.vx + dy * p.vy >= 0) continue;
    if (!p.bouncedBy) p.bouncedBy = new Set();
    p.bouncedBy.add(t);
    p.homing = false; p.spent = true;
    p.vx = (Math.sign(dx) || 1) * Math.max(130, Math.abs(p.vx));
    p.vy = -140;
    t.mag--;
    SFX.clang();
    floatText(t.x, t.y - 35, 'ABGELENKT · ' + t.mag, '#94faff');
    break;
  }
}

function hitTank(p, ignore) {
  for (const t of S.players) {
    if (!t.alive || t === ignore) continue;
    const dx = (p.x - t.x) / 12, dy = (p.y - (t.y - 5)) / 6.5;
    if (dx * dx + dy * dy < 1) return t;
  }
  return null;
}

function impact(p, tank, ground) {
  const w = p.w, o = p.owner;
  switch (w.kind) {
    case 'trace':
      if (p.tr) p.tr.pts.push(p.x, p.y);
      break;
    case 'he': case 'cluster': explode(p.x, p.y, w.r, w.dmg, o); break;
    case 'bounce': {
      explode(p.x, p.y, w.r, w.dmg, o);
      const left = p.hops === undefined ? 2 : p.hops - 1;
      if (left >= 0 && !tank) SFX.hop();
      if (left >= 0 && !tank) S.projectiles.push({ x: p.x, y: p.y - 4, vx: p.vx * .7, vy: -Math.max(90, Math.abs(p.vy) * .5), w, owner: o, t: 1, trail: 0, tail: [], trT: 0, hops: left });
      break;
    }
    case 'hail': {
      explode(p.x, p.y, w.r, w.dmg, o);
      const sub = { id: 'hailsub', kind: 'he', r: w.subR, dmg: 1 }; SFX.split();
      for (let i = 0; i < w.subs; i++) S.projectiles.push({ x: p.x, y: p.y - 5, vx: (i % 2 ? 1 : -1) * rnd(30, 190), vy: -rnd(150, 300), w: sub, owner: o, t: 0, arm: .3, trail: 0, bomblet: true, tail: [], trT: 0 });
      break;
    }
    case 'mole':
      if (tank) { explode(p.x, p.y, 14, 18, o); break; }
      SFX.thud();
      for (let i = 0; i < 4; i++) S.projectiles.push({ x: p.x + (i % 2 ? 6 : -6), y: p.y, vx: 0, vy: 0, w, owner: o, t: 0, trail: 0, mole: (i < 2 ? rnd(1.4, 2) : rnd(.6, 1)) * w.dig, dir: i % 2 ? 1 : -1, deep: (i < 2 ? 0 : 9) * Math.min(1.4, w.dig + .2) });
      break;
    case 'clear': explode(p.x, p.y, w.r, 0, o); SFX.dozer();
      for (let i = 0; i < 50; i++) addP('debris', p.x + rnd(-w.r, w.r) * .5, p.y, rnd(-150, 150), rnd(-260, -60), rnd(.9, 2), rnd(1, 2.4), pick(S.theme.soil));
      break;
    case 'tsar': nuke(p.x, p.y, w, o); break;
    case 'dirt':
      addDirt(p.x, p.y, w.r); SFX.dirt();
      for (let i = 0; i < 40; i++) addP('debris', p.x + rnd(-w.r, w.r), p.y - rnd(0, w.r), rnd(-30, 30), rnd(-90, -20), rnd(.5, 1.2), rnd(.8, 1.8), pick(S.theme.soil));
      break;
    case 'napalm':
      explode(p.x, p.y, w.r, 1, o); SFX.burn(); pourNapalm(p.x, w.vol, o);
      break;
    case 'bunker':
      if (tank) { explode(p.x, p.y, w.r, w.dmg, o); break; }
      { const sp = Math.hypot(p.vx, p.vy) || 1; p.dx = p.vx / sp; p.dy = Math.max(.35, p.vy / sp); p.dig = 42; SFX.thud(); return false; }
    case 'roller':
      if (tank) { explode(p.x, p.y, w.r, w.dmg, o); break; }
      p.roll = true; p.rollT = 0; p.vx *= .35; SFX.thud(); return false;
    case 'airstrike': {
      const tx = clamp(p.x, 10, S.W - 10), dir = o.x < tx ? 1 : -1;
      for (let i = 0; i < 30; i++) S.timers.push({ t: i * .07, fn: () => addP('flare', tx + rnd(-1, 1), groundAt(tx) - 1, rnd(-6, 6) + S.wind, rnd(-40, -18), rnd(1, 1.8), rnd(2, 3.5)) });
      S.timers.push({ t: .9, fn: () => { S.planes.push({ x: dir > 0 ? Math.max(-70, tx - 700) : Math.min(S.W + 70, tx + 700), y: groundAt(tx) - 210, dir, tx, drops: [-55, -33, -11, 11, 33, 55].map(d => tx + d * dir), owner: o, w }); SFX.plane(); } });
      SFX.thud(); break;
    }
  }
  return true;
}

/* Abstand eines Einschlags zur Panzerwanne: 0 = Volltreffer, sonst nächste Ecke */
function tankDist(t, x, y) {
  const lx = t.x - 12, rx = t.x + 12, uy = t.y - 11, ly = t.y;
  if (x >= lx && x <= rx && y >= uy && y <= ly) return 0;
  return Math.min(Math.hypot(lx - x, uy - y), Math.hypot(lx - x, ly - y), Math.hypot(rx - x, uy - y), Math.hypot(rx - x, ly - y));
}

function nuke(x, y, w, o) {
  S.flash = 1.6; S.shake = 34; SFX.nuke(); haptic('heavy');
  explode(x, y, w.r, w.dmg, o, { nuke: true, silent: true });
  for (let i = 0; i < 60; i++) addP('smoke', x + rnd(-1, 1) * w.r, groundAt(clamp(x + rnd(-1, 1) * w.r, 0, S.W)), rnd(-120, 120), rnd(-30, 0), rnd(2, 4), rnd(8, 16));
}

const RING_SCALE = 2.4;
function blastPower(radius, distance, scale = 1) {
  return distance > radius ? 0 : 100 * (1 - distance / (1.02 * radius)) * scale;
}
function growBlast(bl) {
  const k = Math.min(1, bl.t / bl.g), rn = bl.r * (1 - (1 - k) * (1 - k)), h = S.h;
  if (rn - bl.rc < .5 && k < 1) return;
  if (bl.rc >= bl.r) return;
  bl.rc = k >= 1 ? bl.r : rn;
  const r = bl.rc, cx = bl.x, cy = bl.y;
  if (!bl.noCrater) for (let i = Math.max(0, Math.ceil(cx - r)); i <= Math.min(S.W, Math.floor(cx + r)); i++) {
    const dx = i - cx, c = Math.sqrt(r * r - dx * dx), top = cy - c, bot = cy + c; let v = bl.base[i - bl.a];
    if (v === undefined || v >= bot) continue;
    v = Math.min(FLOOR, v >= top ? bot : v + 1.8 * c);      // überhängende Erde sackt nach
    if (v > h[i]) h[i] = v;
  }
  markDirty(cx - r * 1.5, cx + r * 1.5);
  for (const t of S.players) {
    if (!t.alive || bl.hit.has(t) || t === bl.immune) continue;
    const d = tankDist(t, cx, cy), reach = 1.02 * bl.r;        // Volltreffer zerstört, sonst fällt der Schaden linear bis zum Rand des Feuerballs
    if (d < reach && d <= r) { bl.hit.add(t); if (bl.dmg > 0) damage(t, blastPower(bl.r, d, bl.scale), bl.owner, bl.nuke); }
  }
}

/* ---------- Napalm: zähe, brennende Flüssigkeit. Füllt Senken und Krater, läuft über und hangabwärts ---------- */
const LIQ_STICK = .45;
function pourNapalm(x, vol, owner) { S.liqSrc.push({ x, vol, rate: vol / 3.2, owner }); S.liqOn = true; S.liqT = 0; }
function updateFires(dt) {
  if (!S.liqOn) return;
  const d = S.liq, h = S.h, W = S.W;
  for (let i = S.liqSrc.length - 1; i >= 0; i--) {
    const sr = S.liqSrc[i], v = Math.min(sr.vol, sr.rate * dt), xi = clamp(Math.round(sr.x), 3, W - 3);
    sr.vol -= v; S.liqOwner = sr.owner;
    for (let j = -2; j <= 2; j++) d[xi + j] += v / 5;
    S.liqA = Math.min(S.liqA, xi - 3); S.liqB = Math.max(S.liqB, xi + 3);
    if (Math.random() < dt * 30) addP('fire', sr.x + rnd(-3, 3), h[xi] - d[xi] - 2, rnd(-25, 25), rnd(-70, -25), rnd(.3, .6), rnd(3, 6));
    if (sr.vol <= 0) S.liqSrc.splice(i, 1);
  }
  const pouring = S.liqSrc.length > 0; if (!pouring) S.liqT += dt;
  const a = Math.max(0, S.liqA - 6), b = Math.min(W, S.liqB + 6);
  for (let it = 0; it < 6; it++) {
    const fwd = it % 2 === 0;
    for (let n = 0; n < b - a; n++) {
      const i = fwd ? a + n : b - 1 - n, diff = (h[i + 1] - d[i + 1]) - (h[i] - d[i]);   // > 0: Spiegel bei i liegt höher
      if (diff > .02) { const f = Math.min(Math.max(0, d[i] - LIQ_STICK), diff * .42); d[i] -= f; d[i + 1] += f; }
      else if (diff < -.02) { const f = Math.min(Math.max(0, d[i + 1] - LIQ_STICK), -diff * .42); d[i + 1] -= f; d[i] += f; }
    }
  }
  let na = 1e9, nb = -1e9, wet = 0;
  const burn = (pouring ? .05 : .16 + S.liqT * .16) * (X.raining() ? 2.5 : 1);
  for (let i = a; i <= b; i++) {
    if (d[i] <= 0) continue;
    d[i] = Math.max(0, d[i] - dt * burn * (1 + d[i] * .45));
    if (d[i] > .03) { na = Math.min(na, i); nb = Math.max(nb, i); wet++; } else d[i] = 0;
  }
  S.liqA = na; S.liqB = nb;
  for (let n = Math.random() < (wet * dt * 1.6) % 1 ? Math.ceil(wet * dt * 1.6) : Math.floor(wet * dt * 1.6); n-- > 0;) {
    const i = (na + Math.random() * (nb - na + 1)) | 0; if (d[i] < .05) continue;
    addP('fire', i + rnd(-.5, .5), h[i] - d[i] - 1, rnd(-6, 6) + S.wind, rnd(-50, -16), rnd(.25, .65), rnd(2, 4.5) + Math.min(3, d[i] * .3));
    if (Math.random() < .14) addP('smoke', i, h[i] - d[i] - 6, rnd(-4, 4) + S.wind * 2, rnd(-38, -15), rnd(.8, 1.7), rnd(2, 4.5));
  }
  for (const t of S.players) {
    if (!t.alive) continue; let m = 0;
    for (let i = Math.max(0, Math.round(t.x) - 9); i <= Math.min(W, Math.round(t.x) + 9); i++) if (h[i] - d[i] < t.y + 3) m = Math.max(m, d[i]);
    if (m > .1) { t.burn = (t.burn || 0) + (4 + Math.min(7, m) * .9) * dt; if (t.burn >= 3) { damage(t, t.burn, S.liqOwner); t.burn = 0; } }
  }
  if (!wet && !pouring) {
    S.liqOn = false; S.liqA = 1e9; S.liqB = -1e9;
    for (const t of S.players) { if (t.burn > .5) damage(t, t.burn, S.liqOwner); t.burn = 0; }
  }
}
function updatePlanes(dt) {
  for (let i = S.planes.length - 1; i >= 0; i--) {
    const pl = S.planes[i], sp = 300;
    pl.x += pl.dir * sp * dt;
    while (pl.drops.length) {
      const tx = pl.drops[0], fall = Math.sqrt(2 * Math.max(10, groundAt(clamp(tx, 0, S.W)) - pl.y) / GRAV), lead = sp * .45 * fall;
      if ((tx - lead * pl.dir - pl.x) * pl.dir > 0) break;
      pl.drops.shift();
      S.projectiles.push({ x: pl.x, y: pl.y + 4, vx: pl.dir * sp * .45, vy: 0, w: Object.assign({}, pl.w, { kind: 'he' }), owner: pl.owner, t: 1, trail: 0, noWind: true, bomb: true, tail: [], trT: 0 });
    }
    if (pl.x < -120 || pl.x > S.W + 120 || (!pl.drops.length && Math.abs(pl.x - pl.tx) > 520)) S.planes.splice(i, 1);
  }
}

function updateTanks(dt) {
  for (const t of S.players) {
    if (!t.alive) { if (t.wreck) t.y += (tankGround(t.x) - t.y) * Math.min(1, dt * 6); if (t.wreck && Math.random() < dt * 3) addP('smoke', t.x + rnd(-4, 4), t.y - 8, rnd(-3, 3) + S.wind, rnd(-28, -14), rnd(1, 2), rnd(2, 4)); continue; }
    t.recoil = Math.max(0, t.recoil - dt * 5);
    if (t.dying) { if ((t.dying -= dt) <= 0) { t.wreck = true; killTank(t); } continue; }
    const gy = tankGround(t.x);
    if (t.y < gy - .6) {
      if (!t.falling) { t.falling = true; t.fallFrom = t.y; t.vy = 0; t.chuting = gy - t.y > 14 && (t.inv.chute || 0) > 0 && !t.chuteOff; if (t.chuting) SFX.chute(); }
      t.vy += GRAV * dt; if (t.chuting) t.vy = Math.min(t.vy, 42);
      t.y += t.vy * dt;
      if (t.y >= gy) land(t, gy);
    } else { if (t.falling) land(t, gy); t.y = gy; }
    const sl = Math.atan2(groundAt(t.x + 7) - groundAt(t.x - 7), 14);
    t.tilt += (clamp(sl, -.6, .6) - t.tilt) * Math.min(1, dt * 8);
    if (t.hp < 40 && Math.random() < dt * (6 - t.hp / 8)) addP('smoke', t.x + rnd(-5, 5), t.y - 9, rnd(-3, 3) + S.wind, rnd(-25, -10), rnd(.8, 1.5), rnd(1.5, 3));
  }
}
function land(t, gy) {
  const d = gy - t.fallFrom; t.y = gy; t.falling = false; t.vy = 0;
  if (d > 12) {
    if (t.chuting) { t.inv.chute--; floatText(t.x, t.y - 26, 'FALLSCHIRM', '#cfe3ff'); }
    else { damage(t, (d - 12) * .8, t.lastHitBy || null); SFX.thud(); S.shake = Math.max(S.shake, 4); }
    for (let i = 0; i < 8; i++) addP('smoke', t.x + rnd(-10, 10), gy, rnd(-25, 25), rnd(-12, 0), rnd(.5, 1), rnd(2, 4));
  }
  t.chuting = false;
}

function updateParticles(dt) {
  const ps = S.particles;
  for (let i = ps.length - 1; i >= 0; i--) {
    const p = ps[i];
    if ((p.life -= dt) <= 0) { ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
    switch (p.type) {
      case 'debris': case 'spark':
        p.vy += GRAV * 1.2 * dt;
        if (p.type === 'debris' && p.x > 0 && p.x < S.W && p.y > groundAt(p.x) && p.vy > 0) { p.life = Math.min(p.life, .05); }
        break;
      case 'smoke': case 'flare': p.vx += (S.wind * 3 - p.vx) * dt * .8; p.vy *= Math.pow(.5, dt); p.size += dt * 3.5; break;
      case 'mush': p.vy *= Math.pow(.45, dt); p.vx *= Math.pow(.6, dt); p.size += dt * 4; break;
      case 'fire': p.vy -= 30 * dt; break;
    }
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
}

/* ---------- Spieleraktionen ---------- */
function moveTank(p, dir, dt) {
  if (S.phase !== 'aim' || p !== S.cur || (p.inv.fuel || 0) <= 0 || p.falling) return false;
  const step = 24 * dt, nx = clamp(p.x + dir * step, 12, S.W - 12);
  if (tankGround(nx) < p.y - step * 2.2 - .7) return false;      // zu steil
  if (S.players.some(q => q !== p && q.alive && Math.abs(q.x - nx) < 24 && Math.abs(q.x - nx) < Math.abs(q.x - p.x))) return false;
  p.inv.fuel = Math.max(0, p.inv.fuel - Math.abs(nx - p.x)); p.x = nx; SFX.driveT = performance.now();
  const gy = tankGround(nx); if (gy < p.y) p.y = gy;
  if (Math.random() < dt * 20) addP('smoke', p.x - dir * 12, p.y - 2, -dir * rnd(5, 15), rnd(-10, -2), rnd(.4, .8), rnd(1.5, 3));
  return true;
}
function useItem(p, id) {
  if (S.phase !== 'aim' || p !== S.cur) return false;
  if (!equip(p, id)) return false;
  SFX.buy(); return true;
}
function equip(p, id) {
  if (!(p.inv[id] > 0)) return false;
  if (id === 'repair') { if (p.hp >= 100) return false; p.hp = Math.min(100, p.hp + 10); SFX.repair(); floatText(p.x, p.y - 26, '+10', '#7be26a'); }
  else if (WEAPONS[id].charges) {
    if (p.mag > 0) return false;
    p.mag = p.magMax = WEAPONS[id].charges;
    SFX.armor(); floatText(p.x, p.y - 32, 'MAGNETSCHILD · ' + p.mag, '#94faff');
  }
  else if (WEAPONS[id].cap) { const w = WEAPONS[id]; p.shield = p.shMax = w.cap; p.shFrac = w.frac; SFX.armor(); floatText(p.x, p.y - 26, w.name.toUpperCase(), '#ffd45c'); }
  else if (id === 'drone') { if (p.drone) return false; p.drone = { x: p.x, y: p.y - 12 }; floatText(p.x, p.y - 34, 'ABFANGDROHNE', '#9fe0ff'); }
  else return false;
  p.inv[id]--; return true;
}

/* ---------- Abfangdrohne: schwebt über dem Panzer, stürzt sich auf das erste Geschoss in Reichweite ---------- */
function updateDrones(dt) {
  for (const t of S.players) {
    const d = t.drone; if (!d) continue;
    if (!t.alive) { droneDown(t); continue; }
    let tg = null, bd = 88;
    for (const pr of S.projectiles) {
      if (pr.w.kind === 'trace' || pr.owner === t || allied(t,pr.owner) || pr.dead || pr.dig !== undefined || pr.roll || pr.mole !== undefined || pr.t < .15) continue;
      const q = Math.hypot(pr.x - d.x, pr.y - d.y); if (q < bd) { bd = q; tg = pr; }
    }
    const hx = tg ? tg.x : t.x + (t.angle > 90 ? 19 : -19), hy = tg ? tg.y : t.y - 27 + Math.sin(S.time * 3 + t.id) * 1.5;
    const dx = hx - d.x, dy = hy - d.y, l = Math.hypot(dx, dy) || 1, st = Math.min(l, (tg ? 900 : 110) * dt);
    d.x += dx / l * st; d.y += dy / l * st; d.hunt = !!tg;
    if (tg && Math.hypot(tg.x - d.x, tg.y - d.y) < 10) {
      tg.dead = true; t.drone = null;
      S.fx.push({ x: d.x, y: d.y, r: 12, t: 0, dur: .9, flip: Math.random() < .5 });
      for (let i = 0; i < 22; i++) { const a = rnd(0, Math.PI * 2), sp = rnd(40, 200); addP(i % 3 ? 'spark' : 'debris', d.x, d.y, Math.cos(a) * sp, Math.sin(a) * sp, rnd(.3, .9), 1, '#2a2d2f'); }
      SFX.dronegun(); SFX.boom(10); haptic('light'); floatText(d.x, d.y - 10, 'ABGEFANGEN', '#9fe0ff');
    }
  }
}
function droneDown(t) {
  const d = t.drone; if (!d) return; t.drone = null;
  for (let i = 0; i < 12; i++) addP(i % 2 ? 'spark' : 'debris', d.x, d.y, rnd(-90, 90), rnd(-120, 40), rnd(.4, 1), 1, '#2a2d2f');
}

/* ---------- Rundenende ---------- */
function endRound() {
  S.phase = 'roundEnd'; S.cur = null;
  const w = S.players.find(p => p.alive) || null; S.roundWinner = w;
  if (w) for (const p of S.players) if (p === w || allied(p, w)) p.wins++;                                          // Geld gibt es nur für Schaden und Abschüsse
  if (S.demo) { S.timers.push({ t: 2.5, fn: startRound }); return; }
  SFX.win(); X.endRound();
  S.timers.push({ t: 1.4, fn: () => UI.showRoundEnd() });
}

/* ---------- KI ---------- */
function simulate(p, angle, power, w) {
  const m = muzzlePos(p, angle), a = rad(angle), v = power * VEL_K, dt = 1 / 60;
  let x = m.x, y = m.y, vx = Math.cos(a) * v, vy = -Math.sin(a) * v; const wl = S.walls;
  for (let i = 0; i < 900; i++) {
    vy += GRAV * dt; vx += S.wind * WIND_K * dt; x += vx * dt; y += vy * dt;
    if (wl === 1) { if (x < 0 && vx < 0 || x > S.W && vx > 0) vx *= -.82; } else if (wl === 2) { if (x < 0) x += S.W; else if (x > S.W) x -= S.W; } else if (wl === 3 && (x < 0 || x > S.W)) return { x: clamp(x, 0, S.W), y };
    if (x < -60 || x > S.W + 60) return { x, y, out: true };
    if (i > 7) for (const t of S.players) { if (!t.alive) continue; const dx = (x - t.x) / 12, dy = (y - (t.y - 5)) / 6.5; if (dx * dx + dy * dy < 1) return { x, y, tank: t }; }
    if (x >= 0 && x <= S.W && y >= groundAt(x)) return { x, y };
  }
  return { x, y, out: true };
}

function aiPlan(p) {
  const foes = S.players.filter(q => q.alive && q !== p && !allied(q,p));
  if (!foes.length) return;
  let target;
  if (p.personality === 'revenge') target = foes.find(q => q.id === p.revengeId);
  if (p.personality === 'crown') {
    const best = Math.max(...foes.map(q => q.score));
    target = pick(foes.filter(q => q.score === best));
  }
  if (p.personality === 'chaos') target = pick(foes);
  if (p.personality === 'learner') {
    target = foes.find(q => q.id === p.rival);
    if (!target) { p.learned = null; p.rival = null; }
  }
  if (!target) target = p.ai === 1 ? pick(foes) : foes.slice().sort((a, b) => (a.hp + Math.abs(a.x - p.x) * .08) - (b.hp + Math.abs(b.x - p.x) * .08))[Math.random() < .75 ? 0 : (Math.random() * foes.length) | 0];
  if (p.personality === 'learner') p.rival = target.id;
  const dist = Math.abs(target.x - p.x);
  // Ausrüstung
  while (p.hp < (p.personality === 'guard' ? 85 : 60) && p.inv.repair > 0 && useItem(p, 'repair'));
  if (p.shield <= 0) useItem(p, 'shield3') || useItem(p, 'shield2') || useItem(p, 'shield');
  if (!p.mag) useItem(p, 'mag2') || useItem(p, 'mag');
  if (!p.drone) useItem(p, 'drone');
  // Munition
  const own = WEAPON_LIST.filter(w => !['item', 'passive', 'toggle', 'dirt'].includes(w.kind) && !w.noAI && ammo(p, w.id) > 0 && (w.id !== 'tsar' || dist > 190) && (w.r < dist - 25 || w.id === 'he75'));
  const special = own.filter(w => w.id !== 'he75');
  if (!own.length) p.inv.he75 = 1;
  const chance = { chaos: .75, bold: .95, saver: .22 }[p.personality] ?? (p.ai === 1 ? .35 : .65);
  let w = special.length && (!ammo(p, 'he75') || Math.random() < chance) ? pick(special) : WEAPONS.he75;
  if (p.personality === 'bold' && w.id !== 'he75') w = mostValuable(special);
  if (p.personality === 'learner') w = own.find(item => item.id === p.learned) || w;
  if (p.personality === 'chaos' && own.length) w = pick(own);
  p.weapon = w.id;
  if (p.inv.ring > 0 && p.ai >= 2 && foes.some(q => tankDist(q, p.x, p.y - 5) < WEAPONS.ring.r * .6)) {   // Gegner auf Tuchfühlung: Rundumschlag
    p.weapon = 'ring'; S.ai = { angle: p.angle, power: p.power, wait: S.demo ? .5 : .9 }; return;
  }
  // Zielen per Simulation
  const N = [0, 16, 70, 170][p.ai], mp = maxPower(p);
  let best = null;
  const score = (a, pw) => {
    const r = simulate(p, a, pw, w);
    let s = r.tank === target ? 0 : Math.hypot(r.x - target.x, r.y - (target.y - 5)) + (r.out ? 300 : 0);
    if (Math.hypot(r.x - p.x, r.y - p.y) < w.r + 16) s += 600;
    return s;
  };
  for (let i = 0; i < N; i++) {
    const a = target.x > p.x ? rnd(18, 88) : rnd(92, 162), pw = rnd(28, mp), s = score(a, pw);
    if (!best || s < best.s) best = { a, pw, s };
  }
  if (p.ai >= 2) for (let i = 0, d = 6; i < 50 && best.s > 1; i++, d *= .94) {
    const a = clamp(best.a + rnd(-d, d), 5, 175), pw = clamp(best.pw + rnd(-d, d), 10, mp), s = score(a, pw);
    if (s < best.s) best = { a, pw, s };
  }
  const e = [0, [7, 9], [2.4, 3.2], [.5, .7]][p.ai];
  S.ai = { angle: clamp(best.a + rnd(-e[0], e[0]), 0, 180), power: clamp(best.pw + rnd(-e[1], e[1]), 8, mp), wait: S.demo ? .5 : .9 };
}

function aiAct(p, dt) {
  const A = S.ai; if (!A) return;
  if ((A.wait -= dt) > 0) return;
  const da = A.angle - p.angle, dp = A.power - p.power;
  p.angle += clamp(da, -85 * dt, 85 * dt); p.power += clamp(dp, -70 * dt, 70 * dt);
  if (Math.abs(da) < .05 && Math.abs(dp) < .05) { if ((A.hold = (A.hold || 0) + dt) > .3) { S.ai = null; fire(p); } }
}

function mostValuable(items) {
  return items.reduce((a,b) => a.price / a.qty > b.price / b.qty ? a : b);
}
function aiShop(p) {
  let guard = 0;
  while (guard++ < 12) {
    const opts = WEAPON_LIST.filter(w => w.price > 0 && w.price <= p.money && (w.id !== 'he75' || p.inv.he75 < 10) && w.id !== 'dirt' && !w.noAI && (w.id !== 'fuel') && (w.id !== 'chute' || !(p.inv.chute > 1)) && (w.id !== 'auto' || !(p.inv.auto > 0)) && (w.kind !== 'item' || !(p.inv[w.id] > 0)));
    if (!opts.length) break;
    if (p.personality === 'saver') {
      const luxury = opts.filter(w => w.price >= 10000 && w.price <= p.money * .6 && !p.inv[w.id]);
      if (luxury.length) buy(p, mostValuable(luxury).id);
      break;
    }
    const preferred = opts.filter(w => p.personality === 'guard'
      ? ['item', 'toggle', 'passive'].includes(w.kind)
      : p.personality === 'bold' && w.price >= 7000 && w.kind !== 'item');
    if (guard <= 3 && preferred.length) { buy(p, pick(preferred).id); continue; }
    if (Math.random() < .12) break;
    buy(p, pick(opts).id);
  }
}
function buy(p, id) {
  const w = WEAPONS[id];
  if (!w || p.money < w.price) return false;
  p.money -= w.price; p.inv[id] = (p.inv[id] || 0) + w.qty; return true;
}

