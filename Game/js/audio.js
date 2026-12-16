'use strict';
/* ===== Synthetischer Sound (WebAudio, keine Assets) ===== */
const SFX = {
  ctx: null, on: true, master: null, noiseBuf: null,
  // Nach Fokusverlust erst mit der nächsten Eingabe wieder Ton zulassen.
  inactive: false,
  silence() {
    this.inactive = true;
    if (this.el) { this.el.pause(); this.unmuted = false; }
    if (!this.ctx) return;
    this.output.gain.value = 0;
    this.ctx.suspend().catch(() => { });
  },
  init() {
    if (document.hidden || !this.on || UI.paused) return;
    const wake = this.inactive;
    this.inactive = false;
    this.unmute();
    if (this.ctx && wake) {
      this.output.gain.value = 1;
      this.ctx.resume().catch(() => { });
      return;
    }
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => { }); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = .7;
    const comp = this.ctx.createDynamicsCompressor();
    this.output = this.ctx.createGain(); this.output.connect(this.ctx.destination);
    this.master.connect(comp); comp.connect(this.output);
    const n = this.ctx.sampleRate * 2, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = b;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => { });
    this.mus = this.ctx.createGain(); this.mus.gain.value = 0; this.mus.connect(this.output);
    this.load();
  },
  /* Aufgenommene Klänge (assets/snd). Solange eine Datei fehlt oder noch lädt, springt die Synthese unten ein. */
  buf: {}, last: {}, loops: {}, want: null, cur: null,
  FILES: ['shot1', 'shot2', 'rocket', 'fly_shell', 'fly_heavy', 'fly_rocket', 'fly_missile', 'fly_bomb', 'fly_tumble', 'fly_light', 'boom_s1', 'boom_s2', 'boom_l1', 'boom_l2', 'nuke', 'burn', 'plane', 'drive', 'clang', 'wreck', 'laser', 'thud', 'win', 'mus_battle', 'mus_shop', 'mus_victory',
    'ui_click', 'ui_buy', 'ui_deny', 'ui_turn', 'aim', 'crank', 'roll', 'hop', 'split', 'dig', 'dirt', 'slide', 'chute', 'repair', 'armor', 'drone', 'dronegun', 'fire', 'wind', 'start', 'dozer',
    'rain', 'thunder', 'birds', 'treefall', 'collapse', 'crate', 'pickup', 'gust',
    'amb_steppe', 'amb_cold', 'amb_desert', 'amb_night', 'amb_city', 'amb_jungle', 'amb_coast'],
  load() {
    const VK = { fire: 5, hit: 2, kill: 2, miss: 2, die: 3 }, files = this.FILES.slice();
    for (let v = 0; v < 3; v++) for (const k in VK) for (let i = 0; i < VK[k]; i++) files.push('v' + v + '_' + k + i);
    // Musik zuerst, danach die Bilder der Startansicht und die übrigen Effekte.
    const loadOne = n => fetch('assets/snd/' + n + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(a => new Promise((ok, no) => this.ctx.decodeAudioData(a, ok, no)))
      .then(b => { this.buf[n] = b; if (n === 'mus_' + this.want) this.music(this.want); }).catch(() => { });
    loadOne('mus_menu');
    const drain = async () => { while (files.length) await loadOne(files.shift()); };
    setTimeout(() => { drain(); drain(); }, 0);
  },
  play(n, vol = 1, rate = 1, delay = 0) {
    if (!this.ok()) return true;
    const b = this.buf[n]; if (!b) return false;
    const c = this.ctx, t = c.currentTime + delay; if (t - (this.last[n] || -1) < .05) return true; this.last[n] = t;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol;
    s.connect(g); g.connect(this.master); s.start(t); return { s, g };
  },
  fade(v, dur = .15) { if (!v || !v.g) return; const t = this.ctx.currentTime; try { v.g.gain.setTargetAtTime(0, t, dur / 3); v.s.stop(t + dur + .1); } catch (e) { } },
  /* Dauerton, solange on gilt (Kettenrasseln, Raketentriebwerk) */
  loop(n, on, vol = 1, rate = 1) {
    let v = this.loops[n];
    if (on && !v && this.ok() && this.buf[n]) {
      const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), b = this.buf[n]; s.buffer = b; s.loop = true; s.loopStart = .06; s.loopEnd = b.duration - .08;
      g.gain.value = 0; g.gain.setTargetAtTime(vol, c.currentTime, .04); s.connect(g); g.connect(this.master); s.start(0, .06); v = this.loops[n] = { s, g };
    }
    if (v && on) { v.s.playbackRate.value = rate; if (v.vol !== vol) { v.vol = vol; v.g.gain.setTargetAtTime(vol, this.ctx.currentTime, .15); } }
    if (v && !on) { this.fade(v, .2); this.loops[n] = null; }
  },
  /* Musik: 'menu', 'battle' oder null. Startet, sobald Ton erlaubt und die Datei geladen ist. */
  music(name) {
    this.want = name; if (!this.ctx) return;
    const t = this.ctx.currentTime; this.mus.gain.setTargetAtTime(this.on && name ? 1 : 0, t, name ? .2 : .01);
    if (this.cur && this.cur.name === name) return;
    if (this.cur) { this.fade(this.cur, 1.2); this.cur = null; }
    const b = name && this.buf['mus_' + name]; if (!b) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.loop = true; s.loopStart = .05; s.loopEnd = b.duration - .12;
    g.gain.value = 0; g.gain.setTargetAtTime({ menu: .5, battle: .28, shop: .4, victory: .5 }[name] || .4, t, .5); s.connect(g); g.connect(this.mus); s.start(); this.cur = { s, g, name };
  },
  /* Funkspruch des Kommandanten: eine von drei Stimmen je nach Porträt, nie zwei Sprüche übereinander */
  voice(p, kind, delay = 0, i) {
    if (!this.ok() || !p) return;
    const t = this.ctx.currentTime + delay; if (t - (this.voiceT || -9) < 1.2) return;
    const n = { fire: 5, hit: 2, kill: 2, miss: 2, die: 3 }[kind], k = 'v' + ((p.por | 0) % 3) + '_' + kind + (i === undefined ? (Math.random() * n) | 0 : i);
    if (this.play(k, .85, 1, delay)) this.voiceT = t;
  },
  AMB: ['amb_steppe', 'amb_cold', 'amb_desert', 'amb_night', 'amb_city', 'amb_jungle', 'amb_coast'],
  uiPlay(n, vol) { this.ui = 1; const r = this.play(n, vol); this.ui = 0; return r; },
  FLY: ['fly_shell', 'fly_heavy', 'fly_rocket', 'fly_missile', 'fly_bomb', 'fly_tumble', 'fly_light'],
  flyKey(w) {
    if (w.guided) return 'fly_missile'; if (w.rocket) return 'fly_rocket';
    switch (w.kind) {
      case 'tsar': case 'airstrike': return 'fly_bomb';
      case 'bunker': case 'cluster': return 'fly_heavy';
      case 'napalm': case 'roller': case 'ring': case 'clear': case 'mole': return 'fly_tumble';
      case 'hail': case 'bounce': return 'fly_light';
    }
    return w.r >= 28 ? 'fly_heavy' : 'fly_shell';
  },
  /* Jedes Bild: Fluggeräusche zu den Geschossen in der Luft und Fahrgeräusch */
  frame() {
    if (!this.ctx || typeof S === 'undefined') return;
    const U = typeof UI !== 'undefined' ? UI : {}, live = this.ok() && !U.paused && ['intro', 'aim', 'firing'].includes(S.phase), air = live ? S.projectiles.filter(p => !p.bomblet && !p.mole && !p.roll && !p.dig) : [];
    const p = air[0], k = p ? this.flyKey(p.w) : null, sp = p ? Math.hypot(p.vx, p.vy) : 0;   // Tonhöhe folgt der Geschwindigkeit
    for (const n of this.FLY) this.loop(n, n === k, k === 'fly_light' ? .4 : .55, clamp(.72 + sp / 520, .8, 1.4));
    const h = live && U.held && U.human && U.human() ? U.held : {};
    this.loop('aim', 'angL' in h || 'angR' in h, .35); this.loop('crank', 'pwU' in h || 'pwD' in h, .3);
    this.loop('roll', live && S.projectiles.some(q => q.roll), .6); this.loop('dig', live && S.projectiles.some(q => q.mole !== undefined), .55);
    this.loop('drone', live && S.players.some(t => t.alive && t.drone && t.drone.hunt), .5);
    this.loop('fire', live && (S.liqOn || S.fires.length > 0), .45);
    this.loop('wind', live && Math.abs(S.wind) >= 2, clamp(Math.abs(S.wind) / 10, .15, 1) * .45);
    this.loop('rain', live && typeof X !== 'undefined' && X.raining(), typeof X !== 'undefined' && X.wx.type === 'storm' ? .5 : .36);
    const amb = live && S.theme ? 'amb_' + ({ winter: 'cold', alps: 'cold' }[S.theme.id] || S.theme.id) : null;
    for (const n of this.AMB) this.loop(n, n === amb, .32);
    this.loop('drive', live && performance.now() - (this.driveT || 0) < 140, .6);
  },
  /* iOS: WebAudio verstummt bei Stummschalter am Gerät. Wiedergabe-Kategorie setzen bzw. stille Audiospur anstoßen. */
  unmute() {
    if (this.unmuted) return;
    try { if (navigator.audioSession) { navigator.audioSession.type = 'playback'; this.unmuted = true; return; } } catch (e) { }
    try {
      if (!this.el) {
        const n = 2205, buf = new Uint8Array(44 + n), v = new DataView(buf.buffer), wr = (o, t) => { for (let i = 0; i < t.length; i++) buf[o + i] = t.charCodeAt(i); };
        wr(0, 'RIFF'); v.setUint32(4, 36 + n, true); wr(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
        v.setUint32(24, 22050, true); v.setUint32(28, 22050, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); wr(36, 'data'); v.setUint32(40, n, true); buf.fill(128, 44);
        let bin = ''; for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
        const el = this.el = new Audio('data:audio/wav;base64,' + btoa(bin)); el.loop = true; el.setAttribute('playsinline', ''); el.volume = .01;
      }
      const pr = this.el.play(); if (pr) pr.then(() => { this.unmuted = true; }).catch(() => { });
    } catch (e) { }
  },
  ok() { return this.on && !this.inactive && !this.mute && this.ctx && (this.ui || !(typeof S !== 'undefined' && S.demo)); },   // Demo-Gefecht hinter dem Menü bleibt stumm
  noise(dur, f0, f1, vol, type = 'lowpass', delay = 0) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; f.type = type;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + .05);
  },
  tone(dur, f0, f1, vol, type = 'sine', delay = 0) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + .05);
  },
  shot(big) { if (this.play(Math.random() < .5 ? 'shot1' : 'shot2', big ? 1 : .8, big ? .82 : 1 + Math.random() * .12)) return; this.noise(.25, 3000, 200, .7); this.tone(.3, big ? 110 : 160, 35, .9); },
  rocket() { if (this.play('rocket', .9)) return; this.noise(.7, 900, 2500, .35, 'bandpass'); },
  boom(r) {
    const k = Math.min(1, r / 60), v = Math.random() < .5 ? 1 : 2;
    if (r < 30 ? this.play('boom_s' + v, .45 + k * .9, 1.35 - k * .6 + Math.random() * .1) : this.play('boom_l' + v, .7 + k * .3, 1.25 - k * .35)) return;
    this.noise(.5 + k * 1.2, 1800 - k * 900, 60, .9); this.tone(.5 + k, 90 - k * 40, 22, 1);
  },
  nuke() {
    if (this.play('nuke', 1)) { this.play('boom_l1', 1, .6); return; }
    this.noise(4.5, 900, 30, 1); this.tone(4, 55, 16, 1); this.noise(2, 5000, 300, .5, 'highpass');
    this.noise(3, 300, 40, .8, 'lowpass', 1.2);
  },
  burn() { if (this.play('burn', .7)) return; this.noise(1.2, 1500, 500, .25, 'bandpass'); },
  thud() { if (this.play('thud', .7, .9 + Math.random() * .2)) return; this.tone(.15, 90, 40, .6); this.noise(.1, 600, 100, .3); },
  click() { if (this.uiPlay('ui_click', .5)) return; this.ui = 1; this.tone(.04, 1400, 900, .15, 'square'); this.ui = 0; },
  tick() { this.ui = 1; this.tone(.02, 700, 600, .06, 'square'); this.ui = 0; },
  buy() { if (this.uiPlay('ui_buy', .7)) return; this.ui = 1; this.tone(.08, 660, 660, .2, 'triangle'); this.tone(.12, 990, 990, .2, 'triangle', .08); this.ui = 0; },
  deny() { if (this.uiPlay('ui_deny', .5)) return; this.ui = 1; this.tone(.15, 160, 110, .25, 'sawtooth'); this.ui = 0; },
  plane() { if (this.play('plane', .9)) return; this.tone(2.6, 95, 70, .35, 'sawtooth'); this.tone(2.6, 142, 104, .2, 'sawtooth'); },
  win() { if (this.play('win', .8)) return; [392, 523, 659, 784].forEach((f, i) => this.tone(.25, f, f, .25, 'triangle', i * .13)); },
  clang() { if (!this.play('clang', .7, .9 + Math.random() * .25)) this.tone(.2, 900, 500, .3, 'square'); },
  wreck() { if (!this.play('wreck', .9)) this.boom(50); },
  laser() { if (!this.play('laser', .8)) this.tone(.7, 1800, 300, .4, 'sawtooth'); },
  hop() { this.play('hop', .7, .9 + Math.random() * .2); }, split() { this.play('split', .8); }, dirt() { if (!this.play('dirt', .8)) this.thud(); }, dozer() { this.play('dozer', .8); },
  slide() { this.play('slide', .5, 1, .45); }, chute() { this.play('chute', .8); }, repair() { this.play('repair', .7); }, armor() { this.play('armor', .7); },
  dronegun() { this.play('dronegun', .8); }, start() { this.play('start', .7); },
  turn() { if (this.play('ui_turn', .45)) return; this.tone(.06, 520, 520, .12, 'triangle'); this.tone(.1, 780, 780, .12, 'triangle', .07); },
};
function haptic(kind) {
  try { window.webkit.messageHandlers.haptic.postMessage(kind); } catch (e) { /* Browser */ }
}
