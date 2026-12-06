'use strict';
/* ===== Synthetischer Sound (WebAudio, keine Assets) ===== */
const SFX = {
  ctx: null, on: true, master: null, noiseBuf: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = .7;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp); comp.connect(this.ctx.destination);
    const n = this.ctx.sampleRate * 2, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = b;
  },
  ok() { return this.on && this.ctx && !(window.S && S.demo); },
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
  shot(big) { this.noise(.25, 3000, 200, .7); this.tone(.3, big ? 110 : 160, 35, .9); },
  rocket() { this.noise(.7, 900, 2500, .35, 'bandpass'); },
  boom(r) {
    const k = Math.min(1, r / 60);
    this.noise(.5 + k * 1.2, 1800 - k * 900, 60, .9); this.tone(.5 + k, 90 - k * 40, 22, 1);
  },
  nuke() {
    this.noise(4.5, 900, 30, 1); this.tone(4, 55, 16, 1); this.noise(2, 5000, 300, .5, 'highpass');
    this.noise(3, 300, 40, .8, 'lowpass', 1.2);
  },
  burn() { this.noise(1.2, 1500, 500, .25, 'bandpass'); },
  thud() { this.tone(.15, 90, 40, .6); this.noise(.1, 600, 100, .3); },
  click() { this.tone(.04, 1400, 900, .15, 'square'); },
  tick() { this.tone(.02, 700, 600, .06, 'square'); },
  buy() { this.tone(.08, 660, 660, .2, 'triangle'); this.tone(.12, 990, 990, .2, 'triangle', .08); },
  deny() { this.tone(.15, 160, 110, .25, 'sawtooth'); },
  plane() { this.tone(2.6, 95, 70, .35, 'sawtooth'); this.tone(2.6, 142, 104, .2, 'sawtooth'); },
  win() { [392, 523, 659, 784].forEach((f, i) => this.tone(.25, f, f, .25, 'triangle', i * .13)); },
  turn() { this.tone(.06, 520, 520, .12, 'triangle'); this.tone(.1, 780, 780, .12, 'triangle', .07); },
};
function haptic(kind) {
  try { window.webkit.messageHandlers.haptic.postMessage(kind); } catch (e) { /* Browser */ }
}
