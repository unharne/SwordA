'use strict';
/* SwordA — карты: «Собор Теней» (world.js), «Лунная поляна» и «Зимнее побоище» (этот файл и maps2.js) */

const MAPS = [
  { id: 'cathedral', name: 'Собор Теней', desc: 'Готический собор: факелы, витражи, руны на камне. Тесно и гулко.' },
  { id: 'meadow', name: 'Лунная поляна', desc: 'Ночная поляна под старым дубом. Под корнями дремлет латник с мечом. Тишина перед ударом.' },
  { id: 'winter', name: 'Зимнее побоище', desc: 'Снежное поле после битвы: павшие солдаты, разбитые повозки, догорающие костры.' },
];

const ENVS = {
  cathedral: { sky: 0, fog: [0.05, 0.045, 0.08], fogD: 0.032, ambLo: [0.07, 0.06, 0.10], ambHi: [0.14, 0.15, 0.24], moonC: [0.10, 0.13, 0.26], moonD: [-0.35, 0.55, 0.75], center: [0.62, 0.58, 0.78] },
  meadow: { sky: 1, fog: [0.05, 0.09, 0.2], fogD: 0.018, ambLo: [0.10, 0.13, 0.24], ambHi: [0.22, 0.32, 0.55], moonC: [0.3, 0.38, 0.6], moonD: [0.42, 0.18, 0.88], center: [0.42, 0.5, 0.78] },
  winter: { sky: 2, fog: [0.6, 0.6, 0.68], fogD: 0.03, ambLo: [0.42, 0.43, 0.52], ambHi: [0.66, 0.7, 0.82], moonC: [0.3, 0.24, 0.2], moonD: [-0.4, 0.25, 0.85], center: [0.34, 0.32, 0.36] },
};

function seeded(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 3x3: R = Ry(yaw) * Rx(pitch) * Rz(roll)
function eulM(y, p = 0, r = 0) {
  const cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p), cr = Math.cos(r), sr = Math.sin(r);
  const m = [[cr, -sr, 0], [cp * sr, cp * cr, -sp], [sp * sr, sp * cr, cp]];
  return [[cy * m[0][0] + sy * m[2][0], cy * m[0][1] + sy * m[2][1], cy * m[0][2] + sy * m[2][2]], m[1].slice(),
    [-sy * m[0][0] + cy * m[2][0], -sy * m[0][1] + cy * m[2][1], -sy * m[0][2] + cy * m[2][2]]];
}
const m3mul = (a, b) => [0, 1, 2].map(i => [0, 1, 2].map(j => a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j]));

// брус между двумя точками
World.prototype.rod = function (a, b, w, h, color, mat = 0, mesh = 'cube', hint = [0, 1, 0]) {
  const d = V.sub(b, a), len = V.len(d); if (len < 1e-4) return;
  const fr = frameZ(d, hint);
  this.items.push({ mesh, model: M4.basis(V.mul(V.add(a, b), 0.5), fr.x, fr.y, fr.z, w, h, len), color, mat, emis: 0 });
};
// группа: локальная система координат (позиция + yaw/pitch/roll); части задаются в локальных координатах
World.prototype.group = function (pos, yaw = 0, pitch = 0, roll = 0) {
  const w = this, G = eulM(yaw, pitch, roll);
  const p = l => [pos[0] + G[0][0] * l[0] + G[0][1] * l[1] + G[0][2] * l[2], pos[1] + G[1][0] * l[0] + G[1][1] * l[1] + G[1][2] * l[2], pos[2] + G[2][0] * l[0] + G[2][1] * l[1] + G[2][2] * l[2]];
  const mk = mesh => (l, sz, col, mat = 0, ry = 0, rp = 0, rr = 0, emis = 0) => {
    const M = (ry || rp || rr) ? m3mul(G, eulM(ry, rp, rr)) : G;
    w.items.push({ mesh, model: M4.basis(p(l), [M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]], sz[0], sz[1], sz[2]), color: col, mat, emis });
  };
  return { p, box: mk('cube'), sph: mk('sph'), cyl: mk('cyl8'), cone: mk('cone6'), cone4: mk('cone4'),
    rod: (a, b, wd, ht, col, mat = 0, hint) => w.rod(p(a), p(b), wd, ht, col, mat, 'cube', hint || [0, 1, 0]) };
};
// колесо: обод из брусьев + спицы + ступица, ось вдоль локальной X
World.prototype.wheel = function (G, c, r, wood, broken = 0) {
  const n = 8, pt = a => [c[0], c[1] + Math.sin(a) * r, c[2] + Math.cos(a) * r];
  for (let i = 0; i < n; i++) { if (broken && i >= n - broken) continue; G.rod(pt(i / n * TAU), pt((i + 1) / n * TAU), 0.09, 0.07, wood, 6); }
  for (let i = 0; i < 4; i++) { if (broken && i >= 4 - Math.ceil(broken / 2)) continue; G.rod(pt(i / 4 * TAU), pt(i / 4 * TAU + Math.PI), 0.05, 0.05, wood, 6); }
  G.box(c, [0.16, 0.16, 0.16], [0.14, 0.1, 0.08], 6);
};

// предмет с произвольными углами (рыскание, тангаж, крен)
World.prototype.put = function (mesh, pos, yaw, pitch, roll, sx, sy, sz, color, mat = 0, emis = 0) {
  const M = eulM(yaw, pitch, roll);
  this.items.push({ mesh, model: M4.basis(pos, [M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]], sx, sy, sz), color, mat, emis });
};
World.prototype.addAmb = function (p) { p.max = p.max || 1; p.life = p.life ?? p.max; this.amb.push(p); };
World.prototype.updateAmb = function (dt) {
  const t = this.t;
  for (const p of this.amb) {
    if (p.kind === 'fly') {
      p.ph += dt; p.pos[0] += Math.sin(p.ph * 0.7 + p.s) * 0.35 * dt; p.pos[2] += Math.cos(p.ph * 0.5 + p.s * 2) * 0.35 * dt; p.pos[1] = p.y0 + Math.sin(p.ph * 0.9 + p.s) * 0.4;
      p.life = p.max * (0.12 + 0.88 * Math.max(0, Math.sin(p.ph * 2.1 + p.s * 5)));
    } else if (p.kind === 'snow') {
      p.pos[1] -= p.v * dt; p.pos[0] += (0.55 + Math.sin(t * 0.4 + p.s) * 0.4) * dt; p.pos[2] += Math.cos(t * 0.3 + p.s) * 0.2 * dt;
      if (p.pos[1] < 0.02) { p.pos[1] = 9 + Math.random() * 2; p.pos[0] = p.cx + (Math.random() - 0.5) * 34; p.pos[2] = p.cz + (Math.random() - 0.5) * 34; }
      if (p.pos[0] > p.cx + 17) p.pos[0] -= 34;
    } else if (p.kind === 'smoke') {
      p.age += dt; if (p.age > p.dur) { p.age = 0; p.pos[0] = p.src[0] + (Math.random() - 0.5) * 0.5; p.pos[1] = p.src[1]; p.pos[2] = p.src[2] + (Math.random() - 0.5) * 0.5; }
      p.pos[1] += (0.9 + p.age * 0.15) * dt; p.pos[0] += 0.4 * dt; p.size = 3 + p.age * 1.5; p.life = p.max * Math.max(0, 1 - p.age / p.dur) * 0.9;
    }
  }
};

// ===================== ЛУННАЯ ПОЛЯНА =====================
World.prototype.buildMeadow = function () {
  const rng = seeded(7), rr = (a, b) => a + (b - a) * rng();
  const ring = (r, a, y = 0) => [Math.cos(a) * r, y, Math.sin(a) * r];
  const GRASS = [0.2, 0.37, 0.2], BARK = [0.24, 0.17, 0.12];
  this.add('cyl16', [0, -0.25, 0], 0, 80, 0.5, 80, GRASS, 7);
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.3, s = rr(26, 40); this.add('sph', ring(rr(42, 62), a, -s * 0.18), 0, s * 1.6, s * 0.7, s * 1.6, [0.07, 0.14, 0.17], 0); }
  for (let i = 0; i < 7; i++) this.add('cone6', ring(95, i / 7 * TAU + 1.1, 14), 0, 26, 40, 26, [0.05, 0.09, 0.18], 0);
  // хвойный лес по кругу
  for (let i = 0; i < 64; i++) {
    const a = rr(0, TAU), r = rr(16, 46), h = rr(7, 13), p = ring(r, a), c = [rr(0.03, 0.06), rr(0.1, 0.16), rr(0.08, 0.12)];
    this.add('cone6', [p[0], h * 0.38, p[2]], 0, h * 0.38, h * 0.76, h * 0.38, c, 0);
    this.add('cone6', [p[0], h * 0.72, p[2]], 0, h * 0.27, h * 0.56, h * 0.27, c, 0);
  }
  // старый дуб — за спиной врага; под ним спит латник (как на картине)
  const ta = 1.45, tp = ring(12.2, ta), tyaw = Math.atan2(-tp[0], -tp[2]), T = this.group(tp, tyaw);
  T.cyl([0, 3.2, 0], [2.6, 6.4, 2.6], BARK, 6); T.cyl([0, 7.6, 0], [1.9, 3.4, 1.9], BARK, 6);
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; T.rod([Math.cos(a) * 0.6, 0.9, Math.sin(a) * 0.6], [Math.cos(a) * 2.3, 0.05, Math.sin(a) * 2.3], 0.7, 0.5, BARK, 6); }
  for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + 0.4, l = rr(3.5, 5.5); T.rod([0, 8.2, 0], [Math.cos(a) * l, 9.2 + rr(0, 2), Math.sin(a) * l], 0.55, 0.55, BARK, 6); }
  for (let k = 0; k < 13; k++) { const s = rr(3.2, 5.2); T.sph([rr(-4.8, 4.8), rr(9.5, 12.6), rr(-4.8, 4.8)], [s * 1.1, s * 0.8, s * 1.1], [rr(0.04, 0.07), rr(0.11, 0.17), rr(0.06, 0.1)], 0); }
  const kp = T.p([0, 0, 1.55]); this.knightPos = [kp[0], 1.0, kp[2]]; this.knightYaw = tyaw;
  this.add('sph', [kp[0] - Math.sin(tyaw) * 0.6, -0.4, kp[2] - Math.cos(tyaw) * 0.6], 0, 6, 1.6, 5, GRASS, 7);   // бугор у корней
  const K = this.group([kp[0], 0.2, kp[2]], tyaw), ST = [0.17, 0.18, 0.23], ST2 = [0.3, 0.31, 0.38], GOLD = [0.5, 0.4, 0.15];
  K.box([0, 0.95, 0], [0.62, 0.62, 0.4], ST, 3, 0, -0.22); K.box([0, 0.98, 0.2], [0.46, 0.42, 0.07], ST2, 3, 0, -0.22); K.box([0, 0.76, 0.24], [0.5, 0.05, 0.05], GOLD, 3);
  K.box([0, 0.5, 0.05], [0.56, 0.28, 0.38], ST, 3);
  K.sph([0.05, 1.4, 0.1], [0.34, 0.4, 0.36], ST2, 3, 0, 0.35); K.box([0.05, 1.37, 0.29], [0.22, 0.06, 0.04], [0.01, 0.01, 0.02], 0); K.box([0.05, 1.6, 0.08], [0.05, 0.1, 0.28], ST, 3);
  for (const s of [-1, 1]) K.sph([s * 0.4, 1.2, 0], [0.32, 0.26, 0.34], ST2, 3);
  K.rod([-0.38, 1.15, 0.05], [-0.5, 0.8, 0.2], 0.16, 0.16, ST, 3); K.rod([-0.5, 0.8, 0.2], [-0.4, 0.64, 0.52], 0.14, 0.14, ST2, 3); K.sph([-0.4, 0.62, 0.55], [0.17, 0.15, 0.17], [0.1, 0.09, 0.1], 3);
  K.rod([0.38, 1.15, 0.05], [0.52, 0.82, 0.25], 0.16, 0.16, ST, 3); K.rod([0.52, 0.82, 0.25], [0.5, 0.74, 0.52], 0.14, 0.14, ST2, 3); K.sph([0.5, 0.72, 0.55], [0.17, 0.15, 0.17], [0.1, 0.09, 0.1], 3);
  K.rod([0.2, 0.5, 0.1], [0.3, 0.4, 0.85], 0.23, 0.21, ST, 3); K.rod([0.3, 0.4, 0.85], [0.35, 0.12, 1.4], 0.19, 0.17, ST2, 3); K.sph([0.3, 0.42, 0.85], [0.27, 0.25, 0.27], ST2, 3); K.box([0.35, 0.08, 1.5], [0.2, 0.16, 0.4], [0.1, 0.09, 0.1], 3);
  K.rod([-0.2, 0.5, 0.1], [-0.25, 0.85, 0.7], 0.23, 0.21, ST, 3); K.rod([-0.25, 0.85, 0.7], [-0.3, 0.12, 0.98], 0.19, 0.17, ST2, 3); K.sph([-0.25, 0.86, 0.7], [0.27, 0.25, 0.27], ST2, 3); K.box([-0.3, 0.08, 1.05], [0.2, 0.16, 0.4], [0.1, 0.09, 0.1], 3);
  K.box([0, 0.3, -0.08], [0.95, 0.55, 0.2], [0.035, 0.03, 0.055], 0); K.box([0.15, 0.06, 0.75], [1.0, 0.06, 1.3], [0.035, 0.03, 0.055], 0, 0.15);
  K.rod([0.55, 1.0, 0.42], [1.05, 0.0, 1.25], 0.09, 0.03, [0.5, 0.55, 0.65], 3); K.box([0.6, 0.97, 0.4], [0.42, 0.05, 0.06], GOLD, 3, 0.5); K.sph([0.53, 1.07, 0.39], [0.09, 0.09, 0.09], GOLD, 3);
  // камни, кусты, цветы, трава
  const rock = (x, z, s) => {
    this.put('sph', [x, s * 0.25, z], rr(0, 6), 0, 0, s * rr(1, 1.5), s * rr(0.6, 0.9), s * rr(0.9, 1.3), [rr(0.22, 0.3), rr(0.24, 0.32), rr(0.3, 0.4)], 0);
    this.put('sph', [x, s * 0.5, z], 0, 0, 0, s * 0.9, s * 0.22, s * 0.9, [0.1, 0.22, 0.13], 0);
  };
  for (let i = 0; i < 40; i++) { const a = rr(0, TAU); if (Math.abs(angDiff(a, ta)) < 0.35) continue; const p = ring(i < 30 ? rr(9.8, 12.8) : rr(6.5, 9), a); rock(p[0], p[2], i < 6 ? rr(1.3, 2.2) : rr(0.4, 0.9)); }
  for (let i = 0; i < 14; i++) { const a = rr(0, TAU), p = ring(rr(10, 13), a), s = rr(0.9, 1.6); this.add('sph', [p[0], s * 0.3, p[2]], 0, s * 1.3, s * 0.8, s * 1.3, [0.05, rr(0.14, 0.2), 0.09], 0); }
  for (let c = 0; c < 16; c++) {
    const a = rr(0, TAU), p = ring(rr(4, 12), a), blue = rng() < 0.7;
    for (let k = 0; k < 7; k++) this.add('cube', [p[0] + rr(-0.5, 0.5), rr(0.14, 0.3), p[2] + rr(-0.5, 0.5)], rr(0, 3), 0.07, 0.07, 0.07, blue ? [0.4, 0.55, 1.0] : [0.95, 0.85, 0.3], 0, 0.85);
  }
  for (let i = 0; i < 100; i++) { const p = ring(rr(3, 14), rr(0, TAU)), h = rr(0.3, 0.55); this.add('cone4', [p[0], h * 0.5, p[2]], rr(0, 3), 0.12, h, 0.12, [0.12, rr(0.28, 0.38), 0.14], 0); }
  // светлячки
  for (let i = 0; i < 40; i++) { const p = ring(rr(0, 13), rr(0, TAU)), y = rr(0.6, 3.2); this.addAmb({ kind: 'fly', pos: [p[0], y, p[2]], y0: y, col: [0.8, 1.0, 0.4], size: 2.2, ph: rr(0, 9), s: rr(0, 9), max: 1 }); }
  // ---- детали поляны ----
  const STONE = [0.2, 0.22, 0.28], MOSS = [0.1, 0.22, 0.13], WOOD = [0.2, 0.14, 0.1];
  // остывший походный костёр латника
  { const cx = kp[0] + Math.sin(tyaw) * 2.2 + Math.cos(tyaw) * 2.4, cz = kp[2] + Math.cos(tyaw) * 2.2 - Math.sin(tyaw) * 2.4;
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; this.put('sph', [cx + Math.cos(a) * 0.7, 0.13, cz + Math.sin(a) * 0.7], rr(0, 6), 0, 0, 0.26, 0.2, 0.24, STONE, 0); }
    this.put('cyl8', [cx, 0.05, cz], 0, 0, 0, 0.62, 0.03, 0.62, [0.05, 0.045, 0.05], 0); this.put('cyl8', [cx, 0.08, cz], 0, 0, 0, 0.22, 0.02, 0.22, [0.9, 0.25, 0.06], 0, 0, 0.8);
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.5; this.rod([cx + Math.cos(a) * 0.45, 0.1, cz + Math.sin(a) * 0.45], [cx + Math.cos(a) * 0.05, 0.22, cz + Math.sin(a) * 0.05], 0.08, 0.08, [0.09, 0.06, 0.05], 6); }
    this.lightDefs.push({ pos: [cx, 0.5, cz], col: [0.9, 0.38, 0.12], rad: 5.5, ph: 5, ember: true });
    for (let i = 0; i < 5; i++) this.addAmb({ kind: 'smoke', pos: [cx, 0.4 + i * 0.5, cz], src: [cx, 0.3, cz], age: i * 0.6, dur: 3.2, col: [0.14, 0.15, 0.2], size: 2, max: 1, life: 1 });
    // котелок, седло и шлем рядом
    this.put('cyl8', [cx + 1.3, 0.16, cz + 0.2], 0, 0, 0, 0.26, 0.16, 0.26, [0.07, 0.07, 0.09], 3);
    this.put('sph', [kp[0] - Math.cos(tyaw) * 1.3, 0.22, kp[2] + Math.sin(tyaw) * 1.3], 0, 0, 0, 0.28, 0.24, 0.28, [0.22, 0.23, 0.3], 3);
  }
  // разрушенная арка у края леса
  { const aa = 4.0, ap = ring(15.5, aa), G = this.group(ap, Math.atan2(-ap[0], -ap[2]));
    G.box([-1.9, 2.0, 0], [0.9, 4.0, 0.9], STONE, 0); G.box([1.9, 1.3, 0], [0.9, 2.6, 0.9], STONE, 0); G.box([-1.2, 4.15, 0], [2.6, 0.7, 0.9], STONE, 0, 0, 0.12);
    G.sph([-1.9, 3.6, 0.1], [0.55, 0.4, 0.5], MOSS, 0); G.sph([1.9, 2.6, 0], [0.6, 0.3, 0.5], MOSS, 0); G.box([0.4, 0.3, 1.0], [1.0, 0.6, 0.8], STONE, 0, 0.7); G.box([-0.6, 0.2, -1.3], [0.7, 0.4, 0.6], STONE, 0, 0.3); }
  // могилы с воткнутыми мечами
  for (const a of [2.2, 2.5, 2.8]) { const g = ring(rr(11, 12.4), a); this.put('sph', [g[0], 0.05, g[2]], rr(0, 6), 0, 0, 0.55, 0.28, 1.1, [0.09, 0.15, 0.1], 7);
    const G = this.group(g, rr(0, 6)); G.box([0, 0.9, -0.5], [0.14, 1.8, 0.14], WOOD, 0); G.box([0, 1.3, -0.5], [0.8, 0.14, 0.14], WOOD, 0); }
  { const g = ring(11.6, 2.5), G = this.group([g[0], 0, g[2]], 0.5); G.rod([0, 0, 0.1], [0, 1.0, 0.1], 0.05, 0.02, [0.55, 0.6, 0.7], 3); G.box([0, 1.0, 0.1], [0.34, 0.04, 0.05], [0.45, 0.38, 0.18], 3); }
  // поваленные брёвна, пни
  for (let i = 0; i < 4; i++) { const a = rr(0, TAU); if (Math.abs(angDiff(a, ta)) < 0.4) continue; const p = ring(rr(10.5, 14), a), l = rr(2.4, 4); this.rod([p[0], 0.28, p[2]], [p[0] + Math.cos(a + 1.2) * l, 0.3, p[2] + Math.sin(a + 1.2) * l], 0.55, 0.55, WOOD, 6); }
  for (let i = 0; i < 6; i++) { const p = ring(rr(10, 15), rr(0, TAU)); this.put('cyl8', [p[0], 0.25, p[2]], 0, 0, 0, 0.42, 0.25, 0.42, WOOD, 6); this.put('cyl8', [p[0], 0.51, p[2]], 0, 0, 0, 0.36, 0.02, 0.36, [0.3, 0.22, 0.15], 6); }
  // светящиеся грибы
  for (let c = 0; c < 9; c++) { const p = ring(rr(8, 13.5), rr(0, TAU)); for (let k = 0; k < 4; k++) { const x = p[0] + rr(-0.35, 0.35), z = p[2] + rr(-0.35, 0.35), h = rr(0.1, 0.22); this.put('cyl6', [x, h / 2, z], 0, 0, 0, 0.025, h, 0.025, [0.5, 0.55, 0.6], 0); this.put('sph', [x, h, z], 0, 0, 0, 0.09, 0.05, 0.09, [0.35, 0.8, 1.0], 0, 0, 0.9); } }
  // пруд, отражающий луну
  { const pp = ring(17.5, 5.3); this.put('cyl16', [pp[0], 0.03, pp[2]], 0, 0, 0, 3.8, 0.03, 2.6, [0.07, 0.13, 0.26], 0, 0, 0.35);
    for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, x = pp[0] + Math.cos(a) * 3.9, z = pp[2] + Math.sin(a) * 2.8; this.put('sph', [x, 0.18, z], rr(0, 6), 0, 0, rr(0.3, 0.6), rr(0.2, 0.35), rr(0.3, 0.5), STONE, 0); }
    for (let i = 0; i < 12; i++) { const a = rr(0, TAU), x = pp[0] + Math.cos(a) * rr(3.5, 4.6), z = pp[2] + Math.sin(a) * rr(2.5, 3.4), h = rr(0.8, 1.5); this.rod([x, 0, z], [x + rr(-0.15, 0.15), h, z + rr(-0.15, 0.15)], 0.04, 0.04, [0.08, 0.2, 0.12], 0); } }
  // жухлый частокол
  for (let i = 0; i < 14; i++) { const a = 5.7 + i * 0.045, p = ring(18.5, a); if (i % 4 === 3) continue; this.rod([p[0], 0, p[2]], [p[0] + rr(-0.15, 0.15), rr(1.0, 1.7), p[2]], 0.09, 0.09, WOOD, 6); }
  // высокая трава пучками
  for (let c = 0; c < 26; c++) { const p = ring(rr(8, 15), rr(0, TAU)); for (let k = 0; k < 8; k++) { const h = rr(0.7, 1.3); this.add('cone4', [p[0] + rr(-0.45, 0.45), h * 0.5, p[2] + rr(-0.45, 0.45)], rr(0, 3), 0.1, h, 0.1, [0.1, rr(0.3, 0.4), 0.14], 0); } }
  this.lightDefs.push({ pos: [5, 3.4, -5], col: [0.2, 0.3, 0.62], rad: 16, ph: 1, ember: true }, { pos: [kp[0] - Math.sin(tyaw) * 2.5, 3.2, kp[2] - Math.cos(tyaw) * 2.5], col: [0.42, 0.55, 0.95], rad: 11, ph: 3, ember: true });   // лунный свет на спящем латнике
};

// ===================== ЗИМНЕЕ ПОБОИЩЕ: декор =====================
const SNOWC = [0.84, 0.87, 0.95];
// павший солдат: лежит в позе, вокруг тёмное пятно на снегу
World.prototype.corpse = function (x, z, yaw, cloth, armored, r) {
  const G = this.group([x, 0, z], yaw), ST = [0.4, 0.42, 0.48], SK = [0.66, 0.52, 0.47], bm = armored ? 3 : 0, bc = armored ? ST : cloth;
  G.box([0, 0.17, 0], [0.52, 0.3, 0.64], bc, bm, 0, 0, r(-0.15, 0.15));
  G.box([0, 0.12, -0.42], [0.46, 0.22, 0.34], cloth, 0);
  G.sph([r(-0.1, 0.1), 0.16, 0.52], [0.27, 0.26, 0.29], SK, 0);
  if (armored) G.sph([0, 0.19, 0.52], [0.33, 0.3, 0.35], ST, 3);
  G.rod([-0.3, 0.2, 0.18], [-0.62, 0.09, r(0.2, 0.7)], 0.13, 0.13, bc, bm); G.rod([0.3, 0.2, 0.18], [0.55, 0.1, r(-0.3, 0.3)], 0.13, 0.13, bc, bm);
  G.rod([-0.13, 0.12, -0.5], [-0.2, 0.09, -1.15], 0.18, 0.16, cloth); G.rod([0.13, 0.12, -0.5], [r(0.2, 0.5), 0.09, r(-1.2, -0.9)], 0.18, 0.16, cloth);
  G.box([-0.2, 0.08, -1.25], [0.2, 0.14, 0.3], [0.08, 0.06, 0.05], 0);
  if (r(0, 1) < 0.65) G.box([0, 0.34, 0], [0.54, 0.05, 0.62], SNOWC, 0);
  this.put('cyl6', [x, 0.014, z], yaw, 0, 0, r(1.0, 1.5), 0.01, r(0.8, 1.2), [0.26, 0.04, 0.05], 0);
};
// меч, воткнутый в снег
World.prototype.swordInSnow = function (x, z, tilt, r) {
  const yaw = r(0, 6), G = this.group([x, 0, z], yaw, tilt, r(-0.3, 0.3));
  G.rod([0, 0, 0], [0, 1.0, 0], 0.06, 0.02, [0.62, 0.66, 0.74], 3, [1, 0, 0]); G.box([0, 1.0, 0], [0.4, 0.05, 0.05], [0.5, 0.42, 0.2], 3);
  G.rod([0, 1.0, 0], [0, 1.28, 0], 0.045, 0.045, [0.15, 0.1, 0.07]); G.sph([0, 1.3, 0], [0.09, 0.09, 0.09], [0.5, 0.42, 0.2], 3);
};
World.prototype.shieldOnGround = function (x, z, col, r) {
  this.put('cyl16', [x, 0.09, z], r(0, 6), r(-0.35, 0.35), r(-0.35, 0.35), 0.85, 0.08, 0.85, col, 3);
  this.put('cyl8', [x, 0.16, z], 0, 0, 0, 0.18, 0.08, 0.18, [0.5, 0.45, 0.3], 3);
};
World.prototype.arrows = function (x, z, n, r) {
  for (let i = 0; i < n; i++) {
    const ax = x + r(-0.7, 0.7), az = z + r(-0.7, 0.7), tx = r(-0.5, 0.5), tz = r(-0.5, 0.5), a = [ax, 0, az], b = [ax + tx * 0.5, 0.75, az + tz * 0.5];
    this.rod(a, b, 0.03, 0.03, [0.45, 0.33, 0.2], 6); this.rod(V.lerp(a, b, 0.86), b, 0.1, 0.012, [0.8, 0.8, 0.78], 0);
  }
};
// разбитая повозка: набок, колесо отвалилось, груз высыпался
World.prototype.wagon = function (x, z, yaw, r) {
  const W1 = [0.31, 0.2, 0.11], W2 = [0.22, 0.14, 0.09], G = this.group([x, 0.3, z], yaw, 0, 0.26);
  G.box([0, 0.7, 0], [1.5, 0.12, 2.9], W1, 6); G.box([-0.74, 1.0, 0], [0.08, 0.56, 2.9], W1, 6); G.box([0.74, 1.0, 0.95], [0.08, 0.5, 0.9], W2, 6, 0, 0, 0.35);
  G.box([0, 1.0, 1.43], [1.5, 0.56, 0.08], W2, 6); G.box([0, 0.95, -1.43], [1.5, 0.4, 0.08], W1, 6, 0, 0, -0.5);
  for (const z0 of [-0.9, 0.1, 1.0]) G.rod([-0.74, 1.28, z0], [0, 2.0, z0 + (z0 > 0.5 ? 0.3 : 0)], 0.06, 0.06, W2, 6);   // обломанные дуги тента
  G.box([-0.3, 1.78, -0.4], [0.9, 0.05, 1.5], [0.5, 0.46, 0.38], 0, 0, 0.5, 0.3); G.box([0, 0.8, 0], [1.4, 0.07, 2.6], SNOWC, 0);
  this.wheel(G, [-0.85, 0.5, -0.8], 0.55, W2); this.wheel(G, [-0.85, 0.5, 0.95], 0.55, W2, 3);
  G.rod([0, 0.5, 1.4], [0.35, 0.08, 3.8], 0.15, 0.12, W1, 6);
  const o = this.group([x + Math.cos(yaw) * 1.7, 0.08, z - Math.sin(yaw) * 1.7], r(0, 6), 1.35, 0.2); this.wheel(o, [0, 0, 0], 0.55, W2, 2);   // отвалившееся колесо
  for (let i = 0; i < 3; i++) { const cx = x + r(-2.6, 2.6), cz = z + r(-2.6, 2.6); this.put('cube', [cx, 0.2, cz], r(0, 6), 0, r(-0.3, 0.3), 0.55, 0.4, 0.55, W1, 6); this.put('cube', [cx, 0.42, cz], r(0, 6), 0, 0, 0.5, 0.03, 0.5, SNOWC, 0); }
  for (let i = 0; i < 4; i++) this.put('sph', [x + r(-2.4, 2.4), 0.14, z + r(-2.4, 2.4)], r(0, 6), 0, 0, 0.6, 0.28, 0.42, [0.52, 0.45, 0.32], 0);
  this.put('cyl8', [x + r(1, 2.2), 0.25, z + r(-1.4, 1.4)], r(0, 6), 1.57, 0, 0.5, 0.8, 0.5, W1, 6);
};
World.prototype.horse = function (x, z, yaw) {
  const G = this.group([x, 0, z], yaw), H = [0.2, 0.14, 0.1], H2 = [0.12, 0.08, 0.06];
  G.sph([0, 0.5, 0], [0.95, 0.78, 2.0], H, 0); G.sph([0, 0.95, -0.1], [0.9, 0.16, 1.8], SNOWC, 0); G.box([0, 0.92, 0.1], [0.62, 0.05, 0.85], [0.38, 0.05, 0.07], 0, 0, 0, 0.12);
  G.rod([0, 0.7, 0.9], [0.12, 0.55, 1.95], 0.36, 0.3, H); G.sph([0.14, 0.4, 2.25], [0.3, 0.33, 0.62], H2, 0, 0, 0.45); G.rod([0, 0.85, 0.9], [0.05, 0.9, 1.8], 0.05, 0.22, [0.04, 0.03, 0.03]);
  for (const s of [-1, 1]) { G.rod([s * 0.3, 0.4, 0.8], [s * 0.4, 0.3, 1.75 + s * 0.15], 0.14, 0.14, H2); G.rod([s * 0.3, 0.45, -0.9], [s * 0.25, 0.3, -1.85 - s * 0.2], 0.15, 0.15, H2); }
  G.rod([0, 0.5, -1.0], [0.3, 0.12, -1.9], 0.07, 0.07, [0.05, 0.04, 0.04]);
  this.put('cyl6', [x, 0.014, z], yaw, 0, 0, 3.0, 0.01, 1.8, [0.24, 0.04, 0.05], 0);
};
World.prototype.banner = function (x, z, yaw, col, r) {
  const G = this.group([x, 0, z], yaw, 0.18, r(-0.15, 0.15));
  G.rod([0, 0, 0], [0, 3.1, 0], 0.09, 0.09, [0.22, 0.15, 0.1], 6, [1, 0, 0]); G.rod([0, 3.1, 0], [0.1, 3.5, 0], 0.07, 0.04, [0.2, 0.14, 0.1], 6);
  G.box([0.5, 2.7, 0], [0.9, 0.7, 0.03], col, 0, 0, 0, 0.1); G.box([0.35, 2.12, 0.02], [0.28, 0.5, 0.03], col, 0, 0, 0, -0.2); G.box([0.7, 2.18, 0], [0.22, 0.38, 0.03], col, 0, 0, 0, 0.15);
  G.box([0.5, 2.72, 0.03], [0.26, 0.26, 0.02], [0.75, 0.62, 0.25], 3, 0, 0, 0.78);
};
World.prototype.campfire = function (x, z, idx, r) {
  const W = [0.2, 0.12, 0.07];
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + r(0, 0.5), c = [x + Math.cos(a) * 0.55, 0.12, z + Math.sin(a) * 0.55]; this.rod(c, [x + Math.cos(a) * 0.08, 0.34, z + Math.sin(a) * 0.08], 0.13, 0.13, W, 6); }
  this.put('cyl8', [x, 0.04, z], 0, 0, 0, 1.8, 0.03, 1.8, [0.1, 0.09, 0.09], 0); this.put('cyl8', [x, 0.07, z], 0, 0, 0, 0.8, 0.03, 0.8, [1, 0.3, 0.08], 0, 0, 1);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; this.put('sph', [x + Math.cos(a) * 1.05, 0.12, z + Math.sin(a) * 1.05], r(0, 6), 0, 0, 0.35, 0.24, 0.3, [0.3, 0.31, 0.36], 0); }
  this.flames.push({ pos: [x, 0.35, z], big: 1.25, ph: idx * 2.3 });
  this.lightDefs.push({ pos: [x * 0.97, 1.3, z * 0.97], col: [1.25, 0.55, 0.18], rad: 14, ph: idx * 3, ember: false });
  for (let i = 0; i < 9; i++) this.addAmb({ kind: 'smoke', pos: [x, 0.6 + i * 0.5, z], src: [x, 0.6, z], age: i * 0.45, dur: 4.2, col: [0.2, 0.2, 0.23], size: 3, max: 1, life: 1 });
};

World.prototype.buildWinter = function () {
  const rng = seeded(21), r = (a, b) => a + (b - a) * rng(), ring = (rad, a, y = 0) => [Math.cos(a) * rad, y, Math.sin(a) * rad];
  const PINE = [0.04, 0.12, 0.1], BARK = [0.17, 0.12, 0.09], BLUE = [0.13, 0.2, 0.46], RED = [0.5, 0.08, 0.1];
  this.add('cyl16', [0, -0.25, 0], 0, 80, 0.5, 80, SNOWC, 8);
  for (let i = 0; i < 9; i++) { const s = r(26, 40); this.add('sph', ring(r(44, 64), i / 9 * TAU + 0.2, -s * 0.2), 0, s * 1.7, s * 0.7, s * 1.7, [0.74, 0.77, 0.88], 0); }
  // заснеженный ельник по кругу
  for (let i = 0; i < 70; i++) {
    const a = r(0, TAU), rad = r(15, 48), h = r(6, 12), p = ring(rad, a);
    this.add('cyl8', [p[0], h * 0.15, p[2]], 0, 0.5, h * 0.3, 0.5, BARK, 6);
    for (let k = 0; k < 3; k++) {
      const y = h * (0.32 + k * 0.26), w = h * 0.3 * (1 - k * 0.25);
      this.add('cone6', [p[0], y, p[2]], 0, w * 2, h * 0.46, w * 2, PINE, 0);
      this.add('cone6', [p[0], y + h * 0.05, p[2]], 0, w * 1.7, h * 0.36, w * 1.7, SNOWC, 0);
    }
  }
  // сухие деревья ближе к краю
  for (let i = 0; i < 9; i++) {
    const a = r(0, TAU), p = ring(r(13, 20), a), h = r(4, 6.5);
    this.rod(p, [p[0] + r(-0.4, 0.4), h, p[2] + r(-0.4, 0.4)], 0.4, 0.4, BARK, 6);
    for (let k = 0; k < 4; k++) { const y = h * r(0.45, 0.95), q = [p[0] + r(-0.3, 0.3), y, p[2] + r(-0.3, 0.3)], t = [q[0] + r(-2, 2), y + r(0.4, 1.6), q[2] + r(-2, 2)]; this.rod(q, t, 0.14, 0.14, BARK, 6); this.rod(V.lerp(q, t, 0.3), V.add(V.lerp(q, t, 0.3), [0, 0.07, 0]), 0.2, 0.05, SNOWC, 0); }
  }
  // сугробы и камни под снегом
  for (let i = 0; i < 34; i++) { const p = ring(r(10.6, 18), r(0, TAU)); this.put('sph', [p[0], 0, p[2]], r(0, 6), 0, 0, r(1.4, 4), r(0.4, 0.9), r(1, 2.5), SNOWC, 0); }
  for (let i = 0; i < 24; i++) { const p = ring(r(9.8, 13), r(0, TAU)), s = r(0.5, 1.6); this.put('sph', [p[0], s * 0.25, p[2]], r(0, 6), 0, 0, s * 1.2, s * 0.7, s, [0.3, 0.31, 0.36], 0); this.put('sph', [p[0], s * 0.5, p[2]], 0, 0, 0, s * 0.95, s * 0.22, s * 0.8, SNOWC, 0); }
  // павшие: синие и красные, часть в латах
  const bad = (x, z) => Math.hypot(x, z + 2) < 1.9 || Math.hypot(x, z - 1.9) < 1.9 || (Math.abs(x) < 1.0 && z > -3 && z < 3);
  let placed = 0;
  for (let tries = 0; tries < 80 && placed < 17; tries++) {
    const p = ring(r(3.6, 10.4), r(0, TAU)); if (bad(p[0], p[2])) continue;
    this.corpse(p[0], p[2], r(0, 6), rng() < 0.5 ? BLUE : RED, rng() < 0.45, r); placed++;
    if (rng() < 0.5) this.swordInSnow(p[0] + r(-1.3, 1.3), p[2] + r(-1.3, 1.3), r(-0.4, 0.4), r);
    if (rng() < 0.35) this.shieldOnGround(p[0] + r(-1.5, 1.5), p[2] + r(-1.5, 1.5), rng() < 0.5 ? BLUE : RED, r);
  }
  for (let i = 0; i < 6; i++) { const p = ring(r(4.5, 10), r(0, TAU)); if (!bad(p[0], p[2])) this.arrows(p[0], p[2], 5 + (rng() * 5 | 0), r); }
  // повозки, лошадь, костры, знамёна
  this.wagon(...[ring(10.6, 1.35)[0], ring(10.6, 1.35)[2]], Math.atan2(-Math.cos(1.35), -Math.sin(1.35)) + 0.5, r);
  this.wagon(ring(11.2, 3.0)[0], ring(11.2, 3.0)[2], 1.2, r);
  this.wagon(ring(11.4, 5.2)[0], ring(11.4, 5.2)[2], 4.0, r);
  this.horse(ring(8.7, 1.95)[0], ring(8.7, 1.95)[2], 2.2); this.horse(ring(9.2, 4.6)[0], ring(9.2, 4.6)[2], 0.4);
  [[9.4, 0.95], [9.6, 2.35], [9.0, 5.7]].forEach((c, i) => this.campfire(ring(c[0], c[1])[0], ring(c[0], c[1])[2], i, r));
  [[10.6, 1.62, BLUE], [10.2, 0.4, RED], [10.4, 2.7, BLUE], [10.4, 4.4, RED], [10.0, 5.2, BLUE]].forEach(b => this.banner(ring(b[0], b[1])[0], ring(b[0], b[1])[2], r(0, 6), b[2], r));
  // снегопад
  for (let i = 0; i < 280; i++) this.addAmb({ kind: 'snow', pos: [r(-17, 17), r(0, 10), r(-17, 17)], v: r(0.5, 1.1), s: r(0, 9), cx: 0, cz: 0, col: [1, 1, 1], size: r(1.1, 1.9), max: 1, life: 1 });
  this.lightDefs.push({ pos: [0, 6, 0], col: [0.3, 0.32, 0.42], rad: 18, ph: 0, ember: true });
};

