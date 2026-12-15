'use strict';
/* SwordA — тренировочная мишень: соломенный манекен на столбе с круглой мишенью */
class Dummy {
  constructor(pos) {
    this.isDummy = true; this.pos = pos.slice(); this.yaw = Math.PI; this.armor = 0; this.hp = 100; this.state = 'idle';
    this.tx = 0; this.tz = 0; this.vx = 0; this.vz = 0; this.flash = 0; this.zoneFlash = {}; this.stance = 0; this.grip = 0; this.stam = 100;
    this.in = newInput(); this.wound = { arm: 0, leg: 0 }; this.invuln = 0; this.kb = [0, 0];
  }
  alive() { return true; }
  get fwd() { return [Math.sin(this.yaw), 0, Math.cos(this.yaw)]; }
  get right() { return [-Math.cos(this.yaw), 0, Math.sin(this.yaw)]; }
  threat() { return null; }
  reset() { this.tx = this.tz = this.vx = this.vz = 0; }
  hit(zone, dirW, power) {
    this.vx += dirW[0] * power * 2.4; this.vz += dirW[2] * power * 2.4;
    this.flash = 0.35; this.zoneFlash[zone] = 0.5;
  }
  update(dt, foe) {
    if (foe) this.yaw = Math.atan2(foe.pos[0] - this.pos[0], foe.pos[2] - this.pos[2]);
    for (const k of ['tx', 'tz']) { const v = k === 'tx' ? 'vx' : 'vz'; this[v] += -this[k] * 90 * dt - this[v] * 5.5 * dt; this[k] += this[v] * dt; this[k] = clamp(this[k], -0.7, 0.7); }
    this.flash = Math.max(0, this.flash - dt * 2.5);
    for (const k in this.zoneFlash) this.zoneFlash[k] = Math.max(0, this.zoneFlash[k] - dt * 2);
  }
  // точка зоны попадания в мировых координатах
  zonePos(zone) {
    const z = ZONES[zone], r = this.right;
    return this.p([z.x * (Math.random() < 0.5 ? -1 : 1), z.y, 0.22]);
  }
  p(l) { // локальные (x вправо, y вверх, z вперёд) -> мир с наклоном
    const sx = this.tz * l[1], sz = this.tx * l[1];
    const lx = l[0] + sx * 0.5, lz = l[2] + sz * 0.5, r = this.right, f = this.fwd;
    return [this.pos[0] + r[0] * lx + f[0] * lz, l[1], this.pos[2] + r[2] * lx + f[2] * lz];
  }
  render(r) {
    const up = [0, 1, 0], fw = this.fwd, rt = this.right, fr = frameZ(fw, up), A = this.armor;
    const STRAW = [0.62, 0.5, 0.25], SACK = [0.5, 0.4, 0.28], WOOD = [0.28, 0.17, 0.09], F = k => (this.zoneFlash[k] || 0);
    const hot = (c, k) => { const f = F(k); return f > 0 ? [c[0] + f * 1.2, c[1] + f * 0.3, c[2]] : c; };
    r.draw('cyl8', M4.basis([this.pos[0], 0.026, this.pos[2]], [1,0,0], [0,1,0], [0,0,1], 0.8, 0.004, 0.8), [0.06, 0.05, 0.07], 0, 0);
    r.draw('cyl8', M4.basis([this.pos[0], 0.1, this.pos[2]], [1,0,0], [0,1,0], [0,0,1], 0.55, 0.2, 0.55), WOOD, 6);
    const seg = (a, b, w, c, mat = 6, mesh = 'cube') => r.limb(this.p(a), this.p(b), w, w, c, up, mat, mesh);
    seg([0, 0.15, 0], [0, 1.95, 0], 0.13, WOOD, 6);
    // ноги, торс, руки, голова
    seg([0.13, 0.2, 0], [0.13, 0.85, 0], 0.17, hot(STRAW, 'leg'), 6); seg([-0.13, 0.2, 0], [-0.13, 0.85, 0], 0.17, hot(STRAW, 'leg'), 6);
    seg([0, 0.9, 0], [0, 1.5, 0], 0.46, hot(STRAW, 'torso'), 6);
    seg([-0.55, 1.38, 0], [0.55, 1.38, 0], 0.1, WOOD, 6);
    seg([0.5, 1.4, 0], [0.7, 1.15, 0.0], 0.15, hot(STRAW, 'arm'), 6); seg([-0.5, 1.4, 0], [-0.7, 1.15, 0], 0.15, hot(STRAW, 'arm'), 6);
    r.box(this.p([0, 1.75, 0]), fr, 0.27, 0.3, 0.27, hot(SACK, 'head'), 6);
    r.draw('cone4', M4.basis(this.p([0, 1.98, 0]), fr.x, fr.y, fr.z, 0.2, 0.3, 0.2), [0.2, 0.08, 0.1], 0);
    r.box(this.p([0.06, 1.78, 0.14]), fr, 0.045, 0.045, 0.02, [0.04, 0.03, 0.03]); r.box(this.p([-0.06, 1.78, 0.14]), fr, 0.045, 0.045, 0.02, [0.04, 0.03, 0.03]);
    // верёвки
    for (const y of [1.0, 1.25, 1.45]) r.box(this.p([0, y, 0]), fr, 0.5, 0.04, 0.5, [0.35, 0.25, 0.12], 6);
    // мишень на груди
    const tf = { x: fr.x, y: fr.z, z: V.mul(fr.y, -1) }, cp = this.p([0, 1.22, 0.24]);
    r.draw('cyl16', M4.basis(cp, tf.x, tf.y, tf.z, 0.26, 0.03, 0.26), [0.82, 0.78, 0.7], 0);
    r.draw('cyl16', M4.basis(V.madd(cp, fw, 0.012), tf.x, tf.y, tf.z, 0.18, 0.03, 0.18), [0.6, 0.06, 0.06], 0);
    r.draw('cyl16', M4.basis(V.madd(cp, fw, 0.024), tf.x, tf.y, tf.z, 0.08, 0.03, 0.08), [0.82, 0.78, 0.7], 0);
    // броня на манекене
    if (A >= 1) {
      const c = A === 2 ? [0.55, 0.58, 0.65] : [0.38, 0.3, 0.2], m = A === 2 ? 3 : 0;
      r.box(this.p([0, 1.22, 0]), fr, 0.5, 0.58, 0.32, c, m);
      r.draw('cyl8', M4.basis(this.p([0, 1.8, 0]), fr.x, fr.y, fr.z, 0.2, 0.16, 0.2), A === 2 ? [0.6, 0.63, 0.7] : [0.42, 0.44, 0.5], 3);
      if (A === 2) { r.box(this.p([0.4, 1.45, 0]), fr, 0.2, 0.12, 0.22, c, 3); r.box(this.p([-0.4, 1.45, 0]), fr, 0.2, 0.12, 0.22, c, 3); }
    }
  }
}
if (typeof module !== 'undefined') module.exports = { Dummy };
