'use strict';
/* SwordA — математика: векторы, матрицы, IK, утилиты */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeIn = t => { t = clamp(t, 0, 1); return t * t * t; };
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const pick = arr => arr[(Math.random() * arr.length) | 0];
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  madd: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
};

const M4 = {
  ident() { return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]); },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  },
  persp(fov, asp, n, f) {
    const t = 1 / Math.tan(fov / 2), o = new Float32Array(16);
    o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f);
    return o;
  },
  lookAt(e, at, up) {
    const z = V.norm(V.sub(e, at)), x = V.norm(V.cross(up, z)), y = V.cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
      -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]);
  },
  // матрица из базиса: колонки x*sx, y*sy, z*sz, позиция p
  basis(p, x, y, z, sx = 1, sy = 1, sz = 1) {
    return new Float32Array([x[0]*sx, x[1]*sx, x[2]*sx, 0, y[0]*sy, y[1]*sy, y[2]*sy, 0,
      z[0]*sz, z[1]*sz, z[2]*sz, 0, p[0], p[1], p[2], 1]);
  },
  rotY(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]); },
  rotX(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]); },
  rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1]); },
  trans(p) { const m = M4.ident(); m[12] = p[0]; m[13] = p[1]; m[14] = p[2]; return m; },
  point(m, p) { return [m[0]*p[0] + m[4]*p[1] + m[8]*p[2] + m[12], m[1]*p[0] + m[5]*p[1] + m[9]*p[2] + m[13], m[2]*p[0] + m[6]*p[1] + m[10]*p[2] + m[14]]; },
  dir(m, p) { return [m[0]*p[0] + m[4]*p[1] + m[8]*p[2], m[1]*p[0] + m[5]*p[1] + m[9]*p[2], m[2]*p[0] + m[6]*p[1] + m[10]*p[2]]; },
};

// Ортонормированный базис, ось Z вдоль dir
function frameZ(dir, hint) {
  const z = V.norm(dir);
  let x = V.cross(hint, z);
  if (V.len(x) < 1e-4) x = V.cross([1, 0, 0], z);
  x = V.norm(x);
  return { x, y: V.cross(z, x), z };
}

// Двухзвенный IK: возвращает позицию сустава (локоть/колено)
function ik2(root, target, l1, l2, hint) {
  const to = V.sub(target, root);
  let d = V.len(to);
  const dir = d > 1e-5 ? V.mul(to, 1 / d) : [0, 0, 1];
  d = clamp(d, Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.005);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  let perp = V.sub(hint, V.mul(dir, V.dot(hint, dir)));
  if (V.len(perp) < 1e-4) perp = [0, 1, 0];
  perp = V.norm(perp);
  return { joint: V.add(V.add(root, V.mul(dir, a)), V.mul(perp, h)), end: V.add(root, V.mul(dir, d)) };
}

// Октанты: 0=E(вправо) 1=NE 2=N(вверх) 3=NW 4=W 5=SW 6=S(вниз) 7=SE
const octOf = (x, y) => ((Math.round(Math.atan2(y, x) / (Math.PI / 4)) % 8) + 8) % 8;
const octVec = i => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)];
const octDist = (a, b) => { const d = Math.abs(a - b) % 8; return Math.min(d, 8 - d); };

if (typeof module !== 'undefined') module.exports = { TAU, clamp, lerp, damp, smooth, easeOut, easeIn, rnd, pick, angDiff, V, M4, frameZ, ik2, octOf, octVec, octDist };
