'use strict';
/* SwordA — противник: читает замах игрока с задержкой реакции, выбирает защиту, стойки, хват (против лат — полмеча) */
class AI {
  constructor(f, diff) {
    this.f = f; this.d = diff; this.cheat = !!diff.cheat; this.strafe = Math.random() < 0.5 ? 1 : -1; this.strafeT = rnd(1, 2.5); this.cool = rnd(0.9, 1.6);
    this.th = null; this.react = 0; this.guardUntil = 0; this.guardOct = 2; this.guardWait = 0; this.plan = null; this.swapT = rnd(1, 3); this.now = 0;
    this.kickCool = 2; this.dodgeCool = 0; this.spam = 0; this.evade = false; this.wantGuard = false; this.pending = false;
  }
  idle() { const I = this.f.in; I.mx = I.mz = 0; I.atk = I.grd = false; }
  guardFor(th) {
    const d = this.d; let oct;
    if (th.thrust) oct = th.zone === 'head' ? 2 : th.zone === 'leg' ? 6 : (Math.random() < 0.5 ? 0 : 4);
    else { const t = octVec(th.oct); oct = octOf(t[0], -t[1]); }
    if (this.spam < 2 && Math.random() > d.acc) oct = (oct + pick([-2, -1, 1, 2]) + 8) % 8;
    return oct;
  }
  // «Нечестность» лорда: видит текущую защиту игрока и выбирает направление, которое она не прикрывает
  bestVs(p) {
    const f = this.f, g = f.game; if (!g) return null;
    const cand = [];
    if (f.grip !== 1) for (let o = 0; o < 8; o++) { const v = octVec(o); cand.push({ thrust: false, aim: [v[0] * 0.95, v[1] * 0.95], oct: o, A: { thrust: false, oct: o } }); }
    for (const [y, z] of [[0.5, 'head'], [0, f.stc.thrustAim], [-0.5, 'leg']]) cand.push({ thrust: true, aim: [0, y], A: { thrust: true, zone: z } });
    for (const lvl of [0, 1]) { const ok = cand.filter(c => g.coverage(p, c.A) === lvl); if (ok.length) { const c = pick(ok); return { thrust: c.thrust, aim: c.aim, oct: c.oct, hold: rnd(0, 0.08), feint: false, retarget: true }; } }
    return null;
  }
  chooseAttack(p) {
    const f = this.f, st = f.stc, w = [];
    if ((p.state === 'guard' || p.in.grd) && (this.cheat || Math.random() < this.d.acc - 0.3)) { const b = this.bestVs(p); if (b) return b; }   // видит, куда направлена ваша защита
    for (let o = 0; o < 8; o++) w.push([o, 1 / st.cutReady[o]]);
    w.push(['t', (1.1 / st.thrustReady) * (f.grip === 1 ? 2.8 : 1)]);
    if (f.grip === 1) for (let i = 0; i < 8; i++) w[i][1] *= 0.15;
    let tot = w.reduce((a, b) => a + b[1], 0), r = Math.random() * tot, c = w[0][0];
    for (const [k, v] of w) { r -= v; if (r <= 0) { c = k; break; } }
    const d = this.d, hold = rnd(0, 0.28) * (d.aggr > 0.8 ? 0.5 : 1);
    if (c === 't') {
      const a = p.armor === 2 ? (Math.random() < 0.7 ? 0.5 : 0) : (Math.random() < 0.3 ? 0.5 : (Math.random() < 0.15 ? -0.5 : 0));
      return { thrust: true, aim: [0, a], hold, feint: Math.random() < 0.06 + d.aggr * 0.12 };
    }
    const v = octVec(c); return { thrust: false, aim: [v[0] * 0.95, v[1] * 0.95], oct: c, hold, feint: Math.random() < 0.1 + d.aggr * 0.15 };
  }
  update(dt, p) {
    const f = this.f, I = f.in, d = this.d; this.now += dt;
    this.cool -= dt; this.swapT -= dt; this.strafeT -= dt; this.kickCool -= dt; this.dodgeCool -= dt;
    const dist = V.dist(f.pos, p.pos), rch = f.reach();
    const th = p.threat();
    // восприятие угрозы с задержкой реакции
    this.spam = Math.max(0, this.spam - dt * 0.35);
    if (th && !this.th) {
      this.react = d.react * rnd(0.85, 1.3); this.pending = true;
      if (th.thrust) this.spam += 1;                                                  // запоминает, что вы тычете
      this.evade = Math.random() < d.acc * 0.4 + (th.thrust ? this.spam * 0.2 : 0);   // отступает, чтобы удар ушёл в пустоту
    }
    if (!th) { this.pending = false; this.evade = false; }
    this.th = th;
    if (this.pending) {
      this.react -= dt;
      const inRange = dist < p.reach() + 1.1;
      if (this.react <= 0 && inRange && f.state !== 'stagger') {
        this.pending = false;
        if (f.state === 'windup' && Math.random() < (this.cheat ? 0.85 : 0.6)) { /* ответный удар: продолжаем замах */ }
        else {
          this.guardOct = this.guardFor(th); this.guardUntil = this.now + 0.7; this.wantGuard = true;
          this.guardWait = (th.phase === 'strike' && Math.random() < d.perfect * 2 && th.t !== undefined) ? Math.max(0, th.t - (0.14 * f.stc.guardTime + 0.04)) : 0;
          if (this.cheat && th.phase === 'windup') this.guardWait = Math.max(0, p.windMin() - p.wt - 0.12);   // знает, когда вы отпустите удар
          if (f.state === 'windup' || (this.plan && f.state === 'idle')) this.plan = null;
          if (th.phase === 'strike' && f.stam < 28 && this.dodgeCool <= 0 && Math.random() < 0.5) { I.dodge = true; this.dodgeCool = 1.5; this.wantGuard = false; }
          if (this.cheat && th.phase === 'strike' && this.dodgeCool <= 0 && Math.random() < 0.4) { I.dodge = true; this.dodgeCool = 1.1; this.wantGuard = false; }
        }
      }
    }
    if (this.cheat && this.wantGuard && th && th.phase === 'windup') this.guardUntil = Math.max(this.guardUntil, this.now + 0.3);
    if (this.wantGuard && this.guardWait > 0) this.guardWait -= dt;
    const guardNow = this.wantGuard && this.guardWait <= 0 && (this.now < this.guardUntil || (th && th.phase === 'strike'));
    if (!guardNow && this.now >= this.guardUntil) this.wantGuard = false;

    // решения по стойке/хвату
    if (this.swapT <= 0 && (f.state === 'idle') && !this.plan) {
      this.swapT = rnd(3, 7) / (0.5 + d.aggr);
      const want = p.armor === 2 ? (Math.random() < 0.6 ? 1 : 2) : 0;
      if (f.grip !== want) { I.grip = true; }
      if (Math.random() < 0.6) I.stance = pick([0, 1, 2, 3, 4]);
    }
    if (p.armor === 2 && f.grip === 0 && f.state === 'idle') I.grip = true;
    if (p.armor < 2 && f.grip !== 0 && f.state === 'idle' && Math.random() < 0.02) I.grip = true;

    // защита
    I.grd = false; if (!this.plan) I.atk = false;
    if (guardNow && f.state !== 'strike' && f.state !== 'stagger') { I.grd = true; I.gaim = octVec(this.guardOct); if (f.state === 'windup') this.plan = null; }

    // атака
    if (!guardNow) {
      const punish = ((p.state === 'recover' || p.state === 'stagger') && Math.random() < d.aggr * 0.9) || (f.riposte > 0 && Math.random() < 0.8);   // наказывает за промах и восстановление
      if (!this.plan && (f.state === 'idle' || f.state === 'guard') && (this.cool <= 0 || punish) && f.stam > (punish ? 18 : 32) && !f.exhaust) {
        const rangeOK = dist <= rch + BODY_R + 0.3 + (this.d.aggr * 0.3) + (punish ? 0.4 : 0);
        if (rangeOK && Math.random() < (punish ? 0.35 : 0.06 + d.aggr * 0.08)) {
          this.plan = this.chooseAttack(p); this.plan.t = 0;
        }
      }
      if (this.plan) {
        const pl = this.plan; pl.t += dt;
        if (f.state === 'idle' || f.state === 'guard') { I.atk = true; I.aim = pl.aim.slice(); }
        else if (f.state === 'windup') {
          I.atk = true; I.aim = pl.aim.slice();
          if (this.cheat && pl.retarget && f.wt < f.windMin() * 0.9 && p.state === 'guard' && Math.random() < 0.15) { const b = this.bestVs(p); if (b) pl.aim = b.aim; }
          if (pl.feint && f.wt > f.windMin() * 0.7 && p.state === 'guard') { I.grd = true; I.gaim = [rnd(-1, 1), rnd(-1, 1)]; pl.feint = false; this.plan = null; this.cool = rnd(0.2, 0.5); }
          else if (f.wt >= f.windMin() + pl.hold) { I.atk = false; }
        } else { this.plan = null; I.atk = false; const hit = f.attack && f.attack.impacted && !f.attack.whiff; this.cool = rnd(0.5, 1.3) * (1.5 - d.aggr) * (hit ? 0.35 : 1); }   // после попадания — серия
        if (pl.t > 2.5) { this.plan = null; I.atk = false; }
      }
    }

    // движение
    let mx = 0, mz = 0; const ideal = rch + BODY_R + 0.25;
    if (this.strafeT <= 0) { this.strafe = -this.strafe; this.strafeT = rnd(1, 3); }
    if (f.stam < 25) { mz = dist < 3.2 ? -0.6 : 0; mx = this.strafe * 0.4; }
    else if (guardNow) { mz = dist < 1.6 ? -0.4 : 0; mx = this.strafe * 0.3; }
    else if (dist > ideal + 0.7) { mz = 1; mx = this.strafe * 0.25; }
    else if (dist > ideal) { mz = 0.5; mx = this.strafe * 0.6; }
    else if (dist < 1.25) { mz = -0.8; mx = this.strafe * 0.4; }
    else { mz = Math.sin(this.now * 0.9) * 0.3; mx = this.strafe * 0.7; }
    if (this.evade && th && !this.plan && f.state === 'idle') { mz = -1; mx = this.strafe * 0.5; }
    if (this.plan) { mx *= 0.3; mz = Math.max(mz, 0) * 0.6; }
    const r = Math.hypot(f.pos[0], f.pos[2]);
    if (r > ARENA_R - 1.3) { const tc = V.norm([-f.pos[0], 0, -f.pos[2]]); mx = V.dot(tc, f.right) * 0.9; mz = V.dot(tc, f.fwd) * 0.9; }
    I.mx = mx; I.mz = mz;
    // пинок против защиты вплотную
    if (dist < 1.3 && (p.state === 'guard' || p.state === 'windup') && this.kickCool <= 0 && f.stam > 20 && Math.random() < (this.cheat ? 0.15 : 0.05)) { I.kick = true; this.kickCool = rnd(2.5, 5) * (this.cheat ? 0.4 : 1); }
    if (f.state === 'stagger' || f.state === 'dead') { this.plan = null; this.wantGuard = false; I.atk = I.grd = false; }
  }
}
if (typeof module !== 'undefined') module.exports = { AI };
