'use strict';
/* ===== BrawlTank – Oberfläche & Eingabe ===== */
const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString('de-DE');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const UI = {
  held: {}, paused: false, speed: 1, shopQueue: [], shopPlayer: null, drag: null, last: {},
  cfg: null, advOpen: false,

  defaults() {
    return { teams: 0, rounds: 5, wind: 0, walls: 0, sync: 0, windFix: 0, unlimited: 0, trace: 4, terrain: 'random', weather: 2, events: 0, money: 50000, theme: 'random', count: 4, v: 5,
      players: COLORS.map((c, i) => ({ team: i % 2 ? 'B' : 'A', name: NAMES[i] || AI_NAMES[i - 4], ai: i ? 1 : 0, personality: 'random', country: i ? null : 'de', color: c.hex, model: TANKS[i % TANKS.length].id, por: (i + 7) % 8 })) };
  },

  init() {
    cv = $('cv'); ctx = cv.getContext('2d'); $('ver').textContent = 'Version ' + VERSION;
    try { this.cfg = JSON.parse(localStorage.getItem('brawltank.cfg')); SFX.on = localStorage.getItem('brawltank.sound') !== '0'; } catch (e) { }
    if (!this.cfg || !Array.isArray(this.cfg.players) || this.cfg.players.length !== COLORS.length) this.cfg = this.defaults();
    else if (![4, 5].includes(this.cfg.v)) {
      const old = this.cfg, fresh = this.defaults();
      fresh.players.forEach((p, i) => {
        const q = old.players[i];
        if (q) Object.assign(p, { name: q.name, model: q.model, por: q.por });
      });
      this.cfg = old.v === 3 ? { ...old, v: 4, count: 4, players: fresh.players } : fresh;
    }
    this.cleanCfg();
    this.resize(); window.addEventListener('resize', () => this.resize());
    // Die Titelmusik schon während des Ladens anfordern. Bei blockiertem
    // Autoplay entsperrt die erste Eingabe denselben AudioContext.
    SFX.music('menu');
    try { SFX.init(); } catch (e) { /* Erneuter Versuch bei Benutzereingabe */ }
    for (const ev of ['touchend', 'pointerup', 'click', 'keydown']) document.addEventListener(ev, () => SFX.init(), { passive: true, capture: true });
    for (const ev of ['blur', 'pagehide']) window.addEventListener(ev, () => SFX.silence());
    document.addEventListener('visibilitychange', () => { if (document.hidden) SFX.silence(); });
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    if (window.visualViewport) visualViewport.addEventListener('resize', () => this.resize());
    window.addEventListener('hashchange', () => { this.resize(); if (S.demo) this.toMenu(); });
    document.addEventListener('gesturestart', e => e.preventDefault());
    document.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('visibilitychange', () => { if (document.hidden && !S.demo && S.phase !== 'idle' && !this.paused && $('hud').className === '') this.pause(true); });

    // Doppeltipp-Schutz: kurz nach einem Bildschirmwechsel zählt ein Tipp nicht – sonst überspringt ein zweiter Tipp z. B. das Depot des nächsten Spielers
    const tap = (id, fn) => $(id).addEventListener('click', () => { if (performance.now() - (this.shownAt || 0) < 320) return; SFX.click(); fn(); });
    $('qNo').addEventListener('click', () => { SFX.click(); $('ask').classList.add('hidden'); this.askFn = null; });
    $('qYes').addEventListener('click', () => { if (performance.now() - this.shownAt < 320) return; SFX.click(); $('ask').classList.add('hidden'); const f = this.askFn; this.askFn = null; if (f) f(); });
    $('oopsGo').addEventListener('click', () => location.reload());
    for (const id of ['armory', 'help', 'board']) $(id).addEventListener('click', e => { if (e.target === $(id)) { SFX.click(); id === 'armory' ? $(id).classList.add('hidden') : this.show('menu'); } });
    tap('shAttack', () => this.shopSection('attack'));
    tap('shInventory', () => this.shopSection('inventory'));
    tap('shDefense', () => this.shopSection('defense'));
    tap('shUndo', () => this.undoBuy());
    tap('mStart', () => this.showSetup());
    tap('mHelp', () => this.show('help'));
    tap('mResume', () => { let ok = false; try { ok = X.resume(); } catch (e) { this.fail(e); X.clearSave(); } if (!ok) { this.toMenu(); this.ask('SPEICHERSTAND', 'Der Speicherstand ließ sich nicht laden und wurde verworfen.', 'VERSTANDEN', null); } });
    tap('mBoard', () => { $('bBody').innerHTML = X.boardHtml(); this.show('board'); });
    tap('bClose', () => this.show('menu'));
    tap('bReset', () => this.ask('BESTENLISTE LÖSCHEN', 'Alle Statistiken in diesem Browser werden gelöscht.', 'LÖSCHEN', () => { X.resetStats(); $('bBody').innerHTML = X.boardHtml(); }));
    tap('hClose', () => this.show('menu'));
    tap('sBack', () => { SFX.music(null); this.show('menu'); });
    tap('sGo', () => { if (X.hasSave()) this.ask('NEUES GEFECHT', 'Das gespeicherte Gefecht wird dabei überschrieben.', 'NEU BEGINNEN', () => this.startMatch()); else this.startMatch(); });
    tap('aClose', () => $('armory').classList.add('hidden'));
    tap('btnWeapon', () => this.openArmory());
    tap('btnPause', () => this.pause(true));
    tap('pClear', () => {
      S.traces = [];
      for (const obj of S.projectiles) obj.tr = null;
      try {
        const save = JSON.parse(localStorage.getItem('brawltank.save'));
        if (save?.stage === 'turn') X.write({ ...save, traces: [], smokeTraces: [] });
      } catch (e) {}
      this.pause(false);
    });
    tap('pResume', () => this.pause(false));
    tap('pQuit', () => this.ask('GEFECHT VERLASSEN', 'Der Stand vom Beginn dieses Zuges bleibt gespeichert – im Hauptmenü geht es mit „Fortsetzen“ weiter.', 'VERLASSEN', () => this.toMenu()));
    tap('shDone', () => this.nextShop());
    tap('rMenu', () => {
      if (S.round >= S.rounds) { this.toMenu(); return; }
      this.ask('GEFECHT VERLASSEN', 'Der Stand wird gesichert – im Hauptmenü geht es mit „Fortsetzen“ im Depot weiter.', 'VERLASSEN', () => { if (!S.cfg.unlimited) S.players.filter(p => p.ai).forEach(aiShop); X.saveShop(); this.toMenu(); });
    });
    tap('rNext', () => this.afterResult());
    const snd = () => { SFX.on = !SFX.on; try { localStorage.setItem('brawltank.sound', SFX.on ? '1' : '0'); } catch (e) { } this.syncSound(); if (SFX.on) SFX.init(); else SFX.silence(); SFX.music(SFX.want); };
    tap('mSound', snd); tap('pSound', snd); this.syncSound();
    // Feuerknopf: kurz tippen = Schuss mit eingestellter Ladung; gedrückt halten = Ladung pendelt, Loslassen feuert
    const fb = $('btnFire'), canFire = () => { const p = S.cur; return p && !p.ai && S.phase === 'aim' && !this.paused ? p : null; };
    this.fireNow = () => { const p = canFire(); if (p) fire(p); };
    fb.addEventListener('pointerdown', e => { e.preventDefault(); if (canFire()) fb.classList.add('down'); });
    fb.addEventListener('pointerup', () => { if (fb.classList.contains('down')) { fb.classList.remove('down'); this.fireNow(); } });
    for (const ev of ['pointercancel', 'pointerleave']) fb.addEventListener(ev, () => fb.classList.remove('down'));
    tap('oMore', () => { this.advOpen = !this.advOpen; this.renderSetup(); });
    tap('oTheme', () => { const ids = ['random', ...THEMES.map(t => t.id)]; this.cfg.theme = ids[(ids.indexOf(this.cfg.theme) + 1) % ids.length]; this.renderSetup(); });

    // Halte-Tasten
    document.querySelectorAll('[data-hold]').forEach(b => {
      const k = b.dataset.hold;
      const up = () => { delete this.held[k]; b.classList.remove('down'); };
      b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('down'); this.held[k] = 0; this.nudge(k, 1); SFX.tick(); });
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    });
    // Zielen per Ziehen · Zwei-Finger-Zoom · Übersichtskarte antippen
    const pts = new Map(); let mode = null, pinch = null;
    const inMap = e => { const r = minimapRect(), x = e.clientX * V.dpr, y = e.clientY * V.dpr; return !S.demo && !TABLET && x > r.x - 8 && x < r.x + r.w + 8 && y > r.y - 6 && y < r.y + r.h + 10 ? r : null; };
    const panMap = (e, r) => { CAM.focusX = clamp((e.clientX * V.dpr - r.x) / r.w * S.W, 0, S.W); };
    cv.addEventListener('pointerdown', e => {
      pts.set(e.pointerId, e);
      if (pts.size === 2 && !TABLET) { const [p1, p2] = [...pts.values()]; mode = 'pinch'; pinch = { d: Math.hypot(p1.clientX - p2.clientX, p1.clientY - p2.clientY), z: CAM.userZ }; this.drag = null; return; }
      const r = inMap(e);
      if (r) { mode = 'map'; panMap(e, r); }
      else if (this.human() && e.pointerType === 'mouse') { mode = 'aim'; this.drag = { x: e.clientX, y: e.clientY, on: false }; }   // Zielen per Ziehen nur mit der Maus – auf dem Touchscreen über die Tasten
    });
    cv.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e);
      if (mode === 'pinch' && pts.size >= 2) { const [p1, p2] = [...pts.values()]; CAM.userZ = clamp(pinch.z * Math.hypot(p1.clientX - p2.clientX, p1.clientY - p2.clientY) / pinch.d, zMin(), 1.8); return; }
      if (mode === 'map') { panMap(e, minimapRect()); return; }
      const d = this.drag; if (mode !== 'aim' || !d || !this.human()) return;
      if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
      d.on = true;
      const p = S.cur, pv = pivotWorld(p), sx = (pv.x - CAM.left) * CAM.sc, sy = (pv.y - CAM.top) * CAM.sc, dx = e.clientX * V.dpr - sx, dy = sy - e.clientY * V.dpr;
      const a = Math.atan2(dy, dx) * 180 / Math.PI;
      p.angle = clamp(a < -90 ? 180 : a < 0 ? 0 : a, 0, 180);
      p.power = clamp(Math.hypot(dx, dy) / (V.ch * .48) * 100, 5, 100);
    });
    const end = e => { pts.delete(e.pointerId); if (!pts.size) { mode = null; this.drag = null; } };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('wheel', e => { if (!TABLET) CAM.userZ = clamp(CAM.userZ * (e.deltaY < 0 ? 1.1 : .9), zMin(), 1.8); e.preventDefault(); }, { passive: false });
    tap('btnSkip', () => { this.skipOn = true; SFX.mute = true; this.banner('KI-GEFECHT IM SCHNELLDURCHLAUF …', 60000); });
    tap('btnSpeed', () => { this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 4 : 1; $('btnSpeed').textContent = this.speed + '×'; $('btnSpeed').classList.toggle('on', this.speed > 1); });
    tap('btnZoom', () => { CAM.userZ = CAM.userZ > zMin() * 1.25 ? zMin() : 1.3; if (S.cur) CAM.focusX = S.cur.x; });
    window.addEventListener('keydown', e => {            // Tastatur (Simulator / Desktop)
      const map = { ArrowLeft: 'angL', ArrowRight: 'angR', ArrowUp: 'pwU', ArrowDown: 'pwD', a: 'mvL', d: 'mvR' };
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'Escape') {
        const open = id => !$(id).classList.contains('hidden');
        if (open('ask')) $('qNo').click(); else if (open('armory')) $('armory').classList.add('hidden'); else if (open('help') || open('board') || open('setup')) this.show('menu');
        else if (open('pause')) this.pause(false); else if (!S.demo && !open('shop') && !open('result') && !open('menu')) this.pause(true);
        return;
      }
      if (map[e.key]) { if (!(map[e.key] in this.held)) { this.held[map[e.key]] = 0; this.nudge(map[e.key], 1); } e.preventDefault(); }
      if (e.key === ' ') { this.fireNow(); e.preventDefault(); }
    });
    window.addEventListener('keyup', e => { const map = { ArrowLeft: 'angL', ArrowRight: 'angR', ArrowUp: 'pwU', ArrowDown: 'pwD', a: 'mvL', d: 'mvR' }; if (map[e.key]) delete this.held[map[e.key]]; });

    let last = performance.now();
    const frame = t => {
      const dt = Math.min(.034, (t - last) / 1000); last = t;
      // Ein Fehler in einem Bild darf die Schleife nicht anhalten; häufen sie sich, erscheint ein Hinweis zum Neuladen
      try { if (this.skipOn && !this.paused) { const t0 = performance.now(); while (this.skipOn && performance.now() - t0 < 12) { update(.033); if (!this.aiOnly()) this.endSkip(); } }
        if (!S.demo && S.phase === 'aim' && S.cur && !S.cur.alive) nextTurn();   // Sicherung: fällt der Panzer am Zug aus, geht es weiter
        SFX.frame(); if (!this.paused && !this.skipOn) { this.tickHeld(dt); const k = X.timeK(dt); for (let i = this.human() || S.demo || k < 1 ? 1 : this.speed; i-- > 0;) update(dt * k); } } catch (e) { this.fail(e); }
      try { render(); this.sync(); } catch (e) { this.fail(e); }
      requestAnimationFrame(frame);
    };
    loadAssets(f => {
      const percent = Math.round(f * 100);
      $('loadBar').style.width = percent + '%';
      $('loadTrack').setAttribute('aria-valuenow', percent);
    }).then(() => {
      this.toMenu(true);
      requestAnimationFrame(t => {
        frame(t);
        document.body.classList.remove('booting');
        $('menu').setAttribute('aria-busy', 'false');
      });
    });
  },

  /* Gespeicherte Einstellungen können beschädigt oder von einem älteren Stand sein – alles auf gültige Werte zurückführen */
  cleanCfg() {
    const c = this.cfg, d = this.defaults(), pick = (v, list, def) => list.includes(v) ? v : def;
    // Den alten Standard einmalig umstellen. Laufende Partien haben eine eigene Konfiguration.
    if (c.v === 4) {
      if (c.money === 100000) c.money = d.money;
      c.v = d.v;
    }
    c.count = pick(c.count, [2, 3, 4, 5, 6], 4); c.rounds = pick(c.rounds, [3, 5, 10], 5); c.wind = pick(c.wind, [0, 1, 2], 0); c.money = pick(c.money, [25000, 50000, 100000], d.money);
    c.trace = pick(c.trace, [0, 1, 2, 3, 4], d.trace);
    c.terrain = pick(c.terrain, Object.keys(TERRAIN_NAMES), 'random');
    c.weather = pick(c.weather, [0, 1, 2], d.weather); c.events = pick(c.events, [0, 1], 0);
    c.teams = pick(c.teams, [0,1], 0);
    c.walls = pick(c.walls | 0, [0, 1, 2, 3, 4], 0); c.theme = pick(c.theme, ['random', ...THEMES.map(t => t.id)], 'random');
    c.players.forEach((p, i) => {
      if (!p || typeof p !== 'object') p = c.players[i] = d.players[i];
      p.team = pick(p.team, ['A','B'], i % 2 ? 'B' : 'A');
      p.name = String(p.name == null ? '' : p.name).slice(0, 12); p.ai = pick(p.ai, [0, 1, 2, 3], d.players[i].ai);
      p.personality = pick(p.personality, Object.keys(AI_TYPES), 'random');
      if (!TANKS.some(t => t.id === p.model)) p.model = d.players[i].model;
      if (!/^#[0-9a-f]{6}$/i.test(p.color || '')) p.color = d.players[i].color;
      if (!FLAGS[p.country] || (p.ai && p.country === 'de')) p.country = p.ai ? null : 'de';
      p.por = pick(p.por, [0, 1, 2, 3, 4, 5, 6, 7], d.players[i].por);
    });
  },
  /* Rückfrage im Stil des Spiels statt des Browser-Dialogs */
  ask(title, text, yes, fn) {
    $('qTitle').textContent = title; $('qText').textContent = text; $('qYes').textContent = yes; this.askFn = fn; this.shownAt = performance.now(); $('ask').classList.remove('hidden');
  },
  fail(e) {
    this.errs = (this.errs || 0) + 1; if (window.console) console.error(e);
    if (this.errs === 30) $('oops').classList.remove('hidden');
  },

  /* Nur noch KI im Feld: der Rest der Runde lässt sich stumm im Schnelldurchlauf ausspielen */
  aiOnly() { return !S.demo && S.players.length > 0 && (S.phase === 'intro' || S.phase === 'aim' || S.phase === 'firing') && S.players.every(p => p.ai || !p.alive); },
  endSkip() { if (!this.skipOn) return; this.skipOn = false; SFX.mute = false; $('banner').classList.remove('on'); },

  human() { const p = S.cur; return !this.paused && !S.demo && p && !p.ai && S.phase === 'aim'; },

  resize() {
    V.dpr = Math.min(3, window.devicePixelRatio || 1);
    V.cw = cv.width = Math.round(window.innerWidth * V.dpr); V.ch = cv.height = Math.round(window.innerHeight * V.dpr);
    const was = TABLET;
    TABLET = window.tabletLayout();
    document.body.classList.toggle('tablet', TABLET);
    V.sc0 = V.ch / VIEW_H; V.hudT = (TABLET ? 92 : 44) * V.dpr; V.hudB = (TABLET ? 92 : 64) * V.dpr;
    if (was !== TABLET) this.last = {};
    if (S.h) snapCamera();
  },

  show(id) {
    this.shownAt = performance.now(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    for (const s of ['menu', 'setup', 'armory', 'shop', 'result', 'pause', 'help', 'board']) $(s).classList.toggle('hidden', s !== id);
  },
  syncSound() {
    $('mSound').classList.toggle('silent', !SFX.on);
    ($('mSound').querySelector('span') || $('mSound')).textContent = $('pSound').textContent = 'TON: ' + (SFX.on ? 'AN' : 'AUS');
  },

  toMenu(startup = false) {
    this.endSkip(); this.paused = false; $('hud').classList.add('hidden'); this.show('menu'); if (!startup) SFX.music(null);
    const sv = X.hasSave(); $('mResume').classList.toggle('hidden', !sv); $('mStart').textContent = sv ? 'NEUES GEFECHT' : 'GEFECHT STARTEN'; $('mStart').classList.toggle('primary', !sv);
    S.themeSeed = (Math.random() * 5) | 0;
    newMatch({ demo: true, rounds: 1e9, wind: 1, money: 0, theme: 'random',
      players: shuffle(TANKS.slice()).slice(0, 4).map((t, i) => ({ name: AI_NAMES[i], ai: 2, color: COLORS[i].hex, model: t.id })) });
  },

  /* ----- Aufstellung ----- */
  showSetup() {
    SFX.music('menu');
    this.advOpen = false;
    this.drawFlags();
    this.renderSetup(); this.show('setup');
    $('plist').scrollTop = document.querySelector('#setup .opts').scrollTop = 0;
  },
  drawFlags() {
    const pool = shuffle(aiFlags.filter(code => !this.cfg.players.some(p => p.country === code)));
    this.randomFlags = this.cfg.players.map(p => p.country ? null : pool.pop());
  },
  randomCountry(i) {
    return pick(aiFlags.filter(id => !this.cfg.players.some((q, j) => j !== i && (q.country || this.randomFlags[j]) === id)));
  },
  flagPicker(p, i) {
    const label = document.createElement('label'), code = p.country || this.randomFlags[i];
    label.className = 'flagPicker'; label.innerHTML = flagImg(code);
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Land für ' + p.name);
    if (p.ai) select.add(new Option('Zufall' + (!p.country ? ' · ' + FLAGS[code].name : ''), ''));
    for (const id of p.ai ? aiFlags : Object.keys(FLAGS)) select.add(new Option(FLAGS[id].name, id));
    select.value = p.country || '';
    select.onchange = () => {
      p.country = select.value || null;
      if (!p.country) this.randomFlags[i] = this.randomCountry(i);
      this.renderSetup();
    };
    label.append(select); return label;
  },
  seg(id, vals, cur, label, set) {
    const el = $(id); el.innerHTML = '';
    vals.forEach(v => { const b = document.createElement('button'); b.className = 'btn' + (v === cur ? ' on' : ''); b.textContent = label(v); b.onclick = () => { SFX.click(); set(v); this.renderSetup(); }; el.appendChild(b); });
  },
  playerIcon(level) {
    const person = '<circle cx="12" cy="7" r="5.6"/><path d="M1 22v-2c0-4 4-6.5 8-7a8 8 0 0 0 6 0c4 .5 8 3 8 7v2Z"/>';
    const robot = '<path d="M11 6V4a2 2 0 1 1 2 0v2h5q4 0 4 4v1h2v7h-2v1q0 3-4 3H6q-4 0-4-3v-1H0v-7h2v-1q0-4 4-4Z"/><rect x="5" y="10" width="14" height="7" rx="3" fill="#121d35"/><path d="M8 12h2v3H8zm6 0h2v3h-2z"/>';
    const star = '<svg aria-hidden="true" class="rank" viewBox="0 0 20 20"><path d="m10 1 2.7 5.8 6.3.8-4.6 4.5 1.1 6.3-5.5-3-5.5 3 1.1-6.3L1 7.6l6.3-.8Z"/></svg>';
    return '<svg aria-hidden="true" class="pilot" viewBox="0 0 24 24">' + (level ? robot : person) + '</svg>' + star.repeat(level);
  },
  renderSetup() {
    const c = this.cfg;
    this.seg('oTeams', [0,1], c.teams | 0, v => v ? 'TEAMS' : 'EINZEL', v => c.teams = v);
    const invalid = !!c.teams && new Set(c.players.slice(0,c.count).map(p => p.team)).size < 2;
    $('sGo').disabled = invalid;
    $('teamHint').classList.toggle('hidden', !c.teams);
    $('teamHint').textContent = invalid ? 'Teile mindestens einen Panzer pro Team ein.' : 'Team am Panzer wechseln · Kein direkter Teamschaden · Rundensiege zählen, bei Gleichstand der Team-Sold.';
    this.seg('oCount', [2, 3, 4, 5, 6], c.count, v => v, v => c.count = v);
    this.seg('oRounds', [3, 5, 10], c.rounds, v => v, v => c.rounds = v);
    this.seg('oWind', [0, 1, 2], c.wind, v => ['AUS', 'BRISE', 'STURM'][v], v => c.wind = v);
    this.seg('oSync', [0, 1], c.sync | 0, v => ['REIHUM', 'SALVE'][v], v => c.sync = v);
    this.seg('oWalls', [0, 1, 2, 3, 4], c.walls | 0, v => ['OFFEN', 'PRALL', 'UMLAUF', 'BETON', 'ZUFALL'][v], v => c.walls = v);
    $('oWind').parentElement.classList.toggle('full', !c.wind);
    $('oWindFix').parentElement.classList.toggle('hidden', !c.wind);
    this.seg('oWindFix', [0, 1], c.windFix | 0, v => ['ZUG', 'RUNDE'][v], v => c.windFix = v);
    for (const [id, field, choices] of [['oTrace', 'trace', TRACE_NAMES], ['oTerrain', 'terrain', TERRAIN_NAMES]]) {
      const select = $(id);
      select.replaceChildren(...Object.entries(choices).map(([v, name]) => new Option(name, v)));
      select.value = String(c[field]);
      select.onchange = () => {
        c[field] = field === 'trace' ? Number(select.value) : select.value;
        SFX.click(); this.renderSetup();
      };
    }
    this.seg('oWeather', [0, 2, 1], c.weather, v => WEATHER_NAMES[v].toUpperCase(), v => c.weather = v);
    this.seg('oEvents', [0, 1], c.events, v => ['AUS', 'AN'][v], v => c.events = v);
    this.seg('oStock', [0, 1], c.unlimited | 0, v => ['DEPOT', 'ALLES'][v], v => c.unlimited = v);
    this.seg('oMoney', [25000, 50000, 100000], c.money, v => v / 1000 + 'K', v => c.money = v);
    const th = THEMES.find(t => t.id === c.theme); $('oTheme').textContent = th ? th.name.toUpperCase() : 'WECHSELND';
    $('setup').classList.toggle('advOpen', !!this.advOpen); $('oMore').innerHTML = this.advOpen ? 'WENIGER REGELN <i class="tri u"></i>' : 'WEITERE REGELN <i class="tri d"></i>'; $('oMore').setAttribute('aria-expanded', String(!!this.advOpen));
    $('oSum').textContent = ['Wind: ' + ['aus', 'Brise', 'Sturm'][c.wind], ['Reihum', 'Salve'][c.sync | 0], 'Arsenal: ' + ['Depot', 'alles'][c.unlimited | 0], 'Grenze: ' + ['offen', 'Prallwand', 'Umlauf', 'Beton', 'Zufall'][c.walls | 0], 'Gelände ' + TERRAIN_NAMES[c.terrain], 'Spuren ' + TRACE_NAMES[c.trace], 'Wetter ' + WEATHER_NAMES[c.weather], 'Ereignisse ' + (c.events ? 'an' : 'aus')].join(' · ');
    const list = $('plist'); list.innerHTML = '';
    c.players.slice(0, c.count).forEach((p, i) => {
      const row = document.createElement('div'); row.className = 'prow';
      const model = TANKS.find(t => t.id === p.model);
      const cn = document.createElement('canvas'); cn.width = 480; cn.height = 216; drawTankPreview(cn, model, p.color);
      const sw = document.createElement('button'); sw.className = 'swatch'; sw.style.setProperty('--player', p.color);
      sw.setAttribute('aria-label', 'Farbe wechseln, Kommandant ' + (i + 1)); sw.title = (COLORS.find(c => c.hex === p.color)?.name || 'Panzerfarbe') + ' · wechseln'; sw.append(cn);
      const nextColor = () => { SFX.click(); const used = c.players.slice(0, c.count).filter(q => q !== p).map(q => q.color.toLowerCase()); let k = PALETTE.indexOf(p.color.toLowerCase()); for (let n = 0; n < PALETTE.length; n++) { k = (k + 1) % PALETTE.length; if (!used.includes(PALETTE[k])) break; } p.color = PALETTE[k]; this.renderSetup(); };
      sw.onclick = nextColor;
      const inp = document.createElement('input'); inp.value = p.name; inp.maxLength = 12; inp.autocapitalize = 'words'; inp.autocomplete = 'off'; inp.spellcheck = false;
      inp.enterKeyHint = 'done'; inp.setAttribute('aria-label', 'Name Kommandant ' + (i + 1));
      inp.oninput = () => p.name = inp.value;
      inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
      inp.onfocus = () => { try { inp.select(); } catch (e) { } };
      inp.onblur = () => { p.name = inp.value = inp.value.trim().replace(/\s+/g, ' '); window.scrollTo(0, 0); };   // nach der Bildschirmtastatur wieder an den Anfang – sonst bleibt die Seite verschoben
      const tk = document.createElement('button'); tk.className = 'btn tk'; tk.textContent = model.name.toUpperCase(); tk.setAttribute('aria-label', 'Panzer: ' + model.name);
      tk.onclick = () => { SFX.click(); p.model = TANKS[(TANKS.indexOf(model) + 1) % TANKS.length].id; this.renderSetup(); };
      const ty = document.createElement('button'); ty.className = 'btn ty'; ty.title = AI_LEVELS[p.ai];
      ty.setAttribute('aria-label', AI_LEVELS[p.ai] + ' – Spielertyp wechseln, Kommandant ' + (i + 1));
      ty.innerHTML = this.playerIcon(p.ai);
      ty.onclick = () => {
        SFX.click(); p.ai = (p.ai + 1) % 4;
        if (p.ai === 1) { p.country = null; this.randomFlags[i] = this.randomCountry(i); }
        if (!p.ai) p.country = 'de';
        this.renderSetup();
      };
      const identity = document.createElement('div'); identity.className = 'identity';
      identity.append(inp, this.flagPicker(p, i));
      row.append(sw, identity, tk, ty);
      if (c.teams) {
        const team = document.createElement('button');
        team.className = 'btn teamPick team' + p.team;
        team.textContent = 'TEAM ' + p.team + ' ⇄';
        team.setAttribute('aria-label', p.name + ' · Team ' + p.team + ' wechseln');
        team.onclick = () => { p.team = p.team === 'A' ? 'B' : 'A'; SFX.click(); this.renderSetup(); };
        row.append(team);
      }
      if (p.ai) {
        row.classList.add('computer');
        const style = document.createElement('select');
        style.className = 'btn choice aiChoice';
        style.setAttribute('aria-label', 'KI-Typ für Kommandant ' + (i + 1));
        style.add(new Option('🔀  KI-Typ · Zufall', 'random'));
        for (const [key, [icon, name, desc]] of Object.entries(AI_TYPES)) {
          const option = new Option(icon + '  ' + name, key);
          option.title = desc; style.add(option);
        }
        style.value = p.personality;
        style.title = AI_TYPES[p.personality]?.[2] || 'Für jede neue Partie auslosen';
        style.onchange = () => {
          p.personality = style.value; style.title = style.selectedOptions[0].title || 'Für jede neue Partie auslosen'; SFX.click();
        };
        row.append(style);
      }
      list.appendChild(row);
    });
  },
  /* Leere Namen füllen, gleiche Namen unterscheidbar machen – Bestenliste und Banner hängen am Namen */
  roster(c) {
    const seen = Object.create(null);
    return c.players.slice(0, c.count).map((p, i) => {
      let name = (p.name || '').trim() || 'Spieler ' + (i + 1); const k = name.toLowerCase();
      if (seen[k]) name = name.slice(0, 10) + ' ' + (++seen[k]); else seen[k] = 1;
      return { name, team: c.teams ? p.team : null, country: p.country || this.randomFlags[i], ai: p.ai, personality: p.personality, color: p.color, model: p.model, por: p.por };
    });
  },
  startMatch() {
    const c = this.cfg; SFX.music('battle');
    try { localStorage.setItem('brawltank.cfg', JSON.stringify(c)); } catch (e) { }
    S.themeSeed = (Math.random() * 5) | 0;
    CAM.userZ = 1.3; this.lastCur = null;
    let previous = this.previousRoles || [];
    try { previous = JSON.parse(localStorage.getItem('brawltank.roles')) || previous; } catch (e) {}
    newMatch({ terrain: c.terrain, rounds: c.rounds, wind: c.wind, walls: c.walls | 0, sync: c.sync | 0, windFix: c.windFix | 0, unlimited: c.unlimited | 0, trace: c.trace | 0, weather: c.weather, events: c.events, money: c.money, theme: c.theme,
      players: this.roster(c) }, true, previous);
    this.previousRoles = S.players.map(p => p.personality);
    try { localStorage.setItem('brawltank.roles', JSON.stringify(this.previousRoles)); } catch (e) {}
    if (c.unlimited) { stockAll(); this.shopQueue = []; this.nextShop(); return; }
    S.players.filter(p => p.ai).forEach(aiShop);             // Einkauf schon vor der ersten Runde
    this.shopQueue = S.players.filter(p => !p.ai); this.nextShop();
  },

  /* ----- Gefecht ----- */
  banner(txt, ms = 1700) { const b = $('banner'); b.textContent = txt; b.classList.add('on'); clearTimeout(this.bt); this.bt = setTimeout(() => b.classList.remove('on'), ms); },
  /* Ereignismeldung: Titel und ein Satz, was das für den Spieler bedeutet */
  notice(title, text, ms = 4200) { $('nTitle').textContent = title; $('nText').textContent = text; const n = $('notice'); n.classList.add('on'); clearTimeout(this.nt); this.nt = setTimeout(() => n.classList.remove('on'), ms); },
  onRoundStart() { if (S.demo) return; this.last = {}; $('notice').classList.remove('on'); this.banner(`RUNDE ${S.round} / ${S.rounds} · ${S.theme.name.toUpperCase()}` + ((S.cfg.walls | 0) === 4 ? ' · ' + WALL_NAMES[S.walls].toUpperCase() : ''), 1600); },
  onTurn(p) {
    if (S.demo) return;
    this.held = {}; this.drag = null; $('armory').classList.add('hidden');
    this.banner(teamName(p) + (p.ai ? ' · ' + aiLabel(p).toUpperCase() : S.cfg.sync ? ' – ZIEL FESTLEGEN' : ' – FEUER FREI')); SFX.turn();
    if (!p.ai) haptic('light');
    drawIcon($('wIcon'), p.weapon);
  },
  onFire() { $('armory').classList.add('hidden'); },

  nudge(k, n) {
    const p = S.cur; if (!this.human()) return;
    if (k === 'angL') p.angle = clamp(Math.round(p.angle) + n, 0, 180);
    else if (k === 'angR') p.angle = clamp(Math.round(p.angle) - n, 0, 180);
    else if (k === 'pwU') p.power = clamp(Math.round(p.power) + n, 5, 100);
    else if (k === 'pwD') p.power = clamp(Math.round(p.power) - n, 5, 100);
  },
  tickHeld(dt) {
    const p = S.cur; if (!this.human()) return;
    for (const k in this.held) {
      const t = (this.held[k] += dt);
      if (k === 'mvL' || k === 'mvR') { moveTank(p, k === 'mvL' ? -1 : 1, dt); continue; }
      if (t < .32) continue;
      const rate = Math.min(60, 10 + (t - .32) * 45) * dt;
      if (k === 'angL') p.angle = clamp(p.angle + rate, 0, 180); else if (k === 'angR') p.angle = clamp(p.angle - rate, 0, 180);
      else if (k === 'pwU') p.power = clamp(p.power + rate, 5, 100); else if (k === 'pwD') p.power = clamp(p.power - rate, 5, 100);
    }
  },
  set(id, v, prop = 'textContent') { if (this.last[id + prop] !== v) { this.last[id + prop] = v; $(id)[prop] = v; } },
  sync() {
    if (S.demo || !S.players.length) return;
    if (this.last.windMode !== S.cfg.wind) {
      this.last.windMode = S.cfg.wind;
      $('wind').classList.toggle('hidden', !S.cfg.wind);
    }
    const p = S.cur || this.lastCur; if (!p) return; this.lastCur = p;
    this.set('whoName', teamName(p)); this.set('whoTank', (aiLabel(p) || p.model.name).toUpperCase());
    if (this.last.chip !== p.color) { this.last.chip = p.color; $('whoChip').style.background = p.color; }
    if (this.last.playerId !== p.id) {
      this.last.playerId = p.id;
      const flag = FLAGS[p.country];
      $('whoPor').src = flag ? flag.src : `assets/por_${p.por}.jpg`;
      $('whoPor').alt = flag ? flag.name : '';
    }
    $('whoPor').style.borderColor = p.color;
    const hp = Math.max(0, Math.round(p.hp)); this.set('hpTxt', (TABLET ? 'PANZERUNG ' : 'PZ ') + hp + (p.shield > 0 ? ` +${Math.round(p.shield)}` : ''));
    if (this.last.hp !== hp) { this.last.hp = hp; const s = $('hpBar').firstChild; s.style.width = hp + '%'; s.style.background = hp > 50 ? '' : hp > 25 ? '#e8b730' : '#e24b35'; }
    this.set('money', fmt(p.money) + ' SOLD');
    this.set('roundTxt', `RUNDE ${S.round}/${S.rounds}`);
    const w = S.wind; this.set('windTxt', w === 0 ? 'WINDSTILL' : (w < 0 ? '<i class="tri l"></i> ' : '') + 'WIND ' + Math.abs(w) + (w > 0 ? ' <i class="tri r"></i>' : ''), 'innerHTML');
    if (this.last.wind !== w) { this.last.wind = w; $('windL').style.setProperty('--w', (w < 0 ? -w * 10 : 0) + '%'); $('windR').style.setProperty('--w', (w > 0 ? w * 10 : 0) + '%'); }
    const el = p.angle > 90 ? 180 - p.angle : p.angle;
    this.set('angTxt', (p.angle > 90 ? '<i class="tri l"></i> ' : '') + Math.round(el) + '°' + (p.angle <= 90 ? ' <i class="tri r"></i>' : ''), 'innerHTML');
    this.set('pwTxt', String(Math.round(p.power)));
    this.set('pwLbl', maxPower(p) < 100 ? 'LADUNG · MAX ' + maxPower(p) : 'LADUNG');
    if (this.last.pw !== Math.round(p.power)) { this.last.pw = Math.round(p.power); $('pwBar').firstChild.style.width = p.power + '%'; }
    this.set('fuelTxt', String(Math.floor(p.inv.fuel || 0)));
    const wd = WEAPONS[p.weapon]; this.set('wName', wd.name.toUpperCase()); this.set('wAmmo', ammo(p, wd.id) === Infinity ? '∞' : '×' + ammo(p, wd.id));
    if (this.last.wicon !== p.weapon) { this.last.wicon = p.weapon; drawIcon($('wIcon'), p.weapon); }
    const tb = $('top').offsetHeight + (TABLET ? $('roster').offsetHeight : 0), bb = $('bottom').offsetHeight; if (tb) { V.hudT = tb * V.dpr; V.hudB = bb * V.dpr; }
    if (TABLET) {                                           // Truppenübersicht
      const key = S.players.map(q => (q.alive ? Math.round(q.hp) : 'x') + (q === S.cur ? '*' : '')).join('|') + S.round;
      if (this.last.roster !== key) {
        this.last.roster = key; const el = $('roster'); el.innerHTML = '';
        for (const q of S.players) {
          const d = document.createElement('div'); d.className = 'rp' + (q.alive ? '' : ' dead') + (q === S.cur ? ' cur' : '');
          const chip = document.createElement('i'); chip.style.background = q.color;
          const nm = document.createElement('b'); nm.textContent = (AI_TYPES[q.personality] ? AI_TYPES[q.personality][0] + ' ' : '') + teamName(q); nm.title = aiLabel(q);
          const bar = document.createElement('span'); const f = document.createElement('u'); const h = q.alive ? Math.max(0, Math.round(q.hp)) : 0;
          f.style.width = h + '%'; f.style.background = h > 50 ? '#6fd24f' : h > 25 ? '#e8b730' : '#e24b35'; bar.appendChild(f);
          const em = document.createElement('em'); em.textContent = q.alive ? h : '×';
          d.append(chip); d.insertAdjacentHTML('beforeend', flagImg(q.country)); d.append(nm, bar, em); el.appendChild(d);
        }
      }
    }
    const sk = this.aiOnly() && !this.skipOn; if (this.last.skip !== sk) { this.last.skip = sk; $('btnSkip').classList.toggle('hidden', !sk); }
    const locked = !(S.phase === 'aim' && !p.ai);
    if (this.last.locked !== locked) { this.last.locked = locked; $('bottom').classList.toggle('locked', locked); }
  },

  inventoryGroups(include) {
    const groups = new Map();
    for (const w of WEAPON_LIST) {
      if (!include(w)) continue;
      const key = w.family || (w.tier ? (w.kind === 'item' ? 'shield' : w.kind) : w.id);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(w);
    }
    return [...groups.values()];
  },
  openArmory() {
    const p = S.cur; if (!this.human()) return;
    const groups = this.inventoryGroups(w => ammo(p, w.id) > 0);
    $('aGrid').replaceChildren(...groups.map(items => this.inventoryCard(items, p, false)));
    $('armory').classList.remove('hidden');
  },
  pause(on) {
    if (S.demo) return;
    this.paused = on;
    if (on) {
      SFX.silence();
      $('pClear').disabled = !S.traces.some(tr => !tr.until || tr.until > S.time);
      $('aiList').innerHTML = S.players.filter(q => q.ai && AI_TYPES[q.personality]).map(q =>
        `<div><b>${esc(q.name)} · ${aiLabel(q)}</b><span>${AI_TYPES[q.personality][2]}</span></div>`).join('');
      document.querySelector('#pause .sheet').scrollTop = 0;
    } else SFX.init();
    $('pause').classList.toggle('hidden', !on);
  },

  /* ----- Wertung & Depot ----- */
  table(final) {
    const result = teamResult();
    const ps = S.players.slice().sort((a, b) => (result && a.team.localeCompare(b.team)) || b.score - a.score);
    const wins = (p,i) => final ? (result ? p.team === result.winner : i === 0) : p === S.roundWinner || allied(p,S.roundWinner);
    $('rTable').innerHTML = `<tr><th>KOMMANDANT</th><th>${final ? 'SIEGE' : 'SCHADEN'}</th><th>ABSCHÜSSE</th><th>SOLD GESAMT</th></tr>` +
      ps.map((p, i) => `<tr class="${wins(p,i) ? 'win' : ''}"><td><i style="background:${p.color}"></i>${flagImg(p.country)}${esc(teamName(p))}${p.ai ? '<small>' + aiLabel(p) + '</small>' : ''}</td><td>${final ? p.wins : p.roundDmg}</td><td>${final ? p.kills : p.roundKills}</td><td>${fmt(p.score)}</td></tr>`).join('');
    return ps;
  },
  showRoundEnd() {
    this.endSkip();
    const last = S.round >= S.rounds, w = S.roundWinner, result = teamResult();
    if (last) {
      const ps = this.table(true);
      $('rTitle').textContent = 'GEFECHT BEENDET'; $('rSub').textContent = result ? (result.winner ? 'TEAM ' + result.winner + ' GEWINNT' : 'UNENTSCHIEDEN') + ' · ' + result.tally : `SIEGER: ${ps[0].name.toUpperCase()} · ${fmt(ps[0].score)} SOLD`;
      $('rNext').textContent = 'NEUES GEFECHT'; SFX.music('victory');
      $('rArt').innerHTML = result ? '' : flagImg(ps[0].country); $('result').classList.add('final');
    } else {
      this.table(false);
      $('rTitle').textContent = `RUNDE ${S.round} VON ${S.rounds}`; $('rSub').textContent = result ? (w ? 'TEAM ' + w.team + ' GEWINNT' : 'UNENTSCHIEDEN') + ' · ' + result.tally : w ? `${w.name.toUpperCase()} HÄLT DAS FELD` : 'KEIN ÜBERLEBENDER';
      $('rNext').textContent = 'INS DEPOT'; $('rArt').innerHTML = ''; $('result').classList.remove('final');
    }
    const aw = S.awards || [];
    $('rAwards').innerHTML = aw.map(a => `<div class="aw"><small>${a.title}</small><b style="color:${a.color}">${esc(a.name.toUpperCase())}</b><em>${esc(a.val)}</em></div>`).join('') +
      (last ? '' : `<p>Sold für alle: 10.000 Grundsold, dazu 5.000 Aufholsold je Rang hinter dem Führenden.</p>`);
    $('rReports').innerHTML = S.players.map(p => this.weaponReport(p)).join('');
    this.show('result');
  },
  afterResult() {
    if (S.round >= S.rounds) { $('hud').classList.add('hidden'); this.toMenu(); this.showSetup(); return; }
    if (S.cfg.unlimited) { this.shopQueue = []; this.nextShop(); return; }
    S.players.filter(p => p.ai).forEach(aiShop);
    this.shopQueue = S.players.filter(p => !p.ai); this.nextShop();
  },
  nextShop() {
    const p = this.shopQueue.shift();
    if (!p) { this.show(null); $('hud').classList.remove('hidden'); SFX.music('battle'); SFX.start(); startRound(); return; }
    SFX.music('shop'); X.saveShop(); this.shopPlayer = p; this.shopLog = []; this.renderShop(); this.show('shop');
  },
  weaponValues(w) {
    if (w.cap) return 'Schutz ' + Math.round(100*w.frac) + ' % · Kapazität ' + w.cap;
    if (w.charges) return 'Ablenkungen ' + w.charges;
    if (['item','toggle','passive'].includes(w.kind)) return '';
    if (w.kind === 'laser') return 'Stärke ' + w.dmg + ' · Strahl statt Explosion';
    if (w.kind === 'trace') return 'Stärke 0 · Kein Sprengradius';
    if (w.kind === 'mole') return 'Bei Panzerkontakt bis 100 · Radius 14 m';
    const power = ['clear','dirt'].includes(w.kind) ? '0' : 'bis 100';
    const extra = w.subR ? ' + ' + w.subs + ' × ' + w.subR + ' m' :
      w.kind === 'napalm' ? ' + Brand' : w.kind === 'tsar' ? ' · Durchschlag' : '';
    const count = w.salvo || w.subs;
    const atTen = Math.min(100, Math.round(blastPower(w.r, 10, w.kind === 'ring' ? RING_SCALE : 1)));
    const comparison = power === '0' ? '' : ' · ' + atTen + ' Schaden bei 10 m';
    return 'Stärke ' + power + ' · Radius ' + (count && !w.subR ? 'je ' : '') + w.r + ' m' + extra + comparison;
  },
  weaponReport(p) {
    const rows = WEAPON_LIST.filter(w => p.weaponStats?.[w.id]?.shots);
    if (!rows.length) return '';
    return '<details class="weaponReport"><summary>WAFFENSTATISTIK · ' + esc(teamName(p)) + '</summary><table><tr><th>Waffe</th><th>Schüsse</th><th>Treffer</th><th>Ø Schaden</th></tr>' +
      rows.map(w => {
        const s = p.weaponStats[w.id];
        return '<tr><td>' + esc(w.name) + '</td><td>' + s.shots + '</td><td>' + Math.round(100*s.hits/s.shots) + ' %</td><td>' + (s.damage/s.shots).toLocaleString('de-DE',{maximumFractionDigits:1}) + '</td></tr>';
      }).join('') + '</table><p>Diese Partie · Gegnerschaden pro Schuss inklusive Fehlschüssen. Mehrfachtreffer zählen einmal für die Quote.</p></details>';
  },
  shopSection(section) {
    if (section === 'inventory') {
      const p = this.shopPlayer, grid = $('shInventoryGrid');
      const groups = this.inventoryGroups(w => p.inv[w.id] > 0);
      grid.replaceChildren(...groups.map(items => this.inventoryCard(items, p, false, section)));
      const report = document.createElement('div');
      report.className = 'stockReport';
      report.innerHTML = this.weaponReport(p) || 'Waffenstatistik ab dem ersten Schuss';
      grid.append(report);
      grid.scrollTop = 0;
    }
    for (const [key, id] of [['attack', 'shAttack'], ['defense', 'shDefense'], ['inventory','shInventory']]) {
      const button = $(id), active = section === key;
      button.classList.toggle('on', active);
      button.setAttribute('aria-pressed', String(active));
      $(button.getAttribute('aria-controls')).classList.toggle('hidden', !active);
    }
  },
  renderShop() {
    const p = this.shopPlayer;
    $('shTitle').innerHTML = `DEPOT · <span style="--player:${p.color}">${esc(teamName(p))}</span>`;
    $('shDone').textContent = this.shopQueue.length ? 'NÄCHSTER' : 'ABMARSCH';
    this.shopCards = [];
    const groups = new Map(this.inventoryGroups(w => w.price).map(items => [items[0].id, items]));
    for (const [section, ids] of Object.entries(DEPOT_ORDER)) {
      const grid = $(section === 'attack' ? 'shGrid' : 'shDefenseGrid');
      grid.replaceChildren(...ids.map(id => this.inventoryCard(groups.get(id), p, true, section)));
      const empty = document.createElement('p');
      empty.className = 'shopEmpty hidden';
      empty.setAttribute('role', 'status');
      grid.append(empty);
      grid.scrollTop = 0;
    }
    this.shopSection('attack');
    this.refreshShop();
  },
  inventoryCard(items, player, shopping, section) {
    const card = document.createElement('article');
    const stock = section === 'inventory';
    card.className = 'card offer';
    card.innerHTML = '<div class="offerInfo"><canvas width="192" height="192" aria-hidden="true"></canvas><div class="col"><strong class="nm"></strong><span class="ds"></span></div></div><div class="weaponValues"></div><div class="offerActions"><div class="tiers"></div><small></small><button class="btn primary purchase"></button></div>';
    const tiers = card.querySelector('.tiers'), action = card.querySelector('.purchase');
    let selected = shopping ? null : items.find(w => w.id === player.weapon) || items[0];
    const update = () => {
      const w = selected, own = Math.floor(player.inv[w.id] || 0);
      if (stock) {
        card.querySelector('small').textContent = 'BESTAND × ' + own;
        action.classList.toggle('hidden', true);
        return;
      }
      if (!shopping) {
        const n = ammo(player, w.id);
        const toggle = w.kind === 'toggle', passive = w.kind === 'passive';
        card.classList.toggle('sel', player.weapon === w.id);
        card.classList.toggle('off', passive || (toggle && player.chuteOff));
        card.querySelector('small').textContent = n === Infinity ? '∞' : '× ' + Math.floor(n);
        const activeField = w.charges && player.mag > 0;
        action.disabled = passive || !!activeField;
        action.textContent = activeField ? 'AKTIV · ' + player.mag : toggle ? (player.chuteOff ? 'AN' : 'AUS') : passive ? 'PASSIV' : w.kind === 'item' ? 'EINSETZEN' : 'LADEN';
        action.setAttribute('aria-label', w.name + ' · ' + action.textContent);
        return;
      }
      action.innerHTML = '<span>' + w.qty + '×</span> ' + fmt(w.price);
      action.setAttribute('aria-label', w.qty + '× ' + w.name + ' für ' + fmt(w.price) + ' Sold kaufen');
      card.querySelector('small').textContent = 'BESITZ ' + own;
    };
    const choose = w => {
      selected = w;
      const name = card.querySelector('.nm');
      name.textContent = w.name.toUpperCase();
      if (shopping || stock) card.querySelector('.weaponValues').textContent = this.weaponValues(w);
      if (shopping && w.bonus) {
        const badge = document.createElement('span');
        badge.className = 'bonusBadge';
        badge.textContent = 'BONUS';
        badge.title = 'BrawlTank-Extra ohne eigene Entsprechung in Scorched Earth';
        name.prepend(badge);
      }
      card.querySelector('.ds').textContent = w.desc;
      Array.from(tiers.children).forEach((btn, i) => btn.setAttribute('aria-pressed', String(items[i] === w)));
      drawIcon(card.querySelector('canvas'), w.id);
      update();
    };
    if (items[0].tier) for (const w of items) {
      const b = document.createElement('button');
      b.className = 'btn'; b.innerHTML = '<i aria-hidden="true"></i>'.repeat(w.tier);
      const bonus = shopping && w.bonus;
      b.classList.toggle('bonusTier', !!bonus);
      b.setAttribute('aria-label', 'Stufe ' + w.tier + ' · ' + w.name + (bonus ? ' · Bonus' : ''));
      b.onclick = () => { SFX.click(); choose(w); };
      tiers.append(b);
    }
    if (stock) { choose(selected); return card; }
    if (!shopping) {
      action.onclick = () => {
        if (selected.kind === 'toggle') {
          player.chuteOff = !player.chuteOff; SFX.click(); update(); return;
        }
        if (selected.kind === 'item') { if (!useItem(player, selected.id)) SFX.deny(); }
        else { player.weapon = selected.id; SFX.click(); }
        $('armory').classList.add('hidden');
      };
      card.querySelector('.offerInfo').onclick = () => action.click();
    } else action.onclick = () => {
      if (buy(player, selected.id)) {
        this.shopLog.push(selected.id); SFX.buy(); haptic('light'); this.refreshShop();
      } else {
        SFX.deny(); card.classList.remove('nope'); void card.offsetWidth; card.classList.add('nope');
      }
    };
    if (shopping) {
      const refresh = () => {
        const first = items.find(w => w.price <= player.money);
        card.classList.toggle('hidden', !first);
        if (!first) return;
        Array.from(tiers.children).forEach((btn, i) => btn.classList.toggle('hidden', items[i].price > player.money));
        if (!selected || selected.price > player.money) choose(first);
        else update();
      };
      this.shopCards.push({ items, choose, refresh, section, card });
    } else choose(selected);
    return card;
  },
  refreshShop() {
    $('shMoney').textContent = fmt(this.shopPlayer.money) + ' SOLD';
    $('shUndo').disabled = !this.shopLog.length;
    this.shopCards.forEach(offer => offer.refresh());
    const any = this.shopCards.some(offer => !offer.card.classList.contains('hidden'));
    for (const grid of [$('shGrid'), $('shDefenseGrid')]) {
      const empty = grid.querySelector('.shopEmpty');
      empty.classList.toggle('hidden', !!grid.querySelector('.offer:not(.hidden)'));
      empty.textContent = any
        ? 'In diesem Bereich reicht dein Sold für kein Paket mehr. Im anderen Bereich gibt es noch Angebote.'
        : 'Dein Sold reicht für kein weiteres Paket.' + (this.shopLog.length ? ' Du kannst einen Kauf zurücknehmen oder weiterspielen.' : '');
    }
  },
  undoBuy() {
    const p = this.shopPlayer, id = this.shopLog.pop(), w = WEAPONS[id]; if (!p || !w) return;
    p.money += w.price; p.inv[id] = Math.max(0, (p.inv[id] || 0) - w.qty);
    const offer = this.shopCards.find(entry => entry.items.includes(w));
    this.shopSection(offer.section);
    offer.choose(w);
    this.refreshShop();
    offer.card.scrollIntoView({ block: 'nearest' });
  },
};

if (document.readyState === 'complete') UI.init(); else window.addEventListener('load', () => UI.init());
