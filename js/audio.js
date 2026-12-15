'use strict';
/* SwordA — процедурный звук (WebAudio): свист клинка, лязг стали, удары, ветер, колокол и мрачный хорал */
class Sound {
  constructor() { this.ctx = null; this.vol = 0.8; this.musicOn = true; this.started = false; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C();
    this.master = c.createGain(); this.master.gain.value = this.vol; this.master.connect(c.destination);
    // реверберация из шума
    const len = c.sampleRate * 2.2, ib = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ib.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.verb = c.createConvolver(); this.verb.buffer = ib;
    this.vg = c.createGain(); this.vg.gain.value = 0.35; this.verb.connect(this.vg); this.vg.connect(this.master);
    const nl = c.sampleRate * 1.5; this.nb = c.createBuffer(1, nl, c.sampleRate);
    const nd = this.nb.getChannelData(0); for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
    this.startAmbience();
  }
  out(node, wet = 0.3) { node.connect(this.master); if (wet > 0) { const g = this.ctx.createGain(); g.gain.value = wet; node.connect(g); g.connect(this.verb); } }
  noise(dur, f0, f1, q, gain, type = 'bandpass', wet = 0.15) {
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.nb; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); this.out(g, wet); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  tone(freq, dur, gain, type = 'sine', wet = 0.3, slide = 1) {
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); this.out(g, wet); o.start(t); o.stop(t + dur + 0.05);
  }
  play(name, v = 1) {
    if (!this.ctx) return;
    switch (name) {
      case 'whoosh': this.noise(0.28 + 0.1 * v, 500 + v * 500, 1800 + v * 800, 1.5, 0.18 * v, 'bandpass', 0.1); break;
      case 'clang': {
        const f = 700 + Math.random() * 500;
        [1, 2.76, 5.4, 8.9, 11.7].forEach((m, i) => this.tone(f * m, 0.9 / (1 + i * 0.7), 0.13 * v / (1 + i * 0.5), 'sine', 0.45));
        this.noise(0.12, 6000, 2500, 0.8, 0.3 * v, 'highpass', 0.2); break;
      }
      case 'parry': this.play('clang', 1.3); this.tone(1900, 0.35, 0.07, 'triangle', 0.5); break;
      case 'flesh': this.noise(0.18, 600, 120, 0.9, 0.5 * v, 'lowpass', 0.1); this.tone(90, 0.16, 0.3, 'sine', 0.05, 0.5); break;
      case 'plate': this.noise(0.22, 2500, 400, 1, 0.4 * v, 'bandpass', 0.2); this.tone(220 + Math.random() * 80, 0.4, 0.18, 'square', 0.3, 0.7); break;
      case 'thud': this.tone(70, 0.3, 0.5, 'sine', 0.1, 0.4); this.noise(0.15, 300, 80, 0.8, 0.3, 'lowpass', 0.05); break;
      case 'step': this.noise(0.08, 400, 150, 1.2, 0.08 * v, 'lowpass', 0.05); break;
      case 'cloth': this.noise(0.18, 3000, 1200, 0.6, 0.06, 'bandpass', 0.05); this.tone(300, 0.05, 0.03, 'triangle', 0, 0.8); break;
      case 'kick': this.noise(0.14, 900, 200, 0.7, 0.35, 'lowpass', 0.1); break;
      case 'bell': { const f = 98; [1, 2.0, 2.4, 3.0, 4.2].forEach((m, i) => this.tone(f * m, 5 - i * 0.6, 0.12 / (1 + i * 0.5), 'sine', 0.7)); break; }
      case 'win': [196, 247, 294, 392].forEach((f, i) => setTimeout(() => this.tone(f, 1.8, 0.1, 'triangle', 0.6), i * 160)); break;
      case 'lose': [147, 139, 131, 98].forEach((f, i) => setTimeout(() => this.tone(f, 2.2, 0.14, 'sawtooth', 0.6, 0.9), i * 260)); break;
      case 'ui': this.tone(520, 0.08, 0.05, 'triangle', 0.1); break;
    }
  }
  startAmbience() {
    const c = this.ctx;
    // ветер
    const s = c.createBufferSource(); s.buffer = this.nb; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 350; f.Q.value = 0.7;
    const g = c.createGain(); g.gain.value = 0.07; const lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = 0.12; lg.gain.value = 0.045; lfo.connect(lg); lg.connect(g.gain); lfo.start();
    const lf2 = c.createOscillator(), lg2 = c.createGain(); lf2.frequency.value = 0.07; lg2.gain.value = 180; lf2.connect(lg2); lg2.connect(f.frequency); lf2.start();
    s.connect(f); f.connect(g); g.connect(this.master); s.start();
    // хорал: тёмный минорный аккорд
    this.pad = c.createGain(); this.pad.gain.value = this.musicOn ? 0.5 : 0; this.pad.connect(this.master);
    const pf = c.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 900; pf.connect(this.pad); const pv = c.createGain(); pv.gain.value = 0.6; pf.connect(pv); pv.connect(this.verb);
    [73.4, 110, 116.5, 146.8, 174.6, 220].forEach((fr, i) => {
      for (const det of [-4, 5]) {
        const o = c.createOscillator(), og = c.createGain(); o.type = i < 2 ? 'sawtooth' : 'triangle'; o.frequency.value = fr; o.detune.value = det;
        og.gain.value = i < 2 ? 0.035 : 0.02; const l = c.createOscillator(), lgn = c.createGain(); l.frequency.value = 0.05 + i * 0.013; lgn.gain.value = og.gain.value * 0.8;
        l.connect(lgn); lgn.connect(og.gain); l.start(); o.connect(og); og.connect(pf); o.start();
      }
    });
    this.bellT = setInterval(() => { if (this.started && Math.random() < 0.6) this.play('bell'); }, 26000);
  }
  setMusic(on) { this.musicOn = on; if (this.pad) this.pad.gain.value = on ? 0.5 : 0; }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
}
if (typeof module !== 'undefined') module.exports = { Sound };
