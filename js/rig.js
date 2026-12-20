'use strict';
/* SwordA — позы меча, скелет бойца (IK рук и ног) и отрисовка фигуры из низкополигональных блоков */
const S_SH = [0.12, 1.42, 0.1];

function guardPoseFor(g) {
  const v = octVec(g), gx = v[0], gy = v[1];
  let a = [gy, -gx];
  if (Math.abs(a[0]) < 0.02) a = gx > 0 ? [0, -1] : [0, 1]; else if (a[0] > 0) a = [-a[0], -a[1]];
  const c = [0.05 + gx * 0.34, 1.42 + gy * 0.32];
  return { h: [c[0] - a[0] * 0.5, c[1] - a[1] * 0.5, 0.42], d: V.norm([a[0], a[1], 0.28]) };
}
function cutPose(oct, alpha, r, lift, tilt) {
  const t = octVec(oct), ca = Math.cos(alpha), sa = Math.sin(alpha), b = alpha * 0.75, sb = Math.sin(b), cb = Math.cos(b);
  return { h: [S_SH[0] + r * t[0] * sb, S_SH[1] + r * t[1] * sb + lift, S_SH[2] + r * cb], d: V.norm([t[0] * sa, t[1] * sa + tilt, ca]) };
}
const ZONE_Y = { head: 1.62, torso: 1.25, arm: 1.3, leg: 0.55 };
const DEG = Math.PI / 180;

const Rig = {
  initRig() {
    const s = STANCES[this.stance]; this.ph = s.h.slice(); this.pd = s.d.slice(); this.from = { h: this.ph.slice(), d: this.pd.slice() };
    this._ps = ''; this.tw = 0; this.crouch = 0; this.tilt = 0; this.sway = 0; this.rg = null;
  },
  poseTarget() {
    const st = this.stc, S = this.state;
    if (S === 'windup') {
      const a = this.atk, ch = clamp((this.wt - this.windMin()) / 0.5, 0, 1);
      if (a.thrust) {
        const ay = ZONE_Y[this.thrustZone()];
        return { h: [0.22, 1.25 + (ay - 1.3) * 0.2, 0.1 - 0.06 * ch], d: V.norm([-0.06, (ay - 1.3) / 1.7, 1]), rate: 15 };
      }
      const p = cutPose(a.oct, -(92 + 32 * ch) * DEG, 0.5 + 0.1 * ch, 0, 0.0);
      return { h: p.h, d: p.d, rate: 14 };
    }
    if (S === 'strike') {
      const A = this.attack, u = clamp(this.st / A.dur, 0, 1), chg = (A.power - 0.74) / 0.48;
      if (A.thrust) {
        const ay = ZONE_Y[A.zone];
        const ext = u < 0.5 ? easeOut(u / 0.5) : 1 - easeOut((u - 0.5) / 0.5) * 0.45;
        const h = [lerp(0.22, 0.12, ext), 1.25 + (ay - 1.3) * 0.55 * ext, lerp(0.1, 0.78, ext)];
        return { h, d: V.norm([-0.06 * (1 - ext), (ay - h[1]) / 1.55, 1]), exact: true, blend: 0.08 };
      }
      const aw = -(92 + 32 * chg) * DEG, ai = 8 * DEG, af = 112 * DEG, ty = ZONE_Y[A.zone] - 1.35;
      let al, bump = Math.sin(clamp(u, 0, 1) * Math.PI);
      if (u < 0.5) al = lerp(aw, ai, Math.pow(u / 0.5, 1.5)); else al = lerp(ai, af, easeOut((u - 0.5) / 0.5));
      const p = cutPose(A.oct, al, 0.5 + 0.1 * chg, ty * 0.5 * bump, ty * 0.25 * bump);
      return { h: p.h, d: p.d, exact: true, blend: 0.09 };
    }
    if (S === 'guard') { const g = guardPoseFor(this.gOct); return { h: g.h, d: g.d, rate: this.gChange < 0.3 ? 16 : 12 }; }
    if (S === 'stagger') return { h: [0.5, 1.15, 0.2], d: V.norm([0.6, -0.25, 0.5]), rate: 18 };
    if (S === 'dead') return { h: [0.45, 0.35, 0.3], d: V.norm([0.7, -0.2, 0.6]), rate: 6 };
    const bob = Math.sin(this.time * 2.2) * 0.012;
    return { h: [st.h[0], st.h[1] + bob, st.h[2]], d: st.d, rate: S === 'recover' ? 7 : 10 };
  },
  updatePose(dt) {
    if (this._ps !== this.state) { this._ps = this.state; this.from = { h: this.ph.slice(), d: this.pd.slice() }; }
    const T = this.poseTarget();
    if (T.exact) {
      const w = smooth(this.st / T.blend);
      this.ph = V.lerp(this.from.h, T.h, w); this.pd = V.norm(V.lerp(this.from.d, T.d, w));
    } else {
      const k = 1 - Math.exp(-T.rate * dt);
      this.ph = V.lerp(this.ph, T.h, k); this.pd = V.norm(V.lerp(this.pd, T.d, k));
    }
    const S = this.state; let tw = clamp((this.ph[0] - 0.12) * 0.7, -0.5, 0.5), crouch = 0, lean = 0;
    if (S === 'strike') { const u = this.st / this.attack.dur; lean = 0.28 * Math.sin(clamp(u, 0, 1) * Math.PI); crouch = 0.06 * lean / 0.28; }
    if (S === 'stagger') { lean = -0.25; crouch = 0.05; }
    if (S === 'dodge') { crouch = 0.22; lean = 0.12; }
    if (S === 'guard' && this.gOct >= 5 && this.gOct <= 7) crouch = 0.1;
    if (S === 'recover') lean = 0.1;
    this.tw = damp(this.tw, tw, 14, dt); this.crouch = damp(this.crouch, crouch, 12, dt); this.lean = damp(this.lean, lean, 14, dt);
    this.sway = damp(this.sway, clamp(this.vel[0] * 0.04, -0.2, 0.2), 6, dt);
    this.computeRig();
  },
  // локальные -> мировые (с учётом падения)
  lw(p) {
    if (this.fall > 0) {
      const th = this.fall * 1.45, c = Math.cos(th), s = Math.sin(th);
      p = [p[0], Math.max(0.1, p[1] * c + p[2] * s), p[2] * c - p[1] * s];
    }
    return this.toWorld(p);
  },
  upper(v) {
    const ct = Math.cos(this.tw), st = Math.sin(this.tw), cl = Math.cos(this.lean), sl = Math.sin(this.lean);
    let x = v[0] * ct + v[2] * st, z = -v[0] * st + v[2] * ct, y = v[1];
    const y2 = y * cl - z * sl, z2 = y * sl + z * cl;
    return [x, y2 + 0.98 - this.crouch, z2 + this.lean * 0.5];
  },
  swordGeom(h, d, grip) {
    if (grip === 2) { const G = V.madd(h, d, 0.55), a = V.mul(d, -1); return { G, a, tip: V.madd(G, a, 1.0), pom: V.madd(G, a, -0.27), hr: V.madd(h, d, 0.05), hl: V.madd(h, d, 0.28) }; }
    return { G: h, a: d, tip: V.madd(h, d, 1.0), pom: V.madd(h, d, -0.27), hr: V.madd(h, d, -0.08), hl: grip === 1 ? V.madd(h, d, 0.42) : V.madd(h, d, -0.23) };
  },
  computeRig() {
    const R = {}, ph = this.ph, pd = this.pd, g = this.swordGeom(ph, pd, this.grip);
    R.sg = g;
    R.pelvis = this.lw([0, 0.98 - this.crouch, this.lean * 0.5]);
    R.chest = this.lw(this.upper([0, 0.4, 0])); R.belly = this.lw(this.upper([0, 0.1, 0]));
    R.head = this.lw(this.upper([0, 0.86, 0.03]));
    R.shR = this.lw(this.upper([0.25, 0.6, 0])); R.shL = this.lw(this.upper([-0.25, 0.6, 0]));
    const hR = this.lw(g.hr), hL = this.lw(g.hl);
    const eR = ik2(R.shR, hR, 0.34, 0.34, this.dirWorld([0.55, -0.7, -0.35]));
    const eL = ik2(R.shL, hL, 0.34, 0.34, this.dirWorld([-0.55, -0.7, -0.35]));
    R.elR = eR.joint; R.handR = eR.end; R.elL = eL.joint; R.handL = eL.end;
    // ноги
    const lv = [V.dot([this.vel[0], 0, this.vel[1]], this.right), V.dot([this.vel[0], 0, this.vel[1]], this.fwd)];
    const sp = Math.min(1, Math.hypot(lv[0], lv[1]) / 3), ph0 = this.walk;
    let fR = [0.2, 0, -0.26], fL = [-0.2, 0, 0.3];
    const gait = (o, k) => [Math.sin(ph0 + k) * lv[0] * 0.08, Math.max(0, Math.cos(ph0 + k)) * 0.13 * sp, Math.sin(ph0 + k) * lv[1] * 0.1 + o];
    const gR = gait(0, 0), gL = gait(0, Math.PI);
    fR = [fR[0] + gR[0], fR[1] + gR[1], fR[2] + gR[2]]; fL = [fL[0] + gL[0], fL[1] + gL[1], fL[2] + gL[2]];
    if (this.state === 'strike') { const u = clamp(this.st / this.attack.dur, 0, 1), b = Math.sin(u * Math.PI); fL[2] += 0.42 * b; fR[2] -= 0.05 * b; }
    if (this.state === 'kick') { const b = Math.sin(clamp(this.st / 0.5, 0, 1) * Math.PI); fL = [-0.15, 0.95 * b, 0.3 + 0.7 * b]; }
    if (this.state === 'dodge') { fR[2] -= 0.15; fL[2] += 0.1; }
    const hipR = this.lw([0.12, 0.93 - this.crouch, this.lean * 0.3]), hipL = this.lw([-0.12, 0.93 - this.crouch, this.lean * 0.3]);
    const tR = this.lw(fR), tL = this.lw(fL);
    const kR = ik2(hipR, V.add(tR, [0, 0.07, 0]), 0.47, 0.47, this.dirWorld([0.1, 0, 1])), kL = ik2(hipL, V.add(tL, [0, 0.07, 0]), 0.47, 0.47, this.dirWorld([-0.1, 0, 1]));
    R.hipR = hipR; R.hipL = hipL; R.kneeR = kR.joint; R.kneeL = kL.joint; R.footR = kR.end; R.footL = kL.end;
    R.swTip = this.lw(g.tip); R.swG = this.lw(g.G); R.swPom = this.lw(g.pom); R.swA = this.dirWorld(g.a);
    this.rg = R;
  },
  // ---- Тёмный лорд (по референсу): череп с открытым мозгом, веер шипов воротника, шары-наплечники, плащ с жилами ----
  spike(r, a, b, w, col, mat = 3) {
    const d = V.sub(b, a), len = V.len(d); if (len < 1e-4) return;
    const fr = frameZ(d, [0, 1, 0]); r.draw('cone4', M4.basis(V.mul(V.add(a, b), 0.5), fr.x, fr.z, fr.y, w, len, w), col, mat, 0);
  },
  lordHead(r, R, hf, torsoF, up) {
    const BONE = [0.74, 0.7, 0.62], BRAIN = [0.56, 0.5, 0.5], IRON = [0.06, 0.06, 0.08], H = R.head;
    // череп
    r.box(H, hf, 0.19, 0.22, 0.21, BONE);
    r.box(V.madd(V.add(H, [0, -0.11, 0]), hf.z, 0.03), hf, 0.15, 0.07, 0.17, [0.64, 0.6, 0.53]);          // челюсть
    for (let k = -3; k <= 3; k++) r.box(V.madd(V.add(V.madd(H, hf.x, k * 0.019), [0, -0.085, 0]), hf.z, 0.125), hf, 0.012, 0.03, 0.01, [0.9, 0.87, 0.78]);   // зубы
    for (const sx of [-1, 1]) r.box(V.madd(V.add(V.madd(H, hf.x, 0.05 * sx), [0, 0.02, 0]), hf.z, 0.11), hf, 0.055, 0.02, 0.02, [0.12, 0.1, 0.1]);          // закрытые глаза
    r.box(V.madd(V.add(H, [0, -0.03, 0]), hf.z, 0.115), hf, 0.025, 0.04, 0.02, [0.15, 0.12, 0.12]);                                                  // провал носа
    // мозг
    // веер шипов высокого воротника
    const nb = V.add(R.chest, [0, 0.2, 0]);
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.33, L = 0.62 - Math.abs(i) * 0.05, h = 0.46 + (3 - Math.abs(i)) * 0.07;
      const tip = V.add(V.madd(V.madd(nb, hf.x, Math.sin(a) * L), torsoF.z, -0.12 - Math.abs(i) * 0.03), [0, h * 0.8 + 0.05, 0]);
      const root = V.madd(nb, hf.x, Math.sin(a) * 0.09);
      this.spike(r, V.add(root, [0, 0.0, -0.05]), tip, 0.045, IRON);
    }
    r.box(V.add(V.madd(nb, torsoF.z, -0.06), [0, 0.06, 0]), torsoF, 0.2, 0.14, 0.14, IRON, 3);   // стойка воротника
  },
  lordCloak(r, R, torsoF, capeTop, fw, rt, up, tint) {
    const IRON = [0.05, 0.05, 0.07], CLOAK = [0.035, 0.03, 0.045], sway = Math.sin(this.time * 1.4) * 0.04;
    const sp = Math.hypot(this.vel[0], this.vel[1]);
    // шары-наплечники
    for (const s of [R.shR, R.shL]) {
      r.draw('sph', M4.basis(V.add(s, [0, 0.07, 0]), torsoF.x, torsoF.y, torsoF.z, 0.2, 0.17, 0.2), [0.07, 0.07, 0.1], 3, 0);
      const side = s === R.shR ? 1 : -1;
      this.spike(r, V.add(s, [0, 0.14, 0]), V.add(V.madd(s, torsoF.x, 0.34 * side), [0, 0.04, 0]), 0.05, IRON);
    }
    // рёберные жилы-хлысты, свисающие с плеч и груди, с остриями
    for (let i = 0; i < 6; i++) {
      const k = i - 2.5, top = V.add(V.madd(R.chest, torsoF.x, k * 0.15), [0, 0.12, 0]);
      const bot = V.add(V.madd(V.madd(top, torsoF.x, k * 0.05), torsoF.z, 0.09 + 0.02 * Math.abs(k)), [0, -1.28 + this.fall * 0.7 + Math.sin(this.time * 1.9 + i) * 0.03, 0]);
      r.limb(top, bot, 0.022, 0.018, [0.1, 0.1, 0.13], rt, 3);
      this.spike(r, V.add(bot, [0, 0.12, 0]), V.add(bot, [0, -0.1, 0]), 0.032, [0.45, 0.45, 0.5], 3);
    }
    // рёбра на груди
    for (let k = 0; k < 4; k++) r.box(V.add(V.madd(R.chest, torsoF.z, 0.14), [0, 0.12 - k * 0.075, 0]), torsoF, 0.34 - k * 0.04, 0.02, 0.03, [0.2, 0.2, 0.24], 3);
  },
  render(r) {
    const R = this.rg; if (!R) return;
    if (this.lord) { // Тёмный лорд: вороненая сталь — затемняем весь металл
      const base = r, pr = Object.create(base), S = 1.15, px = this.pos[0], pz = this.pos[2];
      pr.draw = (m, mod0, c, mat = 0, e = 0) => { const mod = new Float32Array(mod0); for (let i = 0; i < 12; i++) mod[i] *= S; mod[12] = px + (mod[12] - px) * S; mod[13] *= S; mod[14] = pz + (mod[14] - pz) * S; return base.draw(m, mod, (mat === 3 && !e) ? [c[0] * 0.3 + 0.012, c[1] * 0.28 + 0.012, c[2] * 0.34 + 0.02] : c, mat, e) };
      r = pr;
    }
    const A = this.armor, col = this.color, up = [0, 1, 0], fw = this.fwd, rt = this.right;
    const L = this.look || {}, k = L.steel || [1, 1, 1], SM = c => [c[0] * k[0], c[1] * k[1], c[2] * k[2]];
    const c1 = L.c1 || col, c2 = L.c2 || (this.isPlayer ? [col[0] * 0.45, col[1] * 0.45, col[2] * 0.45] : [0.13, 0.1, 0.09]), dark = c2, hs = L.head || 0;
    const STEEL = SM([0.5, 0.53, 0.6]), STEELD = SM([0.34, 0.36, 0.42]), LEATH = [0.17, 0.11, 0.08], CLOTH = A === 0 ? c1 : [0.35, 0.28, 0.2];
    const flash = this.flash > 0 ? this.flash : 0, tint = c => flash ? [c[0] + flash * 0.7, c[1] + flash * 0.1, c[2] + flash * 0.1] : c;
    const bodyFrame = frameZ(V.add(fw, [0, 0, 0]), up), chestDir = V.norm(V.sub(V.add(R.shR, R.shL).map(v => v * 0.5), R.belly));
    const torsoF = frameZ(this.dirWorld([Math.sin(this.tw), 0, Math.cos(this.tw)]), up);
    // тень
    r.draw('cyl8', M4.basis([this.pos[0], 0.026, this.pos[2]], [1,0,0], [0,1,0], [0,0,1], 0.55, 0.004, 0.55), [0.06, 0.05, 0.07], 0, 0);
    // ноги
    const legCol = A === 2 ? STEELD : (A === 1 ? [0.2, 0.17, 0.15] : [0.17, 0.13, 0.11]), legMat = A === 2 ? 3 : 0;
    for (const s of [0, 1]) {
      const hip = s ? R.hipL : R.hipR, kn = s ? R.kneeL : R.kneeR, ft = s ? R.footL : R.footR;
      r.limb(hip, kn, 0.17, 0.17, tint(legCol), fw, legMat); r.limb(kn, ft, 0.13, 0.13, tint(A === 2 ? STEEL : legCol), fw, legMat);
      const toe = V.madd(ft, fw, 0.17);
      r.limb(V.add(ft, [0, 0.06, 0]), V.add(toe, [0, 0.03, 0]), 0.14, 0.1, LEATH, up);
      if (A === 2) r.box(kn, bodyFrame, 0.19, 0.16, 0.19, STEEL, 3);
    }
    // таз, пояс
    r.box(R.pelvis, bodyFrame, 0.4, 0.22, 0.26, tint(A === 0 ? [0.2, 0.15, 0.12] : legCol), legMat);
    // туловище
    const chestCol = A === 2 ? STEEL : (A === 1 ? (L.mail || [0.42, 0.34, 0.22]) : c1);
    r.box(R.belly, torsoF, 0.37, 0.24, 0.24, tint(A === 2 ? STEELD : CLOTH), A === 2 ? 3 : 0);
    r.box(R.chest, torsoF, 0.47, 0.46, 0.27, tint(chestCol), A === 2 ? 3 : 0);
    if (A === 2) r.box(V.madd(R.chest, torsoF.z, 0.05), torsoF, 0.4, 0.34, 0.2, SM([0.62, 0.65, 0.72]), 3);
    if (A === 1) { r.box(V.madd(R.chest, up, 0.1), torsoF, 0.49, 0.1, 0.29, [0.38, 0.4, 0.45], 3); }
    r.box(V.add(R.belly, [0, -0.1, 0]), torsoF, 0.39, 0.06, 0.26, [0.1, 0.07, 0.05]);
    // табард и плащ
    const tabF = V.add(R.belly, V.mul(torsoF.z, 0.14)), tabB = V.add(R.belly, V.mul(torsoF.z, -0.15));
    if (A === 0 && !this.lord && this.isPlayer) r.limb(V.add(tabF, [0, 0.2, 0]), V.add(tabF, [0, -0.42, 0.0]), 0.3, 0.025, tint(dark), [1, 0, 0]);   // накидка у небронированных
    else if (A > 0 && L.tab) {                                                                                         // сюрко поверх кольчуги/лат
      const tc = L.tab, tcd = [tc[0] * 0.8, tc[1] * 0.8, tc[2] * 0.8];
      r.box(V.madd(V.add(R.belly, [0, -0.01, 0]), torsoF.z, 0.165), torsoF, 0.36, 0.72, 0.035, tint(tc));
      r.box(V.madd(V.add(R.belly, [0, -0.01, 0]), torsoF.z, -0.165), torsoF, 0.38, 0.72, 0.035, tint(tcd));
      if (L.trim) r.box(V.madd(V.add(R.belly, [0, -0.36, 0]), torsoF.z, 0.168), torsoF, 0.36, 0.04, 0.04, L.trim);
    }
    if (L.belt) r.box(V.add(R.belly, [0, -0.04, 0]), torsoF, 0.4, 0.05, 0.27, L.belt);
    const capeTop = V.madd(V.add(R.chest, [0, 0.18, 0]), torsoF.z, -0.17);
    const sp = Math.hypot(this.vel[0], this.vel[1]);
    const capeEnd = V.add(V.madd(capeTop, fw, -0.12 - 0.04 * sp + Math.sin(this.time * 1.7) * 0.03), [0, (this.lord || this.isPlayer ? -0.95 : -0.55) + this.fall * 0.7, 0]);
    if (!this.lord) { /* плащей нет */ }
    else this.lordCloak(r, R, torsoF, capeTop, fw, rt, up, tint);
    // голова
    const hf = frameZ(V.madd(fw, torsoF.z, 0.5), up), skin = this.skin;
    if (this.lord) this.lordHead(r, R, hf, torsoF, up);
    else if (A === 0) {
      r.box(R.head, hf, 0.21, 0.25, 0.23, tint(skin));
      const hc = L.hat || [0.12, 0.08, 0.06];
      if (hs === 0) { r.box(V.add(R.head, [0, 0.1, -0.02]), hf, 0.23, 0.1, 0.25, [0.12, 0.08, 0.06]); }
      else if (hs === 1) {                                           // капюшон
        r.box(V.add(R.head, [0, 0.07, -0.03]), hf, 0.25, 0.16, 0.27, hc); r.box(V.madd(V.add(R.head, [0, -0.05, 0]), hf.z, -0.07), hf, 0.26, 0.28, 0.14, hc);
        r.box(V.add(R.head, [0, -0.17, 0.02]), hf, 0.27, 0.07, 0.27, hc);
      } else if (hs === 2) { r.box(V.add(R.head, [0, 0.11, -0.03]), hf, 0.22, 0.07, 0.25, [0.14, 0.1, 0.08]); r.box(V.madd(V.add(R.head, [0, 0.07, 0]), hf.z, 0.01), hf, 0.23, 0.04, 0.25, hc); }   // повязка
      else if (hs === 3) { r.draw('cyl8', M4.basis(V.add(R.head, [0, 0.13, -0.01]), hf.x, hf.y, hf.z, 0.14, 0.07, 0.14), hc, 0); r.box(V.add(R.head, [0, 0.1, -0.03]), hf, 0.23, 0.05, 0.25, hc); }   // шапка
      else { r.box(V.add(R.head, [0, 0.1, -0.02]), hf, 0.23, 0.1, 0.25, [0.12, 0.08, 0.06]); r.draw('cyl8', M4.basis(V.add(R.head, [0, 0.14, 0]), hf.x, hf.y, hf.z, 0.34, 0.025, 0.34), hc, 0); r.draw('cyl8', M4.basis(V.add(R.head, [0, 0.19, 0]), hf.x, hf.y, hf.z, 0.14, 0.08, 0.14), hc, 0); }   // широкополая шляпа
      r.box(V.madd(V.add(R.head, [0, 0.03, 0]), hf.z, 0.118), hf, 0.15, 0.025, 0.01, [0.05, 0.03, 0.03]);
      if (L.beard) r.box(V.madd(V.add(R.head, [0, -0.1, 0]), hf.z, 0.09), hf, 0.17, 0.1, 0.08, L.beard);
    } else if (A === 1) {
      const mc = L.mail ? L.mail.map(v => v * 1.15) : [0.4, 0.42, 0.47], mm = [mc[0] * 1.05, mc[1] * 1.05, mc[2] * 1.05];
      r.box(R.head, hf, 0.23, 0.26, 0.25, mc, 3);
      r.box(V.madd(V.add(R.head, [0, 0.01, 0]), hf.z, 0.1), hf, 0.17, 0.15, 0.08, tint(skin));
      r.box(V.madd(V.add(R.head, [0, 0.04, 0]), hf.z, 0.14), hf, 0.14, 0.025, 0.01, [0.05, 0.03, 0.03]);
      if (hs === 0) { r.draw('cyl8', M4.basis(V.add(R.head, [0, 0.15, 0]), hf.x, hf.y, hf.z, 0.15, 0.1, 0.15), mm, 3); r.draw('cyl8', M4.basis(V.add(R.head, [0, 0.11, 0]), hf.x, hf.y, hf.z, 0.29, 0.025, 0.29), mc, 3); }   // шапель
      else if (hs === 1) { r.draw('cone6', M4.basis(V.add(R.head, [0, 0.14, 0]), hf.x, hf.y, hf.z, 0.14, 0.2, 0.14), mm, 3); r.box(V.madd(V.add(R.head, [0, 0.04, 0]), hf.z, 0.14), hf, 0.03, 0.14, 0.02, mm, 3); }   // шлем с наносником
      else if (hs === 2) { r.box(V.add(R.head, [0, 0.14, -0.01]), hf, 0.25, 0.1, 0.27, mm, 3); r.box(V.madd(V.add(R.head, [0, -0.02, 0]), hf.z, -0.1), hf, 0.26, 0.28, 0.07, mc, 3); r.box(V.add(R.head, [0, 0.2, 0]), hf, 0.1, 0.04, 0.2, STEELD, 3); }   // бацинет с гребнем
      else { const hc = L.hat || [0.2, 0.17, 0.12]; r.box(V.add(R.head, [0, 0.12, -0.01]), hf, 0.26, 0.1, 0.28, hc); r.box(V.madd(V.add(R.head, [0, 0.0, 0]), hf.z, -0.1), hf, 0.27, 0.3, 0.1, hc); }   // кольчужный капюшон под тканевым
    } else {
      r.box(R.head, hf, 0.25, 0.3, 0.27, SM([0.58, 0.61, 0.68]), 3);
      const sl = SM([0.42, 0.45, 0.52]);
      if (hs === 0) { r.draw('cone6', M4.basis(V.add(R.head, [0, 0.27, 0]), hf.x, hf.y, hf.z, 0.15, 0.26, 0.15), SM([0.6, 0.63, 0.7]), 3); }
      else if (hs === 1) { r.box(V.add(R.head, [0, 0.17, 0]), hf, 0.29, 0.04, 0.3, STEELD, 3); r.box(V.add(R.head, [0, 0.24, -0.02]), hf, 0.04, 0.2, 0.28, L.plume || [0.5, 0.05, 0.05]); }   // топфхельм с гребнем-плюмажем
      else if (hs === 2) { r.draw('cyl8', M4.basis(V.add(R.head, [0, 0.19, 0]), hf.x, hf.y, hf.z, 0.17, 0.07, 0.17), STEEL, 3); r.box(V.madd(V.add(R.head, [0, -0.08, 0]), hf.z, -0.12), hf, 0.27, 0.18, 0.08, STEEL, 3); }   // салад с хвостом
      else { r.draw('cone6', M4.basis(V.add(R.head, [0, 0.22, 0]), hf.x, hf.y, hf.z, 0.17, 0.2, 0.17), STEELD, 3); r.draw('cone6', M4.basis(V.madd(V.add(R.head, [0, 0.3, 0]), hf.z, -0.02), hf.x, hf.y, hf.z, 0.05, 0.28, 0.05), L.plume || [0.5, 0.05, 0.05], 0); }   // острый бацинет с пером
      r.box(V.madd(V.add(R.head, [0, 0.03, 0]), hf.z, 0.14), hf, 0.2, 0.04, 0.03, [0.02, 0.02, 0.03]);
      r.box(V.madd(V.add(R.head, [0, -0.05, 0]), hf.z, 0.15), hf, 0.14, 0.1, 0.05, sl, 3);
    }
    // руки
    const sleeve = A === 0 ? c1 : (A === 1 ? (L.mail || [0.38, 0.3, 0.2]) : c1);
    for (const s of [0, 1]) {
      const sh = s ? R.shL : R.shR, el = s ? R.elL : R.elR, hd = s ? R.handL : R.handR;
      r.limb(sh, el, 0.12, 0.12, tint(sleeve), up); r.limb(el, hd, 0.1, 0.1, tint(A === 2 ? STEEL : (A === 1 ? (L.mail ? L.mail.map(v => v * 1.15) : [0.4, 0.42, 0.47]) : skin)), up, A ? 3 : 0);
      r.box(hd, bodyFrame, 0.1, 0.1, 0.1, LEATH);
      if (A >= 1) r.box(V.madd(sh, up, 0.04), torsoF, 0.2, 0.12, 0.22, A === 2 ? STEEL : (L.mail || [0.38, 0.3, 0.2]), A === 2 ? 3 : 0);
    }
    // меч
    const g = R.sg, sg = this.swordGeom(this.ph, this.pd, this.grip), wA = this.dirWorld(sg.a);
    const wf = frameZ(wA, V.madd(up, rt, 0.2));
    if (this.lord) {   // чёрный клинок с бледной кромкой
      r.draw('cube', M4.basis(V.madd(R.swG, wA, 0.45), wf.x, wf.y, wf.z, 0.02, 0.03, 0.9), [0.05, 0.05, 0.07], 3, 0);
      r.draw('cube', M4.basis(V.madd(R.swG, wA, 0.47), wf.x, wf.y, wf.z, 0.006, 0.034, 0.86), [0.62, 0.6, 0.66], 0, 0.35);
    } else {
      this.swordDraw(r, R.swG, R.swTip, R.swPom, wA, wf, rt, up, LEATH, [0.07, 0.02, 0.016, 0.026, 0.36, 0.045, 0.075, 0.9]);
      return;
    }
    r.box(R.swG, wf, 0.36, 0.045, 0.045, [0.55, 0.45, 0.2], 3);
    r.limb(R.swG, R.swPom, 0.04, 0.04, LEATH, up); r.box(R.swPom, wf, 0.075, 0.075, 0.075, [0.55, 0.45, 0.2], 3);
  },
  // меч выбранного вида: клинок, кромка, свечение, гарда и камень в навершии
  swordDraw(r, G, T, P, wA, wf, rt, up, LEATH, k) {
    const sw = this.sword || SWORDS[0], mt = sw.metal ? 3 : 0, pul = 0.85 + 0.15 * Math.sin(this.time * 5);
    r.limb(G, T, k[0] * sw.bw, k[1], sw.blade, rt, mt);
    r.draw('cube', M4.basis(V.madd(G, wA, 0.45), wf.x, wf.y, wf.z, k[2], k[3], 0.9), sw.edge, mt, sw.glow * pul);
    if (sw.glow > 0.5) r.draw('cube', M4.basis(V.madd(G, wA, 0.46), wf.x, wf.y, wf.z, k[2] * 0.5, k[3] * 1.25, 0.86), sw.edge, 0, sw.glow * pul);
    r.box(G, wf, k[4] * sw.gw, k[5], k[5], sw.guard, 3);
    r.limb(G, P, 0.04, 0.04, LEATH, up); r.box(P, wf, k[6], k[6], k[6], sw.gem || sw.guard, sw.gem ? 0 : 3, sw.gem ? k[7] : 0);
  },
};
// ===== вид от первого лица: видны только предплечья, кисти и меч (модель слегка вынесена вперёд, как в FPS) =====
const FP_OFF = 0.42;
Rig.renderFP = function (r) {
  const R = this.rg; if (!R) return;
  const A = this.armor, col = this.color, up = [0, 1, 0], rt = this.right, fw = this.fwd;
  const STEEL = [0.5, 0.53, 0.6], LEATH = [0.17, 0.11, 0.08];
  const flash = this.flash > 0 ? this.flash : 0, tint = c => flash ? [c[0] + flash * 0.7, c[1] + flash * 0.1, c[2] + flash * 0.1] : c;
  const o = p => V.madd(p, fw, FP_OFF), bodyFrame = frameZ(fw, up);
  const sleeve = A === 2 ? STEEL : (A === 1 ? [0.33, 0.35, 0.41] : col), mat = A === 2 ? 3 : 0;
  for (const s of [0, 1]) {
    const el = o(s ? R.elL : R.elR), hd = o(s ? R.handL : R.handR), st = V.madd(hd, V.sub(el, hd), 1.5);
    r.limb(st, hd, 0.075, 0.075, tint(sleeve), up, mat);
    if (A >= 1) r.limb(V.madd(hd, V.sub(el, hd), 0.25), V.madd(hd, V.sub(el, hd), 0.6), 0.09, 0.09, [0.42, 0.44, 0.5], up, 3);
    r.box(hd, bodyFrame, 0.085, 0.085, 0.085, LEATH);
  }
  const g = R.sg, G = o(R.swG), T = o(R.swTip), P = o(R.swPom), wA = this.dirWorld(g.a), wf = frameZ(wA, V.madd(up, rt, 0.2));
  this.swordDraw(r, G, T, P, wA, wf, rt, up, LEATH, [0.06, 0.018, 0.012, 0.024, 0.3, 0.04, 0.042, 0.25]);
};
Object.assign(Fighter.prototype, Rig);
if (typeof module !== 'undefined') module.exports = { Rig, guardPoseFor, cutPose, ZONE_Y };
