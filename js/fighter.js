'use strict';
/* SwordA — боец: конечный автомат боя (замах, удар, защита, оглушение), выносливость, раны */
const BODY_R = 0.32;
// Внешний вид бойца: разные головные уборы, шлемы, сюрко, цвета ткани и стали
const LOOK_CLOTH = [[0.5, 0.36, 0.14], [0.36, 0.23, 0.12], [0.3, 0.3, 0.32], [0.3, 0.12, 0.3], [0.12, 0.12, 0.14], [0.5, 0.2, 0.1], [0.42, 0.4, 0.3], [0.4, 0.1, 0.12]];
const LOOK_TAB = [[0.12, 0.2, 0.38], [0.55, 0.5, 0.38], [0.1, 0.1, 0.12], [0.45, 0.36, 0.12], [0.32, 0.32, 0.34], [0.3, 0.14, 0.32], [0.48, 0.16, 0.1], [0.5, 0.08, 0.1]];
const LOOK_STEEL = [[1, 1, 1], [1.12, 1.12, 1.15], [0.62, 0.62, 0.7], [0.5, 0.5, 0.56], [1.1, 0.98, 0.78], [0.8, 0.88, 1]];
function makeLook(armor, seed) {
  let s = (seed * 2654435761 + 12345) >>> 0; const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }, P = a => a[Math.floor(R() * a.length)];
  const L = { c1: P(LOOK_CLOTH), c2: P(LOOK_CLOTH).map(v => v * 0.5), hat: P(LOOK_CLOTH).map(v => v * 0.8), head: Math.floor(R() * (armor === 0 ? 5 : 4)), cape: R() < 0.45, belt: R() < 0.6 ? [0.12, 0.08, 0.05] : null,
    tab: armor > 0 && R() < 0.75 ? P(LOOK_TAB) : null, steel: P(LOOK_STEEL), plume: P(LOOK_TAB), beard: R() < 0.3 ? [0.14, 0.09, 0.06] : null };
  if (L.tab && R() < 0.5) L.trim = [0.55, 0.5, 0.35];
  if (armor === 1) L.mail = P([[0.42, 0.34, 0.22], [0.36, 0.37, 0.41], [0.3, 0.3, 0.3], [0.38, 0.3, 0.2], [0.34, 0.33, 0.35]]);
  return L;
}
const newInput = () => ({ mx: 0, mz: 0, atk: false, grd: false, aim: [0, 0], gaim: [0, 1], stance: -1, grip: false, dodge: false, kick: false });

class Fighter {
  constructor(o) {
    this.name = o.name || 'Боец'; this.isPlayer = !!o.isPlayer; this.isDummy = false;
    this.pos = o.pos.slice(); this.yaw = o.yaw || 0; this.armor = o.armor ?? 1; this.color = o.color || [0.2, 0.3, 0.6];
    this.skin = o.skin || [0.72, 0.55, 0.45]; this.look = o.look || null; this.sword = o.sword || null;
    this.maxHp = o.maxHp || 100; this.lord = !!o.lord; this.dmgMul = this.lord ? 1.2 : 1;
    this.reset();
  }
  reset() {
    this.hp = this.maxHp; this.stam = 100; this.stance = 1; this.grip = 0; this.zd = { head: 0, torso: 0, arm: 0, leg: 0 }; this.zf = {};
    this.state = 'idle'; this.st = 0; this.time = Math.random() * 10;
    this.in = newInput(); this.vel = [0, 0]; this.kb = [0, 0]; this.walk = 0;
    this.wt = 0; this.atk = { thrust: true, oct: 6 }; this.attack = null; this.queued = false; this.atkLock = false; this.thrustCd = 0;
    this.gOct = 2; this.gChange = 1; this.gTime = 0; this.exhaust = false; this.regenDelay = 0;
    this.wound = { arm: 0, leg: 0 }; this.riposte = 0; this.staggerT = 0; this.flash = 0; this.fall = 0;
    this.dodgeDir = [0, 0]; this.invuln = 0; this.recDur = 0.3; this.kickHit = false; this.strikeMoved = 0; this.lean = 0;
    this.sparkT = 0; this.lastHit = null; this.initRig();
  }
  get fwd() { return [Math.sin(this.yaw), 0, Math.cos(this.yaw)]; }
  get right() { return [-Math.cos(this.yaw), 0, Math.sin(this.yaw)]; }
  toWorld(l) { const r = this.right, f = this.fwd; return [this.pos[0] + r[0] * l[0] + f[0] * l[2], this.pos[1] + l[1], this.pos[2] + r[2] * l[0] + f[2] * l[2]]; }
  dirWorld(l) { const r = this.right, f = this.fwd; return [r[0] * l[0] + f[0] * l[2], l[1], r[2] * l[0] + f[2] * l[2]]; }
  get stc() { return STANCES[this.stance]; }
  get grp() { return GRIPS[this.grip]; }
  get arm() { return ARMORS[this.armor]; }
  reach() { return this.grp.reach + this.stc.reach; }
  speedMul() { return (0.72 + 0.28 * clamp(this.stam / 100, 0, 1)) * (this.wound.arm > 0 ? 0.8 : 1) * Math.sqrt(this.arm.speed) * (this.lord ? 1.28 : 1); }
  alive() { return this.state !== 'dead'; }
  canAct() { return this.state === 'idle' || this.state === 'guard'; }

  // угрожающая атака (для ИИ, подсказок и защиты)
  threat() {
    if (this.state === 'windup') return { thrust: this.atk.thrust, oct: this.atk.oct, phase: 'windup', zone: this.atk.thrust ? this.thrustZone() : null };
    if (this.state === 'strike' && this.attack) return { thrust: this.attack.thrust, oct: this.attack.oct, phase: 'strike', zone: this.attack.zone, t: this.attack.dur * 0.5 - this.st };
    return null;
  }
  thrustZone() {
    const y = this.in.aim[1];
    if (y > 0.12) return 'head'; if (y < -0.12) return 'leg';
    return this.stc.thrustAim;
  }
  windMin() {
    const a = this.atk;
    const base = a.thrust ? 0.17 * this.stc.thrustReady * this.grp.thrustTime : 0.3 * this.stc.cutReady[a.oct] * this.grp.cutTime;
    return base / this.speedMul();
  }

  setStance(i) {
    if (i === this.stance || i < 0 || i > 4) return;
    this.stance = i; this.game && this.game.sfx('cloth');
  }
  cycleGrip() { this.grip = (this.grip + 1) % 3; this.game && this.game.sfx('cloth'); }

  enter(s) { this.state = s; this.st = 0; }

  startWindup() {
    this.enter('windup'); this.wt = 0; this.queued = false; this.in.aim = [0, 0];
    this.atk = { thrust: true, oct: 6 };
  }
  startStrike() {
    const a = this.atk, g = this.grp, s = this.stc, thrust = a.thrust;
    if (thrust && this.thrustCd > 0) { this.atkLock = true; this.enter('idle'); return; }   // укол ещё не готов — замах отменяется без затрат
    if (thrust) this.thrustCd = (this.game && this.game.player === this) || this.human ? 2.8 : 1.4;
    const over = this.wt - this.windMin();
    const power = clamp(0.74 + 0.48 * clamp(over / 0.5, 0, 1), 0.74, 1.22);
    const kind = thrust ? g.thrustKind : g.cutKind;
    const sp = this.speedMul();
    const dur = (thrust ? 0.2 : 0.27) * (thrust ? g.thrustTime : 1) / sp * lerp(1, 1.12, (power - 0.74) / 0.48);
    const dmg = BASE_DMG[kind] * power * (thrust ? g.thrustMul : g.cutMul * s.dmgCut);
    this.stam = Math.max(0, this.stam - (thrust ? 9 : 13) * power * this.arm.drain);
    this.regenDelay = 0.8;
    this.attack = { thrust, oct: a.oct, power, dur, kind, dmg, impacted: false, lunge: thrust ? 0.62 : 0.38, whiff: false,
      zone: thrust ? this.thrustZone() : pickZone(a.oct) };
    this.strikeMoved = 0; this.enter('strike');
    this.game && this.game.sfx('whoosh', power, this.pos);
  }
  startKick() { this.stam -= 10; this.regenDelay = 0.7; this.kickHit = false; this.enter('kick'); }
  startDodge() {
    const m = this.in.mx, z = this.in.mz;
    let v = (m || z) ? V.add(V.mul(this.right, m), V.mul(this.fwd, z)) : V.mul(this.fwd, -1);
    v = V.norm(v); this.dodgeDir = [v[0], v[2]];
    this.stam -= 14; this.regenDelay = 0.7; this.invuln = 0.2; this.enter('dodge');
    this.game && this.game.sfx('step', 1, this.pos);
  }
  stagger(t) {
    if (this.state === 'dead') return;
    if (this.lord) { t *= 0.5; if (t < 0.12) return; }
    this.staggerT = Math.max(t, 0.1); this.enter('stagger'); this.attack = null; this.wt = 0;
  }
  push(dir, dist) { if (this.lord) dist *= 0.5; this.kb[0] += dir[0] * dist * 7; this.kb[1] += dir[2] * dist * 7; }
  die() { this.state = 'dead'; this.st = 0; this.hp = 0; }

  update(dt) {
    const g = this.game, foe = this.foe, I = this.in;
    this.st += dt; this.time += dt; this.thrustCd = Math.max(0, this.thrustCd - dt);
    for (const k of ['arm', 'leg']) this.wound[k] = Math.max(0, this.wound[k] - dt);
    this.riposte = Math.max(0, this.riposte - dt); this.flash = Math.max(0, this.flash - dt * 3);
    this.invuln = Math.max(0, this.invuln - dt); this.gChange += dt;
    for (const k in this.zf) this.zf[k] = Math.max(0, this.zf[k] - dt * 1.2);
    if (this.state === 'dead') { this.fall = Math.min(1, this.fall + dt * 1.6); this.updatePose(dt); return; }

    // выносливость
    this.regenDelay = Math.max(0, this.regenDelay - dt);
    if (this.regenDelay <= 0 && this.state !== 'guard' && this.state !== 'windup')
      this.stam = Math.min(100, this.stam + 19 * this.stc.regen * this.arm.regen * dt * (this.state === 'idle' ? 1 : 0.5));
    if (this.stam <= 0.5 && !this.exhaust) { this.exhaust = true; this.stagger(0.55); }
    if (this.exhaust && this.stam >= 30) this.exhaust = false;
    if (this.lord) { this.stam = Math.max(this.stam, 70); this.exhaust = false; }   // лорд не устаёт

    // поворот к противнику
    if (foe) {
      const dx = foe.pos[0] - this.pos[0], dz = foe.pos[2] - this.pos[2], tg = Math.atan2(dx, dz);
      const rate = this.state === 'strike' ? 1.2 : (this.state === 'stagger' ? 0 : 8);
      this.yaw += clamp(angDiff(this.yaw, tg), -rate * dt, rate * dt);
    }
    if (!I.atk) this.atkLock = false;
    if (I.stance >= 0 && (this.canAct() || this.state === 'recover')) { this.setStance(I.stance); }
    I.stance = -1;
    if (I.grip && (this.canAct() || this.state === 'recover')) this.cycleGrip();
    I.grip = false;
    let moveMul = 1;

    switch (this.state) {
      case 'idle': case 'guard': {
        if (this.state === 'guard') {
          this.gTime += dt; this.stam -= 2.4 * dt * this.grp.blockCost; this.regenDelay = 0.5;
          if (Math.hypot(I.gaim[0], I.gaim[1]) > 0.32) {
            const o = octOf(I.gaim[0], I.gaim[1]);
            if (o !== this.gOct) { this.gOct = o; this.gChange = 0; this.stam -= 1.2; }
          }
          moveMul = 0.55;
          if (!I.grd) { this.enter('idle'); }
        }
        if (this.stam <= 0) { this.stam = 0; break; }
        if (I.kick && this.stam >= 10) { this.startKick(); break; }
        if (I.dodge && this.stam >= 14) { this.startDodge(); break; }
        if (I.atk && !this.atkLock && !this.exhaust && this.stam > 5) { this.startWindup(); break; }
        if (I.grd && this.state === 'idle') { this.enter('guard'); this.gChange = 0.0; this.gTime = 0; }
        break;
      }
      case 'windup': {
        this.wt += dt; moveMul = 0.45;
        const m = Math.hypot(I.aim[0], I.aim[1]);
        if (m < 0.4) this.atk = { thrust: true, oct: 6 }; else this.atk = { thrust: false, oct: octOf(I.aim[0], I.aim[1]) };
        if (this.wt > this.windMin()) this.stam -= 3.5 * dt;
        if (I.grd) { this.stam -= 3; this.atkLock = true; this.enter('guard'); this.gChange = 0; this.gTime = 0; break; } // финт
        if (!I.atk) this.queued = true;
        if ((this.queued && this.wt >= this.windMin()) || this.wt > 1.6 || this.stam <= 0.5) this.startStrike();
        break;
      }
      case 'strike': {
        const a = this.attack, u = this.st / a.dur; moveMul = 0;
        const tgt = a.lunge * smooth(u / 0.6), d = tgt - this.strikeMoved;
        if (d > 0 && foe && V.dist(this.pos, foe.pos) > 0.85) { this.pos = V.madd(this.pos, this.fwd, d); this.strikeMoved = tgt; }
        if (!a.impacted && u >= 0.5) { a.impacted = true; g && g.onImpact(this); }
        if (u >= 1) {
          this.recDur = (a.thrust ? 0.3 : 0.38) / this.speedMul() * (a.whiff ? 1.2 : 1);
          this.enter('recover');
        }
        break;
      }
      case 'recover': {
        moveMul = 0.35;
        if (this.st > this.recDur * 0.55) { if (I.grd) { this.enter('guard'); this.gChange = 0.05; this.gTime = 0; } }
        if (this.st >= this.recDur) this.enter('idle');
        break;
      }
      case 'stagger': { moveMul = 0; if (this.st >= this.staggerT) this.enter('idle'); break; }
      case 'dodge': {
        const u = this.st / 0.3; moveMul = 0;
        const sp = 7.5 * (1 - u) * (1 - u) + 1.2; this.pos[0] += this.dodgeDir[0] * sp * dt; this.pos[2] += this.dodgeDir[1] * sp * dt;
        if (this.st >= 0.3) this.enter('idle');
        break;
      }
      case 'kick': {
        moveMul = 0;
        if (!this.kickHit && this.st >= 0.18) { this.kickHit = true; g && g.onKick(this); }
        if (this.st >= 0.5) this.enter('idle');
        break;
      }
    }

    I.kick = false; I.dodge = false;
    // движение
    let sp = 3.5 * this.stc.speed * this.arm.speed * (this.wound.leg > 0 ? 0.62 : 1) * moveMul * (0.85 + 0.15 * this.stam / 100);
    const want = V.add(V.mul(this.right, I.mx), V.mul(this.fwd, I.mz));
    const ml = Math.min(1, Math.hypot(I.mx, I.mz));
    const tv = ml > 0 ? [want[0] / Math.hypot(I.mx, I.mz) * ml * sp, want[2] / Math.hypot(I.mx, I.mz) * ml * sp] : [0, 0];
    this.vel[0] = damp(this.vel[0], tv[0], 11, dt); this.vel[1] = damp(this.vel[1], tv[1], 11, dt);
    if (this.state !== 'dodge' && this.state !== 'dead') { this.pos[0] += (this.vel[0] + this.kb[0]) * dt; this.pos[2] += (this.vel[1] + this.kb[1]) * dt; }
    else { this.pos[0] += this.kb[0] * dt; this.pos[2] += this.kb[1] * dt; }
    this.kb[0] = damp(this.kb[0], 0, 8, dt); this.kb[1] = damp(this.kb[1], 0, 8, dt);
    const spd = Math.hypot(this.vel[0], this.vel[1]);
    this.walk += spd * dt * 2.3;
    if (this.stepSnd === undefined) this.stepSnd = 0;
    if (spd > 1 && Math.floor(this.walk / Math.PI) !== this.stepSnd) { this.stepSnd = Math.floor(this.walk / Math.PI); g && g.sfx('step', 0.4, this.pos); }
    this.updatePose(dt);
  }
}
if (typeof module !== 'undefined') module.exports = { Fighter, BODY_R, newInput };
