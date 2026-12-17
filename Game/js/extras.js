'use strict';
/* ===== BrawlTank – Zusätze: Sold, Auszeichnungen, Statistik, Speicherstand, Wetter, Landschaft, Ereignisse ===== */
const TREES = ['fir', 'pine', 'palm', 'jungletree', 'banana', 'bare'], TALL = ['pole', 'tower'], BUILT = ['ruin', 'tower', 'bunker'];
const WX_NAMES = { clear: 'KLAR', rain: 'REGEN', storm: 'GEWITTER', fog: 'NEBEL', snow: 'SCHNEEFALL' };

const X = {
  birds: [], lights: [], crates: [], slumps: [], slowT: 0, water: null, waterOn: false, boltT: 0, bolt: null,
  wx: { type: 'clear', dusk: false },

  /* ---------- Runde ---------- */
  onRoundStart() {
    this.lastShooter = null; this.birds.length = this.lights.length = this.crates.length = this.slumps.length = 0; this.slowT = 0; this.bolt = null; this.warn = null;
    this.water = new Float32Array(S.W + 1); this.waterOn = false; this.turns = 0;
    S.players.forEach(p => Object.assign(p, { rShots: 0, rHits: 0, rFar: 0, rBig: 0, rMulti: 0, shotKills: 0, shotHit: false }));
    const cold = S.theme.id === 'winter' || S.theme.id === 'alps', dry = S.theme.id === 'desert', r = Math.random();
    let type = 'clear';
    if (!S.demo && S.cfg.weather) type = r < (dry ? .8 : .45) ? 'clear' : r < .68 ? (cold ? 'snow' : 'rain') : r < .82 ? 'fog' : r < .92 ? (cold ? 'snow' : 'storm') : 'clear';
    if (S.cfg.weather === 2 && !S.demo) {
      type = cold ? 'snow' : r < .5 ? 'rain' : r < .8 ? 'fog' : 'storm';
    }
    this.wx = { type, dusk: !S.demo && S.cfg.weather === 1 && !S.theme.night && Math.random() < .25 };
    this.boltT = rnd(5, 11);
    for (const pr of S.props) { pr.rot = 0; pr.burn = 0; pr.char = false; pr.col = 0; pr.fall = 0; }
  },
  raining() { return S.cfg.weather === 1 && ['rain', 'storm'].includes(this.wx.type); },
  dark() { return this.wx.dusk ? .5 : S.theme.night ? .34 : this.wx.type === 'storm' ? .28 : 0; },

  /* ---------- Sold ---------- */
  leader() { const a = S.players.slice().sort((p, q) => q.score - p.score); return a.length > 1 && a[0].score > a[1].score ? a[0] : null; },
  payRound() {                                              // Grundsold für alle, dazu Aufholsold je Rang hinter dem Führenden
    S.players.slice().sort((p, q) => q.score - p.score).forEach((p, i) => { p.pay = 10000 + 5000 * i; p.money += p.pay; });
  },

  /* ---------- Schüsse, Treffer, Auszeichnungen ---------- */
  onShot(p) { if (this.lastShooter && !this.lastShooter.shotHit && this.lastShooter.alive && Math.random() < .4) SFX.voice(this.lastShooter, 'miss'); else if (Math.random() < .45) SFX.voice(p, 'fire', .25);
    p.shotWeapon = p.weapon;
    const records = p.weaponStats ||= {};
    const stat = records[p.weapon] ||= { shots: 0, hits: 0, damage: 0 };
    stat.shots++;
    this.lastShooter = p; p.rShots++; p.shotHit = false; p.shotKills = 0; p.shotX = p.x; this.light(muzzlePos(p).x, muzzlePos(p).y, 70, .25); },
  onDamage(t, amt, owner) {
    if (!owner || owner === t || !owner.rShots) return;
    const stat = owner.weaponStats?.[owner.shotWeapon];
    if (stat) { stat.damage += amt; if (!owner.shotHit) stat.hits++; }
    if (!owner.shotHit) { owner.shotHit = true; owner.rHits++; if (t.hp >= DEAD_HP) SFX.voice(owner, 'hit', .35, amt >= 60 ? 1 : 0); }
    owner.rBig = Math.max(owner.rBig, amt); owner.rFar = Math.max(owner.rFar, Math.abs(t.x - (owner.shotX === undefined ? owner.x : owner.shotX)));
  },
  onLethal(t) {                                             // tödlicher Treffer: kurze Zeitlupe, Kamera aufs Ziel
    if (S.demo || (typeof UI !== 'undefined' && UI.speed > 1 && !S.players.some(p => !p.ai))) return;
    this.slowT = 1.3; CAM.focusX = t.x; if (Math.random() < .5) SFX.voice(t, 'die', .1);
  },
  onKill(t, k) {
    if (!k || k === t) return;
    SFX.voice(k, 'kill', .5);
    k.shotKills = (k.shotKills || 0) + 1; k.rMulti = Math.max(k.rMulti || 0, k.shotKills);
    if (k.shotKills === 2) floatText(k.x, k.y - 48, 'DOPPELABSCHUSS', '#ffd45c'); else if (k.shotKills > 2) floatText(k.x, k.y - 48, 'SERIENABSCHUSS', '#ffd45c');
  },
  timeK(dt) { if (this.slowT > 0) { this.slowT -= dt; return this.slowT > .25 ? .22 : .22 + (1 - this.slowT / .25) * .78; } return 1; },
  awards() {
    const ps = S.players, out = [], best = (f, min) => { let b = null; for (const p of ps) if (f(p) > min && (!b || f(p) > f(b))) b = p; return b; };
    const add = (title, p, val) => { if (p) out.push({ title, name: p.name, color: p.color, val }); };
    let p = best(q => q.rFar || 0, 250); add('WEITESTER TREFFER', p, p && Math.round(p.rFar) + ' m');
    p = best(q => q.rBig || 0, 45); add('SCHWERSTER TREFFER', p, p && '−' + Math.round(p.rBig));
    p = best(q => q.rMulti || 0, 1); add(p && p.rMulti > 2 ? 'SERIENABSCHUSS' : 'DOPPELABSCHUSS', p, p && p.rMulti + ' mit einem Schuss');
    p = best(q => q.rShots >= 3 ? q.rHits / q.rShots : 0, .49); add('SCHARFSCHÜTZE', p, p && Math.round(100 * p.rHits / p.rShots) + ' % Treffer');
    p = best(q => q.roundKills || 0, 1); add('PANZERJÄGER', p, p && p.roundKills + ' Abschüsse');
    const w = S.roundWinner; if (w && w.hp < 40) add('MIT LETZTER KRAFT', w, 'Panzerung ' + Math.round(w.hp));
    return out.slice(0, 4);
  },
  endRound() {
    S.awards = this.awards(); this.payRound(); this.record(S.round >= S.rounds);
    if (S.round >= S.rounds) this.clearSave();
  },

  /* ---------- Statistik & Bestenliste (bleibt auf dem Gerät) ---------- */
  stats() {
    if (this.tempStats) return this.tempStats;
    try { return Object.assign(Object.create(null), JSON.parse(localStorage.getItem('brawltank.stats'))); }
    catch (e) { return this.tempStats = Object.create(null); }
  },
  record(final) {
    const result = teamResult();
    const st = this.stats(), top = S.players.slice().sort((a, b) => b.score - a.score)[0];
    for (const p of S.players) {
      const name = p.name.trim(); if (!name) continue;
      // Bestehende menschliche Einträge behalten ihre Schlüssel. KI je Stufe getrennt führen.
      const k = p.ai ? 'brawltank.ai.' + p.ai + '.' + name : name;
      const s = st[k] = Object.assign({ matches: 0, wins: 0, rounds: 0, roundWins: 0, kills: 0, dmg: 0, shots: 0, hits: 0, far: 0, big: 0, sold: 0 }, st[k]);
      s.name = name; s.ai = p.ai; s.country = p.country;
      s.rounds++; if (p === S.roundWinner || allied(p,S.roundWinner)) s.roundWins++;
      s.kills += p.roundKills || 0; s.dmg += p.roundDmg || 0; s.shots += p.rShots || 0; s.hits += p.rHits || 0;
      s.far = Math.max(s.far, Math.round(p.rFar || 0)); s.big = Math.max(s.big, Math.round(p.rBig || 0));
      if (final) { s.matches++; s.sold += Math.round(p.score); if (result ? p.team === result.winner : p === top) s.wins++; }
    }
    try { localStorage.setItem('brawltank.stats', JSON.stringify(st)); this.tempStats = null; } catch (e) { this.tempStats = st; }
  },
  boardHtml() {
    const st = this.stats(), rows = Object.keys(st).map(k => Object.assign({ name: k }, st[k])).sort((a, b) => b.wins - a.wins || b.roundWins - a.roundWins || b.kills - a.kills);
    const note = '<p class="storage">' + (this.tempStats ? 'Speichern ist nicht möglich. Die Ergebnisse bleiben nur bis zum Neuladen erhalten.' : 'Lokale Bestenliste · Menschen und KI in diesem Browser · Wertung nach jeder abgeschlossenen Runde') + '</p>';
    if (!rows.length) return note + '<p class="empty">Noch keine gewertete Runde. Das Menü-Demospiel zählt nicht.</p>';
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    return note + '<table id="bTable"><tr><th>#</th><th>KOMMANDANT</th><th>SIEGE</th><th>GEFECHTE</th><th>RUNDEN</th><th>ABSCHÜSSE</th><th>SCHADEN</th><th>TREFFER</th><th>WEITESTER</th><th>SCHWERSTER</th></tr>' +
      rows.map((r, i) => `<tr class="${i ? '' : 'win'}"><td>${i + 1}</td><td>${flagImg(r.country)}${esc(r.name.toUpperCase())}${r.ai ? '<span class="rankLevel">KI ' + '★'.repeat(Math.min(3, r.ai)) + '</span>' : ''}</td><td>${r.wins}</td><td>${r.matches}</td><td>${r.roundWins} / ${r.rounds}</td><td>${r.kills}</td><td>${Math.round(r.dmg).toLocaleString('de-DE')}</td><td>${r.shots ? Math.round(100 * r.hits / r.shots) + ' %' : '–'}</td><td>${r.far} m</td><td>−${r.big}</td></tr>`).join('') + '</table>';
  },
  resetStats() { this.tempStats = null; try { localStorage.removeItem('brawltank.stats'); } catch (e) { } },

  /* ---------- Speicherstand ---------- */
  packPlayers() {
    return S.players.map(p => {
      const o = {}; for (const k in p) { const v = p[k]; if (v === null || ['number', 'string', 'boolean'].includes(typeof v)) o[k] = v; }
      o.weaponStats = p.weaponStats;
      o.inv = Object.assign({}, p.inv); o.model = p.model.id; o.drone = p.drone ? { x: p.drone.x, y: p.drone.y } : null; return o;
    });
  },
  unpackPlayers(a) { return a.map(o => Object.assign({}, o, { model: TANKS.find(t => t.id === o.model) || TANKS[0], lastHitBy: null, lock: null, dying: 0, falling: false })); },
  write(o) { try { localStorage.setItem('brawltank.save', JSON.stringify(o)); } catch (e) { } },
  hasSave() { try { return !!localStorage.getItem('brawltank.save'); } catch (e) { return false; } },
  clearSave() { try { localStorage.removeItem('brawltank.save'); } catch (e) { } },
  saveTurn(p) {
    if (S.demo) return;
    this.write({
      v: 1, stage: 'turn', cfg: S.cfg, round: S.round, theme: S.theme.id, themeSeed: S.themeSeed, W: S.W, walls: S.walls, wind: S.wind, order: S.order, cur: p.id, dry: S.dry,
      traces: S.traces.filter(tr => !tr.until), viewer: S.viewer,
      h: Array.from(S.h, v => Math.round(v * 10) / 10), players: this.packPlayers(), wx: this.wx, turns: this.turns,
      props: S.props.map(q => ({ x: q.x, type: q.type, hu: q.hu, sink: q.sink, s: q.s, flip: q.flip, rot: q.rot, char: q.char })), scorch: S.scorch,
      crates: this.crates.filter(c => c.landed).map(c => ({ x: c.x, y: c.y, landed: true })),
    });
  },
  saveShop() { if (!S.demo) this.write({ v: 1, stage: 'shop', cfg: S.cfg, round: S.round, themeSeed: S.themeSeed, players: this.packPlayers() }); },
  resume() {
    let sv; try { sv = JSON.parse(localStorage.getItem('brawltank.save')); } catch (e) { }
    if (!sv || sv.v !== 1) { this.clearSave(); return false; }
    // Laufende Gefechte aus Version 2.5 behalten ihre bisherigen Regeln.
    if (sv.cfg.weather === undefined) sv.cfg.weather = 1;
    if (sv.cfg.events === undefined) sv.cfg.events = 1;
    S.cfg = sv.cfg; S.demo = false; S.round = sv.round; S.rounds = sv.cfg.rounds; S.themeSeed = sv.themeSeed;
    for (const k of ['projectiles', 'particles', 'fires', 'planes', 'timers', 'texts', 'blasts', 'fx', 'scorch', 'beams']) S[k].length = 0;
    S.players = this.unpackPlayers(sv.players); S.cur = null; UI.paused = false; UI.lastCur = null; UI.last = {};
    // Vor 2.13 gab es für die Standardmunition keinen gespeicherten Bestand.
    const roles = drawPersonalities(S.players.map(p => ({ ai: p.ai, personality: p.personality || 'random' })));
    S.players.forEach((p, i) => { p.personality = roles[i]; });
    for (const p of S.players) if (p.inv.he75 == null) p.inv.he75 = 99;
    if (sv.stage === 'shop') {
      S.phase = 'idle'; S.liqSrc = []; $('hud').classList.add('hidden');
      UI.shopQueue = S.cfg.unlimited ? [] : S.players.filter(p => !p.ai); UI.nextShop(); return true;
    }
    S.theme = THEMES.find(t => t.id === sv.theme) || THEMES[0]; S.W = sv.W; S.h = Float32Array.from(sv.h); S.dirty = null;
    S.liq = new Float32Array(S.W + 1); S.liqSrc = []; S.liqOn = false; S.liqA = 1e9; S.liqB = -1e9; S.liqT = 0;
    S.walls = sv.walls; S.wind = S.cfg.wind ? sv.wind : 0; S.order = sv.order; S.dry = sv.dry || 0; S.traces = sv.traces || sv.smokeTraces || []; S.viewer = sv.viewer;
    S.players.forEach(p => { p.drone = p.drone ? { x: p.drone.x, y: p.drone.y } : null; });
    S.props = (sv.props || []).map(q => Object.assign({ y: 0, burn: 0, col: 0, fall: 0 }, q)); (sv.scorch || []).forEach(s => S.scorch.push(s));
    this.onRoundStart(); if (S.cfg.weather && sv.wx) this.wx = sv.wx; this.turns = sv.turns || 0;
    S.props.forEach((q, i) => { const o = sv.props[i]; q.rot = o.rot || 0; q.char = !!o.char; });
    (sv.crates || []).forEach(c => this.crates.push(Object.assign({ vy: 0 }, c)));
    S.turnPos = (S.order.indexOf(sv.cur) - 1 + S.order.length) % S.order.length; S.resumed = true;
    S.phase = 'intro'; S.flash = 0; S.shake = 0; S.terrainDirty = true;
    UI.show(null); $('hud').classList.remove('hidden'); SFX.music('battle');
    CAM.focusX = S.W / 2; snapCamera(); UI.onRoundStart(); S.timers.push({ t: 2.2, fn: () => X.announceWeather() });
    S.timers.push({ t: 1, fn: nextTurn });
    return true;
  },

  /* ---------- Zug: Ereignisse und Speichern ---------- */
  onTurn(p) {
    if (S.demo) return;
    this.turns++;
    const ev = S.resumed || this.turns < 3 || !S.cfg.events || Math.random() > .17 ? null : this.event();
    S.resumed = false;
    if (ev) UI.notice(ev[0], ev[1]);
    this.saveTurn(p);
  },
  event() {
    const r = Math.random(), free = x => S.players.every(t => !t.alive || Math.abs(t.x - x) > 70);
    if (r < .42) {                                          // Versorgungskiste am Fallschirm
      let x = 0; for (let i = 0; i < 30; i++) { x = Math.round(rnd(40, S.W - 40)); if (S.players.every(t => !t.alive || Math.abs(t.x - x) > 30)) break; }
      this.crates.push({ x, y: groundAt(x) - 230, vy: 0, landed: false }); SFX.play('gust', .4);
      return ['VERSORGUNGSABWURF', 'Eine Kiste schwebt ' + this.where(x) + ' herab. Wer zuerst hinfährt, bekommt den Inhalt.'];
    }
    if (r < .64) {                                          // Windböe
      if (!S.cfg.wind || S.cfg.windFix) return null;
      const wm = [0, 5, 10][S.cfg.wind]; let w = Math.round(rnd(.5, 1) * wm) * (Math.random() < .5 ? -1 : 1); if (w === S.wind) w = -w;
      S.wind = w; SFX.play('gust', .9); return ['WINDBÖE', 'Der Wind springt um: jetzt Stärke ' + Math.abs(w) + ' nach ' + (w < 0 ? 'links' : 'rechts') + '. Neu zielen!'];
    }
    if (S.cfg.weather !== 1) return null;
    if (r < .8) {                                           // Blitz schlägt abseits der Panzer ein
      for (let i = 0; i < 30; i++) { const x = Math.round(rnd(30, S.W - 30)); if (free(x)) { this.warn = { x, t: 2.2 }; SFX.play('thunder', .35, 1.5); return ['BLITZWARNUNG', 'Gleich schlägt ' + this.where(x) + ' ein Blitz ein – die Stelle ist markiert.']; } }
      return null;
    }
    const cold = S.theme.id === 'winter' || S.theme.id === 'alps', t = this.wx.type;
    if (t === 'clear') { this.wx.type = Math.random() < .6 ? (cold ? 'snow' : 'rain') : 'fog'; return this.wx.type === 'fog' ? ['NEBEL ZIEHT AUF', 'Die Sicht wird schlecht – Ziele verschwinden im Dunst.'] : cold ? ['SCHNEEFALL SETZT EIN', 'Schnee löscht Brände schneller.'] : ['REGEN SETZT EIN', 'Regen löscht Brände und sammelt sich in Kratern.']; }
    this.wx.type = 'clear'; return ['ES KLART AUF', 'Freie Sicht, kein Niederschlag mehr.'];
  },
  where(x) { const p = S.cur; if (!p) return 'auf dem Feld'; const d = Math.round(Math.abs(x - p.x) / 10) * 10; return d < 30 ? 'direkt bei ' + p.name : d + ' m ' + (x < p.x ? 'links' : 'rechts') + ' von ' + p.name; },
  /* Wetter der Runde ansagen, damit niemand rätselt, warum es dunkel wird oder Feuer ausgeht */
  announceWeather() {
    const w = this.wx, t = { rain: ['REGEN', 'Löscht Brände und sammelt sich in Kratern.'], snow: ['SCHNEEFALL', 'Löscht Brände schneller.'], fog: ['NEBEL', 'Schlechte Sicht – Ziele verschwinden im Dunst.'], storm: ['GEWITTER', 'Regen löscht Brände, dazu Wetterleuchten und Donner.'] }[w.type];
    if (S.cfg.weather === 2) {
      if (t) UI.notice('ATMOSPHÄRE · ' + t[0], 'Nur optisch · ohne Spieleffekt', 2400);
      return;
    }
    if (t) UI.notice('WETTER: ' + t[0] + (w.dusk ? ' · DÄMMERUNG' : ''), t[1] + (w.dusk ? ' Es wird dunkel.' : ''), 5000);
    else if (w.dusk) UI.notice('DÄMMERUNG', 'Es wird dunkel – nur Feuer und Explosionen leuchten.', 5000);
  },
  strike(x) {
    const y = groundAt(x); this.bolt = { x, y, t: .35, seed: (Math.random() * 1e6) | 0 }; S.flash = Math.max(S.flash, .7);
    SFX.play('thunder', 1); explode(x, y, 16, 0, null, { silent: true });
    for (const pr of S.props) if (Math.abs(pr.x - x) < 46 && TREES.includes(pr.type)) pr.burn = rnd(5, 9);
  },
  reward(t) {
    const pool = WEAPON_LIST.filter(w => w.price >= 4000 && w.price <= 30000 && w.kind !== 'item' && w.kind !== 'passive' && w.kind !== 'toggle' && w.id !== 'fuel');
    const r = Math.random(); let txt;
    if (r < .2) { earn(t, 15000); txt = '+15.000 SOLD'; }
    else if (r < .35) { t.inv.fuel = (t.inv.fuel || 0) + 80; txt = '+80 DIESEL'; }
    else if (r < .5) { t.inv.repair = (t.inv.repair || 0) + 2; txt = '2× REPARATUR'; }
    else { const w = pick(pool); t.inv[w.id] = (t.inv[w.id] || 0) + Math.max(1, w.qty); txt = w.name.toUpperCase(); }
    floatText(t.x, t.y - 34, 'KISTE: ' + txt, '#9fe0ff'); SFX.play('pickup', .8); haptic('light');
  },

  /* ---------- Explosion: Bäume, Bauten, Vögel, Licht, lockerer Boden ---------- */
  onExplode(x, y, r) {
    this.light(x, y, r * 7 + 40, .5 + r * .01);
    this.slumps.push({ a: Math.max(0, Math.floor(x - r - 30)), b: Math.min(S.W, Math.ceil(x + r + 30)), wait: .25 + r * .0085, t: 2.2 });
    for (let i = S.props.length - 1; i >= 0; i--) {
      const pr = S.props[i], d = Math.hypot(pr.x - x, pr.y - y);
      if (d < r + 6) {
        if (BUILT.includes(pr.type) && !pr.col) { pr.col = .01; SFX.play('collapse', .8); continue; }   // Bauten sacken in sich zusammen
        if (pr.col) continue;
        for (let k = 0; k < 8; k++) addP('debris', pr.x, pr.y - 6, rnd(-70, 70), rnd(-140, -40), rnd(.8, 1.6), rnd(.8, 1.8), '#3b2f22');
        S.props.splice(i, 1);
      } else if (d < r * 2.3 + 14 && !pr.col) {
        const tree = TREES.includes(pr.type);
        if (tree && Math.random() < .55) pr.burn = Math.max(pr.burn || 0, rnd(4, 8));
        if ((tree || TALL.includes(pr.type)) && !pr.fall && !pr.rot && Math.random() < .5) { pr.fall = pr.x >= x ? 1 : -1; pr.fv = .2; SFX.play('treefall', .7, .9 + Math.random() * .2); }
      }
    }
    for (const c of this.crates) if (Math.hypot(c.x - x, c.y - 5 - y) < r + 8) { c.dead = true; for (let k = 0; k < 10; k++) addP('debris', c.x, c.y - 4, rnd(-80, 80), rnd(-150, -40), rnd(.7, 1.4), rnd(.8, 1.6), '#6a4a2a'); }
    if (r >= 14 && !S.theme.night && !this.wx.dusk) this.scare(x, 340);
  },
  scare(x, range) {
    let n = 0;
    for (const pr of S.props) {
      if (!TREES.includes(pr.type) || Math.abs(pr.x - x) > range || pr.char || pr.scared || this.birds.length > 28) continue;
      pr.scared = true;
      for (let k = (Math.random() * 3 | 0) + 1; k-- > 0;) { this.birds.push({ x: pr.x + rnd(-4, 4), y: pr.y - pr.hu * pr.s * .8, vx: (pr.x >= x ? 1 : -1) * rnd(25, 60), vy: -rnd(30, 55), t: 0, ph: rnd(0, 6) }); n++; }
    }
    if (n) SFX.play('birds', .6);
  },
  light(x, y, r, t) { if (this.lights.length < 40) this.lights.push({ x, y, r, t, t0: t }); },

  /* ---------- Fortlaufend ---------- */
  update(dt) {
    for (let i = this.lights.length - 1; i >= 0; i--) if ((this.lights[i].t -= dt) <= 0) this.lights.splice(i, 1);
    if (this.bolt && (this.bolt.t -= dt) <= 0) this.bolt = null;
    if (this.warn && (this.warn.t -= dt) <= 0) { const x = this.warn.x; this.warn = null; this.strike(x); }
    // Gewitter: Wetterleuchten, gelegentlich ein Einschlag abseits der Panzer
    if (S.cfg.weather === 1 && this.wx.type === 'storm' && (this.boltT -= dt) <= 0) {
      this.boltT = rnd(7, 15); S.flash = Math.max(S.flash, .35); SFX.play('thunder', .6, .8 + Math.random() * .3, rnd(.2, .9));
    }
    // Vögel
    for (let i = this.birds.length - 1; i >= 0; i--) { const b = this.birds[i]; b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy -= 4 * dt; if (b.t > 6) this.birds.splice(i, 1); }
    // Bäume und Bauten
    for (let i = S.props.length - 1; i >= 0; i--) {
      const pr = S.props[i], top = pr.hu * pr.s;
      if (S.liqOn && TREES.includes(pr.type) && !pr.char && !(pr.burn > 0) && S.liq[Math.round(pr.x)] > .2) pr.burn = rnd(4, 8);
      if (pr.burn > 0) {
        pr.burn -= dt * (this.raining() ? 2.5 : 1);
        if (Math.random() < dt * 18) addP('fire', pr.x + rnd(-top * .18, top * .18), pr.y - rnd(.2, .9) * top, rnd(-6, 6) + S.wind, rnd(-40, -14), rnd(.3, .6), rnd(2, 4.5));
        if (Math.random() < dt * 5) addP('smoke', pr.x, pr.y - top, rnd(-4, 4) + S.wind * 2, rnd(-36, -16), rnd(1, 2), rnd(2.5, 5));
        if (Math.random() < dt * 2) this.light(pr.x, pr.y - top * .5, 60, .3);
        if (pr.burn <= 0) { pr.burn = 0; if (!pr.rot && !pr.fall && Math.random() < .45) Object.assign(pr, { type: 'stump', hu: 11, sink: 1 }); else pr.char = true; }   // manche Bäume brennen bis auf den Stumpf herunter
      }
      if (pr.fall) {
        pr.fv += dt * 3.2; pr.rot = (pr.rot || 0) + pr.fall * pr.fv * dt;
        if (Math.abs(pr.rot) >= 1.42) { pr.rot = pr.fall * 1.42; pr.fall = 0; SFX.thud(); for (let k = 0; k < 6; k++) addP('smoke', pr.x + pr.rot * rnd(4, top * .7), pr.y, rnd(-20, 20), rnd(-14, 0), rnd(.5, 1), rnd(2, 4)); }
      }
      if (pr.col) {
        pr.col += dt * .9;
        if (Math.random() < dt * 30) addP('smoke', pr.x + rnd(-8, 8), pr.y - rnd(0, 6), rnd(-28, 28), rnd(-22, -4), rnd(.7, 1.5), rnd(3, 6));
        if (Math.random() < dt * 14) addP('debris', pr.x + rnd(-6, 6), pr.y - rnd(0, top * (1 - pr.col)), rnd(-50, 50), rnd(-90, -20), rnd(.6, 1.2), rnd(.8, 1.6), '#5a534a');
        if (pr.col >= 1) Object.assign(pr, { type: pr.type === 'tower' ? 'debris' : 'rubble', col: 0, hu: 9, sink: 1, rot: 0, fall: 0, burn: 0, char: false });   // Trümmerhaufen bleibt liegen
      }
    }
    // Kisten
    for (let i = this.crates.length - 1; i >= 0; i--) {
      const c = this.crates[i]; if (c.dead) { this.crates.splice(i, 1); continue; }
      const gy = groundAt(c.x);
      if (c.y < gy - .5) { c.landed = false; c.vy = Math.min(c.chuteOff ? 400 : 34, c.vy + GRAV * dt); c.y += c.vy * dt; c.x = clamp(c.x + S.wind * 1.2 * dt, 20, S.W - 20); }
      if (c.y >= gy - .5 && !c.landed) { c.y = gy; c.landed = true; c.chuteOff = true; c.vy = 0; SFX.play('crate', .7); for (let k = 0; k < 5; k++) addP('smoke', c.x + rnd(-6, 6), gy, rnd(-18, 18), rnd(-10, 0), rnd(.4, .9), rnd(2, 3.5)); }
      if (c.landed) { c.y = gy; const t = S.players.find(q => q.alive && Math.abs(q.x - c.x) < 15 && Math.abs(q.y - c.y) < 16); if (t) { this.reward(t); this.crates.splice(i, 1); } }
    }
    // schwer beschädigte Panzer brennen
    for (const t of S.players) if (t.alive && !t.dying && t.hp < 35 && Math.random() < dt * (10 - t.hp / 5)) {
      addP('fire', t.x + rnd(-6, 6), t.y - rnd(6, 11), rnd(-5, 5) + S.wind, rnd(-34, -14), rnd(.25, .5), rnd(1.6, 3.2));
      if (Math.random() < .12) addP('spark', t.x + rnd(-6, 6), t.y - 9, rnd(-50, 50), rnd(-80, -20), rnd(.3, .6), 1);
    }
    this.slump(dt); this.rain(dt);
  },
  /* lockerer Boden: zu steile Kanten rutschen nach, die Erde bleibt erhalten */
  slump(dt) {
    const h = S.h, T = 2.4;
    for (let n = this.slumps.length - 1; n >= 0; n--) {
      const s = this.slumps[n]; if ((s.wait -= dt) > 0) continue;
      let moved = false;
      for (let pass = 0; pass < 3; pass++) for (let i = s.a; i < s.b; i++) {
        const d = h[i + 1] - h[i];
        if (d > T) { const m = (d - T) * .22; h[i] += m; h[i + 1] -= m; moved = true; } else if (d < -T) { const m = (-d - T) * .22; h[i] -= m; h[i + 1] += m; moved = true; }
      }
      if (moved) { markDirty(s.a, s.b); if (h[s.a + 1] - h[s.a] > T || h[s.a] - h[s.a + 1] > T) s.a = Math.max(0, s.a - 2); if (Math.abs(h[s.b] - h[s.b - 1]) > T) s.b = Math.min(S.W, s.b + 2); }
      if ((s.t -= dt) <= 0 || !moved) this.slumps.splice(n, 1);
    }
  },
  /* Regen sammelt sich in Senken und Kratern und löscht Feuer */
  rain(dt) {
    const w = this.water, h = S.h, W = S.W; if (!w) return;
    if (this.raining()) { this.waterOn = true; for (let i = 0; i <= W; i++) w[i] += dt * .035; }
    if (!this.waterOn) return;
    let any = false;
    for (let it = 0; it < 2; it++) {
      const fwd = it === 0;
      for (let n = 0; n < W; n++) {
        const i = fwd ? n : W - 1 - n, diff = (h[i + 1] - w[i + 1]) - (h[i] - w[i]);
        if (diff > .02) { const f = Math.min(w[i], diff * .45); w[i] -= f; w[i + 1] += f; } else if (diff < -.02) { const f = Math.min(w[i + 1], -diff * .45); w[i + 1] -= f; w[i] += f; }
      }
    }
    w[0] = w[W] = 0;                                          // läuft am Feldrand ab
    for (let i = 0; i <= W; i++) { if (w[i] > 16) w[i] = 16; if (w[i] > .05) any = true; if (S.liqOn && w[i] > 1 && S.liq[i] > 0) S.liq[i] = Math.max(0, S.liq[i] - dt * 3); }
    if (!this.raining()) { for (let i = 0; i <= W; i++) w[i] = Math.max(0, w[i] - dt * .02); if (!any) this.waterOn = false; }
  },

  /* ---------- Zeichnen ---------- */
  charred(pr) {
    const k = 'char_' + pr.type; if (IMG[k]) return IMG[k];
    const im = IMG['prop_' + pr.type], cn = document.createElement('canvas'); cn.width = im.naturalWidth; cn.height = im.naturalHeight;
    const x = cn.getContext('2d'); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(14,10,8,.82)'; x.fillRect(0, 0, cn.width, cn.height);
    return IMG[k] = cn;
  },
  drawBack(c) {                                             // hinter dem Gelände
    c.strokeStyle = 'rgba(20,20,22,.85)'; c.lineWidth = .55; c.lineCap = 'round';
    for (const b of this.birds) {
      const up = Math.sin(b.t * 16 + b.ph) > 0, im = IMG[up ? 'prop_bird1' : 'prop_bird2'], a = Math.min(1, (6 - b.t) / 1.5); c.globalAlpha = a;
      if (im && im.naturalWidth) { const h = 5, w = h * im.naturalWidth / im.naturalHeight; c.save(); c.translate(b.x, b.y); if (b.vx < 0) c.scale(-1, 1); c.drawImage(im, -w / 2, -h / 2, w, h); c.restore(); }
      else { const f = up ? 1.6 : -1.6; c.beginPath(); c.moveTo(b.x - 2.4, b.y - f); c.lineTo(b.x, b.y); c.lineTo(b.x + 2.4, b.y - f); c.stroke(); }
    }
    c.globalAlpha = 1;
  },
  drawWorld(c) {                                            // vor dem Gelände: Wasser, Kisten, Blitz
    if (this.waterOn) {
      const w = this.water, a = Math.max(0, Math.floor(CAM.left - 4)), b = Math.min(S.W, Math.ceil(CAM.left + V.cw / CAM.sc + 4));
      c.fillStyle = S.theme.night || this.wx.dusk ? 'rgba(40,70,110,.6)' : 'rgba(70,120,160,.55)';
      for (let i = a; i <= b; i++) {
        if (!(w[i] > .5)) continue;
        let e = i; while (e < b && w[e + 1] > .5) e++;
        c.beginPath(); c.moveTo(i, S.h[i]); for (let j = i; j <= e; j++) c.lineTo(j, S.h[j]);
        for (let j = e; j >= i; j--) c.lineTo(j, S.h[j] - w[j] + Math.sin(S.time * 2.4 + j * .5) * .2);
        c.closePath(); c.fill(); i = e;
      }
    }
    for (const k of this.crates) {
      c.save(); c.translate(k.x, k.y);
      if (!k.landed && !k.chuteOff) {
        c.strokeStyle = 'rgba(30,30,30,.7)'; c.lineWidth = .2; for (const dx of [-9, -3, 3, 9]) { c.beginPath(); c.moveTo(dx * .35, -8); c.lineTo(dx, -24); c.stroke(); }
        c.fillStyle = '#e8e2cf'; c.beginPath(); c.moveTo(-10, -24); c.bezierCurveTo(-9, -36, 9, -36, 10, -24); c.closePath(); c.fill();
        c.fillStyle = '#c8372d'; c.beginPath(); c.moveTo(-3.5, -24); c.bezierCurveTo(-3, -35, 3, -35, 3.5, -24); c.closePath(); c.fill();
      }
      const ci = IMG.prop_crate;
      if (ci && ci.naturalWidth) c.drawImage(ci, -6.5, -8, 13, 13 * ci.naturalHeight / ci.naturalWidth);
      else { c.fillStyle = '#6a4a2a'; c.fillRect(-5, -8, 10, 8); c.strokeStyle = '#2c1d10'; c.lineWidth = .5; c.strokeRect(-5, -8, 10, 8); }
      c.restore();
    }
    if (this.warn) {                                        // angekündigter Blitz: pulsierende Marke über der Einschlagstelle
      const x = this.warn.x, y = groundAt(x), q = (performance.now() / 300) % 1;
      c.save(); c.strokeStyle = '#ffe36b'; c.fillStyle = '#ffe36b'; c.lineWidth = 1.2; c.globalAlpha = 1 - q;
      c.beginPath(); c.ellipse(x, y, 6 + q * 18, 2 + q * 5, 0, 0, 7); c.stroke(); c.globalAlpha = 1;
      c.beginPath(); c.moveTo(x, y - 8); c.lineTo(x - 5, y - 18); c.lineTo(x + 5, y - 18); c.closePath(); c.fill();
      c.fillRect(x - 1, y - 30, 2, 9); c.restore();
    }
    if (this.bolt) {
      const rr = seeded(this.bolt.seed), f = Math.min(1, this.bolt.t / .2); let x = this.bolt.x, y = this.bolt.y;
      c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y);
      while (y > -60) { y -= 14 + rr() * 16; x += (rr() - .5) * 26; c.lineTo(x, y); }
      c.strokeStyle = `rgba(190,215,255,${.5 * f})`; c.lineWidth = 5; c.stroke(); c.strokeStyle = `rgba(255,255,255,${f})`; c.lineWidth = 1.4; c.stroke();
      c.globalCompositeOperation = 'source-over';
    }
  },
  /* Schadensbild: Ruß und Dellen auf der Wanne; wird im Koordinatensystem des Panzers gezeichnet */
  drawDamage(c, p, L, H) {
    const n = Math.floor((100 - p.hp) / 11); if (n <= 0) return;
    const rr = seeded(p.id * 977 + 13);
    for (let i = 0; i < n; i++) {
      const x = (rr() - .5) * L * .8, y = -rr() * H * .62 - 1, r = 1.2 + rr() * 2.2;
      const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(8,6,5,.85)'); g.addColorStop(.55, 'rgba(12,9,7,.5)'); g.addColorStop(1, 'rgba(12,9,7,0)');
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    if (p.hp < 50) {                                        // gerissene Kette liegt hinter dem Panzer
      c.fillStyle = '#17150f'; for (let i = 0; i < 5; i++) c.fillRect(-L * .5 - 2.2 - i * 1.7, -.9 + (i % 2) * .25, 1.3, .9);
    }
  },
  /* Bildschirmebene: Regen, Schnee, Nebel, Dunkelheit mit Lichtkegeln */
  drawScreen(c) {
    const t = this.wx.type, d = V.dpr;
    c.save();
    if (S.cfg.weather === 2) {
      c.globalAlpha *= t === 'fog' ? .28 : .65;
      if (t === 'storm' && S.time % 9 < .14) {
        c.fillStyle = '#d6e8ff40'; c.fillRect(0, 0, V.cw, V.ch);
      }
    }
    if (t === 'rain' || t === 'storm') {
      const heavy = t === 'storm', n = heavy ? 150 : 90, sl = S.wind * 2.2 * d, len = (heavy ? 22 : 16) * d;
      c.strokeStyle = heavy ? 'rgba(200,215,235,.42)' : 'rgba(200,215,235,.3)'; c.lineWidth = d; c.beginPath();
      for (let i = 0; i < n; i++) {
        const sp = 620 + (i % 7) * 60, y = ((i * 97.3 + S.time * sp * d) % (V.ch + len)) - len, x = (((i * 173.7 + S.time * sl * 28) % V.cw) + V.cw) % V.cw;
        c.moveTo(x, y); c.lineTo(x + sl * .5, y + len);
      }
      c.stroke();
    } else if (t === 'snow' && !S.theme.snow) {
      c.fillStyle = 'rgba(255,255,255,.75)';
      for (let i = 0; i < 80; i++) { const q = S.time * (18 + i % 7 * 5), x = ((i * 137.5 + q * (.6 + S.wind * .15)) % V.cw + V.cw) % V.cw, y = (i * 91.7 + q * 2.2) % V.ch; c.fillRect(x, y, d * (1 + i % 2), d * (1 + i % 2)); }
    } else if (t === 'fog') {
      const g = c.createLinearGradient(0, 0, 0, V.ch); g.addColorStop(0, 'rgba(205,212,216,.12)'); g.addColorStop(.55, 'rgba(205,212,216,.3)'); g.addColorStop(1, 'rgba(205,212,216,.46)');
      c.fillStyle = g; c.fillRect(0, 0, V.cw, V.ch);
      for (let i = 0; i < 5; i++) {
        const x = ((i * .27 + S.time * (.006 + i * .002) * (S.wind < 0 ? -1 : 1)) % 1.4 + 1.4) % 1.4 * V.cw - V.cw * .2, y = V.ch * (.35 + .13 * i), r = V.cw * .3;
        const rg = c.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(220,226,230,.22)'); rg.addColorStop(1, 'rgba(220,226,230,0)');
        c.fillStyle = rg; c.fillRect(x - r, y - r * .5, r * 2, r);
      }
    }
    c.restore();
    const dk = this.dark(); if (dk <= 0) return;
    const q = 6, cn = this.dkCanvas || (this.dkCanvas = document.createElement('canvas')), w = Math.ceil(V.cw / q), hh = Math.ceil(V.ch / q);
    if (cn.width !== w || cn.height !== hh) { cn.width = w; cn.height = hh; }
    const x = cn.getContext('2d'); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, w, hh);
    x.fillStyle = this.wx.dusk ? `rgba(18,10,34,${dk})` : `rgba(4,8,24,${dk})`; x.fillRect(0, 0, w, hh);
    x.globalCompositeOperation = 'destination-out';
    const hole = (wx, wy, r, a) => {
      const sx = (wx - CAM.left) * CAM.sc / q, sy = (wy - CAM.top) * CAM.sc / q, sr = r * CAM.sc / q; if (sx < -sr || sx > w + sr) return;
      const g = x.createRadialGradient(sx, sy, 0, sx, sy, sr); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    };
    for (const l of this.lights) hole(l.x, l.y, l.r, Math.min(1, l.t / l.t0 * 1.3));
    for (const bl of S.blasts) hole(bl.x, bl.y, bl.r * 6 + 30, 1);
    for (const p of S.projectiles) if (p.w.rocket) hole(p.x, p.y, 34, .8);
    for (const t of S.players) if (t.alive) hole(t.x, t.y - 6, 30, .55);
    if (S.liqOn && S.liqB >= S.liqA) for (let i = S.liqA; i <= S.liqB; i += 14) if (S.liq[i] > .05) hole(i, S.h[i] - 4, 46, .7);
    if (S.flash > 0) { x.fillStyle = `rgba(0,0,0,${Math.min(1, S.flash)})`; x.fillRect(0, 0, w, hh); }
    c.imageSmoothingEnabled = true; c.drawImage(cn, 0, 0, V.cw, V.ch);
  },
};
