'use strict';
/* ===== BrawlTank – Grafik (alles prozedural gezeichnet) ===== */
let cv, ctx;
const PX = 6;                       // Sprite-Auflösung: Pixel pro Welt-Einheit
const spriteCache = {};
let terrCanvas = document.createElement('canvas'), bgCanvas = document.createElement('canvas'), soilTile = null;

function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
function mix(a, b, t) { const A = hex2rgb(a), B = hex2rgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
function shade(h, t) { return t > 0 ? mix(h, '#ffffff', t) : mix(h, '#000000', -t); }
function rgba(h, a) { const c = hex2rgb(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
function seeded(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
function poly(c, pts) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); }
function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

/* ---------- Panzer ---------- */
function tankPaint(color, wreck) { return wreck ? '#2b2925' : mix(color, '#5b6046', .46); }

function drawTankBody(c, m, color, num, wreck) {
  const paint = tankPaint(color, wreck), dk = shade(paint, -.38), lt = shade(paint, .28), half = m.L / 2, th = 4.6;
  const R = seeded(m.id.length * 97 + m.L * 13);
  c.lineJoin = 'round';
  // Kette
  c.fillStyle = '#151513'; rrect(c, -half - .6, -th, m.L + 1.2, th, 2.1); c.fill();
  c.strokeStyle = '#3d3b36'; c.lineWidth = .35; c.setLineDash([.5, .55]);
  c.beginPath(); c.moveTo(-half + 1, -.2); c.lineTo(half - 1, -.2); c.moveTo(-half + 1, -th + .2); c.lineTo(half - 1, -th + .2); c.stroke(); c.setLineDash([]);
  // Laufrollen
  const n = m.wn, span = m.L - 5.4;
  for (let i = 0; i < n; i++) {
    const x = -half + 2.7 + span * i / (n - 1), y = -m.wr - .35;
    c.fillStyle = '#23231f'; c.beginPath(); c.arc(x, y, m.wr, 0, 7); c.fill();
    c.fillStyle = wreck ? '#34312c' : shade(paint, -.25); c.beginPath(); c.arc(x, y, m.wr * .68, 0, 7); c.fill();
    c.fillStyle = dk; c.beginPath(); c.arc(x, y, m.wr * .26, 0, 7); c.fill();
    c.strokeStyle = rgba('#ffffff', .12); c.lineWidth = .18; c.beginPath(); c.arc(x, y, m.wr * .68, 3.6, 5.4); c.stroke();
  }
  for (const sx of [-half + .9, half - .9]) {       // Leit-/Triebrad
    c.fillStyle = '#2a2a26'; c.beginPath(); c.arc(sx, -th + 1.5, 1.35, 0, 7); c.fill();
    c.fillStyle = dk; c.beginPath(); c.arc(sx, -th + 1.5, .6, 0, 7); c.fill();
  }
  if (m.rollers) for (let i = 0; i < 3; i++) { c.fillStyle = '#2a2a26'; c.beginPath(); c.arc(-half + 5 + i * (m.L - 10) / 2, -th + .7, .55, 0, 7); c.fill(); }
  // Wanne
  const y0 = -th + .5, y1 = -th - m.hh;
  const hull = [[-half + .3, y0], [-half - .2, y0 - m.hh * .7], [-half + 1.6, y1], [half - m.gl, y1], [half + .7, y0 - m.hh * .42], [half - .2, y0]];
  let g = c.createLinearGradient(0, y1, 0, y0); g.addColorStop(0, lt); g.addColorStop(.25, paint); g.addColorStop(1, dk);
  poly(c, hull); c.fillStyle = g; c.fill();
  c.save(); c.clip();                                 // Tarnflecken + Verschmutzung
  if (!wreck) {
    c.fillStyle = rgba(shade(paint, -.5), .38);
    for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(-half + R() * m.L, y1 + R() * m.hh, 2 + R() * 3.5, 1 + R() * 1.6, R() * 3, 0, 7); c.fill(); }
    c.fillStyle = rgba(shade(paint, .35), .16);
    for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(-half + R() * m.L, y1 + R() * m.hh, 2 + R() * 3, 1 + R(), R() * 3, 0, 7); c.fill(); }
  }
  g = c.createLinearGradient(0, y0 - 2, 0, y0); g.addColorStop(0, 'rgba(60,45,25,0)'); g.addColorStop(1, 'rgba(60,45,25,.55)');
  c.fillStyle = g; c.fillRect(-half - 1, y0 - 2, m.L + 2, 2);
  c.restore();
  poly(c, hull); c.strokeStyle = shade(paint, -.6); c.lineWidth = .3; c.stroke();
  c.strokeStyle = rgba('#ffffff', .28); c.lineWidth = .22; c.beginPath(); c.moveTo(-half + 1.8, y1 + .15); c.lineTo(half - m.gl, y1 + .15); c.stroke();
  if (m.skirt) {                                       // Seitenschürzen
    c.fillStyle = shade(paint, -.14); c.fillRect(-half + 1.2, y0 - 1.1, m.L - 3.4, 2.7);
    c.strokeStyle = shade(paint, -.5); c.lineWidth = .2;
    for (let x = -half + 1.2; x <= half - 2.2; x += (m.L - 3.4) / 7) { c.beginPath(); c.moveTo(x, y0 - 1.1); c.lineTo(x, y0 + 1.6); c.stroke(); }
    c.strokeRect(-half + 1.2, y0 - 1.1, m.L - 3.4, 2.7);
    c.fillStyle = rgba('#ffffff', .14); c.fillRect(-half + 1.2, y0 - 1.1, m.L - 3.4, .3);
  } else {                                             // Kettenblech + Nieten
    c.fillStyle = shade(paint, -.2); c.fillRect(-half - .4, y0 - .6, m.L + .9, .7);
    c.fillStyle = rgba('#000000', .35); for (let x = -half + 1; x < half; x += 2.2) c.fillRect(x, y0 - .35, .3, .3);
  }
  // Anbauteile
  c.fillStyle = '#26221d'; c.fillRect(-half + .2, y1 + .9, 1.6, 1.3);                           // Auspuff
  c.fillStyle = shade(paint, -.3); c.fillRect(-half + 3, y1 - .9, 3.6, .9);                     // Staukiste
  c.strokeStyle = shade(paint, -.55); c.lineWidth = .15; c.strokeRect(-half + 3, y1 - .9, 3.6, .9);
  c.fillStyle = '#3a3229'; c.fillRect(-half + 8, y1 - .35, 4.5, .35);                            // Werkzeug
  if (!wreck) { c.fillStyle = '#f5e7a8'; c.beginPath(); c.arc(half - m.gl * .45, y1 + m.hh * .28, .45, 0, 7); c.fill(); }
  c.strokeStyle = '#1f1d1a'; c.lineWidth = .3; c.beginPath(); c.moveTo(half - 1, y0 - 1); c.quadraticCurveTo(half + 1.2, y0 - .4, half - .6, y0 - .1); c.stroke(); // Schlepphaken

  // Turm
  const T = m.t, tx = T.off, ty = y1, w2 = T.w / 2;
  let shape;
  if (T.type === 'box') shape = [[tx - w2, ty], [tx - w2 + .3, ty - T.h], [tx + w2 - 1.6, ty - T.h], [tx + w2, ty - T.h * .5], [tx + w2 - .4, ty]];
  else if (T.type === 'wedge') shape = [[tx - w2 + 1.5, ty], [tx - w2, ty - 1], [tx - w2, ty - T.h], [tx + w2 * .25, ty - T.h], [tx + w2, ty - T.h * .42], [tx + w2 - 1.2, ty]];
  const turretPath = () => {
  c.beginPath();
  if (shape) poly(c, shape);
  else if (T.type === 'dome') { c.moveTo(tx - w2, ty); c.bezierCurveTo(tx - w2, ty - T.h * 1.25, tx + w2, ty - T.h * 1.25, tx + w2, ty); c.closePath(); }
  else { c.moveTo(tx - w2, ty); c.lineTo(tx - w2 + .3, ty - T.h * .7); c.quadraticCurveTo(tx - w2 + 1, ty - T.h, tx - w2 + 3, ty - T.h); c.lineTo(tx + w2 - 3.4, ty - T.h); c.quadraticCurveTo(tx + w2, ty - T.h * .8, tx + w2, ty - T.h * .25); c.lineTo(tx + w2 - .6, ty); c.closePath(); }
  };
  turretPath();
  g = c.createLinearGradient(0, ty - T.h, 0, ty); g.addColorStop(0, shade(paint, .34)); g.addColorStop(.35, paint); g.addColorStop(1, shade(paint, -.32));
  c.fillStyle = g; c.fill();
  c.save(); c.clip();
  if (!wreck) {
    c.fillStyle = rgba(shade(paint, -.5), .35);
    for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(tx - w2 + R() * T.w, ty - R() * T.h, 1.5 + R() * 2.5, 1 + R(), R() * 3, 0, 7); c.fill(); }
    // Kennfarbe des Spielers
    c.fillStyle = color; c.fillRect(tx - w2 + 1.7, ty - T.h - 1, 1.7, T.h + 2);
    c.fillStyle = rgba('#ffffff', .25); c.fillRect(tx - w2 + 1.7, ty - T.h - 1, .35, T.h + 2);
    c.fillStyle = rgba('#ffffff', .8);                 // taktisches Zeichen (spiegelsymmetrisch)
    for (let k = 0; k <= num % 3; k++) c.fillRect(tx - w2 + 4.3 + k * 1.1, ty - T.h * .68, .6, T.h * .42);
  }
  c.restore();
  turretPath(); c.strokeStyle = shade(paint, -.62); c.lineWidth = .3; c.stroke();
  // Blende, Kuppel, MG, Antenne
  const pv = pivotLocal(m);
  c.fillStyle = shade(paint, -.3); c.beginPath(); c.arc(pv.x + 1.2, pv.y, Math.min(1.9, T.h * .36), 0, 7); c.fill();
  c.strokeStyle = shade(paint, -.6); c.lineWidth = .2; c.stroke();
  c.fillStyle = shade(paint, -.18); rrect(c, tx - w2 * .25, ty - T.h - 1.15, 3.2, 1.3, .4); c.fill(); c.stroke();
  c.fillStyle = '#16181a'; c.fillRect(tx - w2 * .25 + .5, ty - T.h - .8, 2.2, .35);
  c.strokeStyle = '#1b1b19'; c.lineWidth = .32; c.beginPath(); c.moveTo(tx - w2 * .25 + 2.6, ty - T.h - 1.4); c.lineTo(tx - w2 * .25 + 6, ty - T.h - 2.3); c.stroke();
  if (!wreck) {
    const ax = tx - w2 + .9, ay = ty - T.h * (T.type === 'dome' ? .55 : 1);
    c.strokeStyle = '#191917'; c.lineWidth = .16; c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax - .8, ay - 9); c.stroke();
    c.fillStyle = color; poly(c, [[ax - .8, ay - 9], [ax - 4.4, ay - 8.2], [ax - .7, ay - 7.2]]); c.fill();
    c.strokeStyle = rgba('#000000', .4); c.lineWidth = .12; c.stroke();
  }
}

function tankSprite(p, wreck) {
  const k = p.model.id + p.color + p.id + (wreck ? 'w' : '');
  if (!spriteCache[k]) {
    const c = document.createElement('canvas'); c.width = 60 * PX; c.height = 36 * PX;
    const x = c.getContext('2d'); x.scale(PX, PX); x.translate(30, 31);
    drawTankBody(x, p.model, p.color, p.id, wreck); spriteCache[k] = c;
  }
  return spriteCache[k];
}

function drawBarrel(c, m, color, recoil, wreck) {
  const b = m.b, paint = tankPaint(color, wreck), off = -recoil * 2.2;
  const g = c.createLinearGradient(0, -b.w / 2, 0, b.w / 2); g.addColorStop(0, shade(paint, .3)); g.addColorStop(.5, shade(paint, -.1)); g.addColorStop(1, shade(paint, -.45));
  c.fillStyle = g; c.fillRect(off, -b.w / 2, b.len, b.w);
  c.strokeStyle = shade(paint, -.6); c.lineWidth = .18; c.strokeRect(off, -b.w / 2, b.len, b.w);
  if (b.evac) { c.fillStyle = g; rrect(c, off + b.len * b.evac, -b.w * .85, 3.4, b.w * 1.7, .4); c.fill(); c.stroke(); }
  if (b.brake) { c.fillStyle = g; rrect(c, off + b.len - 2.6, -b.w * .95, 2.6, b.w * 1.9, .4); c.fill(); c.stroke(); c.fillStyle = '#111'; c.fillRect(off + b.len - 1.9, -b.w * .3, 1.2, b.w * .6); }
  c.fillStyle = '#0d0d0c'; c.fillRect(off + b.len - .25, -b.w * .32, .25, b.w * .64);
}

function drawTank(c, p) {
  const m = p.model, dead = !p.alive, f = p.angle > 90 ? -1 : 1, pl = pivotLocal(m);
  c.save(); c.translate(p.x + (p.dying ? rnd(-.6, .6) : 0), p.y); c.rotate(p.tilt);
  c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.ellipse(0, .3, m.L * .55, 1.2, 0, 0, 7); c.fill();
  c.save(); c.translate(f * pl.x, pl.y); c.rotate(-(dead ? rad(f > 0 ? -8 : 188) : rad(p.angle)) - p.tilt); drawBarrel(c, m, p.color, p.recoil, dead); c.restore();
  c.scale(f, 1); c.drawImage(tankSprite(p, dead), -30, -31, 60, 36);
  c.restore();
  if (dead) return;
  if (p.shield > 0) {
    const a = .35 + .15 * Math.sin(S.time * 5);
    c.strokeStyle = `rgba(255,212,92,${a})`; c.lineWidth = .9; c.setLineDash([2.4, 1.4]);
    c.beginPath(); c.ellipse(p.x, p.y - 6, 19, 14, 0, Math.PI, 0); c.stroke(); c.setLineDash([]);
  }
  if (p.chuting && p.falling) {
    c.strokeStyle = 'rgba(30,30,30,.7)'; c.lineWidth = .2;
    for (const dx of [-13, -5, 5, 13]) { c.beginPath(); c.moveTo(p.x + dx * .3, p.y - 12); c.lineTo(p.x + dx, p.y - 34); c.stroke(); }
    c.fillStyle = '#e8e2cf'; c.beginPath(); c.moveTo(p.x - 14, p.y - 34); c.bezierCurveTo(p.x - 12, p.y - 50, p.x + 12, p.y - 50, p.x + 14, p.y - 34); c.closePath(); c.fill();
    c.fillStyle = p.color; c.beginPath(); c.moveTo(p.x - 5, p.y - 34); c.bezierCurveTo(p.x - 4, p.y - 49, p.x + 4, p.y - 49, p.x + 5, p.y - 34); c.closePath(); c.fill();
  }
}

/* ---------- Gelände ---------- */
function makeSoilTile() {
  const c = document.createElement('canvas'); c.width = c.height = 192; const x = c.getContext('2d');
  for (let i = 0; i < 2600; i++) { x.fillStyle = Math.random() < .5 ? 'rgba(0,0,0,.16)' : 'rgba(255,240,210,.10)'; const s = rnd(1, 3.5); x.fillRect(rnd(0, 192), rnd(0, 192), s, s * rnd(.5, 1)); }
  for (let i = 0; i < 26; i++) { const px = rnd(8, 184), py = rnd(8, 184), r = rnd(3, 8); x.fillStyle = 'rgba(20,16,12,.32)'; x.beginPath(); x.ellipse(px, py, r, r * .65, rnd(0, 3), 0, 7); x.fill(); x.fillStyle = 'rgba(255,245,225,.16)'; x.beginPath(); x.ellipse(px - r * .2, py - r * .2, r * .55, r * .3, 0, 0, 7); x.fill(); }
  for (let i = 0; i < 9; i++) { x.strokeStyle = 'rgba(0,0,0,.13)'; x.lineWidth = rnd(1, 2.5); x.beginPath(); const y = rnd(0, 192); x.moveTo(0, y); x.bezierCurveTo(60, y + rnd(-12, 12), 130, y + rnd(-12, 12), 192, y); x.stroke(); }
  return c;
}

function renderTerrain() {
  const th = S.theme, c = terrCanvas, sc = V.sc;
  const w = Math.ceil(S.W * sc), h = Math.ceil(WORLD_H * sc);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, w, h);
  x.setTransform(sc, 0, 0, sc, 0, 0);
  const path = () => { x.beginPath(); x.moveTo(0, S.h[0]); for (let i = 1; i <= S.W; i++) x.lineTo(i, S.h[i]); };
  path(); x.lineTo(S.W, WORLD_H); x.lineTo(0, WORLD_H); x.closePath();
  const g = x.createLinearGradient(0, 95, 0, FLOOR + 40); g.addColorStop(0, th.soil[0]); g.addColorStop(.5, th.soil[1]); g.addColorStop(1, th.soil[2]);
  x.fillStyle = g; x.fill();
  x.globalCompositeOperation = 'source-atop';
  x.lineJoin = 'round';
  path(); x.strokeStyle = rgba(th.top, .55); x.lineWidth = 30; x.stroke();     // Oberboden folgt der Kontur
  path(); x.strokeStyle = rgba(th.soil[2], .35); x.lineWidth = 15; x.stroke();
  if (!soilTile) soilTile = makeSoilTile();
  const pat = x.createPattern(soilTile, 'repeat');
  if (pat.setTransform) pat.setTransform(new DOMMatrix().scale(.3));
  x.fillStyle = pat; x.fillRect(0, 0, S.W, WORLD_H);
  x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(0, FLOOR, S.W, WORLD_H - FLOOR);   // Grundgestein
  for (const s of S.scorch) {
    const rg = x.createRadialGradient(s.x, s.y, s.r * .3, s.x, s.y, s.r); rg.addColorStop(0, 'rgba(8,6,4,.75)'); rg.addColorStop(1, 'rgba(8,6,4,0)');
    x.fillStyle = rg; x.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
  }
  path(); x.strokeStyle = th.grass; x.lineWidth = 6.5; x.stroke();
  for (const s of S.scorch) {                                                    // verbranntes Gras
    const rg = x.createRadialGradient(s.x, s.y, s.r * .5, s.x, s.y, s.r * 1.1); rg.addColorStop(0, 'rgba(15,11,8,.9)'); rg.addColorStop(1, 'rgba(15,11,8,0)');
    x.fillStyle = rg; x.fillRect(s.x - s.r * 1.1, s.y - s.r * 1.1, s.r * 2.2, s.r * 2.2);
  }
  x.globalCompositeOperation = 'source-over';
  path(); x.strokeStyle = rgba(th.grassHi, .8); x.lineWidth = .9; x.stroke();
  S.terrainDirty = false;
}

/* ---------- Hintergrund ---------- */
function renderBackground() {
  const th = S.theme, c = bgCanvas; c.width = V.cw; c.height = V.ch;
  const x = c.getContext('2d'), R = seeded(S.round * 7919 + th.id.length * 31 + (S.themeSeed || 0));
  let g = x.createLinearGradient(0, 0, 0, V.ch * .8); th.sky.forEach((col, i) => g.addColorStop(i / (th.sky.length - 1), col));
  x.fillStyle = g; x.fillRect(0, 0, V.cw, V.ch);
  const K = WORLD_H / 400; x.setTransform(V.sc * K, 0, 0, V.sc * K, 0, V.oy);
  const W = S.W / K;
  if (th.night) for (let i = 0; i < 140; i++) { x.fillStyle = `rgba(255,255,255,${.2 + R() * .7})`; const s = .3 + R() * .5; x.fillRect(R() * W, R() * 200, s, s); }
  const sun = th.sun || th.moon;
  if (sun) {
    const sx = sun.x * W, col = sun.c || '#e8ecf5';
    g = x.createRadialGradient(sx, sun.y, sun.r * .6, sx, sun.y, sun.r * 7); g.addColorStop(0, rgba(col, th.night ? .35 : .7)); g.addColorStop(1, rgba(col, 0));
    x.fillStyle = g; x.fillRect(sx - sun.r * 7, sun.y - sun.r * 7, sun.r * 14, sun.r * 14);
    x.fillStyle = col; x.beginPath(); x.arc(sx, sun.y, sun.r, 0, 7); x.fill();
    if (th.moon) { x.fillStyle = 'rgba(120,130,160,.35)'; for (let i = 0; i < 5; i++) { x.beginPath(); x.arc(sx + (R() - .5) * sun.r, sun.y + (R() - .5) * sun.r, 1 + R() * 2, 0, 7); x.fill(); } }
  }
  const ridge = (base, amp, col, f) => {
    const p1 = R() * 7, p2 = R() * 7;
    x.beginPath(); x.moveTo(0, WORLD_H);
    for (let i = 0; i <= W; i += 3) x.lineTo(i, base - amp * (.6 * Math.sin(i * f + p1) + .3 * Math.sin(i * f * 2.7 + p2) + .12 * Math.sin(i * f * 9)));
    x.lineTo(W, WORLD_H); x.closePath(); x.fillStyle = col; x.fill();
  };
  ridge(205, 34, th.far[0], .008);
  if (th.skyline) {                                    // zerschossene Stadt-Silhouette
    x.fillStyle = mix(th.far[0], th.far[1], .6);
    for (let bx = -10; bx < W + 10;) {
      const bw = 12 + R() * 24, bh = 18 + R() * 62, by = 262 - bh;
      x.beginPath(); x.moveTo(bx, 262); x.lineTo(bx, by + R() * 14);
      for (let k = 0, steps = 3 + (R() * 4 | 0); k <= steps; k++) x.lineTo(bx + bw * k / steps, by + (R() < .45 ? R() * 22 : 0));
      x.lineTo(bx + bw, 262); x.closePath(); x.fill();
      x.fillStyle = rgba(th.sky[2], th.night ? .12 : .35);
      for (let wy = by + 24; wy < 250; wy += 9) for (let wx = bx + 3; wx < bx + bw - 4; wx += 6) if (R() < .6) x.fillRect(wx, wy, 2.4, 3.6);
      if (R() < .25) { x.fillStyle = mix(th.far[0], th.far[1], .6); x.fillRect(bx + bw * .4, by - 26, 3.2, 30); }
      x.fillStyle = mix(th.far[0], th.far[1], .6);
      bx += bw + R() * 16;
    }
  }
  ridge(248, 24, th.far[1], .013);
  for (let i = 0; i < 4; i++) {                        // ferne Rauchsäulen
    const sx = R() * W, sy = 236 + R() * 16;
    for (let k = 0; k < 16; k++) { x.fillStyle = `rgba(30,28,28,${.14 * (1 - k / 16)})`; x.beginPath(); x.arc(sx + k * (2 + S.wind * .25) + Math.sin(k) * 2, sy - k * 7, 3 + k * 1.1, 0, 7); x.fill(); }
  }
  g = x.createLinearGradient(0, 190, 0, 300); g.addColorStop(0, rgba(th.sky[2], 0)); g.addColorStop(1, rgba(th.sky[2], th.night ? .25 : .5));
  x.fillStyle = g; x.fillRect(0, 190, W, 230);
}

function drawProp(c, pr) {
  c.save(); c.translate(pr.x, pr.y + 1); c.scale(pr.s * (pr.flip ? -1 : 1), pr.s);
  const night = S.theme.night ? .55 : 1;
  switch (pr.type) {
    case 'pine':
      c.fillStyle = '#3b2c1f'; c.fillRect(-.7, -8, 1.4, 8);
      for (let i = 0; i < 4; i++) { c.fillStyle = shade('#2f4a2a', (i * .05 - .1) * night - (1 - night) * .4); poly(c, [[-6 + i * 1.2, -5 - i * 4.4], [0, -13 - i * 4.6], [6 - i * 1.2, -5 - i * 4.4]]); c.fill(); }
      break;
    case 'bare':
      c.strokeStyle = '#2d2622'; c.lineCap = 'round'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(0, 0); c.lineTo(.5, -11); c.stroke();
      c.lineWidth = .6; c.beginPath(); c.moveTo(.3, -6); c.lineTo(-5, -13); c.moveTo(.4, -8); c.lineTo(5, -15); c.moveTo(.5, -11); c.lineTo(-2, -19); c.moveTo(.5, -11); c.lineTo(3, -18); c.moveTo(-3, -10.5); c.lineTo(-6, -11); c.moveTo(3, -12); c.lineTo(6.5, -12); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.8)'; c.fillRect(-4.6, -13.4, 2.4, .5); c.fillRect(2.4, -15.4, 2.4, .5);
      break;
    case 'palm':
      c.strokeStyle = '#6b5234'; c.lineWidth = 1.3; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(2.5, -9, 1, -17); c.stroke();
      c.strokeStyle = '#3f6a2e'; c.lineWidth = 1.1;
      for (const a of [-2.8, -2.2, -1.5, -.9, -.3, .2]) { c.beginPath(); c.moveTo(1, -17); c.quadraticCurveTo(1 + Math.cos(a) * 6, -17 + Math.sin(a) * 6 - 2, 1 + Math.cos(a) * 10, -17 + Math.sin(a) * 6 + 3); c.stroke(); }
      break;
    case 'rock':
      c.fillStyle = '#8d7650'; poly(c, [[-6, 0], [-4.5, -4], [-1, -6], [3, -5], [6, -1.5], [6.5, 0]]); c.fill();
      c.fillStyle = 'rgba(255,240,200,.25)'; poly(c, [[-4.5, -4], [-1, -6], [3, -5], [-1, -3.4]]); c.fill();
      break;
    case 'hedgehog':                                  // Tschechenigel
      c.strokeStyle = '#2b2927'; c.lineWidth = 1.1; c.lineCap = 'square';
      c.beginPath(); c.moveTo(-4, 0); c.lineTo(4, -7); c.moveTo(4, 0); c.lineTo(-4, -7); c.moveTo(-1, -1); c.lineTo(1.5, -8); c.stroke();
      c.strokeStyle = 'rgba(160,90,50,.5)'; c.lineWidth = .3; c.beginPath(); c.moveTo(-3.6, -.6); c.lineTo(3.6, -6.6); c.stroke();
      break;
    case 'wire':                                      // Stacheldraht
      c.strokeStyle = '#3a2f25'; c.lineWidth = .8; for (const px of [-8, 0, 8]) { c.beginPath(); c.moveTo(px, 1); c.lineTo(px, -5.5); c.stroke(); }
      c.strokeStyle = 'rgba(20,20,20,.75)'; c.lineWidth = .22; c.beginPath();
      for (let i = -9; i < 9; i += .4) c.lineTo(i, -3.2 + Math.sin(i * 2.2) * 1.6); c.stroke();
      break;
    case 'pole':
      c.fillStyle = '#33291f'; c.fillRect(-.55, -20, 1.1, 20); c.fillRect(-3.4, -18.4, 6.8, .8); c.fillRect(-2.6, -16, 5.2, .7);
      c.strokeStyle = 'rgba(20,20,20,.5)'; c.lineWidth = .15; c.beginPath(); c.moveTo(-3.2, -18); c.quadraticCurveTo(-18, -13, -32, -17); c.stroke();
      break;
    case 'ruin':
      c.fillStyle = '#5a4a42'; poly(c, [[-8, 0], [-8, -14], [-5, -12], [-3.5, -17], [-1, -11], [3, -12], [4, -6], [8, -5], [8, 0]]); c.fill();
      c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(-6, -9.5, 2.4, 3.6); c.fillRect(-1.5, -8, 2.4, 3.6);
      c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = .15; for (let y = -2; y > -12; y -= 2) { c.beginPath(); c.moveTo(-8, y); c.lineTo(4, y); c.stroke(); }
      break;
  }
  c.restore();
}

/* ---------- Geschosse ---------- */
function drawProjectile(c, p) {
  const w = p.w, a = Math.atan2(p.vy, p.vx);
  c.save(); c.translate(p.x, p.y);
  if (p.roll) {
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
  c.save(); c.translate(pl.x, pl.y); c.scale(pl.dir, 1);
  c.fillStyle = '#3c4438';
  c.beginPath(); c.moveTo(18, 0); c.quadraticCurveTo(16, -3, 6, -3.2); c.lineTo(-14, -1.6); c.lineTo(-19, -7); c.lineTo(-22, -7); c.lineTo(-20, .8); c.lineTo(4, 3); c.quadraticCurveTo(15, 3, 18, 0); c.fill();
  c.fillStyle = '#2c332a'; poly(c, [[5, 1], [-6, 1.6], [-9, 4.6], [3, 4]]); c.fill();
  c.fillStyle = '#9fc0cf'; rrect(c, 2, -4.6, 6, 2.2, 1); c.fill();
  c.fillStyle = '#d8b13a'; c.fillRect(-12, -1.4, 1.6, 2.4);
  c.fillStyle = 'rgba(30,30,30,.35)'; c.beginPath(); c.ellipse(18.8, 0, .7, 6, 0, 0, 7); c.fill();
  c.fillStyle = '#1b1b1b'; c.beginPath(); c.arc(18.4, 0, 1, 0, 7); c.fill();
  c.restore();
}

/* ---------- Hauptbild ---------- */
function render() {
  const th = S.theme, c = ctx;
  if (S.terrainDirty) renderTerrain();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(bgCanvas, 0, 0);
  const shx = S.shake > .2 ? rnd(-1, 1) * S.shake * V.sc * .35 : 0, shy = S.shake > .2 ? rnd(-1, 1) * S.shake * V.sc * .35 : 0;
  c.setTransform(V.sc, 0, 0, V.sc, shx, V.oy + shy);

  if (th.night) {                                       // Suchscheinwerfer
    for (let i = 0; i < 3; i++) {
      const bx = S.W * (.2 + i * .3), GY = 205, a = -Math.PI / 2 + Math.sin(S.time * .25 + i * 2.1) * .55;
      const g = c.createLinearGradient(bx, GY, bx + Math.cos(a) * 220, GY + Math.sin(a) * 220); g.addColorStop(0, 'rgba(200,215,255,.20)'); g.addColorStop(1, 'rgba(200,215,255,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(bx, GY); c.lineTo(bx + Math.cos(a - .05) * 240, GY + Math.sin(a - .05) * 240); c.lineTo(bx + Math.cos(a + .05) * 240, GY + Math.sin(a + .05) * 240); c.fill();
    }
  }
  c.fillStyle = th.cloud;
  for (const cl of S.clouds) {
    c.globalAlpha = th.night ? .35 : .55;
    for (let k = 0; k < 5; k++) { c.beginPath(); c.ellipse(cl.x + (k - 2) * 13 * cl.s, cl.y + (k % 2 ? -3 : 2) * cl.s, 17 * cl.s, (6 + (k * 7 % 4)) * cl.s, 0, 0, 7); c.fill(); }
  }
  c.globalAlpha = 1;
  for (const pl of S.planes) drawPlane(c, pl);
  for (const pr of S.props) { pr.y = groundAt(pr.x); drawProp(c, pr); }
  for (const p of S.players) if (!p.alive && p.wreck) drawTank(c, p);

  c.setTransform(1, 0, 0, 1, shx, V.oy + shy); c.drawImage(terrCanvas, 0, 0);
  c.setTransform(V.sc, 0, 0, V.sc, shx, V.oy + shy);

  for (const p of S.players) if (p.alive) drawTank(c, p);
  for (const p of S.projectiles) drawProjectile(c, p);
  drawParticles(c);
  for (const b of S.blasts) {
    const k = b.t / b.dur, r = b.r * (.35 + .75 * Math.sqrt(k));
    c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, r); g.addColorStop(0, `rgba(255,250,220,${1 - k})`); g.addColorStop(.45, `rgba(255,170,50,${.85 * (1 - k)})`); g.addColorStop(1, 'rgba(200,40,0,0)');
    c.fillStyle = g; c.beginPath(); c.arc(b.x, b.y, r, 0, 7); c.fill();
    c.globalCompositeOperation = 'source-over';
    c.strokeStyle = `rgba(255,255,255,${.5 * (1 - k)})`; c.lineWidth = 1.2 * (1 - k) + .2; c.beginPath(); c.arc(b.x, b.y, b.r * (.5 + 1.4 * k), 0, 7); c.stroke();
  }
  drawOverlays(c);

  c.setTransform(1, 0, 0, 1, 0, 0);
  if (th.snow) { c.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 70; i++) { const t = S.time * (18 + i % 7 * 5), x = ((i * 137.5 + t * (.6 + S.wind * .15)) % V.cw + V.cw) % V.cw, y = (i * 91.7 + t * 2.2) % V.ch; c.fillRect(x, y, V.dpr * (1 + i % 2), V.dpr * (1 + i % 2)); } }
  if (S.flash > 0) { c.fillStyle = `rgba(255,250,235,${Math.min(1, S.flash)})`; c.fillRect(0, 0, V.cw, V.ch); }
  const vg = c.createRadialGradient(V.cw / 2, V.ch / 2, V.ch * .45, V.cw / 2, V.ch / 2, V.cw * .62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.42)');
  c.fillStyle = vg; c.fillRect(0, 0, V.cw, V.ch);
}

function drawParticles(c) {
  const ps = S.particles;
  for (const p of ps) {
    const k = p.life / p.max;
    if (p.type === 'smoke') { c.fillStyle = `rgba(52,48,44,${.42 * k})`; c.beginPath(); c.arc(p.x, p.y, p.size, 0, 7); c.fill(); }
    else if (p.type === 'mush') { const v = 40 + 150 * k * k | 0; c.fillStyle = `rgba(${v + 40},${v * .7 + 20 | 0},${v * .35 + 15 | 0},${.5 * Math.min(1, k * 2)})`; c.beginPath(); c.arc(p.x, p.y, p.size, 0, 7); c.fill(); }
    else if (p.type === 'flare') { c.fillStyle = `rgba(215,45,40,${.55 * k})`; c.beginPath(); c.arc(p.x, p.y, p.size, 0, 7); c.fill(); }
    else if (p.type === 'debris') { c.fillStyle = p.color; c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); }
  }
  c.globalCompositeOperation = 'lighter';
  for (const p of ps) {
    const k = p.life / p.max;
    if (p.type === 'fire') { c.fillStyle = `rgba(255,${90 + 150 * k | 0},${30 + 90 * k * k | 0},${.75 * k})`; c.beginPath(); c.arc(p.x, p.y, p.size * (.4 + .6 * k), 0, 7); c.fill(); }
    else if (p.type === 'spark') { c.strokeStyle = `rgba(255,220,130,${k})`; c.lineWidth = .45; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * .025, p.y - p.vy * .025); c.stroke(); }
  }
  c.globalCompositeOperation = 'source-over';
}

function drawOverlays(c) {
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  const font = '"DIN Condensed","Avenir Next Condensed","Arial Narrow",sans-serif';
  if (!S.demo) for (const p of S.players) {
    if (!p.alive) continue;
    const y = p.y - 31, cur = p === S.cur && S.phase === 'aim';
    c.font = `bold 6px ${font}`; c.lineJoin = 'round'; c.lineWidth = .7; c.strokeStyle = 'rgba(0,0,0,.85)'; c.strokeText(p.name.toUpperCase(), p.x, y); c.fillStyle = cur ? '#fff' : 'rgba(255,255,255,.8)'; c.fillText(p.name.toUpperCase(), p.x, y);
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(p.x - 10.5, y + 1.5, 21, 2.6);
    c.fillStyle = p.hp > 50 ? '#6fd24f' : p.hp > 25 ? '#e8b730' : '#e24b35'; c.fillRect(p.x - 10, y + 2, 20 * p.hp / 100, 1.6);
    if (p.shield > 0) { c.fillStyle = '#ffd45c'; c.fillRect(p.x - 10, y + 3.4, 20 * Math.min(1, p.shield / 60), .5); }
    if (cur) { const b = Math.sin(S.time * 6) * 1.5; c.fillStyle = p.color; c.strokeStyle = '#fff'; c.lineWidth = .5; poly(c, [[p.x - 3.5, y - 13 + b], [p.x + 3.5, y - 13 + b], [p.x, y - 8 + b]]); c.fill(); c.stroke(); }
  }
  // Zielhilfe für menschliche Spieler
  const p = S.cur;
  if (p && S.phase === 'aim' && !p.ai) {
    const m = muzzlePos(p), a = rad(p.angle), v = p.power * VEL_K; let x = m.x, y = m.y, vx = Math.cos(a) * v, vy = -Math.sin(a) * v;
    for (let i = 0; i < 9; i++) {
      for (let k = 0; k < 3; k++) { vy += GRAV / 60; x += vx / 60; y += vy / 60; }
      c.fillStyle = `rgba(255,255,255,${.75 - i * .075})`; c.beginPath(); c.arc(x, y, 1 - i * .06, 0, 7); c.fill();
    }
  }
  for (const pr of S.projectiles) if (pr.y < -4 - V.oy / V.sc) {       // Geschoss über dem Bildrand
    const ty = -V.oy / V.sc + 38; c.fillStyle = '#ffd45c'; poly(c, [[pr.x, ty], [pr.x - 3.5, ty + 5.5], [pr.x + 3.5, ty + 5.5]]); c.fill();
    c.font = `bold 6px ${font}`; c.fillText(Math.round(-pr.y) + ' m', pr.x, ty + 12.5);
  }
  for (const t of S.texts) {
    const k = t.t / 1.4; c.globalAlpha = 1 - k * k; c.font = `bold 8px ${font}`;
    c.lineWidth = 1.2; c.strokeStyle = 'rgba(0,0,0,.8)'; c.strokeText(t.txt, t.x, t.y - k * 16); c.fillStyle = t.color; c.fillText(t.txt, t.x, t.y - k * 16);
  }
  c.globalAlpha = 1;
}

/* ---------- Symbole für Munition ---------- */
function drawIcon(cnv, id) {
  const c = cnv.getContext('2d'), s = cnv.width / 24; c.setTransform(s, 0, 0, s, 0, 0); c.clearRect(0, 0, 24, 24);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const shell = (col, tip, k = 1) => { c.save(); c.translate(12, 12); c.rotate(-.7); c.scale(k, k); c.fillStyle = col; rrect(c, -8, -3, 11, 6, 1); c.fill(); c.fillStyle = tip; c.beginPath(); c.moveTo(3, -3); c.quadraticCurveTo(9, -2.6, 10, 0); c.quadraticCurveTo(9, 2.6, 3, 3); c.fill(); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(-8, -3, 2, 6); c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(-6, -2.4, 12, 1); c.restore(); };
  const rocket = (col, k = 1) => { c.save(); c.translate(12, 12); c.rotate(-.7); c.scale(k, k); c.fillStyle = '#e9812d'; poly(c, [[-8, -1.6], [-12, 0], [-8, 1.6]]); c.fill(); c.fillStyle = col; rrect(c, -8, -2.3, 13, 4.6, 2); c.fill(); c.fillStyle = '#22241f'; poly(c, [[3, -2.3], [9, 0], [3, 2.3]]); c.fill(); poly(c, [[-8, -2.3], [-10.5, -5.5], [-5, -2.3]]); c.fill(); poly(c, [[-8, 2.3], [-10.5, 5.5], [-5, 2.3]]); c.fill(); c.restore(); };
  switch (id) {
    case 'he75': shell('#c9a54a', '#3a3a34', .85); break;
    case 'he88': shell('#c9a54a', '#a33226', 1.05); break;
    case 'katjuscha': for (const o of [-5, 0, 5]) { c.save(); c.translate(o, -o * .6); rocket('#59624a', .62); c.restore(); } break;
    case 'v2': rocket('#d8d8d0', 1.05); break;
    case 'cluster': shell('#59624a', '#2a2a26', .7); c.fillStyle = '#c9a54a'; for (const [x, y] of [[5, 17], [11, 19], [17, 17], [8, 13.5]]) { c.beginPath(); c.arc(x, y + 1, 1.7, 0, 7); c.fill(); } break;
    case 'napalm': c.fillStyle = '#e2551f'; c.beginPath(); c.moveTo(12, 2); c.bezierCurveTo(20, 10, 20, 15, 17, 19); c.bezierCurveTo(15, 22, 9, 22, 7, 19); c.bezierCurveTo(3, 14, 9, 11, 12, 2); c.fill(); c.fillStyle = '#ffc640'; c.beginPath(); c.moveTo(12, 10); c.bezierCurveTo(16, 14, 16, 18, 12, 20); c.bezierCurveTo(8, 18, 9, 14, 12, 10); c.fill(); break;
    case 'bunker': c.fillStyle = '#5c4a30'; c.fillRect(2, 13, 20, 9); c.save(); c.translate(12, 10); c.rotate(Math.PI / 2 + .7); c.translate(-12, -12); shell('#7b8087', '#2a2a26', .9); c.restore(); break;
    case 'roller': c.fillStyle = '#8a9096'; c.beginPath(); c.arc(12, 12, 6, 0, 7); c.fill(); c.strokeStyle = '#8a9096'; c.lineWidth = 1.6; for (let i = 0; i < 8; i++) { const a = i * .785; c.beginPath(); c.moveTo(12 + Math.cos(a) * 6, 12 + Math.sin(a) * 6); c.lineTo(12 + Math.cos(a) * 9, 12 + Math.sin(a) * 9); c.stroke(); } c.fillStyle = '#d33'; c.beginPath(); c.arc(12, 12, 1.8, 0, 7); c.fill(); break;
    case 'airstrike': c.fillStyle = '#59624a'; c.beginPath(); c.moveTo(22, 9); c.lineTo(8, 7); c.lineTo(4, 3); c.lineTo(2, 3); c.lineTo(4, 10); c.lineTo(16, 12); c.closePath(); c.fill(); poly(c, [[14, 10], [7, 10.5], [5, 14], [12, 13]]); c.fill(); c.fillStyle = '#c9a54a'; for (const [x, y] of [[7, 17], [12, 19], [17, 17]]) { c.beginPath(); c.ellipse(x, y, 1.2, 2.2, 0, 0, 7); c.fill(); } break;
    case 'tsar': c.fillStyle = '#e8b730'; c.beginPath(); c.arc(12, 12, 10, 0, 7); c.fill(); c.fillStyle = '#1b1b19'; for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2.094; c.beginPath(); c.moveTo(12, 12); c.arc(12, 12, 8.5, a - .52, a + .52); c.closePath(); c.fill(); } c.fillStyle = '#e8b730'; c.beginPath(); c.arc(12, 12, 3, 0, 7); c.fill(); c.fillStyle = '#1b1b19'; c.beginPath(); c.arc(12, 12, 1.7, 0, 7); c.fill(); break;
    case 'dirt': c.fillStyle = '#7a5f3a'; c.beginPath(); c.moveTo(2, 20); c.quadraticCurveTo(12, 2, 22, 20); c.fill(); c.fillStyle = '#5f7a34'; c.beginPath(); c.moveTo(6, 14); c.quadraticCurveTo(12, 3, 18, 14); c.quadraticCurveTo(12, 8, 6, 14); c.fill(); break;
    case 'repair': c.strokeStyle = '#c8ccd0'; c.lineWidth = 3; c.beginPath(); c.moveTo(6, 18); c.lineTo(15, 9); c.stroke(); c.beginPath(); c.arc(17, 7, 3.6, .2, 4.4); c.stroke(); c.fillStyle = '#6fd24f'; c.fillRect(3, 4, 6, 2); c.fillRect(5, 2, 2, 6); break;
    case 'shield': c.fillStyle = '#7b8087'; c.beginPath(); c.moveTo(12, 2); c.lineTo(20, 5); c.lineTo(19, 14); c.quadraticCurveTo(16, 20, 12, 22); c.quadraticCurveTo(8, 20, 5, 14); c.lineTo(4, 5); c.closePath(); c.fill(); c.strokeStyle = '#ffd45c'; c.lineWidth = 1.2; c.strokeRect(8, 7, 3.5, 3); c.strokeRect(12.5, 7, 3.5, 3); c.strokeRect(10, 11.5, 4, 3); break;
    case 'chute': c.fillStyle = '#e8e2cf'; c.beginPath(); c.moveTo(2, 11); c.bezierCurveTo(3, -1, 21, -1, 22, 11); c.closePath(); c.fill(); c.fillStyle = '#c8372d'; c.beginPath(); c.moveTo(9, 11); c.bezierCurveTo(9, 2, 15, 2, 15, 11); c.closePath(); c.fill(); c.strokeStyle = '#c8ccd0'; c.lineWidth = .6; for (const x of [2, 9, 15, 22]) { c.beginPath(); c.moveTo(x, 11); c.lineTo(12, 20); c.stroke(); } c.fillStyle = '#59624a'; c.fillRect(10, 19, 4, 3); break;
    case 'fuel': c.fillStyle = '#59624a'; rrect(c, 5, 5, 14, 17, 1.5); c.fill(); c.fillRect(7, 2, 5, 4); c.strokeStyle = '#2f3527'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(8, 9); c.lineTo(16, 18); c.moveTo(16, 9); c.lineTo(8, 18); c.stroke(); c.fillStyle = '#c9a54a'; c.fillRect(13, 2.6, 4, 2); break;
  }
}
