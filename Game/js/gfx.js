'use strict';
/* ===== BrawlTank – Grafik: gemalte Sprites (assets/) + Effekte ===== */
let cv, ctx;
const TR = 2;                        // Gelände-Textur: Pixel pro Welt-Einheit
const SINK = .8;                     // Ketten sinken leicht in den Boden
const IMG = {}, tintCache = {};
let terrCanvas = document.createElement('canvas');
const CAM = { x: 0, z: 1.3, userZ: 1.3, focusX: 0, left: 0, top: 0, sc: 1 };

function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
function mix(a, b, t) { const A = hex2rgb(a), B = hex2rgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
function shade(h, t) { return t > 0 ? mix(h, '#ffffff', t) : mix(h, '#000000', -t); }
function rgba(h, a) { const c = hex2rgb(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
function seeded(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
function poly(c, pts) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); }
function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

/* ---------- Assets ---------- */
// Je Bogen vier Spalten und zwei Zeilen. Die Schlüssel entsprechen dem Inventar.
const DEPOT_SHEETS = [["roller1","roller","roller3","bounce","mole1","mole","mole3","bunker"],
  ["napalm","napalm2","cluster","cluster2","hail","hail2","he88","katjuscha"],
  ["shield","shield2","shield3","repair","drone","auto","chute","fuel"],
  ["v2","guided","laser","ring","airstrike","tsar","dirt","clear"]];
const DEPOT_ART = new Map();
DEPOT_SHEETS.forEach((ids, sheet) => ids.forEach((id, i) => DEPOT_ART.set(id, { sheet, col: i % 4, row: i >> 2 })));
const ITEM_ART = ['he75', 'chute', 'drone', 'roller'];
const ok = k => IMG[k] && IMG[k].naturalWidth ? IMG[k] : null;
function loadAssets(onProgress) {
  const files = { plane: 'plane.png', keyart: 'keyart.jpg', fx_boom: 'fx_boom.webp', fx_nuke: 'fx_nuke.webp' };
  for (const t of TANKS) { files['tank_' + t.id] = `tank_${t.id}.png`; files['gun_' + t.id] = `tank_${t.id}_gun.png`; }
  for (const n of Object.keys(SPRITE_META.props)) files['prop_' + n] = `prop_${n}.png`;
  files.depot_fields = 'depot_fields.png';
  files.depot_effects = 'depot_effects.png';
  DEPOT_SHEETS.forEach((_, i) => { files['depot_' + i] = 'depot_' + i + '.png'; });
  for (const n of ITEM_ART) files['item_' + n] = `item_${n}.png`;
  for (const t of TANKS) files['wreck_' + t.id] = `wreck_${t.id}.png`;
  for (const n of ['shell', 'rocket', 'missile', 'v2', 'bomb', 'tsar', 'napalm', 'cluster', 'bunker', 'mole', 'bomblet', 'bounce']) files['proj_' + n] = `proj_${n}.png`;
  for (let i = 1; i <= 3; i++) files['armor_' + i] = `armor_${i}.png`;
  for (const th of THEMES) { files['bg_' + th.id] = `bg_${th.id}.jpg`; files['soil_' + th.soilTex] = `soil_${th.soilTex}.jpg`; }
  const queue = Object.keys(files), total = queue.length;
  let done = 0;
  async function loadNext() {
    while (queue.length) {
      const key = queue.shift(), path = 'assets/' + files[key];
      for (let attempt = 0; attempt < 2; attempt++) {
        const im = IMG[key] = new Image();
        const loaded = await new Promise(resolve => {
          im.onload = () => resolve(true);
          im.onerror = () => resolve(false);
          im.src = path + (attempt ? '?retry=1' : '');
        });
        if (loaded) break;
      }
      done++; if (onProgress) onProgress(done / total);
    }
  }
  return Promise.all(Array.from({ length: 5 }, loadNext));
}

/* Sprite in Spielerfarbe einfärben (Farbton übernehmen, Zeichnung/Verwitterung bleibt) */
function tinted(key, color, wreck) {
  const ck = key + color + (wreck ? 'w' : '');
  if (tintCache[ck]) return tintCache[ck];
  const im = ok(key), c = document.createElement('canvas');
  if (!im) { c.width = c.height = 1; return tintCache[ck] = c; }
  c.width = im.naturalWidth; c.height = im.naturalHeight;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  if (wreck) { x.globalCompositeOperation = 'multiply'; x.fillStyle = '#3a3531'; x.fillRect(0, 0, c.width, c.height); }
  else {
    if (color === '#535963') { x.globalCompositeOperation = 'multiply'; x.globalAlpha = .38; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); }
    x.globalCompositeOperation = 'color'; x.globalAlpha = .72; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  }
  x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0);
  return tintCache[ck] = c;
}

/* ---------- Panzer ---------- */
function tankMeta(m) { const s = SPRITE_META.tanks[m.id]; return { s, u: m.L / s.w }; }

function drawGun(c, m, color, recoil, wreck, flipY) {
  const { s, u } = tankMeta(m);
  if (flipY) c.scale(1, -1);
  c.drawImage(tinted('gun_' + m.id, color, wreck), -s.gpx * u - recoil * 2.4, -s.gpy * u, s.gw * u, s.gh * u);
}

const flagImages = new Map();
function drawTank(c, p) {
  const m = p.model, dead = !p.alive, f = p.angle > 90 ? -1 : 1, pl = pivotLocal(m), { s, u } = tankMeta(m);
  c.save(); c.translate(p.x + (p.dying ? rnd(-.6, .6) : 0), p.y); c.rotate(p.tilt);
  c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(0, .4, m.L * .56, 1.6, 0, 0, 7); c.fill();
  const wr = dead && ok('wreck_' + m.id);
  if (wr) { c.scale(f, 1); const wh = s.w * u * wr.naturalHeight / wr.naturalWidth; c.drawImage(wr, -s.w * u / 2, -wh + SINK, s.w * u, wh); c.restore(); return; }
  c.save(); c.translate(f * pl.x, pl.y); c.rotate(-(dead ? rad(f > 0 ? -9 : 189) : rad(p.angle)) - p.tilt); drawGun(c, m, p.color, p.recoil, dead, f < 0); c.restore();
  c.scale(f, 1); c.drawImage(tinted('tank_' + m.id, p.color, dead), -s.w * u / 2, -s.h * u + SINK, s.w * u, s.h * u);
  if (!dead) X.drawDamage(c, p, m.L, s.h * u);
  const ar = !dead && p.shield > 0 && ok('armor_' + (p.shFrac >= .99 ? 3 : p.shFrac >= .95 ? 2 : 1));
  if (ar) { const aw = m.L * .7, ah = aw * ar.naturalHeight / ar.naturalWidth; c.drawImage(ar, -aw / 2, -s.h * u * .36 - ah / 2 + SINK, aw, ah); }
  if (!dead) {                                           // Wimpel in Spielerfarbe
    const ax = -m.L * .36, ay = -s.h * u + SINK + 1;
    c.strokeStyle = '#161614'; c.lineWidth = .22; c.beginPath(); c.moveTo(ax, ay + 4); c.lineTo(ax - .6, ay - 7); c.stroke();
    if (FLAGS[p.country]) {
      if (!flagImages.has(p.country)) {
        const im = new Image(); im.src = FLAGS[p.country].src; flagImages.set(p.country, im);
      }
      const flag = flagImages.get(p.country);
      if (flag.naturalWidth) {
        c.save(); c.translate(ax - .6, ay - 7); c.scale(f, 1);
        const left = f < 0 ? 0 : -7.5;
        c.drawImage(flag, left, 0, 7.5, 4.5); c.strokeRect(left, 0, 7.5, 4.5); c.restore();
      }
    } else {
      c.fillStyle = p.color; poly(c, [[ax - .6, ay - 7], [ax - 5, ay - 6], [ax - .5, ay - 4.6]]); c.fill(); c.stroke();
    }
  }
  c.restore();
  if (dead) return;
  if (p.shield > 0) {
    const a = .4 + .18 * Math.sin(S.time * 5);
    c.strokeStyle = `rgba(255,212,92,${a * .7})`; c.lineWidth = .6; c.setLineDash([2.4, 1.4]);
    c.beginPath(); c.ellipse(p.x, p.y - 6, 21, 15, 0, Math.PI, 0); c.stroke(); c.setLineDash([]);
  }
  const ch = p.chuting && p.falling && ok('item_chute');
  if (ch) c.drawImage(ch, p.x - 17, p.y - 45, 34, 34);
  else if (p.chuting && p.falling) {
    c.strokeStyle = 'rgba(30,30,30,.7)'; c.lineWidth = .2;
    for (const dx of [-13, -5, 5, 13]) { c.beginPath(); c.moveTo(p.x + dx * .3, p.y - 12); c.lineTo(p.x + dx, p.y - 34); c.stroke(); }
    c.fillStyle = '#e8e2cf'; c.beginPath(); c.moveTo(p.x - 14, p.y - 34); c.bezierCurveTo(p.x - 12, p.y - 50, p.x + 12, p.y - 50, p.x + 14, p.y - 34); c.closePath(); c.fill();
    c.fillStyle = p.color; c.beginPath(); c.moveTo(p.x - 5, p.y - 34); c.bezierCurveTo(p.x - 4, p.y - 49, p.x + 4, p.y - 49, p.x + 5, p.y - 34); c.closePath(); c.fill();
  }
}

/* Vorschau für Menüs */
function drawTankPreview(cn, model, color) {
  const x = cn.getContext('2d'), m = model, { s, u } = tankMeta(m);
  // Die komplette Silhouette mittig in die Vorschau einpassen.
  const w = Math.max(s.w, s.px + s.gw - s.gpx) * u;
  const h = (s.h + Math.max(0, s.gpy + .18 * s.glen - s.py)) * u;
  const k = .94 * Math.min(cn.width / w, cn.height / h);
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cn.width, cn.height);
  x.setTransform(k, 0, 0, k, (cn.width - w * k + m.L * k) / 2, (cn.height + h * k) / 2 - SINK * k);
  const pl = pivotLocal(m); x.save(); x.translate(pl.x, pl.y); x.rotate(-.18); drawGun(x, m, color, 0, false, false); x.restore();
  x.drawImage(tinted('tank_' + m.id, color, false), -s.w * u / 2, -s.h * u + SINK, s.w * u, s.h * u);
}

/* ---------- Gelände ---------- */
function markDirty(a, b) {
  if (!S.dirty) S.dirty = [a, b]; else { S.dirty[0] = Math.min(S.dirty[0], a); S.dirty[1] = Math.max(S.dirty[1], b); }
  S.terrainDirty = true;
}
function terrPath(x, a, b) { x.beginPath(); x.moveTo(a, S.h[a]); for (let i = a + 1; i <= b; i++) x.lineTo(i, S.h[i]); }

function renderTerrain() {
  const th = S.theme, c = terrCanvas, w = S.W * TR, h = WORLD_H * TR;
  let range = S.dirty || [0, S.W];
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; range = [0, S.W]; }
  const x0 = Math.max(0, Math.floor(range[0]) - 26), x1 = Math.min(S.W, Math.ceil(range[1]) + 26);
  const pa = Math.max(0, x0 - 34), pb = Math.min(S.W, x1 + 34);
  const x = c.getContext('2d');
  x.setTransform(TR, 0, 0, TR, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  x.save(); x.beginPath(); x.rect(x0, 0, x1 - x0, WORLD_H); x.clip(); x.clearRect(x0, 0, x1 - x0, WORLD_H);
  terrPath(x, pa, pb); x.lineTo(pb, WORLD_H); x.lineTo(pa, WORLD_H); x.closePath();
  const tex = IMG['soil_' + th.soilTex];
  if (tex && tex.naturalWidth) { const pat = x.createPattern(tex, 'repeat'); pat.setTransform(new DOMMatrix().scale(100 / tex.naturalWidth)); x.fillStyle = pat; }
  else x.fillStyle = th.soil[1];
  x.fill();
  x.globalCompositeOperation = 'source-atop'; x.lineJoin = 'round';
  const g = x.createLinearGradient(0, 240, 0, FLOOR + 30); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${th.night ? .4 : .38})`);
  x.fillStyle = rgba(th.soil[0], th.tint === undefined ? .3 : th.tint); x.fillRect(x0, 0, x1 - x0, WORLD_H);
  x.fillStyle = g; x.fillRect(x0, 0, x1 - x0, WORLD_H);
  if (th.night) { x.fillStyle = 'rgba(10,18,45,.28)'; x.fillRect(x0, 0, x1 - x0, WORLD_H); }
  terrPath(x, pa, pb); x.strokeStyle = rgba(th.top, .5); x.lineWidth = 34; x.stroke();      // Oberboden folgt der Kontur
  terrPath(x, pa, pb); x.strokeStyle = 'rgba(0,0,0,.28)'; x.lineWidth = 15; x.stroke();
  for (const s of S.scorch) if (s.x + s.r > x0 && s.x - s.r < x1) {
    const rg = x.createRadialGradient(s.x, s.y, s.r * .3, s.x, s.y, s.r); rg.addColorStop(0, 'rgba(8,6,4,.78)'); rg.addColorStop(1, 'rgba(8,6,4,0)');
    x.fillStyle = rg; x.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
  }
  terrPath(x, pa, pb); x.strokeStyle = th.grass; x.lineWidth = 7; x.stroke();
  terrPath(x, pa, pb); x.strokeStyle = rgba(th.grassHi, .55); x.lineWidth = 2.6; x.stroke();
  for (const s of S.scorch) if (s.x + s.r > x0 && s.x - s.r < x1) {                              // verbranntes Gras
    const rg = x.createRadialGradient(s.x, s.y, s.r * .5, s.x, s.y, s.r * 1.1); rg.addColorStop(0, 'rgba(15,11,8,.9)'); rg.addColorStop(1, 'rgba(15,11,8,0)');
    x.fillStyle = rg; x.fillRect(s.x - s.r * 1.1, s.y - s.r * 1.1, s.r * 2.2, s.r * 2.2);
  }
  x.restore(); x.globalCompositeOperation = 'source-over';
  S.terrainDirty = false; S.dirty = null;
}

/* ---------- Kamera ---------- */
function zMin() { return Math.max(.3, V.cw / (S.W * V.sc0)); }
/* iPad: Feldbreite so wählen, dass Breite und Höhe (VIEW_TOP…Grundgestein) genau zwischen die Leisten passen */
function tabletWorldW() { return Math.round(clamp(V.cw / Math.max(1, V.ch - V.hudT - V.hudB) * (FLOOR + 8 - VIEW_TOP), 760, 1500)); }
function hudBottomPx() { return S.demo ? 0 : V.hudB; }
function updateCamera(dt) {
  let tx = CAM.focusX, tz = S.demo ? Math.max(zMin(), .8) : CAM.userZ;
  const hb = hudBottomPx(), ht = S.demo ? 0 : V.hudT, usable = V.ch - hb - ht;
  if (TABLET) {                                             // feste Gesamtansicht
    const sc = CAM.sc = Math.min(V.cw / S.W, (V.ch - V.hudT - V.hudB) / (FLOOR + 8 - VIEW_TOP - 60));
    CAM.z = sc / V.sc0; CAM.x = S.W / 2; CAM.left = CAM.x - V.cw / sc / 2; CAM.top = FLOOR + 8 + V.hudB / sc - V.ch / sc; CAM.y = CAM.fy = 0;
    return;
  }
  const pts = [];
  for (const p of S.projectiles) pts.push(p, { x: p.x, y: groundAt(p.x) });
  for (const pl of S.planes) pts.push({ x: clamp(pl.x, 0, S.W), y: pl.y }, { x: pl.tx, y: groundAt(pl.tx) });
  if (S.liqOn && S.liqB >= S.liqA) pts.push({ x: S.liqA, y: groundAt(S.liqA) }, { x: S.liqB, y: groundAt(S.liqB) });
  let yTop, yBot;
  if (pts.length) {
    let a = 1e9, b = -1e9; yTop = 1e9; yBot = -1e9;
    for (const p of pts) { a = Math.min(a, p.x); b = Math.max(b, p.x); yTop = Math.min(yTop, p.y); yBot = Math.max(yBot, Math.min(FLOOR, p.y)); }
    tx = clamp((a + b) / 2, 0, S.W); CAM.focusX = tx; yTop -= 55; yBot += 45;
    tz = Math.min(tz, V.cw / (V.sc0 * ((b - a) + 320)), usable / (V.sc0 * (yBot - yTop)));
    CAM.fy = (yTop + yBot) / 2;
  } else if (S.cur && S.phase === 'aim') CAM.fy = groundAt(clamp(CAM.focusX, 0, S.W)) - 45;
  else if (CAM.fy === undefined) CAM.fy = groundAt(clamp(CAM.focusX, 0, S.W)) - 45;
  tz = clamp(tz, zMin(), 1.8);
  const k = dt <= 0 ? 1 : Math.min(1, dt * (pts.length ? 5 : 3.2));
  CAM.z += (tz - CAM.z) * k; CAM.x += (tx - CAM.x) * k; CAM.y = CAM.y === undefined ? CAM.fy : CAM.y + (CAM.fy - CAM.y) * k;
  const sc = CAM.sc = V.sc0 * CAM.z, vw = V.cw / sc;
  CAM.x = vw >= S.W ? S.W / 2 : clamp(CAM.x, vw / 2, S.W - vw / 2);
  CAM.left = CAM.x - vw / 2;
  // Fokus liegt in der Mitte des freien Bereichs zwischen den HUD-Leisten; nie unter das Grundgestein blicken
  const top = CAM.y - (ht + usable / 2) / sc, maxTop = FLOOR + 8 + hb / sc - V.ch / sc;
  CAM.top = Math.min(top, maxTop);
}
function snapCamera() { CAM.x = CAM.focusX; CAM.y = CAM.fy = undefined; CAM.z = S.demo ? Math.max(zMin(), .8) : CAM.userZ; updateCamera(0); }
function worldTransform(c, shx, shy) { c.setTransform(CAM.sc, 0, 0, CAM.sc, -CAM.left * CAM.sc + shx, -CAM.top * CAM.sc + shy); }

function drawProp(c, pr) {
  const im = IMG['prop_' + pr.type], m = SPRITE_META.props[pr.type]; if (!im || !m) return;
  const hU = pr.hu * pr.s, wU = hU * m.w / m.h;
  c.save(); c.translate(pr.x, pr.y + pr.sink * pr.s + (pr.col ? pr.col * hU : 0)); if (pr.rot) c.rotate(pr.rot); if (pr.col) c.translate(rnd(-.4, .4), 0); if (pr.flip) c.scale(-1, 1);
  c.drawImage(pr.char ? X.charred(pr) : im, -wU / 2, -hU, wU, hU); c.restore();
}
const PROP_SIZE = { fir: [36, 2], jungletree: [34, 2], banana: [20, 1.5], tower: [30, 1.5], bunker: [13, 2], teeth: [8, 1.5], sandbag: [6, 1.2], boulder: [10, 2], pine: [34, 2], bare: [26, 2], palm: [30, 1.5], pole: [30, 2], hedgehog: [9, 1.2], wire: [9, 1], ruin: [20, 1.5], rock: [9, 2] };

/* ---------- Geschosse ---------- */
function drawLiquid(c) {
  if (!S.liqOn || S.liqB < S.liqA) return;
  const d = S.liq, h = S.h, b = Math.min(S.W, S.liqB + 1); let i = Math.max(0, S.liqA - 1);
  const top = k => h[k] - d[k] - .9 - Math.sin(S.time * 9 + k * .6) * .3;
  while (i <= b) {
    if (d[i] <= .03) { i++; continue; }
    let j = i; while (j <= b && d[j] > .03) j++;
    c.beginPath(); c.moveTo(i - .6, h[i] + .4); for (let k = i; k < j; k++) c.lineTo(k, top(k)); c.lineTo(j - .4, h[j - 1] + .4);
    for (let k = j - 1; k >= i; k--) c.lineTo(k, h[k] + .6); c.closePath();
    c.fillStyle = '#e8641a'; c.fill();
    c.globalCompositeOperation = 'lighter';
    c.beginPath(); for (let k = i; k < j; k++) k === i ? c.moveTo(k, top(k)) : c.lineTo(k, top(k));
    if (j - i < 2) c.lineTo(i + .8, top(i));
    c.lineJoin = c.lineCap = 'round'; c.strokeStyle = 'rgba(255,150,40,.45)'; c.lineWidth = 4.5; c.stroke();
    c.strokeStyle = 'rgba(255,235,150,.95)'; c.lineWidth = 1.3; c.stroke();
    c.globalCompositeOperation = 'source-over';
    i = j;
  }
}
function drawWalls(c) {
  const wl = S.walls | 0; if (!wl) return;
  c.save(); c.strokeStyle = wl === 1 ? 'rgba(242,193,78,.7)' : wl === 3 ? 'rgba(205,205,198,.9)' : 'rgba(120,200,255,.7)'; c.lineWidth = wl === 3 ? 3 : 1.4; c.setLineDash(wl === 2 ? [5, 5] : []);
  for (const x of [.7, S.W - .7]) { c.beginPath(); c.moveTo(x, CAM.top); c.lineTo(x, groundAt(x)); c.stroke(); }
  c.restore();
}
const visK = () => clamp(1.15 / CAM.z, 1, 3.4);                // Geschosse bleiben auch herausgezoomt erkennbar
function drawDrone(c, t) {
  const d = t.drone, k = visK(), on = (S.time * 4 + t.id) % 1 < .5;
  c.save(); c.translate(d.x, d.y); c.scale(k * 1.5, k * 1.5);
  const di = ok('item_drone');
  if (di) { c.drawImage(di, -5.5, -5.5, 11, 11); if (d.hunt || on) { c.fillStyle = '#ff5038'; c.beginPath(); c.arc(.2, 1.9, .7, 0, 7); c.fill(); } c.restore(); return; }
  c.strokeStyle = '#1b1d1e'; c.lineWidth = .7; c.lineCap = 'round'; c.beginPath(); c.moveTo(-5, -.6); c.lineTo(5, -.6); c.stroke();
  c.fillStyle = '#3a4045'; rrect(c, -2.6, -1.4, 5.2, 2.8, 1.2); c.fill();
  c.fillStyle = d.hunt || on ? '#ff5038' : t.color; c.beginPath(); c.arc(0, .9, .8, 0, 7); c.fill();
  c.strokeStyle = 'rgba(210,225,235,.6)'; c.lineWidth = .35; const rw = 3.4 * Math.abs(Math.sin(S.time * 40 + t.id));
  for (const x of [-5, 5]) { c.beginPath(); c.moveTo(x - rw, -1.6); c.lineTo(x + rw, -1.6); c.stroke(); }
  c.restore();
}
const PROJ_ART = { napalm: 'napalm', cluster: 'cluster', hail: 'cluster', bunker: 'bunker', mole: 'mole', bounce: 'bounce' };
function drawProjectile(c, p) {
  if (p.mole !== undefined) return;
  const w = p.w, a = Math.atan2(p.vy, p.vx), vk = visK() * (p.bomblet ? .8 : 1);
  if (p.dig === undefined && !p.roll) {
    const t = p.tail, n = t ? t.length : 0;
    if (n >= 4) {                                             // Leuchtspur
      c.lineCap = 'round'; c.globalCompositeOperation = 'lighter';
      for (let i = 2; i < n; i += 2) { const q = i / n; c.strokeStyle = `rgba(255,${170 + 70 * q | 0},${60 + 120 * q | 0},${.75 * q})`; c.lineWidth = (.5 + 1.5 * q) * vk; c.beginPath(); c.moveTo(t[i - 2], t[i - 1]); c.lineTo(t[i], t[i + 1]); c.stroke(); }
      c.beginPath(); c.moveTo(t[n - 2], t[n - 1]); c.lineTo(p.x, p.y); c.stroke();
    }
    c.globalCompositeOperation = 'lighter';
    const hr = 6.5 * vk, g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, hr); g.addColorStop(0, 'rgba(255,250,220,.95)'); g.addColorStop(.3, 'rgba(255,200,90,.6)'); g.addColorStop(1, 'rgba(255,120,20,0)');
    c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, hr, 0, 7); c.fill();
    c.globalCompositeOperation = 'source-over';
  }
  c.save(); c.translate(p.x, p.y); c.scale(vk, vk);
  const ri = p.roll && ok('item_roller'), pk = p.bomb ? 'bomb' : p.bomblet ? 'bomblet' : w.kind === 'tsar' ? 'tsar' : w.id === 'v2' ? 'v2' : w.id === 'guided' ? 'missile' : w.rocket ? 'rocket' : PROJ_ART[w.kind] || 'shell', pi = !p.roll && p.dig === undefined && ok('proj_' + pk);
  if (ri) { c.rotate(p.spin || 0); c.drawImage(ri, -3.4, -3.4, 6.8, 6.8); }
  else if (pi) { c.rotate(a); const L = (pk === 'shell' ? 6.5 : pk === 'tsar' ? 15 : pk === 'v2' ? 15 : pk === 'bomblet' ? 7 : pk === 'mole' || pk === 'bounce' ? 8.5 : 10.5) * (p.bomblet ? .7 : 1), H = L * pi.naturalHeight / pi.naturalWidth; c.drawImage(pi, -L / 2, -H / 2, L, H); }
  else if (p.roll) {
    c.rotate(p.spin || 0); c.fillStyle = '#23241f'; c.beginPath(); c.arc(0, 0, 2.2, 0, 7); c.fill();
    c.strokeStyle = '#111'; c.lineWidth = .5; for (let i = 0; i < 6; i++) { const q = i * 1.047; c.beginPath(); c.moveTo(Math.cos(q) * 2, Math.sin(q) * 2); c.lineTo(Math.cos(q) * 3.2, Math.sin(q) * 3.2); c.stroke(); }
    c.fillStyle = '#d33'; c.beginPath(); c.arc(0, 0, .6, 0, 7); c.fill();
  } else if (p.dig !== undefined) { /* im Boden unsichtbar */ }
  else {
    c.rotate(a);
    const s = w.big ? 1.8 : p.bomblet ? .7 : 1;
    if (w.rocket || w.kind === 'tsar' || p.bomb) {
      c.fillStyle = w.kind === 'tsar' ? '#b9bcb4' : p.bomb ? '#2b2e2a' : '#4b5140';
      rrect(c, -3.5 * s, -1 * s, 6 * s, 2 * s, .9 * s); c.fill();
      c.fillStyle = w.kind === 'tsar' ? '#b33a2c' : '#1c1d1a'; poly(c, [[2.3 * s, -1 * s], [4.6 * s, 0], [2.3 * s, 1 * s]]); c.fill();
      c.fillStyle = '#1c1d1a'; poly(c, [[-3.5 * s, -1 * s], [-5 * s, -2.2 * s], [-2.4 * s, -1 * s]]); c.fill(); poly(c, [[-3.5 * s, 1 * s], [-5 * s, 2.2 * s], [-2.4 * s, 1 * s]]); c.fill();
    } else {
      c.fillStyle = w.kind === 'napalm' ? '#b5482a' : w.kind === 'dirt' ? '#6b5334' : w.kind === 'airstrike' ? '#c33' : '#c9a54a';
      rrect(c, -2 * s, -.8 * s, 3 * s, 1.6 * s, .5 * s); c.fill();
      c.fillStyle = '#2a2a26'; poly(c, [[1 * s, -.8 * s], [2.8 * s, 0], [1 * s, .8 * s]]); c.fill();
    }
  }
  c.restore();
}


function drawPlane(c, pl) {
  const im = IMG.plane, w = 52, h = w * SPRITE_META.plane.h / SPRITE_META.plane.w;
  c.save(); c.translate(pl.x, pl.y); c.scale(pl.dir, 1); c.drawImage(im, -w / 2, -h / 2, w, h); c.restore();
}

/* ---------- Hauptbild ---------- */
function drawBackground(c) {
  const th = S.theme, im = IMG['bg_' + th.id];
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (!im || !im.naturalWidth) { c.fillStyle = th.sky[1]; c.fillRect(0, 0, V.cw, V.ch); return; }
  const bh = V.ch * (.86 + .42 * CAM.z), bw = bh * im.naturalWidth / im.naturalHeight;
  const hy = (th.horizon - CAM.top) * CAM.sc;                       // Horizont der Malerei an Welt-Höhe koppeln
  let by = hy * .55 + V.ch * .28 - bh * .66; by = clamp(by, V.ch - bh, 0);
  const bx = clamp(-(bw - V.cw) / 2 - (CAM.x - S.W / 2) * CAM.sc * .3, -(bw - V.cw), 0);
  c.drawImage(im, bx, by, bw, bh);
}

function render() {
  const th = S.theme, c = ctx;
  if (!S.h) { c.fillStyle = '#0c0d0a'; c.fillRect(0, 0, V.cw, V.ch); return; }
  if (S.terrainDirty) renderTerrain();
  drawBackground(c);
  const shx = S.shake > .2 ? rnd(-1, 1) * S.shake * CAM.sc * .35 : 0, shy = S.shake > .2 ? rnd(-1, 1) * S.shake * CAM.sc * .35 : 0;
  worldTransform(c, shx, shy);
  const vl = CAM.left - 40, vr = CAM.left + V.cw / CAM.sc + 40;

  for (const pl of S.planes) drawPlane(c, pl);
  X.drawBack(c);
  for (const pr of S.props) if (pr.x > vl && pr.x < vr) { pr.y = groundAt(pr.x); drawProp(c, pr); }
  for (const p of S.players) if (!p.alive && p.wreck) drawTank(c, p);

  c.drawImage(terrCanvas, 0, 0, S.W, WORLD_H);
  // scharfe Geländekante (die Textur selbst ist niedriger aufgelöst)
  const a = Math.max(0, Math.floor(vl)), b = Math.min(S.W, Math.ceil(vr));
  c.lineJoin = 'round'; terrPath(c, a, b); c.strokeStyle = rgba(th.grassHi, .9); c.lineWidth = .8; c.stroke();

  for (const p of S.players) if (p.alive) drawTank(c, p);
  for (const p of S.players) if (p.alive && p.mag) drawMagnet(c, p);
  for (const p of S.players) if (p.alive && p.drone) drawDrone(c, p);
  drawLiquid(c);
  X.drawWorld(c);
  drawWalls(c);
  if (S.traces && S.traces.length) drawTraces(c);
  for (const p of S.projectiles) drawProjectile(c, p);
  drawFx(c);
  drawParticles(c);
  for (const bm of S.beams) {                               // Laserstrahl
    const f = 1 - bm.t / bm.dur, k = visK(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (const [x0, y0, x1, y1] of bm.segs) for (const [lw, col] of [[7 * k, `rgba(255,40,30,${.35 * f})`], [3 * k, `rgba(255,110,90,${.8 * f})`], [1.1 * k, `rgba(255,255,255,${f})`]]) {
      c.strokeStyle = col; c.lineWidth = lw * (.5 + .5 * f); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    }
    c.globalCompositeOperation = 'source-over';
  }
  for (const bl of S.blasts) {
    const r = Math.max(2, bl.rc), f = bl.t < bl.g ? 1 : Math.max(0, 1 - (bl.t - bl.g) / (bl.dur - bl.g));
    c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(bl.x, bl.y, 0, bl.x, bl.y, r * 1.15); g.addColorStop(0, `rgba(255,252,230,${f})`); g.addColorStop(.55, `rgba(255,190,70,${.9 * f})`); g.addColorStop(.85, `rgba(255,110,20,${.55 * f})`); g.addColorStop(1, 'rgba(200,40,0,0)');
    c.fillStyle = g; c.beginPath(); c.arc(bl.x, bl.y, r * 1.15, 0, 7); c.fill();
    c.globalCompositeOperation = 'source-over';
    c.strokeStyle = `rgba(255,255,255,${.7 * f})`; c.lineWidth = Math.max(.5, 1.6 * f); c.beginPath(); c.arc(bl.x, bl.y, r, 0, 7); c.stroke();
  }
  drawOverlays(c);

  c.setTransform(1, 0, 0, 1, 0, 0);
  if (th.snow && S.cfg.weather) { c.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 70; i++) { const t = S.time * (18 + i % 7 * 5), x = ((i * 137.5 + t * (.6 + S.wind * .15)) % V.cw + V.cw) % V.cw, y = (i * 91.7 + t * 2.2) % V.ch; c.fillRect(x, y, V.dpr * (1 + i % 2), V.dpr * (1 + i % 2)); } }
  X.drawScreen(c);
  if (S.flash > 0) { c.fillStyle = `rgba(255,250,235,${Math.min(1, S.flash)})`; c.fillRect(0, 0, V.cw, V.ch); }
  const vg = c.createRadialGradient(V.cw / 2, V.ch / 2, V.ch * .45, V.cw / 2, V.ch / 2, V.cw * .62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.4)');
  c.fillStyle = vg; c.fillRect(0, 0, V.cw, V.ch);
  if (TABLET) drawOffscreen(c); else if (!S.demo) drawMinimap(c);
}

/* Gemalte Explosions-Animationen (Sprite-Sheets): Bilder weich überblenden */
function drawFx(c) {
  for (const f of S.fx) {
    const nk = f.nuke, im = nk ? IMG.fx_nuke : IMG.fx_boom; if (!im || !im.naturalWidth) continue;
    const cols = 4, n = nk ? 8 : 16, cw = im.naturalWidth / cols, ch = im.naturalHeight / (n / cols);
    const k = f.t / f.dur, q = Math.min(n - 1.001, (nk ? Math.pow(k, .75) : Math.pow(k, .8)) * (n - 1)), i = q | 0, fr = q - i;
    const w = nk ? 270 : f.r * 3.6, h = w * ch / cw, ax = .5, ay = nk ? .885 : .68;
    c.save(); c.translate(f.x, nk ? Math.max(f.y, groundAt(f.x)) + 4 : f.y); if (f.flip) c.scale(-1, 1);
    const fade = nk ? Math.min(1, (1 - k) * 4) : 1;
    for (const [j, a] of [[i, 1 - fr], [i + 1, fr]]) {
      if (j >= n || a <= .01) continue;
      c.globalAlpha = (j === i ? 1 : a) * fade * (j === i && i + 1 >= n ? 1 - fr : 1);
      c.drawImage(im, (j % cols) * cw, ((j / cols) | 0) * ch, cw, ch, -w * ax, -h * ay, w, h);
    }
    c.restore();
  }
  c.globalAlpha = 1;
}

const puffs = {};
function puff(name, stops) {
  if (puffs[name]) return puffs[name];
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); stops.forEach(([o, col]) => g.addColorStop(o, col));
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return puffs[name] = c;
}
function drawParticles(c) {
  const ps = S.particles;
  const smoke = puff('smoke', [[0, 'rgba(70,64,58,.95)'], [.55, 'rgba(52,48,44,.6)'], [1, 'rgba(40,38,36,0)']]);
  const mushD = puff('mushD', [[0, 'rgba(60,44,34,.95)'], [.6, 'rgba(48,38,32,.6)'], [1, 'rgba(40,34,30,0)']]);
  const mushH = puff('mushH', [[0, 'rgba(255,190,90,.95)'], [.5, 'rgba(230,110,40,.6)'], [1, 'rgba(160,50,20,0)']]);
  const flare = puff('flare', [[0, 'rgba(235,60,50,.9)'], [1, 'rgba(200,40,40,0)']]);
  const fire = puff('fire', [[0, 'rgba(255,245,200,1)'], [.35, 'rgba(255,170,50,.85)'], [1, 'rgba(220,60,0,0)']]);
  for (const p of ps) {
    const k = p.life / p.max, s = p.size * 1.35;
    if (p.type === 'smoke') { c.globalAlpha = .6 * k; c.drawImage(smoke, p.x - s, p.y - s, s * 2, s * 2); }
    else if (p.type === 'mush') { c.globalAlpha = .7 * Math.min(1, k * 2); c.drawImage(mushD, p.x - s, p.y - s, s * 2, s * 2); if (k > .45) { c.globalAlpha = (k - .45) * 1.6; c.drawImage(mushH, p.x - s, p.y - s, s * 2, s * 2); } }
    else if (p.type === 'flare') { c.globalAlpha = .7 * k; c.drawImage(flare, p.x - s, p.y - s, s * 2, s * 2); }
    else if (p.type === 'debris') { c.globalAlpha = 1; c.fillStyle = p.color; c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); }
  }
  c.globalCompositeOperation = 'lighter';
  for (const p of ps) {
    const k = p.life / p.max;
    if (p.type === 'fire') { const s = p.size * (.6 + .9 * k); c.globalAlpha = .85 * k; c.drawImage(fire, p.x - s, p.y - s, s * 2, s * 2); }
    else if (p.type === 'spark') { c.globalAlpha = 1; c.strokeStyle = `rgba(255,220,130,${k})`; c.lineWidth = .45; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * .025, p.y - p.vy * .025); c.stroke(); }
  }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}

const FONT = '"DIN Condensed","Avenir Next Condensed","Barlow Condensed","Arial Narrow",sans-serif';
function drawMagnet(c, p) {
  const color = p.magMax > 1 ? '#da86ff' : '#67edff';
  c.save();
  c.translate(p.x, p.y - 5);
  const glow = c.createRadialGradient(0, 0, 12, 0, 0, 24);
  glow.addColorStop(0, rgba(color, 0));
  glow.addColorStop(1, rgba(color, .28 + .07 * Math.sin(S.time * 4)));
  c.fillStyle = glow; c.strokeStyle = color; c.lineWidth = 1;
  c.beginPath(); c.arc(0, 0, 24, 0, 2 * Math.PI); c.fill(); c.stroke();
  c.fillStyle = '#fff';
  for (let i = 0; i < p.mag; i++) {
    c.beginPath(); c.arc((i - (p.mag - 1) / 2) * 4, -19, 1.4, 0, 7); c.fill();
  }
  c.restore();
}
function drawTraces(c) {
  const k = Math.min(2.6, 1 / CAM.z); c.save(); c.lineWidth = .55 * k; c.lineJoin = 'round'; c.globalAlpha = .8;
  for (const tr of S.traces) {
    if (!visibleTrace(tr) || (tr.until && S.time >= tr.until)) continue;
    c.save();
    if (tr.until) c.globalAlpha *= Math.min(1, tr.until - S.time);
    const t = tr.pts; c.strokeStyle = tr.c; c.beginPath(); let pen = false;
    for (let i = 0; i < t.length; i++) { if (t[i] === null) { pen = false; continue; } pen ? c.lineTo(t[i], t[i + 1]) : c.moveTo(t[i], t[i + 1]); pen = true; i++; }
    if (tr.style) {
      const smoke = tr.style === 'smokeTrace';
      c.lineCap = 'round';
      c.lineWidth = (smoke ? 3.2 : 2) * k;
      c.strokeStyle = smoke ? '#28374588' : '#ff8200bb';
      c.stroke();
      c.lineWidth = (smoke ? 1.9 : 1) * k;
      c.strokeStyle = smoke ? '#eef5ffcc' : '#fff59c';
      if (smoke) c.setLineDash([.6 * k, 1.6 * k]);
    }
    c.stroke(); c.restore();
  }
  c.restore();
}
function drawOverlays(c) {
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  const k = Math.min(2.6, 1 / CAM.z);                    // Beschriftung bleibt beim Herauszoomen lesbar
  if (!S.demo) for (const p of S.players) {
    if (!p.alive) continue;
    const y = p.y - 24 - 9 * k, cur = p === S.cur && S.phase === 'aim';
    const label = (AI_TYPES[p.personality] ? AI_TYPES[p.personality][0] + ' ' : '') + p.name.toUpperCase();
    c.font = `bold ${6 * k}px ${FONT}`; c.lineJoin = 'round'; c.lineWidth = .55 * k; c.strokeStyle = 'rgba(0,0,0,.9)'; c.strokeText(label, p.x, y); c.fillStyle = cur ? '#fff' : 'rgba(255,255,255,.85)'; c.fillText(label, p.x, y);
    c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(p.x - 10.5 * k, y + 1.5 * k, 21 * k, 2.6 * k);
    c.fillStyle = p.hp > 50 ? '#6fd24f' : p.hp > 25 ? '#e8b730' : '#e24b35'; c.fillRect(p.x - 10 * k, y + 2 * k, 20 * k * p.hp / 100, 1.6 * k);
    if (p.shield > 0) { c.fillStyle = '#ffd45c'; c.fillRect(p.x - 10 * k, y + 3.4 * k, 20 * k * Math.min(1, p.shield / (p.shMax || 100)), .5 * k); }
    if (cur) { const b = Math.sin(S.time * 6) * 1.5; c.fillStyle = p.color; c.strokeStyle = '#fff'; c.lineWidth = .5 * k; poly(c, [[p.x - 3.5 * k, y - 13 * k + b], [p.x + 3.5 * k, y - 13 * k + b], [p.x, y - 8 * k + b]]); c.fill(); c.stroke(); }
  }
  const p = S.cur;                                          // Zielhilfe für menschliche Spieler
  if (p && S.phase === 'aim' && !p.ai) {
    const m = muzzlePos(p), a = rad(p.angle), v = p.power * VEL_K; let x = m.x, y = m.y, vx = Math.cos(a) * v, vy = -Math.sin(a) * v;
    const lz = WEAPONS[p.weapon].kind === 'laser', ring = WEAPONS[p.weapon].kind === 'ring';
    if (ring) {                                             // Rundumschlag: Wirkradius statt Flugbahn
      c.save(); c.setLineDash([3 * k, 3 * k]); c.lineDashOffset = -S.time * 14; c.lineWidth = 1 * k; c.strokeStyle = 'rgba(255,225,150,.9)';
      c.beginPath(); c.arc(p.x, p.y - 5, WEAPONS.ring.r, 0, 7); c.stroke(); c.fillStyle = 'rgba(255,190,70,.1)'; c.fill(); c.restore();
    }
    for (let i = 0; i < 12 && !ring; i++) {
      if (lz) { x += Math.cos(a) * 9; y -= Math.sin(a) * 9; } else for (let j = 0; j < 2; j++) { vy += GRAV / 60; x += vx / 60; y += vy / 60; }
      const rr = (1.7 - i * .07) * k; c.fillStyle = `rgba(0,0,0,${.45 - i * .03})`; c.beginPath(); c.arc(x, y, rr + .5 * k, 0, 7); c.fill();
      c.fillStyle = `rgba(255,${245 - i * 4},${200 - i * 8},${.95 - i * .06})`; c.beginPath(); c.arc(x, y, rr, 0, 7); c.fill();
    }
  }
  for (const t of S.texts) {
    const q = t.t / 1.4; c.globalAlpha = 1 - q * q; c.font = `bold ${8 * k}px ${FONT}`;
    c.lineWidth = 1.2 * k; c.strokeStyle = 'rgba(0,0,0,.8)'; c.strokeText(t.txt, t.x, t.y - q * 16); c.fillStyle = t.color; c.fillText(t.txt, t.x, t.y - q * 16);
  }
  c.globalAlpha = 1;
}

/* Geschosse oberhalb des Bildes: Pfeil mit Höhe am oberen Rand (iPad-Gesamtansicht) */
function drawOffscreen(c) {
  const top = (S.demo ? 0 : V.hudT) + 6 * V.dpr, d = V.dpr;
  c.textAlign = 'center'; c.textBaseline = 'top'; c.font = `bold ${12 * d}px ${FONT}`;
  for (const p of S.projectiles) {
    const sy = (p.y - CAM.top) * CAM.sc; if (sy >= top - 6 * d) continue;
    const sx = clamp((p.x - CAM.left) * CAM.sc, 14 * d, V.cw - 14 * d);
    c.fillStyle = '#f2c14e'; c.strokeStyle = 'rgba(0,0,0,.85)'; c.lineWidth = 1.5 * d;
    c.beginPath(); c.moveTo(sx, top); c.lineTo(sx + 7 * d, top + 11 * d); c.lineTo(sx - 7 * d, top + 11 * d); c.closePath(); c.stroke(); c.fill();
    const t = Math.round((CAM.top + top / CAM.sc - p.y) / 10) * 10 + ' m';
    c.lineWidth = 3 * d; c.strokeText(t, sx, top + 14 * d); c.fillStyle = '#fff'; c.fillText(t, sx, top + 14 * d);
  }
}

/* ---------- Übersichtskarte ---------- */
function minimapRect() { const w = Math.min(V.cw * .34, 300 * V.dpr), h = 22 * V.dpr; return { x: (V.cw - w) / 2, y: V.hudT + 6 * V.dpr, w, h }; }
function drawMinimap(c) {
  const r = minimapRect(), sx = r.w / S.W, y0 = 180, sy = r.h / (FLOOR - y0);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = 'rgba(12,14,10,.62)'; c.fillRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6);
  c.strokeStyle = 'rgba(0,0,0,.9)'; c.lineWidth = V.dpr; c.strokeRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6);
  c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip();
  c.fillStyle = 'rgba(190,180,140,.55)'; c.beginPath(); c.moveTo(r.x, r.y + r.h);
  for (let i = 0; i <= S.W; i += 6) c.lineTo(r.x + i * sx, r.y + (S.h[i] - y0) * sy);
  c.lineTo(r.x + r.w, r.y + r.h); c.fill();
  for (const p of S.players) if (p.alive) {
    const px = r.x + p.x * sx, py = r.y + (p.y - y0) * sy - 2 * V.dpr, s = (p === S.cur ? 3.4 : 2.5) * V.dpr;
    c.fillStyle = p.color; c.fillRect(px - s, py - s, s * 2, s * 2); c.strokeStyle = p === S.cur ? '#fff' : 'rgba(0,0,0,.8)'; c.lineWidth = V.dpr * .8; c.strokeRect(px - s, py - s, s * 2, s * 2);
  }
  c.fillStyle = '#fff'; for (const pr of S.projectiles) c.fillRect(r.x + pr.x * sx - V.dpr, r.y + Math.max(0, (pr.y - y0) * sy) - V.dpr, 2 * V.dpr, 2 * V.dpr);
  c.restore();
  c.strokeStyle = '#f2c14e'; c.lineWidth = V.dpr * 1.2; c.strokeRect(r.x + CAM.left * sx, r.y - 2, Math.min(r.w, V.cw / CAM.sc * sx), r.h + 4);
}

/* ---------- Symbole für Munition ---------- */
function drawDepotEffect(c, w) {
  const field = ['tracer', 'smokeTrace', 'mag', 'mag2'].indexOf(w.id);
  const img = ok(field >= 0 ? 'depot_fields' : 'depot_effects');
  if (!img) return false;
  const size = img.naturalWidth / 2;
  const tile = (i, x, y, d) => c.drawImage(img, (i % 2) * size, (i >> 1) * size, size, size, x, y, d, d);
  if (field >= 0) { tile(field, 0, 0, 24); return true; }
  const index = ['laser', 'guided', 'clear'].indexOf(w.id);
  if (index >= 0) { tile(index, 0, 0, 24); return true; }
  if (w.kind !== 'hail' && w.kind !== 'cluster') return false;

  // Die Zahl der Einzelmotive folgt den Spieldaten.
  c.save();
  if (w.tier > 1) {
    c.shadowColor = '#ff9327';
    c.shadowBlur = c.canvas.width / 28;
  }
  if (w.kind === 'hail') {
    c.translate(12, 12);
    tile(2, -5, -5, 10);
    const d = Math.min(7, 54 / w.subs);
    for (let i = 0; i < w.subs; i++) {
      tile(3, -d / 2, -11.9, d);
      c.rotate(2 * Math.PI / w.subs);
    }
  } else {
    const carrier = ok('proj_cluster');
    if (carrier) c.drawImage(carrier, 2, 0, 20, 6.7);
    const cols = Math.ceil(w.subs / 2), d = Math.min(8, 24 / cols);
    for (const [row, count] of [w.subs - cols, cols].entries()) {
      for (let i = 0; i < count; i++) {
        tile(3, 12 + (i - count / 2) * d, 7 + row * 8 + (8 - d) / 2, d);
      }
    }
  }
  c.restore();
  return true;
}

function drawIcon(cnv, id) {
  const c = cnv.getContext('2d'), s = cnv.width / 24, wd = WEAPONS[id] || {}, art = ok('item_' + id) || ok('item_' + (wd.icon || id)); id = wd.icon || id; c.setTransform(s, 0, 0, s, 0, 0); c.clearRect(0, 0, 24, 24);
  const tile = DEPOT_ART.get(wd.id), img = tile && ok('depot_' + tile.sheet);
  c.imageSmoothingQuality = 'high';
  if (drawDepotEffect(c, wd)) { /* eigenes Motiv */ }
  else if (img) {
    const tw = img.naturalWidth / 4, th = img.naturalHeight / 2;
    c.drawImage(img, tile.col * tw, tile.row * th, tw, th, 0, 0, 24, 24);
  } else if (art) c.drawImage(art, 1, 1, 22, 22);
  else {
  c.lineCap = 'round'; c.lineJoin = 'round';
  const shell = (col, tip, k = 1) => { c.save(); c.translate(12, 12); c.rotate(-.7); c.scale(k, k); c.fillStyle = col; rrect(c, -8, -3, 11, 6, 1); c.fill(); c.fillStyle = tip; c.beginPath(); c.moveTo(3, -3); c.quadraticCurveTo(9, -2.6, 10, 0); c.quadraticCurveTo(9, 2.6, 3, 3); c.fill(); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(-8, -3, 2, 6); c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(-6, -2.4, 12, 1); c.restore(); };
  const rocket = (col, k = 1) => { c.save(); c.translate(12, 12); c.rotate(-.7); c.scale(k, k); c.fillStyle = '#e9812d'; poly(c, [[-8, -1.6], [-12, 0], [-8, 1.6]]); c.fill(); c.fillStyle = col; rrect(c, -8, -2.3, 13, 4.6, 2); c.fill(); c.fillStyle = '#22241f'; poly(c, [[3, -2.3], [9, 0], [3, 2.3]]); c.fill(); poly(c, [[-8, -2.3], [-10.5, -5.5], [-5, -2.3]]); c.fill(); poly(c, [[-8, 2.3], [-10.5, 5.5], [-5, 2.3]]); c.fill(); c.restore(); };
  switch (id) {
    case 'he75': shell('#c9a54a', '#3a3a34', .85); break;
    case 'he88': shell('#c9a54a', '#a33226', 1.05); break;
    case 'katjuscha': for (const o of [-5, 0, 5]) { c.save(); c.translate(o, -o * .6); rocket('#59624a', .62); c.restore(); } break;
    case 'v2': rocket('#d8d8d0', 1.05); break;
    case 'bounce': shell('#c9a54a', '#2f6fc4', .8); c.strokeStyle = '#e9e5d3'; c.lineWidth = 1.2; c.setLineDash([1.5, 1.8]); c.beginPath(); c.moveTo(2, 21); c.quadraticCurveTo(6, 12, 10, 21); c.quadraticCurveTo(13.5, 14, 17, 21); c.quadraticCurveTo(19.5, 16.5, 22, 21); c.stroke(); c.setLineDash([]); break;
    case 'guided': rocket('#8fa3ad', .85); c.strokeStyle = '#e24b35'; c.lineWidth = 1.3; c.beginPath(); c.arc(18, 17, 3.6, 0, 7); c.moveTo(18, 12); c.lineTo(18, 22); c.moveTo(13, 17); c.lineTo(23, 17); c.stroke(); break;
    case 'laser': c.strokeStyle = 'rgba(255,60,40,.45)'; c.lineWidth = 5; c.beginPath(); c.moveTo(3, 20); c.lineTo(21, 4); c.stroke(); c.strokeStyle = '#ff6a50'; c.lineWidth = 2.4; c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = .9; c.stroke(); c.fillStyle = '#ffd9a0'; for (let i = 0; i < 6; i++) { const q = i * 1.05; c.beginPath(); c.moveTo(21, 4); c.lineTo(21 + Math.cos(q) * 3, 4 + Math.sin(q) * 3); c.lineTo(21 + Math.cos(q + .4) * 1.2, 4 + Math.sin(q + .4) * 1.2); c.fill(); } break;
    case 'clear': c.fillStyle = '#7a5f3a'; c.beginPath(); c.moveTo(1, 22); c.lineTo(1, 12); c.lineTo(5, 12); c.quadraticCurveTo(12, 24, 19, 12); c.lineTo(23, 12); c.lineTo(23, 22); c.fill(); c.fillStyle = '#5f7a34'; c.fillRect(1, 11, 4, 1.6); c.fillRect(19, 11, 4, 1.6); c.fillStyle = '#c9a54a'; for (const [x, y] of [[8, 7], [12, 4], [16, 7], [12, 9]]) { c.fillRect(x - 1, y - 1, 2, 2); } break;
    case 'cluster': shell('#59624a', '#2a2a26', .7); c.fillStyle = '#c9a54a'; for (const [x, y] of [[5, 17], [11, 19], [17, 17], [8, 13.5]]) { c.beginPath(); c.arc(x, y + 1, 1.7, 0, 7); c.fill(); } break;
    case 'napalm': c.fillStyle = '#e2551f'; c.beginPath(); c.moveTo(12, 2); c.bezierCurveTo(20, 10, 20, 15, 17, 19); c.bezierCurveTo(15, 22, 9, 22, 7, 19); c.bezierCurveTo(3, 14, 9, 11, 12, 2); c.fill(); c.fillStyle = '#ffc640'; c.beginPath(); c.moveTo(12, 10); c.bezierCurveTo(16, 14, 16, 18, 12, 20); c.bezierCurveTo(8, 18, 9, 14, 12, 10); c.fill(); break;
    case 'bunker': c.fillStyle = '#5c4a30'; c.fillRect(2, 13, 20, 9); c.save(); c.translate(12, 10); c.rotate(Math.PI / 2 + .7); c.translate(-12, -12); shell('#7b8087', '#2a2a26', .9); c.restore(); break;
    case 'roller': c.fillStyle = '#8a9096'; c.beginPath(); c.arc(12, 12, 6, 0, 7); c.fill(); c.strokeStyle = '#8a9096'; c.lineWidth = 1.6; for (let i = 0; i < 8; i++) { const a = i * .785; c.beginPath(); c.moveTo(12 + Math.cos(a) * 6, 12 + Math.sin(a) * 6); c.lineTo(12 + Math.cos(a) * 9, 12 + Math.sin(a) * 9); c.stroke(); } c.fillStyle = '#d33'; c.beginPath(); c.arc(12, 12, 1.8, 0, 7); c.fill(); break;
    case 'airstrike': c.fillStyle = '#59624a'; c.beginPath(); c.moveTo(22, 9); c.lineTo(8, 7); c.lineTo(4, 3); c.lineTo(2, 3); c.lineTo(4, 10); c.lineTo(16, 12); c.closePath(); c.fill(); poly(c, [[14, 10], [7, 10.5], [5, 14], [12, 13]]); c.fill(); c.fillStyle = '#c9a54a'; for (const [x, y] of [[7, 17], [12, 19], [17, 17]]) { c.beginPath(); c.ellipse(x, y, 1.2, 2.2, 0, 0, 7); c.fill(); } break;
    case 'tsar': c.fillStyle = '#e8b730'; c.beginPath(); c.arc(12, 12, 10, 0, 7); c.fill(); c.fillStyle = '#1b1b19'; for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2.094; c.beginPath(); c.moveTo(12, 12); c.arc(12, 12, 8.5, a - .52, a + .52); c.closePath(); c.fill(); } c.fillStyle = '#e8b730'; c.beginPath(); c.arc(12, 12, 3, 0, 7); c.fill(); c.fillStyle = '#1b1b19'; c.beginPath(); c.arc(12, 12, 1.7, 0, 7); c.fill(); break;
    case 'dirt': c.fillStyle = '#7a5f3a'; c.beginPath(); c.moveTo(2, 20); c.quadraticCurveTo(12, 2, 22, 20); c.fill(); c.fillStyle = '#5f7a34'; c.beginPath(); c.moveTo(6, 14); c.quadraticCurveTo(12, 3, 18, 14); c.quadraticCurveTo(12, 8, 6, 14); c.fill(); break;
    case 'hail': shell('#59624a', '#c8372d', .6); c.strokeStyle = '#ffb34a'; c.lineWidth = 1.3; for (const [x, y, q] of [[4, 6, -9], [12, 3, 0], [20, 6, 9]]) { c.beginPath(); c.moveTo(12 + q * .2, 12); c.quadraticCurveTo(x, y - 2, x + q * .25, y + 5); c.stroke(); } break;
    case 'ring': c.strokeStyle = '#ffb34a'; c.lineWidth = 1.6; c.beginPath(); c.arc(12, 13, 9.5, Math.PI, 0); c.stroke(); c.strokeStyle = 'rgba(255,179,74,.5)'; c.beginPath(); c.arc(12, 13, 6, Math.PI, 0); c.stroke(); c.fillStyle = '#59624a'; rrect(c, 7, 15, 10, 4, 1); c.fill(); c.fillRect(10, 12.5, 4, 3); c.fillStyle = '#23241f'; c.fillRect(6, 19, 12, 2); break;
    case 'mole': c.fillStyle = '#7a5f3a'; c.fillRect(1, 9, 22, 13); c.strokeStyle = '#1e1810'; c.lineWidth = 3; c.beginPath(); c.moveTo(12, 9); c.bezierCurveTo(10, 14, 16, 15, 13, 21); c.moveTo(11.5, 13); c.quadraticCurveTo(6, 15, 4, 20); c.stroke(); c.fillStyle = '#c8ccd0'; poly(c, [[9, 2], [15, 2], [12, 9]]); c.fill(); break;
    case 'shield2': c.fillStyle = '#59624a'; c.beginPath(); c.moveTo(12, 2); c.lineTo(21, 5); c.lineTo(20, 14); c.quadraticCurveTo(17, 20, 12, 22); c.quadraticCurveTo(7, 20, 4, 14); c.lineTo(3, 5); c.closePath(); c.fill(); c.strokeStyle = '#e8b730'; c.lineWidth = 1.4; c.stroke(); c.fillStyle = '#e8b730'; for (const y of [8, 12, 16]) c.fillRect(8, y, 8, 1.6); break;
    case 'drone': c.strokeStyle = '#c8ccd0'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(3, 9); c.lineTo(21, 9); c.stroke(); c.lineWidth = 1; for (const x of [4, 20]) { c.beginPath(); c.moveTo(x - 3.2, 6.5); c.lineTo(x + 3.2, 6.5); c.stroke(); c.beginPath(); c.moveTo(x, 6.5); c.lineTo(x, 9); c.stroke(); } c.fillStyle = '#59624a'; rrect(c, 7, 7.5, 10, 6.5, 2.4); c.fill(); c.fillStyle = '#ff5038'; c.beginPath(); c.arc(12, 14, 1.7, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,80,56,.7)'; c.setLineDash([1.4, 1.6]); c.beginPath(); c.moveTo(12, 16); c.lineTo(12, 22); c.stroke(); c.setLineDash([]); break;
    case 'auto': c.strokeStyle = '#e8b730'; c.lineWidth = 2; c.beginPath(); c.arc(12, 12, 8, -1.1, 3.9); c.stroke(); c.fillStyle = '#e8b730'; poly(c, [[14, 1.5], [19.5, 5], [13.5, 8]]); c.fill(); c.fillStyle = '#c8ccd0'; poly(c, [[13, 6.5], [9, 13], [12, 13], [11, 17.5], [15.5, 11], [12.5, 11]]); c.fill(); break;
    case 'repair': c.strokeStyle = '#c8ccd0'; c.lineWidth = 3; c.beginPath(); c.moveTo(6, 18); c.lineTo(15, 9); c.stroke(); c.beginPath(); c.arc(17, 7, 3.6, .2, 4.4); c.stroke(); c.fillStyle = '#6fd24f'; c.fillRect(3, 4, 6, 2); c.fillRect(5, 2, 2, 6); break;
    case 'shield': c.fillStyle = '#7b8087'; c.beginPath(); c.moveTo(12, 2); c.lineTo(20, 5); c.lineTo(19, 14); c.quadraticCurveTo(16, 20, 12, 22); c.quadraticCurveTo(8, 20, 5, 14); c.lineTo(4, 5); c.closePath(); c.fill(); c.strokeStyle = '#ffd45c'; c.lineWidth = 1.2; c.strokeRect(8, 7, 3.5, 3); c.strokeRect(12.5, 7, 3.5, 3); c.strokeRect(10, 11.5, 4, 3); break;
    case 'chute': c.fillStyle = '#e8e2cf'; c.beginPath(); c.moveTo(2, 11); c.bezierCurveTo(3, -1, 21, -1, 22, 11); c.closePath(); c.fill(); c.fillStyle = '#c8372d'; c.beginPath(); c.moveTo(9, 11); c.bezierCurveTo(9, 2, 15, 2, 15, 11); c.closePath(); c.fill(); c.strokeStyle = '#c8ccd0'; c.lineWidth = .6; for (const x of [2, 9, 15, 22]) { c.beginPath(); c.moveTo(x, 11); c.lineTo(12, 20); c.stroke(); } c.fillStyle = '#59624a'; c.fillRect(10, 19, 4, 3); break;
    case 'fuel': c.fillStyle = '#59624a'; rrect(c, 5, 5, 14, 17, 1.5); c.fill(); c.fillRect(7, 2, 5, 4); c.strokeStyle = '#2f3527'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(8, 9); c.lineTo(16, 18); c.moveTo(16, 9); c.lineTo(8, 18); c.stroke(); c.fillStyle = '#c9a54a'; c.fillRect(13, 2.6, 4, 2); break;
  }
  }
  if (wd.tier && cnv.id === "wIcon") { c.setTransform(s, 0, 0, s, 0, 0); for (let i = 0; i < wd.tier; i++) { c.fillStyle = '#14160f'; c.fillRect(.5 + i * 4.2, 20.2, 3.8, 3.8); c.fillStyle = '#f2c14e'; c.fillRect(1.1 + i * 4.2, 20.8, 2.6, 2.6); } }
}
