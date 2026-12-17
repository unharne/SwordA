'use strict';
/* SwordA — противник.
   Не «стрелок по таймеру», а дуэлянт: держит дистанцию, запоминает ваши привычки, бьёт только когда есть повод
   (восстановление, усталость, дыра в защите), защищается по ситуации: парирование «переключением гарда» в нужный
   момент, уклонение в окно неуязвимости, шаг назад, блок только когда иначе нельзя. */
class AI {
  constructor(f, diff) {
    this.f = f; this.d = diff; this.cheat = !!diff.cheat;
    this.iq = diff.iq !== undefined ? diff.iq : Math.min(0.95, diff.acc * 0.85);
    this.lordy = this.cheat;
    this.strafe = Math.random() < 0.5 ? 1 : -1; this.strafeT = rnd(1, 2.5);
    this.now = 0; this.gap = rnd(0.8, 1.4);            // пауза до следующей атаки
    this.tick = rnd(0.1, 0.3);                           // таймер решений
    this.th = null; this.seen = 0; this.def = null;      // def — текущий план защиты
    this.plan = null; this.swapT = rnd(1, 3); this.kickCool = 2; this.dodgeCool = 0;
    this.guardUntil = 0; this.guardOct = 2; this.wantGuard = false; this.dodgeReq = null;
    this.retreatT = 0; this.lastOct = []; this.hist = new Array(8).fill(0); this.thrusts = 0; this.total = 0;
    this.gHist = new Array(8).fill(0); this.hits = 0; this.taken = 0; this.lastP = '';
    // характер: агрессор / осторожный / контратакующий / непредсказуемый
    this.persona = this.lordy ? 'counter' : (diff.persona || pick(['aggressive', 'cautious', 'counter', 'wild']));
    this.pm = { aggressive: { thr: -0.14, gap: 0.65, dodge: -0.08, back: -0.15, counter: 0, flick: 0 },
      cautious: { thr: 0.14, gap: 1.35, dodge: 0.1, back: 0.2, counter: 0, flick: 0.05 },
      counter: { thr: 0.1, gap: 1.1, dodge: 0, back: 0.05, counter: 0.6, flick: 0.12 },
      wild: { thr: 0, gap: 1, dodge: 0.05, back: 0, counter: 0.1, flick: -0.05 } }[this.persona];
    // индивидуальный стиль: любимые направления, любовь к тычкам, любимые стойки
    const fav = []; while (fav.length < 3) { const o = Math.floor(Math.random() * 8); if (!fav.includes(o)) fav.push(o); }
    this.style = { fav, thrust: rnd(0.55, 1.6), stances: [pick([0, 1, 2, 3, 4]), pick([0, 1, 2, 3, 4])], feint: rnd(0.5, 1.5) };
    this.mode = 'normal'; this.modeT = 0; this.distErr = 0; this.errT = rnd(1, 3); this.lastPOct = -1; this.repeat = 0;
    this.mistake = this.lordy ? 0.02 : 0.03 + (1 - this.iq) * 0.14;
  }
  idle() { const I = this.f.in; I.mx = I.mz = 0; I.atk = I.grd = false; }

  // сколько секунд нужно, чтобы поднять гард в нужное направление (как в game.guardRaise)
  raiseFor(oct) { const f = this.f; return 0.14 * f.stc.guardTime * (f.stc.guardFast.includes(oct) ? 0.6 : 1) * (f.grip === 1 ? 0.85 : 1); }
  needOct(th) {
    if (th.thrust) return th.zone === 'head' ? 2 : th.zone === 'leg' ? 6 : (Math.random() < 0.5 ? 0 : 4);
    const t = octVec(th.oct); return octOf(t[0], -t[1]);
  }
  parryWin() { return this.f.grp.parryWin * 0.9 * (this.lordy ? 0.75 : 1); }

  // направление атаки, которое защита игрока не прикрывает (бот видит, куда направлен ваш гард)
  openings(p) {
    const f = this.f, g = f.game; if (!g) return [];
    const cand = [];
    if (f.grip !== 1) for (let o = 0; o < 8; o++) { const v = octVec(o); cand.push({ thrust: false, aim: [v[0] * 0.95, v[1] * 0.95], oct: o, A: { thrust: false, oct: o } }); }
    for (const [y, z] of [[0.5, 'head'], [0, f.stc.thrustAim], [-0.5, 'leg']]) cand.push({ thrust: true, aim: [0, y], A: { thrust: true, zone: z } });
    for (const lvl of [0, 1]) { const ok = cand.filter(c => g.coverage(p, c.A) === lvl); if (ok.length) return ok; }
    return [];
  }
  bestVs(p) {
    const ok = this.openings(p).filter(c => !c.thrust ? !this.lastOct.slice(-2).includes(c.oct) : true);
    const list = ok.length ? ok : this.openings(p); if (!list.length) return null;
    const c = pick(list); return { thrust: c.thrust, aim: c.aim, oct: c.oct, hold: rnd(0, 0.08), feint: false, retarget: true };
  }
  chooseAttack(p) {
    const f = this.f, st = f.stc, d = this.d, w = [];
    const guarding = p.state === 'guard' || p.in.grd;
    if (guarding && (this.cheat || Math.random() < this.iq)) { const b = this.bestVs(p); if (b) return b; }
    // привычки: любимые направления бота и привычный гард игрока (его гард прикрывает сектор, противоположный по вертикали)
    const gt = this.gTot(), learn = Math.min(1, gt / 6) * this.iq;
    for (let o = 0; o < 8; o++) {
      let k = 1 / st.cutReady[o];
      if (this.lastOct.slice(-2).includes(o)) k *= 0.4;
      if (this.style.fav.includes(o)) k *= 2.2;
      const v = octVec(o), cov = octOf(v[0], -v[1]);
      k *= 1 - Math.min(0.55, this.gHist[cov] / (1 + gt) * 1.3 * learn);
      w.push([o, Math.max(0.1, k)]);
    }
    w.push(['t', (1.1 / st.thrustReady) * this.style.thrust * (f.grip === 1 ? 2.8 : 1) * (this.thrustRisk(p) ? 0.5 : 1)]);
    if (f.grip === 1) for (let i = 0; i < 8; i++) w[i][1] *= 0.15;
    let tot = w.reduce((a, b) => a + b[1], 0), r = Math.random() * tot, c = w[0][0];
    for (const [k, v] of w) { r -= v; if (r <= 0) { c = k; break; } }
    const hold = rnd(0, 0.28) * (d.aggr > 0.8 ? 0.5 : 1);
    if (c === 't') {
      const a = p.armor === 2 ? (Math.random() < 0.7 ? 0.5 : 0) : (Math.random() < 0.3 ? 0.5 : (Math.random() < 0.15 ? -0.5 : 0));
      return { thrust: true, aim: [0, a], hold, feint: Math.random() < (0.05 + this.iq * 0.1) * this.style.feint };
    }
    const v = octVec(c); return { thrust: false, aim: [v[0] * 0.95, v[1] * 0.95], oct: c, hold, feint: Math.random() < (0.06 + this.iq * 0.14) * this.style.feint * (this.persona === 'wild' ? 1.8 : 1) };
  }
  gTot() { let s = 0; for (const v of this.gHist) s += v; return s; }
  thrustRisk(p) { return p.thrustCd > 0; }

  // ---------- наблюдение за игроком ----------
  observe(dt, p, th) {
    if (p.state === 'guard') this.gHist[p.gOct] += dt;
    for (let i = 0; i < 8; i++) this.gHist[i] *= (1 - dt * 0.05);
    if (th && !this.th) {
      this.total++; if (th.thrust) this.thrusts++; else this.hist[th.oct]++;
      const key = th.thrust ? 8 : th.oct; this.repeat = key === this.lastPOct ? this.repeat + 1 : 0; this.lastPOct = key;
      this.onThreat(p, th);
    }
    if (!th && this.th) { this.def = null; }
  }
  thrustRate() { return this.total ? this.thrusts / this.total : 0; }

  // ---------- защита ----------
  onThreat(p, th) {
    const f = this.f, d = this.d, iq = this.iq;
    this.seen = this.now; this.def = null;
    const dist = V.dist(f.pos, p.pos), pr = p.reach() + BODY_R;
    // насколько тело в зоне досягаемости: если еле достаёт — отступаем, удар уйдёт в пустоту
    const edge = dist > pr - 0.15 && dist < pr + 0.85;
    const lowSt = f.stam < 34, canDodge = f.stam >= 14 && this.dodgeCool <= 0;
    let kind = 'block';
    const r = Math.random();
    // обучение: если игрок повторяется или у него явная любимая атака — бот к ней готов
    const key = th.thrust ? 8 : th.oct, share = this.total >= 4 ? (key === 8 ? this.thrusts : this.hist[key]) / this.total : 0;
    const learned = Math.min(1, this.total / 10) * iq * Math.min(1, share * 2 + this.repeat * 0.25);
    const pFlick = Math.min(0.97, (th.thrust ? 0.6 : 0.8) * iq * (f.state === 'stagger' ? 0 : 1) + learned * 0.3 + this.pm.flick + (this.mode === 'panic' ? -0.5 : 0));
    let pDodge = 0.1 + 0.3 * iq + (th.thrust ? this.thrustRate() * 0.4 : 0) + (lowSt ? 0.35 : 0) + this.pm.dodge + (this.mode === 'flee' ? 0.3 : 0) + learned * 0.15;
    if (this.lordy) pDodge = 0.2;
    const pBack = (edge && iq > 0.35 ? 0.28 + 0.3 * iq + this.pm.back + (this.mode === 'flee' ? 0.25 : 0) : 0) * (f.state === 'idle' || f.state === 'guard' ? 1 : 0);
    if (r < pBack) kind = 'back';
    else if (canDodge && r < pBack + pDodge * (1 - pFlick * 0.5)) kind = 'dodge';
    else if (Math.random() < pFlick) kind = 'flick';
    else kind = 'block';
    if (lowSt && !canDodge && kind !== 'back') kind = 'block';
    // читаем замах с неточностью
    let need = this.needOct(th);
    // человеческая ошибка: зевнул удар / поздно среагировал
    if (Math.random() < this.mistake * (this.mode === 'panic' ? 3 : 1)) kind = 'oops';
    this.def = { kind, need, err: Math.random() > d.acc && !this.cheat, done: false, lat: d.react * rnd(0.25, 0.5) * (1.2 - iq * 0.5) };
    if (learned > 0.35) this.def.lat *= 0.5;
    this.def.t0 = this.now;
    if (f.state === 'windup' && Math.random() < 0.3 * (1 - iq)) this.def.counter = true;   // слабые бойцы пытаются «обменяться» ударами
    if (f.state === 'windup' && !this.def.counter) this.plan = null;
  }
  // вызывается каждый кадр: возвращает true, если защита перехватила управление
  defend(dt, p, th) {
    const f = this.f, I = f.in, D = this.def; if (!th || !D) return false;
    if (f.state === 'stagger' || f.state === 'strike' || f.state === 'dead' || f.state === 'dodge') return false;
    if (D.counter || D.kind === 'oops') return false;
    const since = this.now - D.t0;
    const dist = V.dist(f.pos, p.pos);
    if (since < this.d.react * 0.55 * (1.2 - this.iq * 0.5) * (this.mode === 'panic' ? 1.8 : 1) * (D.lat < this.d.react * 0.25 ? 0.5 : 1)) return false;      // ещё не отреагировал
    if (th.phase === 'windup') {
      // выжидаем: поднимаем гард «в ложную сторону», чтобы потом переключить его в момент удара
      if (D.kind === 'block') { this.setGuard(D.need, 0.4); return true; }
      if (D.kind === 'flick') { if (D.decoy === undefined) D.decoy = (D.need + (Math.random() < 0.5 ? 3 : 5)) % 8; this.setGuard(D.decoy, 0.4); return true; }
      if (D.kind === 'back') { I.mx = this.strafe * 0.3; I.mz = -1; return false; }
      return false;
    }
    // фаза удара: th.t — время до попадания
    const need = D.err ? (D.need + pick([-2, -1, 1, 2]) + 8) % 8 : this.needOct(th);
    D.need = D.need === undefined ? need : (th.thrust ? this.needOct(th) : need);
    const raise = this.raiseFor(D.need), t = th.t;
    if (D.kind === 'back') { I.mx = this.strafe * 0.3; I.mz = -1; if (dist > p.reach() + BODY_R + 0.35) return false; D.kind = 'dodge'; }
    if (D.kind === 'dodge') {
      if (f.stam >= 14 && t <= 0.15 && t > 0.015 && (f.state === 'idle' || f.state === 'guard')) { this.doDodge(p); D.done = true; return true; }
      if (f.stam < 14) D.kind = 'block';
      else return f.state === 'guard';
    }
    if (D.kind === 'flick') {
      // окно парирования: переключение гарда за raise..raise+окно до удара
      const target = raise + this.parryWin() * 0.45;
      if (t <= target + 0.012 && !D.flicked) {
        if (t < raise - 0.01) {                                        // опоздали — уходим в уклонение / простой блок
          if (f.stam >= 14 && t > 0.02 && this.dodgeCool <= 0) { this.doDodge(p); D.done = true; return true; }
          D.kind = 'block';
        } else { this.setGuard(D.need, 0.5); D.flicked = true; this.guardOct = D.need; return true; }
      } else if (!D.flicked) { this.setGuard(D.decoy !== undefined ? D.decoy : (D.need + 4) % 8, 0.5); this.guardOct = D.decoy !== undefined ? D.decoy : (D.need + 4) % 8; return true; }
      else { this.setGuard(D.need, 0.5); return true; }
    }
    // обычный блок
    this.setGuard(D.need, 0.5); this.guardOct = D.need;
    if (t < raise - 0.02 && f.stam >= 14 && t > 0.02 && this.dodgeCool <= 0 && Math.random() < 0.5 + this.iq * 0.4) { this.doDodge(p); D.done = true; }
    return true;
  }
  setGuard(oct, hold) { this.wantGuard = true; this.guardOct = oct; this.guardUntil = this.now + (hold || 0.3); }
  doDodge(p) {
    const f = this.f, I = f.in; I.dodge = true; this.dodgeCool = this.lordy ? 0.9 : 1.3;
    // уходим вбок от линии удара (чуть назад), в сторону от центра арены, если мы у края
    let s = this.strafe; const edge = Math.hypot(f.pos[0], f.pos[2]) > ARENA_R - 2.4;
    if (edge) { const tc = V.norm([-f.pos[0], 0, -f.pos[2]]); s = V.dot(tc, f.right) >= 0 ? 1 : -1; }
    this.dodgeReq = [s, -0.25]; this.wantGuard = false;
    this.after = this.now + 0.35;                                           // после уклонения — контратака
  }

  // ---------- нападение ----------
  openness(p, dist, rch) {
    const f = this.f, d = this.d, iq = this.iq; let s = 0, why = '';
    const rem = p.state === 'recover' ? p.recDur - p.st : (p.state === 'stagger' ? (p.staggerT || 0.5) - p.st : 0);
    if (p.state === 'recover' || p.state === 'stagger') {
      const close = Math.max(0, dist - rch - BODY_R) / 4.2;
      if (rem > close * 0.6 + 0.04) { s += 1.3; why = 'punish'; }
    }
    if (f.riposte > 0) { s += 1.2; why = 'riposte'; }
    if (this.after && this.now < this.after + 0.5 && this.now > this.after - 0.2 && (p.state === 'recover' || p.state === 'idle')) { s += 0.9 + this.pm.counter; why = why || 'counter'; }
    if (p.exhaust || p.stam < 18) { s += 0.9; why = why || 'tired'; }
    else if (p.stam < 35) s += 0.35;
    if (p.state === 'idle' && !p.in.grd) s += 0.35;
    if (p.state === 'guard') { if (p.gTime > 0.9) { s += 0.4; why = why || 'stale'; } if (this.openings(p).length) s += 0.2; }
    if (p.state === 'windup') s -= 0.9;                                    // не лезем под удар
    if (p.state === 'strike') s -= 2;
    if (p.wound.arm > 0) s += 0.25;
    if (f.stam < 30) s -= 0.7; if (f.exhaust) s -= 3;
    if (f.hp < f.maxHp * 0.3 && p.hp > p.maxHp * 0.5) s -= 0.25;             // раненый осторожничает
    s += this.thrustRate() > 0.4 ? -0.15 : 0;
    return { s, why };
  }
  // психология боя: страх при тяжёлом ранении, паника, ва-банк
  psych(dt, p) {
    const f = this.f; this.modeT -= dt; this.errT -= dt;
    if (this.errT <= 0) { this.errT = rnd(1.2, 3); this.distErr = Math.random() < this.mistake * 2.5 ? rnd(-0.4, 0.55) : 0; }   // иногда неверно оценивает дистанцию
    if (this.lordy) return;
    const hp = f.hp / f.maxHp, php = p.hp / p.maxHp;
    if (this.modeT > 0) return;
    this.mode = 'normal';
    if (hp < 0.3 && php > 0.35) {
      const r = Math.random();
      if (this.persona === 'aggressive') { this.mode = r < 0.75 ? 'allin' : 'flee'; }
      else if (this.persona === 'wild') { this.mode = r < 0.4 ? 'panic' : r < 0.7 ? 'allin' : 'flee'; }
      else this.mode = r < 0.7 ? 'flee' : (r < 0.85 ? 'panic' : 'allin');
      this.modeT = rnd(2.5, 5);
      if (this.mode === 'flee') this.retreatT = this.modeT * 0.7;
    } else if (php < 0.25 && hp > 0.3 && this.persona !== 'cautious') { this.mode = 'allin'; this.modeT = 3; }   // добить раненого
  }
  update(dt, p) {
    const f = this.f, I = f.in, d = this.d, iq = this.iq; this.now += dt;
    this.gap -= dt; this.swapT -= dt; this.strafeT -= dt; this.kickCool -= dt; this.dodgeCool -= dt; this.tick -= dt; this.retreatT -= dt;
    const dist = V.dist(f.pos, p.pos), rch = f.reach();
    const th = p.threat();
    this.observe(dt, p, th);
    this.psych(dt, p);
    this.th = th;
    // бой запоминает, как идут дела
    I.mx = I.mz = 0;

    let defending = false;
    if (this.def && th) defending = this.defend(dt, p, th);
    // защита при отсутствии плана (например, бот был в замахе и передумал)
    if (!th) this.def = null;
    const guardNow = this.wantGuard && this.now < this.guardUntil && f.state !== 'strike' && f.state !== 'stagger';
    if (this.now >= this.guardUntil) this.wantGuard = false;

    // стойка/хват (против лат — полмеча/мордхау)
    if (this.swapT <= 0 && f.state === 'idle' && !this.plan) {
      this.swapT = rnd(3, 7) / (0.5 + d.aggr);
      const want = p.armor === 2 ? (Math.random() < 0.6 ? 1 : 2) : 0;
      if (f.grip !== want) I.grip = true;
      if (Math.random() < 0.7) I.stance = Math.random() < 0.7 ? pick(this.style.stances) : pick([0, 1, 2, 3, 4]);
    }
    if (p.armor === 2 && f.grip === 0 && f.state === 'idle') I.grip = true;
    if (p.armor < 2 && f.grip !== 0 && f.state === 'idle' && Math.random() < 0.02) I.grip = true;

    I.grd = false; if (!this.plan) I.atk = false;
    if (guardNow && f.state !== 'strike' && f.state !== 'stagger') { I.grd = true; I.gaim = octVec(this.guardOct); if (f.state === 'windup') this.plan = null; }

    // ---- решение об атаке ----
    if (!guardNow && !defending && !(this.def && th)) {
      if (!this.plan && this.tick <= 0) {
        this.tick = rnd(0.08, 0.2) * (0.6 + d.think);
        const ok = (f.state === 'idle' || f.state === 'guard') && !f.exhaust;
        if (ok) {
          const o = this.openness(p, dist, rch);
          const reach = dist <= rch + BODY_R + 0.25 + (o.why ? 0.45 : 0) + this.distErr;
          // порог «повода» атаковать: чем выше агрессия — тем ниже; лорд требует веский повод
          let thr = this.lordy ? 1.0 : 0.62 - d.aggr * 0.3 - (1 - iq) * 0.12 + this.pm.thr;
          let minGap = this.lordy ? 1.0 : (0.3 + (1 - d.aggr) * 1.2) * this.pm.gap;
          if (this.persona === 'wild' && !this.lordy) thr += rnd(-0.3, 0.3);
          if (this.mode === 'allin') { thr -= 0.45; minGap *= 0.35; }
          else if (this.mode === 'panic') { thr -= 0.3; minGap *= 0.5; }
          else if (this.mode === 'flee') { thr += 0.7; }
          const probe = Math.random() < (this.lordy ? 0.03 : 0.08 * d.aggr) * (this.gap < -1 ? 2 : 1);   // редкая разведка боем
          if (reach && f.stam > (o.why ? 16 : (Math.random() < this.mistake ? 6 : 34)) && ((o.s >= thr && this.gap <= (o.why === 'punish' || o.why === 'riposte' ? 0 : minGap * 0.4)) || (probe && this.gap <= 0 && p.state !== 'windup'))) {
            this.plan = this.chooseAttack(p); this.plan.t = 0; this.plan.why = o.why;
          }
        }
      }
      if (this.plan) {
        const pl = this.plan; pl.t += dt;
        if (f.state === 'idle' || f.state === 'guard') { I.atk = true; I.aim = pl.aim.slice(); }
        else if (f.state === 'windup') {
          I.atk = true; I.aim = pl.aim.slice();
          // перенацеливаем удар в незащищённый сектор, если гард игрока перекрывает цель
          if (pl.retarget && f.wt < f.windMin() * 0.9 && (p.state === 'guard') && (this.cheat || Math.random() < iq * 0.3)) {
            const b = this.bestVs(p); if (b) pl.aim = b.aim;
          }
          if (pl.feint && f.wt > f.windMin() * 0.7 && p.state === 'guard') { I.grd = true; I.gaim = [rnd(-1, 1), rnd(-1, 1)]; pl.feint = false; this.plan = null; this.gap = rnd(0.1, 0.35); }
          else if (f.wt >= f.windMin() + pl.hold) { I.atk = false; }
        } else {
          const hit = f.attack && f.attack.impacted && !f.attack.whiff;
          if (hit) this.hits++;
          const why = pl.why; this.lastOct.push(pl.oct); if (this.lastOct.length > 4) this.lastOct.shift();
          this.plan = null; I.atk = false;
          // после удара: серия, если попали и игрок не защищён; иначе — отход, чтобы не получить в ответ
          this.gap = this.lordy ? rnd(1.1, 1.8) : (rnd(0.5, 1.2) * (1.5 - d.aggr)) * (hit ? 0.4 : 1);
          if (!hit || this.lordy) this.retreatT = rnd(0.35, 0.7) * (0.4 + iq);
        }
        if (pl.t > 2.5) { this.plan = null; I.atk = false; }
      }
    }
    if (this.after && this.now > this.after + 0.8) this.after = 0;

    // ---- движение ----
    let mx = 0, mz = 0; const pr = p.reach() + BODY_R, ideal = Math.max(rch + BODY_R - 0.05, Math.min(pr + 0.2, rch + BODY_R + 0.35));
    if (this.strafeT <= 0) { this.strafe = -this.strafe; this.strafeT = rnd(0.8, 2.6); }
    const pressure = (p.exhaust || p.stam < 22 || p.state === 'recover' || p.state === 'stagger');
    if (this.mode === 'flee' && dist < 6) { mz = -1; mx = this.strafe * 0.5; }
    else if (this.mode === 'panic') { mz = Math.sin(this.now * 7) * 0.9; mx = Math.cos(this.now * 5) * 0.9; }
    else if (f.stam < 25) { mz = dist < 3.2 ? -0.6 : 0; mx = this.strafe * 0.4; }
    else if (guardNow || (this.def && th)) { mz = dist < 1.6 ? -0.4 : 0; mx = this.strafe * 0.3; }
    else if (this.retreatT > 0 && dist < pr + 1.0) { mz = -0.9; mx = this.strafe * 0.5; }
    else if (pressure && dist > rch + BODY_R - 0.1) { mz = 1; mx = this.strafe * 0.2; }
    else if (dist > ideal + 0.8) { mz = 1; mx = this.strafe * 0.25; }
    else if (dist > ideal) { mz = 0.45; mx = this.strafe * 0.6; }
    else if (dist < pr - 0.05 && p.state !== 'recover') { mz = -0.8; mx = this.strafe * 0.4; }      // держим дистанцию вне вашей досягаемости
    else if (dist < 1.25) { mz = -0.8; mx = this.strafe * 0.4; }
    else { mz = Math.sin(this.now * 0.9) * 0.3; mx = this.strafe * 0.7; }
    if (this.plan) { mx *= 0.3; mz = Math.max(mz, 0) * 0.6; }
    if (this.def && th && this.def.kind === 'back' && f.state === 'idle') { mz = -1; mx = this.strafe * 0.4; }
    const rr = Math.hypot(f.pos[0], f.pos[2]);
    if (rr > ARENA_R - 1.3) { const tc = V.norm([-f.pos[0], 0, -f.pos[2]]); mx = V.dot(tc, f.right) * 0.9; mz = V.dot(tc, f.fwd) * 0.9; }
    I.mx = mx; I.mz = mz;
    if (this.dodgeReq) { if (I.dodge) { I.mx = this.dodgeReq[0]; I.mz = this.dodgeReq[1]; } this.dodgeReq = null; }

    // пинок: сломать «черепаху» и сразу атаковать
    if (dist < 1.3 && p.state === 'guard' && p.gTime > 0.8 && this.kickCool <= 0 && f.stam > 20 && Math.random() < 0.04 + iq * 0.08) {
      I.kick = true; this.kickCool = rnd(2.5, 5) * (this.lordy ? 0.6 : 1); this.after = this.now + 0.3; this.gap = Math.min(this.gap, 0);
    }
    if (f.state === 'stagger' || f.state === 'dead') { this.plan = null; this.wantGuard = false; this.def = null; I.atk = I.grd = false; }
  }
}
if (typeof module !== 'undefined') module.exports = { AI };
