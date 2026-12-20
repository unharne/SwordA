'use strict';
/* SwordA — готическая арена: руины собора, факелы, витражи, люстры, кровь на камне */
const ARENA_R = 9.3;

class World {
  constructor(map) {
    this.items = []; this.flames = []; this.lightDefs = []; this.decals = []; this.amb = []; this.t = 0;
    this.map = map || 'cathedral'; this.env = (typeof ENVS !== 'undefined' && ENVS[this.map]) || null;
    if (this.map === 'meadow') this.buildMeadow(); else if (this.map === 'winter') this.buildWinter(); else this.build();
  }
  add(mesh, pos, yaw, sx, sy, sz, color, mat = 0, emis = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    this.items.push({ mesh, model: M4.basis(pos, [c, 0, -s], [0, 1, 0], [s, 0, c], sx, sy, sz), color, mat, emis });
  }
  ring(r, a, y) { return [Math.cos(a) * r, y, Math.sin(a) * r]; }
  face(a) { return Math.atan2(-Math.cos(a), -Math.sin(a)); } // лицом к центру
  build() {
    const STONE = [0.34, 0.33, 0.40], DARK = [0.16, 0.15, 0.2], WOOD = [0.30, 0.18, 0.1], IRON = [0.28, 0.29, 0.33];
    // пол и основание
    this.add('cyl16', [0, -0.2, 0], 0, 12.6, 0.4, 12.6, [0.44, 0.42, 0.47], 1);
    this.add('cyl16', [0, -0.6, 0], 0, 14, 0.4, 14, DARK, 2);
    // колонны, стены, окна
    const N = 12, wins = [[0.55,0.1,0.15],[0.2,0.1,0.5],[0.1,0.35,0.5],[0.5,0.3,0.1]];
    for (let k = 0; k < N; k++) {
      const a = k / N * TAU, f = this.face(a);
      this.add('cube', this.ring(11.7, a, 5.5), f, 1.7, 11, 1.7, STONE, 2);
      this.add('cube', this.ring(11.2, a, 0.4), f, 2.2, 0.8, 2.2, [0.3, 0.29, 0.36], 2);
      this.add('cube', this.ring(11.2, a, 9.0), f, 2.1, 0.5, 2.1, [0.3, 0.29, 0.36], 2);
      this.add('cone4', this.ring(11.7, a, 12.8), f + Math.PI / 4, 1.4, 3.6, 1.4, DARK, 2);
      this.add('cone4', this.ring(11.7, a, 11.2), f + Math.PI / 4, 1.0, 1.0, 1.0, STONE, 2);
      // стена между колоннами + витраж
      const am = a + Math.PI / N, fm = this.face(am);
      this.add('cube', this.ring(12.5, am, 5), fm, 6.4, 10, 1.2, [0.3, 0.29, 0.35], 2);
      this.add('cube', this.ring(11.85, am, 4.4), fm, 2.5, 4.6, 0.3, DARK, 2);
      this.add('cone4', this.ring(11.85, am, 7.9), fm + Math.PI / 4, 1.28, 2.2, 0.3, DARK, 2);
      const w = wins[k % 4];
      this.add('cube', this.ring(11.7, am, 4.4), fm, 2.0, 4.2, 0.2, w, 0, 0.95);
      this.add('cone4', this.ring(11.7, am, 7.7), fm + Math.PI / 4, 1.02, 1.8, 0.2, w, 0, 0.95);
      this.add('cube', this.ring(11.62, am, 4.4), fm, 0.12, 4.4, 0.12, [0.05, 0.05, 0.07], 0);
      this.add('cube', this.ring(11.62, am, 5.0), fm, 2.0, 0.12, 0.12, [0.05, 0.05, 0.07], 0);
      this.add('cube', this.ring(11.62, am, 3.2), fm, 2.0, 0.12, 0.12, [0.05, 0.05, 0.07], 0);
      // зубцы
      for (let j = -2; j <= 2; j++) if (((k * 7 + j * 3) & 3) !== 0)
        this.add('cube', this.ring(12.3, am + j * 0.075, 10.4), fm, 0.8, 0.9, 1.0, [0.28, 0.27, 0.33], 2);
      // знамёна
      if (k % 3 === 2) {
        this.add('cube', this.ring(10.78, a, 7), f, 0.95, 3.4, 0.08, [0.36, 0.04, 0.07], 0);
        this.add('cube', this.ring(10.74, a, 7.2), f + Math.PI / 4, 0.34, 0.34, 0.06, [0.75, 0.6, 0.2], 3);
        this.add('cone4', this.ring(10.78, a, 4.9), f + Math.PI / 4, 0.48, 0.5, 0.08, [0.36, 0.04, 0.07], 0);
      }
    }
    // факелы
    const torchPil = [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5];
    torchPil.forEach((p, i) => {
      const a = p / N * TAU + (p % 1 ? Math.PI / N : 0), f = this.face(a);
      const base = this.ring(10.72, a, 3.1), fl = this.ring(10.6, a, 3.9);
      this.add('cube', base, f, 0.12, 0.9, 0.12, WOOD);
      this.add('cube', this.ring(10.7, a, 3.5), f, 0.3, 0.14, 0.3, IRON, 3);
      this.flames.push({ pos: fl, big: 1, ph: i * 1.7 });
      if (i % 2 === 0) this.lightDefs.push({ pos: [fl[0] * 0.95, 4.0, fl[2] * 0.95], col: [1.15, 0.55, 0.2], rad: 15, ph: i });
    });
    // жаровни
    [Math.PI * 0.25, Math.PI * 1.25].forEach((a, i) => {
      const p = this.ring(9.9, a, 0);
      this.add('cyl6', [p[0], 0.55, p[2]], 0, 0.1, 1.1, 0.1, IRON, 3);
      this.add('cyl8', [p[0], 1.15, p[2]], 0, 0.55, 0.3, 0.55, IRON, 3);
      this.flames.push({ pos: [p[0], 1.6, p[2]], big: 1.8, ph: 5 + i });
      this.lightDefs.push({ pos: [p[0] * 0.95, 1.9, p[2] * 0.95], col: [1.3, 0.5, 0.15], rad: 13, ph: 9 + i });
    });
    // люстры
    this.chandeliers = [];
    [Math.PI * 0.5, Math.PI * 1.17, Math.PI * 1.83].forEach(a => {
      const c = this.ring(5.2, a, 8.2);
      this.add('cyl6', [c[0], 11.5, c[2]], 0, 0.04, 6.6, 0.04, IRON, 3);
      for (let j = 0; j < 8; j++) {
        const b = j / 8 * TAU, px = c[0] + Math.cos(b) * 0.95, pz = c[2] + Math.sin(b) * 0.95;
        this.add('cube', [px, 8.2, pz], -b, 0.35, 0.12, 0.2, IRON, 3);
        this.add('cube', [px, 8.5, pz], 0, 0.07, 0.35, 0.07, [0.8, 0.75, 0.6]);
        this.flames.push({ pos: [px, 8.82, pz], big: 0.35, ph: j + a * 3 });
        this.add('cone4', [c[0] * 0.5 + px * 0.5, 9.8, c[2] * 0.5 + pz * 0.5], 0, 0.02, 3.4, 0.02, IRON, 3);
      }
    });
    // реквизит: черепа, стойка с оружием, бочки, цепи
    for (let i = 0; i < 4; i++) {
      const a = [0.35, 2.4, 3.9, 5.5][i];
      for (let j = 0; j < 6; j++) {
        const p = this.ring(10.2 - rnd(0, 0.8), a + rnd(-0.07, 0.07), 0.12 + (j > 3 ? 0.2 : 0));
        this.add('cube', p, rnd(0, 3), 0.24, 0.24, 0.26, [0.72, 0.69, 0.58]);
        this.add('cube', [p[0], p[1] - 0.03, p[2]], rnd(0, 3), 0.1, 0.08, 0.3, [0.5, 0.48, 0.4]);
      }
    }
    { const a = 1.0, f = this.face(a), p = this.ring(10.3, a, 0);
      this.add('cube', [p[0], 0.9, p[2]], f, 2.0, 0.12, 0.12, WOOD, 6);
      this.add('cube', [p[0], 0.3, p[2]], f, 2.0, 0.12, 0.12, WOOD, 6);
      for (const s of [-1, 1]) { const q = this.ring(10.3, a + s * 0.095, 0); this.add('cube', [q[0], 0.7, q[2]], f, 0.12, 1.5, 0.12, WOOD, 6); }
      for (let j = 0; j < 4; j++) { const q = this.ring(10.2, a + (j - 1.5) * 0.045, 1.0);
        this.add('cyl6', [q[0], 1.15, q[2]], f, 0.03, 2.2, 0.03, WOOD, 6);
        this.add('cone4', [q[0], 2.35, q[2]], f, 0.07, 0.25, 0.04, IRON, 3); } }
    [[2.9, 0], [3.0, 0.9], [4.7, 0]].forEach(([a, off]) => { const p = this.ring(10.3 - off * 0.3, a + off * 0.04, 0.45);
      this.add('cyl8', p, 0, 0.5, 0.9, 0.5, WOOD, 6); this.add('cyl8', [p[0], p[1] + 0.2, p[2]], 0, 0.53, 0.06, 0.53, IRON, 3); });
    // дальние шпили
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * TAU + 0.2, r = 22 + (i % 3) * 5, h = 16 + (i * 7 % 13);
      const p = this.ring(r, a, h / 2 - 1);
      this.add('cyl6', p, 0, 2.2, h, 2.2, [0.07, 0.06, 0.1]);
      this.add('cone6', [p[0], h - 1 + 3.5, p[2]], 0, 2.6, 7, 2.6, [0.07, 0.06, 0.1]);
    }
  }
  addBlood(x, z, size, col) {
    this.decals.push({ x, z, s: size, c: col || [0.3 + rnd(0, 0.12), 0.02, 0.03], r: rnd(0, 3) });
    if (this.decals.length > 90) this.decals.shift();
  }
  clearBlood() { this.decals.length = 0; }
  update(dt) { this.t += dt; if (this.amb.length) this.updateAmb(dt); }
  lights(flash, a, b) {
    const t = this.t, out = [];
    if (a && b) out.push({ pos: [(a[0] + b[0]) / 2, 4.6, (a[2] + b[2]) / 2], col: this.env ? this.env.center : [0.62, 0.58, 0.78], rad: 11 });
    for (const d of this.lightDefs) {
      const f = d.ember ? 0.8 + 0.25 * Math.sin(t * 2.1) : 0.82 + 0.14 * Math.sin(t * 11 + d.ph * 3) + 0.08 * Math.sin(t * 23.7 + d.ph);
      out.push({ pos: d.pos, col: [d.col[0] * f, d.col[1] * f, d.col[2] * f], rad: d.rad });
    }
    if (flash && flash.v > 0.01) { const c = flash.col || [2.2, 1.5, 0.8]; out.push({ pos: flash.pos, col: [c[0] * flash.v, c[1] * flash.v, c[2] * flash.v], rad: 7 }); }
    return out;
  }
  draw(r) {
    r.drawSky();
    if (!this.baked || this.bakedFor !== r) { this.baked = r.bake(this.items); this.bakedFor = r; }
    r.drawBaked(this.baked);
    const t = this.t;
    for (const f of this.flames) {
      const k = (0.85 + 0.25 * Math.sin(t * 14 + f.ph * 2.3) + 0.12 * Math.sin(t * 31 + f.ph)) * f.big;
      r.draw('cone4', M4.basis([f.pos[0], f.pos[1] + 0.2 * k, f.pos[2]], [1,0,0], [0,1,0], [0,0,1], 0.28 * f.big, 0.7 * k, 0.28 * f.big), [1, 0.55, 0.12], 0, 1);
      r.draw('cone4', M4.basis([f.pos[0], f.pos[1] + 0.1 * k, f.pos[2]], [0.7,0,0.7], [0,1,0], [-0.7,0,0.7], 0.16 * f.big, 0.45 * k, 0.16 * f.big), [1, 0.9, 0.4], 0, 1);
    }
    for (const d of this.decals) {
      const c = Math.cos(d.r), s = Math.sin(d.r);
      r.draw('cyl6', M4.basis([d.x, 0.07, d.z], [c, 0, -s], [0, 1, 0], [s, 0, c], d.s, 0.03, d.s * 0.8), d.c, 0, 0);
    }
  }
}
if (typeof module !== 'undefined') module.exports = { World, ARENA_R };
