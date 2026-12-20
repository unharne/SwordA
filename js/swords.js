'use strict';
/* SwordA — мечи: внешний вид клинка, след взмаха, «дыхание» клинка и эффекты попаданий (только косметика, баланс не меняется) */
const SWORDS = [
  { id: 'steel', name: 'Стандартный меч', fx: 'Чистая сталь', hit: 'Белые искры',
    desc: 'Простой солдатский клинок. Без чудес — честная сталь.',
    blade: [0.8, 0.83, 0.9], edge: [0.55, 0.58, 0.65], glow: 0.25, metal: true, guard: [0.55, 0.45, 0.2], gem: null, gw: 1, bw: 1,
    trail: { col: [0.8, 0.85, 1], n: 1, size: 2.2, life: 0.13, vy: 0, g: 0, jit: 0 }, aura: null, flash: [2.2, 1.5, 0.8] },
  { id: 'ember', name: 'Пепел', fx: 'Тлеющий клинок', hit: 'Огненный взрыв и искры',
    desc: 'Раскалённое лезвие. С него поднимаются угли, а удар рассыпается языками пламени.',
    blade: [0.5, 0.16, 0.06], edge: [1, 0.6, 0.15], glow: 0.95, guard: [0.22, 0.11, 0.08], gem: [1, 0.4, 0.1], gw: 1.15, bw: 1.1,
    trail: { col: [1, 0.5, 0.12], n: 2, size: 2.6, life: 0.4, vy: 0.9, g: -2, jit: 0.05 },
    aura: { rate: 11, col: [1, 0.45, 0.1], size: 2, life: 1.0, vy: 0.8, g: -1.8, spd: 0.25 }, flash: [2.6, 1.2, 0.35] },
  { id: 'frost', name: 'Иней', fx: 'Морозный клинок', hit: 'Ледяные осколки',
    desc: 'Клинок из вечного льда. За ним тянется снежная пыль, а удар раскалывается стеклом.',
    blade: [0.55, 0.78, 0.93], edge: [0.92, 1, 1], glow: 0.7, guard: [0.33, 0.42, 0.52], gem: [0.5, 0.9, 1], gw: 0.95, bw: 0.95,
    trail: { col: [0.75, 0.95, 1], n: 2, size: 2, life: 0.5, vy: -0.1, g: 1.4, jit: 0.06 },
    aura: { rate: 9, col: [0.85, 0.97, 1], size: 1.7, life: 1.3, vy: -0.1, g: 0.7, spd: 0.2 }, flash: [0.7, 1.3, 2.4] },
  { id: 'storm', name: 'Гроза', fx: 'Грозовой клинок', hit: 'Разряды молний',
    desc: 'Сталь, насквозь пропитанная грозой. По лезвию пляшут разряды, удар бьёт молнией.',
    blade: [0.3, 0.32, 0.58], edge: [0.78, 0.82, 1], glow: 1, guard: [0.18, 0.18, 0.3], gem: [0.75, 0.55, 1], gw: 1.05, bw: 1,
    trail: { col: [0.72, 0.78, 1], n: 3, size: 2.3, life: 0.12, vy: 0, g: 0, jit: 0.28 },
    aura: { rate: 16, col: [0.8, 0.85, 1], size: 2.2, life: 0.14, vy: 0, g: 0, spd: 1.6 }, flash: [1.2, 1.3, 3] },
  { id: 'thirst', name: 'Жажда', fx: 'Кровавый клинок', hit: 'Багровый туман и кровь',
    desc: 'Тёмный клинок, который не насытится. С лезвия капает кровь, а каждая рана расцветает алым туманом.',
    blade: [0.24, 0.04, 0.06], edge: [0.9, 0.1, 0.16], glow: 0.6, guard: [0.11, 0.05, 0.05], gem: [0.95, 0.05, 0.1], gw: 1.1, bw: 1.05,
    trail: { col: [0.7, 0.05, 0.1], n: 2, size: 2.8, life: 0.5, vy: -0.3, g: 3, jit: 0.05 },
    aura: { rate: 8, col: [0.65, 0.04, 0.08], size: 2.4, life: 0.9, vy: -0.2, g: 5, spd: 0.1 }, flash: [2.3, 0.3, 0.3] },
  { id: 'dawn', name: 'Рассвет', fx: 'Сияющий клинок', hit: 'Золотая вспышка',
    desc: 'Освящённый меч. Золотые искры вьются вокруг лезвия, а удар вспыхивает светом.',
    blade: [0.96, 0.88, 0.6], edge: [1, 0.98, 0.82], glow: 0.85, guard: [0.78, 0.6, 0.24], gem: [1, 0.92, 0.5], gw: 1.25, bw: 1,
    trail: { col: [1, 0.88, 0.4], n: 2, size: 2, life: 0.65, vy: 0.5, g: -0.9, jit: 0.1 },
    aura: { rate: 12, col: [1, 0.92, 0.5], size: 1.8, life: 1.2, vy: 0.6, g: -0.7, spd: 0.3 }, flash: [2.6, 2.1, 1] },
];

const rgbCss = c => `rgb(${c.map(v => Math.round(Math.min(1, v) * 255)).join(',')})`;
// иконка меча (SVG, диагональ) для списка выбора
function swordSvg(sw, size) {
  const b = rgbCss(sw.blade), e = rgbCss(sw.edge), g = rgbCss(sw.guard), m = sw.gem ? rgbCss(sw.gem) : g;
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" shape-rendering="crispEdges"><g transform="rotate(45 16 16)">` +
    `<rect x="14" y="2" width="4" height="20" fill="${b}"/><rect x="16" y="2" width="1" height="20" fill="${e}"/><rect x="15" y="0" width="2" height="2" fill="${e}"/>` +
    `<rect x="10" y="22" width="12" height="2" fill="${g}"/><rect x="15" y="24" width="2" height="5" fill="#2b1a10"/><rect x="14" y="29" width="4" height="2" fill="${m}"/></g></svg>`;
}
// анимированный предпросмотр на canvas (пиксельный)
class SwordPreview {
  constructor(cv) { this.cv = cv; this.x = cv.getContext('2d'); this.p = []; this.t = 0; this.sw = SWORDS[0]; this.acc = 0; this.hitT = 0; }
  set(sw) { this.sw = sw; this.p.length = 0; this.hitT = 0.6; }
  tick(dt) {
    const sw = this.sw, W = this.cv.width, H = this.cv.height, x = this.x; this.t += dt; this.hitT -= dt;
    x.fillStyle = '#050202'; x.fillRect(0, 0, W, H);
    // клинок по диагонали: от гарды (28,92) к острию (90,30)
    const ax = 30, ay = 92, bx = 92, by = 30, n = 62, sw0 = sw.glow > 0.5 ? sw.blade.map((v, i) => v * 0.55 + sw.edge[i] * 0.45) : sw.blade, ed = sw.edge, pulse = 0.85 + 0.15 * Math.sin(this.t * 4);
    const px = (X, Y, w, c) => { x.fillStyle = c; x.fillRect(Math.round(X), Math.round(Y), w, w); };
    if (sw.glow > 0.5) for (let i = 0; i < n; i += 2) { const k = i / n; x.fillStyle = rgbCss(ed.map(v => v * 0.25 * sw.glow * pulse)); x.fillRect(Math.round(ax + (bx - ax) * k) - 4, Math.round(ay + (by - ay) * k) - 4, 9, 9); }
    for (let i = 0; i < n; i++) { const k = i / n, X = ax + (bx - ax) * k, Y = ay + (by - ay) * k; px(X - 2, Y - 2, 4, rgbCss(sw0)); px(X, Y - 1, 2, rgbCss(ed.map(v => v * (0.8 + 0.2 * pulse)))); }
    for (let i = 0; i < 12; i++) { const k = -i / 62; px(ax + (bx - ax) * k - 1, ay + (by - ay) * k - 1, 3, '#2b1a10'); }
    const gx = ax - 1, gy = ay + 1; for (let i = -9 * sw.gw; i <= 9 * sw.gw; i++) px(gx + i * 0.7, gy + i * 0.7, 3, rgbCss(sw.guard));
    px(ax - 9, ay + 9, 5, rgbCss(sw.gem || sw.guard));
    // «дыхание» клинка и вспышки попаданий
    const a = sw.aura, tr = sw.trail;
    this.acc += dt * ((a ? a.rate : 4) * 1.2 + 14);
    while (this.acc >= 1) {
      this.acc--; const k = 0.35 + Math.random() * 0.65, X = ax + (bx - ax) * k, Y = ay + (by - ay) * k, q = a || tr;
      const spd = (a ? a.spd : 0.3) * 40, vy = (q.vy || 0) * -22;
      this.p.push({ x: X, y: Y, vx: (Math.random() - 0.5) * spd, vy: vy + (Math.random() - 0.5) * spd * 0.8, g: (q.g || 0) * 8, c: q.col, life: Math.min(1.4, (q.life || 0.5) * 1.4), max: 1, s: 2 + (Math.random() < 0.3 ? 1 : 0) });
    }
    if (this.hitT <= -1.6) { this.hitT = 0; this.burst(76 + Math.random() * 12, 40 + Math.random() * 14); }
    for (let i = this.p.length - 1; i >= 0; i--) {
      const q = this.p[i]; q.life -= dt; if (q.life <= 0) { this.p.splice(i, 1); continue; }
      q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      const al = Math.min(1, q.life / (q.max * 0.5)); px(q.x, q.y, q.s, rgbCss(q.c.map(v => v * (0.3 + 0.7 * al))));
    }
  }
  burst(X, Y) {
    const sw = this.sw, c = sw.edge; for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, s = 20 + Math.random() * 60; this.p.push({ x: X, y: Y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: sw.id === 'ember' || sw.id === 'dawn' ? -30 : 90, c: i % 3 ? (sw.trail.col) : c, life: 0.5 + Math.random() * 0.7, max: 1, s: 2 + (i % 4 === 0 ? 1 : 0) }); }
  }
}
if (typeof module !== 'undefined') module.exports = { SWORDS, swordSvg, SwordPreview };
