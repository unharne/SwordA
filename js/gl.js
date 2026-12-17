'use strict';
/* SwordA — рендерер WebGL2 в стиле PS1: низкое разрешение, дрожание вершин, дизеринг, туман */
const VS = `#version 300 es
in vec3 aPos; in vec3 aNor; in vec3 aCol; in vec2 aME;
uniform mat4 uVP; uniform mat4 uModel; uniform vec2 uRes; uniform int uBaked; uniform vec3 uColor; uniform int uMat; uniform float uEmis;
out vec3 vWorld; out vec3 vNor; out float vDepth; out vec3 vColor; flat out int vMat; out float vEmis;
void main(){
  vColor = uBaked == 1 ? aCol : uColor; vMat = uBaked == 1 ? int(aME.x + 0.5) : uMat; vEmis = uBaked == 1 ? aME.y : uEmis;
  vec4 w = uModel * vec4(aPos,1.0);
  vWorld = w.xyz;
  vNor = normalize(mat3(uModel) * aNor);
  vec4 p = uVP * w;
  vec2 g = uRes * 0.5;
  p.xy = floor(p.xy / p.w * g + 0.5) / g * p.w;   // PS1-подобная привязка к сетке
  vDepth = p.w;
  gl_Position = p;
}`;

const FS = `#version 300 es
precision highp float;
in vec3 vWorld; in vec3 vNor; in float vDepth;
in vec3 vColor; flat in int vMat; in float vEmis; uniform vec3 uCam; uniform float uTime;
uniform vec3 uLPos[8]; uniform vec3 uLCol[8]; uniform float uLRad[8];
uniform vec3 uFog; uniform float uFogD; uniform float uFlash;
uniform int uSky; uniform vec3 uAmbLo; uniform vec3 uAmbHi; uniform vec3 uMoonC; uniform vec3 uMoonD;
out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float bayer(vec2 p){
  ivec2 q = ivec2(mod(p, 4.0));
  int i = q.x + q.y * 4;
  float m[16] = float[16](0.,8.,2.,10., 12.,4.,14.,6., 3.,11.,1.,9., 15.,7.,13.,5.);
  return m[i] / 16.0;
}
vec3 sky(vec3 d){
  float h = clamp(d.y, -0.2, 1.0);
  if(uSky == 1){          // лунная поляна: глубокая синева, большая луна с ореолом, мазки как на картине
    vec3 c = mix(vec3(0.09,0.17,0.36), vec3(0.01,0.03,0.12), pow(clamp(h,0.,1.), 0.55));
    float m = dot(d, normalize(uMoonD));
    float sw = sin(atan(d.z,d.x)*7.0 + d.y*25.0) * 0.5 + 0.5;
    c += vec3(0.02,0.04,0.09) * sw * (1.0 - clamp(h,0.,1.));
    c += vec3(0.14,0.17,0.30) * smoothstep(0.93, 0.994, m) * (0.7 + 0.3*sw);
    if(m > 0.9935) c = vec3(0.98,0.93,0.72) * (0.82 + 0.18*hash(floor(d.xz*220.0 + d.y*90.0)));
    vec2 sp = floor(vec2(atan(d.z,d.x)*80.0, d.y*160.0));
    float tw = hash(sp);
    if(tw > 0.988 && d.y > 0.06) c += vec3(0.75,0.8,1.0) * (0.5 + 0.5*step(0.5, fract(tw*50.0 + uTime*0.6)));
    return c;
  }
  if(uSky == 2){          // зимний рассвет: низкие серые тучи, тусклое солнце
    vec3 c = mix(vec3(0.60,0.60,0.68), vec3(0.30,0.32,0.42), pow(clamp(h,0.,1.), 0.45));
    float s = max(dot(d, normalize(uMoonD)), 0.0);
    c += vec3(0.55,0.38,0.28) * pow(s, 18.0) * 0.9 + vec3(0.9,0.75,0.55) * pow(s, 220.0);
    c *= 0.84 + 0.28 * hash(floor(vec2(atan(d.z,d.x)*5.0, d.y*16.0)));
    return c;
  }
  vec3 c = mix(vec3(0.10,0.07,0.14), vec3(0.015,0.015,0.045), pow(clamp(h,0.,1.), 0.5));
  vec3 md = normalize(vec3(-0.35, 0.55, 0.75));
  float m = dot(d, md);
  if(m > 0.9965) c = vec3(0.85,0.85,0.78) * (0.85 + 0.15*hash(floor(d.xz*300.0)));
  else if(m > 0.985) c += vec3(0.16,0.14,0.22) * (m-0.985) / 0.0115 * 3.0;
  vec2 sp = floor(vec2(atan(d.z,d.x)*60.0, d.y*120.0));
  if(hash(sp) > 0.992 && d.y > 0.05) c += vec3(0.6);
  return c;
}
void main(){
  vec3 n = normalize(vNor);
  vec3 base = vColor; vec3 glowAdd = vec3(0.0);
  vec3 V = normalize(uCam - vWorld);
  if(vMat == 5){
    vec3 c = sky(normalize(vWorld - uCam));
    o = vec4(floor(c*24.0+0.5)/24.0, 1.0); return;
  }
  if(vMat == 1){            // каменные плиты пола + руны
    vec2 p = vWorld.xz * 0.9; vec2 id = floor(p); vec2 f = fract(p);
    base *= 0.70 + 0.45 * hash(id);
    float e = step(f.x, 0.07) + step(f.y, 0.07);
    base *= 1.0 - 0.5 * min(e, 1.0);
    base *= 0.92 + 0.16 * hash(floor(vWorld.xz * 7.0));
    float r = length(vWorld.xz);
    float ring = step(abs(r - 1.6), 0.05) + step(abs(r - 3.4), 0.04) + step(abs(r - 9.3), 0.07);
    float ang = atan(vWorld.z, vWorld.x);
    float spokes = step(r, 3.4) * step(1.6, r) * step(fract(ang * 12.0 / 6.2832), 0.05);
    base = mix(base, vec3(0.55,0.08,0.06), min(ring + spokes, 1.0));
    base += vec3(0.5,0.05,0.03) * min(ring + spokes, 1.0) * (0.3 + 0.2*sin(uTime*2.0));
  } else if(vMat == 2){     // кирпич / тёсаный камень
    vec3 t = cross(vec3(0.,1.,0.), n);
    float u = dot(vWorld, t) * 1.0; float v = vWorld.y * 1.6;
    float row = floor(v); u += mod(row, 2.0) * 0.5;
    vec2 f = vec2(fract(u * 0.8), fract(v));
    float e = step(f.x, 0.06) + step(f.y, 0.09);
    base *= (0.72 + 0.4 * hash(vec2(floor(u*0.8), row))) * (1.0 - 0.5 * min(e,1.0));
    base *= 0.9 + 0.2 * hash(floor(vec2(u, v) * 6.0));
  } else if(vMat == 7){     // трава и цветы
    vec2 q = vWorld.xz; float r = length(q);
    base *= 0.62 + 0.55 * hash(floor(q * 5.0));
    base.g *= 0.9 + 0.2 * hash(floor(vec2(q.x * 24.0, q.y * 4.0)));
    float worn = (1.0 - smoothstep(4.0, 9.8, r)) * 0.5 * hash(floor(q * 1.5) + 7.0);
    base = mix(base, vec3(0.20,0.17,0.12), worn);
    float f2 = hash(floor(q * 11.0) + 3.0), f3 = hash(floor(q * 11.0) + 9.0);
    if(f2 > 0.982 && r > 1.5){ base = f3 > 0.45 ? vec3(0.35,0.5,1.0) : vec3(0.95,0.85,0.3); glowAdd = base * 0.3; }
  } else if(vMat == 8){     // снег и растоптанная земля
    vec2 q = vWorld.xz; float r = length(q);
    base *= 0.9 + 0.14 * hash(floor(q * 4.0));
    float n1 = hash(floor(q * 1.7) + 2.0), n2 = hash(floor(q * 5.0) + 5.0);
    float mud = smoothstep(0.6, 0.9, n1) * (1.0 - smoothstep(2.0, 9.6, r)) * (0.5 + 0.5 * n2);
    base = mix(base, vec3(0.30,0.24,0.20), mud * 0.85);
    base *= 1.0 - 0.1 * step(0.93, hash(floor(q * 30.0) + 1.0)) * (1.0 - mud);
    if(hash(floor(q * 14.0) + 11.0) > 0.996) glowAdd = vec3(0.3);
  } else if(vMat == 6){     // дерево / солома
    base *= 0.8 + 0.3 * hash(floor(vec2(vWorld.y * 9.0, (vWorld.x + vWorld.z) * 3.0)));
  } else {
    base *= 0.93 + 0.14 * hash(floor(vWorld.xy * 12.0) + floor(vWorld.z * 12.0));
  }
  vec3 amb = mix(uAmbLo, uAmbHi, n.y * 0.5 + 0.5);
  vec3 lit = amb;
  lit += uMoonC * max(dot(n, normalize(uMoonD)), 0.0);
  vec3 spec = vec3(0.0);
  for(int i = 0; i < 8; i++){
    vec3 L = uLPos[i] - vWorld; float d = length(L); L /= max(d, 0.001);
    float k = clamp(1.0 - d / uLRad[i], 0.0, 1.0); k *= k;
    float df = max(dot(n, L), 0.0);
    lit += uLCol[i] * df * k;
    if(vMat == 3){ vec3 H = normalize(L + V); spec += uLCol[i] * pow(max(dot(n,H),0.0), 28.0) * k * 1.4; }
  }
  vec3 col = base * lit + spec + glowAdd;
  if(vMat == 3){ col += vec3(0.02,0.03,0.05) * pow(1.0 - max(dot(n,V),0.0), 3.0) * 4.0; }
  col = mix(col, base * 1.35, clamp(vEmis, 0.0, 1.0));
  col += vec3(1.0,0.6,0.3) * uFlash * 0.0;
  float f = 1.0 - exp(-uFogD * vDepth);
  col = mix(col, uFog, clamp(f, 0.0, 1.0));
  col += (bayer(gl_FragCoord.xy) - 0.5) / 28.0;
  col = floor(col * 28.0 + 0.5) / 28.0;
  o = vec4(col, 1.0);
}`;

const PVS = `#version 300 es
in vec3 aPos; in vec4 aCol; in float aSize;
uniform mat4 uVP; uniform float uScale;
out vec4 vCol;
void main(){
  vec4 p = uVP * vec4(aPos, 1.0);
  gl_Position = p; vCol = aCol;
  gl_PointSize = clamp(aSize * uScale * 0.012 / max(p.w, 0.3), 1.5, 14.0);
}`;
const PFS = `#version 300 es
precision mediump float;
in vec4 vCol; out vec4 o;
void main(){ o = vCol; }`;

function buildCube() {
  const P = [], N = [];
  const faces = [
    [[1,0,0], [[.5,-.5,-.5],[.5,.5,-.5],[.5,.5,.5],[.5,-.5,.5]]],
    [[-1,0,0], [[-.5,-.5,.5],[-.5,.5,.5],[-.5,.5,-.5],[-.5,-.5,-.5]]],
    [[0,1,0], [[-.5,.5,-.5],[-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5]]],
    [[0,-1,0], [[-.5,-.5,.5],[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5]]],
    [[0,0,1], [[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]]],
    [[0,0,-1], [[.5,-.5,-.5],[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5]]],
  ];
  for (const [n, q] of faces) for (const i of [0,1,2,0,2,3]) { P.push(...q[i]); N.push(...n); }
  return { P, N };
}
function buildCylinder(n, caps = true, topR = 1) {
  const P = [], N = [];
  for (let i = 0; i < n; i++) {
    const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, am = (a0 + a1) / 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const nn = [Math.cos(am), 0, Math.sin(am)];
    const q = [[c0, -.5, s0], [c1, -.5, s1], [c1 * topR, .5, s1 * topR], [c0 * topR, .5, s0 * topR]];
    for (const k of [0, 2, 1, 0, 3, 2]) { P.push(...q[k]); N.push(...nn); }
    if (caps) {
      if (topR > 0) { P.push(0, .5, 0, c1 * topR, .5, s1 * topR, c0 * topR, .5, s0 * topR); for (let k = 0; k < 3; k++) N.push(0, 1, 0); }
      P.push(0, -.5, 0, c0, -.5, s0, c1, -.5, s1); for (let k = 0; k < 3; k++) N.push(0, -1, 0);
    }
  }
  return { P, N };
}

function buildSphere(seg, rings) {
  const P = [], N = [];
  const pt = (f, t) => [Math.sin(f) * Math.cos(t) * 0.5, Math.cos(f) * 0.5, Math.sin(f) * Math.sin(t) * 0.5];
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
    const f0 = i / rings * Math.PI, f1 = (i + 1) / rings * Math.PI, t0 = j / seg * TAU, t1 = (j + 1) / seg * TAU;
    const a = pt(f0, t0), b = pt(f0, t1), c = pt(f1, t1), d = pt(f1, t0);
    for (const q of [a, b, c, a, c, d]) { P.push(...q); N.push(q[0] * 2, q[1] * 2, q[2] * 2); }
  }
  return { P, N };
}

class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 недоступен');
    this.prog = this.link(VS, FS);
    this.pprog = this.link(PVS, PFS);
    const U = {};
    for (const n of ['uVP','uModel','uRes','uColor','uMat','uEmis','uBaked','uCam','uTime','uFog','uFogD','uFlash','uLPos','uLCol','uLRad','uSky','uAmbLo','uAmbHi','uMoonC','uMoonD'])
      U[n] = gl.getUniformLocation(this.prog, n);
    this.U = U;
    this.PU = { uVP: gl.getUniformLocation(this.pprog, 'uVP'), uScale: gl.getUniformLocation(this.pprog, 'uScale') };
    this.mesh = {
      cube: this.makeMesh(buildCube()),
      cyl8: this.makeMesh(buildCylinder(8)),
      cyl6: this.makeMesh(buildCylinder(6)),
      cyl16: this.makeMesh(buildCylinder(20)),
      cone4: this.makeMesh(buildCylinder(4, true, 0)),
      cone6: this.makeMesh(buildCylinder(6, true, 0)),
      sph: this.makeMesh(buildSphere(9, 6)),
    };
    // частицы
    this.pvao = gl.createVertexArray(); this.pbuf = gl.createBuffer();
    gl.bindVertexArray(this.pvao); gl.bindBuffer(gl.ARRAY_BUFFER, this.pbuf);
    gl.bufferData(gl.ARRAY_BUFFER, 4096 * 8 * 4, gl.DYNAMIC_DRAW);
    const pl = n => gl.getAttribLocation(this.pprog, n);
    gl.enableVertexAttribArray(pl('aPos')); gl.vertexAttribPointer(pl('aPos'), 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(pl('aCol')); gl.vertexAttribPointer(pl('aCol'), 4, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(pl('aSize')); gl.vertexAttribPointer(pl('aSize'), 1, gl.FLOAT, false, 32, 28);
    gl.bindVertexArray(null);
    this.lights = { pos: new Float32Array(24), col: new Float32Array(24), rad: new Float32Array(8) };
    this.env = { sky: 0, fog: [0.05, 0.045, 0.08], fogD: 0.032, ambLo: [0.07, 0.06, 0.10], ambHi: [0.14, 0.15, 0.24], moonC: [0.10, 0.13, 0.26], moonD: [-0.35, 0.55, 0.75] };
    this.fog = this.env.fog; this.fogD = this.env.fogD;
    this.lineH = 240; this.time = 0; this.drawCalls = 0;
    this.vp = M4.ident(); this.cam = [0, 2, 5];
    this.resize();
  }
  link(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }
  makeMesh(g) {
    const gl = this.gl, data = new Float32Array(g.P.length * 2);
    for (let i = 0; i < g.P.length / 3; i++) { data.set(g.P.slice(i * 3, i * 3 + 3), i * 6); data.set(g.N.slice(i * 3, i * 3 + 3), i * 6 + 3); }
    const vao = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const a = gl.getAttribLocation(this.prog, 'aPos'), b = gl.getAttribLocation(this.prog, 'aNor');
    gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(b); gl.vertexAttribPointer(b, 3, gl.FLOAT, false, 24, 12);
    gl.bindVertexArray(null);
    return { vao, count: g.P.length / 3, g };
  }
  resize() {
    const c = this.canvas, aspect = Math.max(1.2, Math.min(2.4, innerWidth / Math.max(1, innerHeight)));
    const h = this.lineH, w = Math.round(h * aspect);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.aspect = w / h;
  }
  setEnv(e) { if (e) { this.env = e; this.fog = e.fog; this.fogD = e.fogD; } }
  setLights(list) {
    const L = this.lights; L.pos.fill(0); L.col.fill(0); L.rad.fill(0.001);
    list.slice(0, 8).forEach((l, i) => { L.pos.set(l.pos, i * 3); L.col.set(l.col, i * 3); L.rad[i] = l.rad; });
  }
  begin(eye, at, fov, time, up, near) {
    const gl = this.gl;
    this.time = time; this.cam = eye; this.drawCalls = 0;
    const proj = M4.persp(fov, this.aspect, near || 0.1, 260);
    this.vp = M4.mul(proj, M4.lookAt(eye, at, up || [0, 1, 0]));
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(...this.fog, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    gl.useProgram(this.prog);
    const U = this.U; gl.uniform1i(U.uBaked, 0);
    gl.uniformMatrix4fv(U.uVP, false, this.vp);
    gl.uniform2f(U.uRes, this.canvas.width, this.canvas.height);
    gl.uniform3fv(U.uCam, eye); gl.uniform1f(U.uTime, time);
    gl.uniform3fv(U.uFog, this.fog); gl.uniform1f(U.uFogD, this.fogD); gl.uniform1f(U.uFlash, 0);
    const E = this.env; gl.uniform1i(U.uSky, E.sky); gl.uniform3fv(U.uAmbLo, E.ambLo); gl.uniform3fv(U.uAmbHi, E.ambHi); gl.uniform3fv(U.uMoonC, E.moonC); gl.uniform3fv(U.uMoonD, E.moonD);
    gl.uniform3fv(U.uLPos, this.lights.pos); gl.uniform3fv(U.uLCol, this.lights.col); gl.uniform1fv(U.uLRad, this.lights.rad);
  }
  drawSky() {
    const gl = this.gl;
    gl.depthMask(false); gl.disable(gl.CULL_FACE);
    const m = M4.basis(this.cam, [1,0,0], [0,1,0], [0,0,1], 200, 200, 200);
    this.draw('cube', m, [1,1,1], 5, 0);
    gl.depthMask(true); gl.enable(gl.CULL_FACE);
  }
  // запекание статичных предметов мира в один буфер: тысячи вызовов отрисовки превращаются в один
  bake(items) {
    const gl = this.gl; let nv = 0;
    for (const it of items) nv += this.mesh[it.mesh].count;
    const data = new Float32Array(nv * 11); let o = 0;
    for (const it of items) {
      const m = it.model, P = this.mesh[it.mesh].g.P, N = this.mesh[it.mesh].g.N, c = it.color;
      for (let i = 0; i < P.length; i += 3) {
        const x = P[i], y = P[i + 1], z = P[i + 2], nx = N[i], ny = N[i + 1], nz = N[i + 2];
        let ax = m[0] * nx + m[4] * ny + m[8] * nz, ay = m[1] * nx + m[5] * ny + m[9] * nz, az = m[2] * nx + m[6] * ny + m[10] * nz;
        const l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l;
        data[o++] = m[0] * x + m[4] * y + m[8] * z + m[12]; data[o++] = m[1] * x + m[5] * y + m[9] * z + m[13]; data[o++] = m[2] * x + m[6] * y + m[10] * z + m[14];
        data[o++] = ax; data[o++] = ay; data[o++] = az; data[o++] = c[0]; data[o++] = c[1]; data[o++] = c[2]; data[o++] = it.mat || 0; data[o++] = it.emis || 0;
      }
    }
    const vao = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const at = (n, sz, off) => { const a = gl.getAttribLocation(this.prog, n); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, sz, gl.FLOAT, false, 44, off); };
    at('aPos', 3, 0); at('aNor', 3, 12); at('aCol', 3, 24); at('aME', 2, 36);
    gl.bindVertexArray(null);
    return { vao, count: nv };
  }
  drawBaked(b) {
    const gl = this.gl;
    gl.uniform1i(this.U.uBaked, 1); gl.uniformMatrix4fv(this.U.uModel, false, M4.ident());
    gl.bindVertexArray(b.vao); gl.drawArrays(gl.TRIANGLES, 0, b.count); this.drawCalls++;
    gl.uniform1i(this.U.uBaked, 0);
  }
  // mat: 0 обычный, 1 пол, 2 кирпич, 3 металл, 6 дерево/солома
  draw(meshName, model, color, mat = 0, emis = 0) {
    const gl = this.gl, m = this.mesh[meshName];
    gl.uniformMatrix4fv(this.U.uModel, false, model);
    gl.uniform3f(this.U.uColor, color[0], color[1], color[2]);
    gl.uniform1i(this.U.uMat, mat); gl.uniform1f(this.U.uEmis, emis);
    gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.count);
    this.drawCalls++;
  }
  // коробка по базису / между двумя точками
  box(center, fr, sx, sy, sz, color, mat = 0, emis = 0, mesh = 'cube') {
    this.draw(mesh, M4.basis(center, fr.x, fr.y, fr.z, sx, sy, sz), color, mat, emis);
  }
  limb(a, b, w, h, color, hint, mat = 0, mesh = 'cube') {
    const d = V.sub(b, a), len = V.len(d);
    if (len < 1e-4) return;
    const fr = frameZ(d, hint || [0, 1, 0]);
    this.box(V.mul(V.add(a, b), 0.5), fr, w, h, len, color, mat, 0, mesh);
  }
  drawParticles(list, list2) {
    const n1 = list.length, n2 = list2 ? list2.length : 0, n = Math.min(n1 + n2, 4096);
    if (!n) return;
    const gl = this.gl, buf = this.pdata || (this.pdata = new Float32Array(4096 * 8));
    for (let i = 0; i < n; i++) {
      const p = i < n1 ? list[i] : list2[i - n1], o = i * 8, a = Math.min(1, p.life / p.max * 2);
      buf[o] = p.pos[0]; buf[o+1] = p.pos[1]; buf[o+2] = p.pos[2];
      buf[o+3] = p.col[0]; buf[o+4] = p.col[1]; buf[o+5] = p.col[2]; buf[o+6] = a; buf[o+7] = p.size;
    }
    gl.useProgram(this.pprog);
    gl.uniformMatrix4fv(this.PU.uVP, false, this.vp);
    gl.uniform1f(this.PU.uScale, this.canvas.height * 0.9);
    gl.bindVertexArray(this.pvao); gl.bindBuffer(gl.ARRAY_BUFFER, this.pbuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf, 0, n * 8);
    gl.drawArrays(gl.POINTS, 0, n);
    gl.bindVertexArray(null);
    gl.useProgram(this.prog);
  }
}
if (typeof module !== 'undefined') module.exports = { Renderer };
