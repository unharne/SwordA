'use strict';
/* SwordA — игровой цикл: режимы «Дуэль» и «Тренировка», разрешение ударов, блоки/парирования, камера, частицы */
class Game {
  constructor(renderer, sound, ui) {
    this.r = renderer; this.snd = sound; this.ui = ui; this.world = new World();
    this.mode = null; this.paused = true; this.particles = []; this.flash = { v: 0, pos: [0, 2, 0] };
    this.cam = { yaw: 0, pitch: 0, pos: [0, 1.7, -4], look: [0, 1.4, 0], up: [0, 1, 0], shake: 0, fov: 70 * Math.PI / 180 }; this.hitstop = 0; this.time = 0;
    this.player = null; this.foe = null; this.ai = null; this.opts = { diff: 1, pArmor: 1, eArmor: 1, hints: true, map: 'cathedral' };
    this.round = { state: 'none', t: 0, wins: [0, 0], n: 1 }; this.infStam = true; this.dummyPos = 0;
  }
  sfx(n, v = 1) { this.snd && this.snd.play(n, v); }
  pp(f, dy) { return f === this.player ? 'self' : V.add(f.pos, [0, dy, 0]); } // у игрока (камера в его глазах) надписи идут в центр экрана

  start(mode, opts) {
    Object.assign(this.opts, opts || {}); this.mode = mode; this.setMap(this.opts.map); this.particles.length = 0;
    this.player = new Fighter({ name: 'Вы', isPlayer: true, pos: [0, 0, -2.0], yaw: 0, armor: this.opts.pArmor, color: [0.14, 0.22, 0.5], skin: [0.75, 0.58, 0.47] });
    this.player.game = this; this.player.sword = SWORDS[(this.opts.sword | 0) % SWORDS.length] || SWORDS[0];
    if (mode === 'duel') {
      const st = this.opts.stage, D = this.foeAI = st ? st.ai : DIFFS[this.opts.diff], lord = st ? !!st.lord : this.opts.diff === 3;
      this.foe = new Fighter(lord
        ? { name: 'Тёмный лорд', pos: [0, 0, 1.9], yaw: Math.PI, armor: 2, color: [0.07, 0.04, 0.09], skin: [0.5, 0.4, 0.4], maxHp: 150, lord: true }
        : { name: st ? st.name : 'Чёрный рыцарь', pos: [0, 0, 1.9], yaw: Math.PI, armor: st ? st.armor : this.opts.eArmor, color: [0.5, 0.06, 0.08], skin: [0.62, 0.48, 0.4], maxHp: st ? st.hp : D.hp });
      this.foe.sword = lord ? null : (st ? SWORDS[(CAMPAIGN.indexOf(st) * 5 + 2) % SWORDS.length] : pick(SWORDS));
      if (!lord) this.foe.dmgMul = st ? st.dmg : (D.dmg || 1);
      this.foe.game = this; this.foe.foe = this.player; this.player.foe = this.foe;
      this.ai = new AI(this.foe, D); this.round = { state: 'ready', t: 2.6, wins: [0, 0], n: 1 };
      this.ui.banner('РАУНД 1', 'К бою!');
    } else if (mode === 'train') {
      this.foe = new Dummy([0, 0, 0.3]); this.foe.armor = 0; this.player.foe = this.foe; this.ai = null;
      this.round = { state: 'train', t: 0, wins: [0, 0], n: 1 }; this.infStam = true; this.dummyPos = 0;
    }
    if (mode === 'pvp') this.startPvp();
    this.snapCamera(); this.paused = false; this.snd.started = true;
  }
  // онлайн-дуэль: два живых бойца, одинаковая «каноническая» расстановка у обоих игроков (сторона 0 — z=-2, сторона 1 — z=1.9)
  startPvp() {
    const o = this.opts, side = o.side | 0, sw = o.swords || [0, 0];
    const mk = i => {
      const f = new Fighter({ name: i === side ? 'Вы' : 'Соперник', isPlayer: i === side, pos: i ? [0, 0, 1.9] : [0, 0, -2.0], yaw: i ? Math.PI : 0, armor: o.armor ?? 1,
        color: i ? [0.5, 0.06, 0.08] : [0.14, 0.22, 0.5], skin: i ? [0.62, 0.48, 0.4] : [0.75, 0.58, 0.47] });
      f.game = this; f.human = true; f.sword = SWORDS[(sw[i] | 0) % SWORDS.length] || SWORDS[0]; return f;
    };
    this.fighters = [mk(0), mk(1)]; this.fighters[0].foe = this.fighters[1]; this.fighters[1].foe = this.fighters[0];
    this.player = this.fighters[side]; this.foe = this.fighters[1 - side]; this.ai = null; this.foeAI = null; this.side = side;
    this.round = { state: 'ready', t: 2.6, wins: [0, 0], n: 1 }; this.hitstop = 0; this.time = 0;
    this.ui.banner('РАУНД 1', 'К бою!');
  }
  // один шаг онлайн-симуляции (строго 1/60 с) с входными данными обоих бойцов
  netStep(i0, i1) {
    const cl = v => ({ mx: v.mx, mz: v.mz, atk: v.atk, grd: v.grd, aim: v.aim.slice(), gaim: v.gaim.slice(), stance: v.stance, grip: v.grip, dodge: v.dodge, kick: v.kick });
    this.fighters[0].in = cl(i0); this.fighters[1].in = cl(i1); this.update(1 / 60);
  }
  // контрольная сумма состояния (одинакова у обоих игроков, пока симуляции совпадают)
  stateHash() {
    const q = v => Math.round(v * 400); let s = '';
    for (const f of this.fighters) s += [q(f.pos[0]), q(f.pos[2]), q(f.yaw), Math.round(f.hp), Math.round(f.stam * 4), f.state, q(f.st), f.stance, f.grip, f.gOct, q(f.wt), f.armor].join(',') + ';';
    const R = this.round, w = this.side ? [R.wins[1], R.wins[0]] : R.wins; s += R.state + R.n + w.join('-') + Math.round(this.hitstop * 100);
    let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0;
  }
  // полный снимок боевого состояния (для пересинхронизации гостя по состоянию хозяина)
  snapshot() {
    const SKIP = new Set(['game', 'foe', 'rg', 'sword', 'look', 'in', 'time', 'ph', 'pd', 'from', '_ps', 'tw', 'crouch', 'tilt', 'sway', '_aura', 'flash']);
    const ser = f => { const o = {}; for (const k of Object.keys(f)) if (!SKIP.has(k)) o[k] = f[k]; return JSON.stringify(o); };
    const R = this.round, w = this.side ? [R.wins[1], R.wins[0]] : R.wins;
    return { f: this.fighters.map(ser), r: { state: R.state, t: R.t, n: R.n, w }, hs: this.hitstop, rng: SimRng.s };
  }
  applySnapshot(S) {
    this.fighters.forEach((f, i) => Object.assign(f, JSON.parse(S.f[i])));
    const R = this.round; R.state = S.r.state; R.t = S.r.t; R.n = S.r.n; R.wins = this.side ? [S.r.w[1], S.r.w[0]] : S.r.w.slice(); this.hitstop = S.hs; SimRng.seed(0); SimRng.s = S.rng;
  }
  setMap(id) { if (!this.world || this.world.map !== id) this.world = new World(id); this.world.clearBlood(); this.r.setEnv && this.r.setEnv(ENVS[id] || ENVS.cathedral); }
  newRound() {
    this.world.clearBlood(); this.particles.length = 0;
    const p = this.player, e = this.foe;
    const pv = this.mode === 'pvp', a = pv ? this.fighters[0] : p, b = pv ? this.fighters[1] : e;
    a.reset(); b.reset(); a.pos = [0, 0, -2.0]; a.yaw = 0; b.pos = [0, 0, 1.9]; b.yaw = Math.PI;
    this.ai = pv ? null : new AI(e, this.foeAI); this.round.state = 'ready'; this.round.t = 2.2; this.round.n++;
    this.ui.banner('РАУНД ' + this.round.n, 'К бою!'); this.sfx('bell');
  }
  resetTraining() { if (this.mode === 'train') { this.foe.reset(); this.player.hp = 100; this.player.stam = 100; this.ui.clearLog(); } }
  cycleDummyArmor() { if (this.mode === 'train') { this.foe.armor = (this.foe.armor + 1) % 3; this.sfx('ui'); } }
  moveDummy() { if (this.mode === 'train') { this.dummyPos = (this.dummyPos + 1) % 4; const P = [[0, 0.3], [2.2, 1.4], [-2.4, 2.6], [0.4, 3.6]][this.dummyPos]; this.foe.pos = [P[0], 0, P[1]]; this.sfx('ui'); } }

  // ===== частицы =====
  spark(p, n, col, spd = 4, g = 9, size = 2.5, life = 0.45) {
    for (let i = 0; i < n; i++) this.particles.push({ pos: p.slice(), vel: [rnd(-1, 1) * spd, rnd(-0.2, 1) * spd, rnd(-1, 1) * spd], col: col.slice(), size: size * rnd(0.6, 1.3), life: life * rnd(0.5, 1.2), max: life, g });
  }
  blood(p, dir, n) {
    for (let i = 0; i < n; i++) this.particles.push({ pos: p.slice(), vel: [dir[0] * rnd(1, 4) + rnd(-1.5, 1.5), rnd(0.5, 3.5), dir[2] * rnd(1, 4) + rnd(-1.5, 1.5)], col: [0.5 + rnd(0, 0.3), 0.02, 0.03], size: rnd(2, 4), life: rnd(0.5, 1.1), max: 1, g: 11, blood: true });
  }
  updateParticles(dt) {
    const P = this.particles;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.life -= dt;
      if (p.life <= 0) { P.splice(i, 1); continue; }
      p.vel[1] -= p.g * dt; p.pos[0] += p.vel[0] * dt; p.pos[1] += p.vel[1] * dt; p.pos[2] += p.vel[2] * dt;
      if (p.pos[1] < 0.03) { if (p.blood && Math.random() < 0.35) this.world.addBlood(p.pos[0], p.pos[2], rnd(0.05, 0.2)); P.splice(i, 1); }
    }
    this.flash.v = Math.max(0, this.flash.v - dt * 7);
  }
  hitFx(p, kind, dir, n = 1, sw = null) {
    this.flash.v = 1; this.flash.pos = [p[0], p[1] + 0.3, p[2]]; this.flash.col = sw ? sw.flash : null;
    if (kind === 'metal') this.spark(p, 12 * n, [1, 0.85, 0.4], 5);
    else if (kind === 'clash') { this.spark(p, 22, [1, 0.9, 0.55], 6); this.spark(p, 8, [1, 1, 1], 3, 5, 3.5, 0.2); }
    else if (kind === 'hay') this.spark(p, 12, [0.75, 0.6, 0.3], 3, 6, 3, 0.7);
    else { this.blood(p, dir, 12 * n); if (p[1] < 1) this.world.addBlood(p[0] + dir[0] * 0.4, p[2] + dir[2] * 0.4, rnd(0.2, 0.5)); }
    if (sw) this.swordFx(sw, p, dir || [0, 0, 1], kind, Math.min(2, Math.max(0.6, n)));
  }
  // эффекты оружия при попадании (kind: flesh — рана, metal/clash — удар о металл/клинок)
  swordFx(sw, p, dir, kind, n) {
    const body = kind === 'flesh' || kind === 'hay', big = body ? n : 0.7, P = this.particles, id = sw.id;
    const burst = (cnt, col, spd, g, size, life, up = 0) => { for (let i = 0; i < cnt; i++) P.push({ pos: p.slice(), vel: [rnd(-1, 1) * spd + dir[0] * spd * 0.3, rnd(-0.3, 1) * spd + up, rnd(-1, 1) * spd + dir[2] * spd * 0.3], col: col.slice(), size: size * rnd(0.7, 1.3), life: life * rnd(0.6, 1.2), max: life, g }); };
    if (id === 'steel') { if (body) burst(6, [1, 0.9, 0.6], 3, 9, 2, 0.35); }
    else if (id === 'ember') { burst(Math.round(16 * big), [1, 0.5, 0.1], 4.5, -0.5, 2.6, 0.7, 1.2); burst(Math.round(10 * big), [1, 0.85, 0.35], 2.5, -2.4, 2, 1.1, 1); burst(5, [1, 1, 0.8], 1.5, 0, 4, 0.18); }
    else if (id === 'frost') { burst(Math.round(18 * big), [0.72, 0.93, 1], 4.2, 7, 2.2, 0.65); burst(Math.round(10 * big), [1, 1, 1], 1.4, 0.4, 1.7, 1.3); burst(4, [0.8, 1, 1], 1, 0, 4.5, 0.22); }
    else if (id === 'storm') { burst(Math.round(16 * big), [0.8, 0.85, 1], 8, 0, 3.2, 0.2); burst(Math.round(8 * big), [0.65, 0.5, 1], 5, 2, 2.4, 0.4); burst(4, [1, 1, 1], 1, 0, 5, 0.12);
      for (let i = 0; i < 6; i++) { const q = p.slice(), d = [rnd(-1, 1), rnd(-0.3, 1), rnd(-1, 1)]; for (let k = 0; k < 5; k++) { q[0] += d[0] * 0.14 + rnd(-0.07, 0.07); q[1] += d[1] * 0.14 + rnd(-0.07, 0.07); q[2] += d[2] * 0.14 + rnd(-0.07, 0.07); P.push({ pos: q.slice(), vel: [0, 0, 0], col: [0.8, 0.85, 1], size: 2.6, life: 0.1 + 0.05 * k, max: 0.2, g: 0 }); } } }
    else if (id === 'thirst') { if (body) this.blood(p, dir, Math.round(10 * big)); burst(Math.round(12 * big), [0.75, 0.04, 0.09], 1.8, -1.2, 3.6, 1.0, 0.6); burst(6, [0.4, 0.02, 0.05], 3, 6, 2.4, 0.6); }
    else if (id === 'dawn') { burst(Math.round(16 * big), [1, 0.9, 0.45], 2.8, -0.9, 2.3, 1.2, 0.8); burst(Math.round(8 * big), [1, 1, 0.9], 5, 2, 2, 0.35); burst(4, [1, 0.95, 0.7], 1, 0, 5.5, 0.22); }
  }
  // след клинка при ударе и «дыхание» клинка в покое
  swordTrail(f, dt) {
    const sw = f.sword; if (!sw || !f.rg || f.isDummy || f.state === 'dead') return;
    const tr = sw.trail, P = this.particles, R = f.rg;
    if (f.state === 'strike') {
      const u = f.st / f.attack.dur;
      if (u > 0.25 && u < 0.9) for (let i = 0; i < tr.n; i++) { const pos = V.lerp(R.swG, R.swTip, rnd(0.45, 1)); if (tr.jit) { pos[0] += rnd(-tr.jit, tr.jit); pos[1] += rnd(-tr.jit, tr.jit); pos[2] += rnd(-tr.jit, tr.jit); } P.push({ pos, vel: [rnd(-0.15, 0.15), tr.vy + rnd(-0.1, 0.1), rnd(-0.15, 0.15)], col: tr.col.slice(), size: tr.size * rnd(0.8, 1.2), life: tr.life * rnd(0.7, 1.2), max: tr.life, g: tr.g }); }
    }
    const a = sw.aura; if (!a) return;
    f._aura = (f._aura || 0) + dt * a.rate * (f.state === 'strike' ? 1.8 : 1);
    while (f._aura >= 1) { f._aura--; const pos = V.lerp(R.swG, R.swTip, rnd(0.25, 1)); P.push({ pos, vel: [rnd(-a.spd, a.spd), a.vy + rnd(-a.spd, a.spd) * 0.5, rnd(-a.spd, a.spd)], col: a.col.slice(), size: a.size * rnd(0.7, 1.2), life: a.life * rnd(0.6, 1.1), max: a.life, g: a.g }); }
  }

  // ===== бой =====
  guardRaise(f) { return 0.14 * f.stc.guardTime * (f.stc.guardFast.includes(f.gOct) ? 0.6 : 1) * (f.grip === 1 ? 0.85 : 1); }
  coverage(def, A) {
    const tol = def.grip === 1 ? 1 : 0, g = def.gOct;
    let per, par;
    if (!A.thrust) { const t = octVec(A.oct), need = octOf(t[0], -t[1]), d = octDist(g, need); per = d <= tol; par = d <= tol + 1; }
    else {
      const S = { head: [[1, 2, 3], [0, 4]], torso: [[0, 4], [1, 3, 5, 7]], leg: [[5, 6, 7], [0, 4]], arm: [[0, 4], [1, 3, 5, 7]] }[A.zone] || [[0, 4], [1, 3, 5, 7]];
      per = S[0].includes(g) || (tol && S[1].includes(g)); par = per || S[1].includes(g);
    }
    return per ? 2 : par ? 1 : 0;
  }
  midBlade(att, def) {
    const gp = def.rg ? V.lerp(def.rg.swG, def.rg.swTip, 0.55) : V.add(def.pos, [0, 1.3, 0]), ap = att.rg ? V.lerp(att.rg.swG, att.rg.swTip, 0.8) : gp;
    return V.lerp(ap, gp, 0.5);
  }
  onKick(f) {
    const e = f.foe; if (!e) return;
    const d = V.dist(f.pos, e.pos), dir = V.norm(V.sub(e.pos, f.pos));
    this.sfx('kick');
    if (d > 1.35) return;
    if (e.isDummy) { e.hit('torso', dir, 1); this.hitFx(V.add(e.pos, [0, 1, 0]), 'hay', dir); return; }
    if (e.invuln > 0) return;
    e.push(dir, 0.9); e.stam = Math.max(0, e.stam - 12);
    e.stagger(e.state === 'guard' ? 0.75 : 0.55); this.cam.shake = Math.max(this.cam.shake, 0.12);
    this.ui.popup('ПИНОК!', this.pp(e, 1.8), 'info'); this.hitFx(V.add(e.pos, [0, 0.9, 0]), 'metal', dir, 0.3);
  }
  onImpact(att) {
    const def = att.foe, A = att.attack; if (!def) return;
    const dist = V.dist(att.pos, def.pos), ok = dist <= att.reach() + BODY_R + 0.15;
    const dir = V.norm(V.sub(def.pos, att.pos)), zone = A.zone, Z = ZONES[zone];
    if (!ok) { A.whiff = true; return; }
    const zp = def.isDummy ? def.zonePos(zone) : def.toWorld([Z.x * (Math.random() < 0.5 ? -1 : 1), Z.y, 0.15]);
    if (def.isDummy) {
      const coef = damageCoef(def.armor, A.kind, zone), dmg = Math.round(A.dmg * Z.mult * coef);
      def.hit(zone, dir, A.power); this.hitFx(zp, def.armor ? 'metal' : 'hay', dir, 1, att.sword); this.sfx(def.armor ? 'plate' : 'thud');
      this.cam.shake = Math.max(this.cam.shake, 0.08 + A.power * 0.05);
      this.ui.hitLog({ zone: Z.name, dmg, kind: A.kind, thrust: A.thrust, name: A.thrust ? THRUST_NAME : CUTS[A.oct].name, power: A.power, armor: def.armor, coef });
      this.ui.popup((dmg >= 1 ? dmg : '0') + (coef < 0.3 ? ' (броня)' : ''), zp, coef < 0.3 ? 'armor' : 'dmg');
      return;
    }
    if (def.invuln > 0) { this.ui.popup('УВОРОТ', this.pp(def, 1.9), 'info'); A.whiff = true; return; }
    // столкновение клинков
    if (def.state === 'strike' && def.attack && !def.attack.impacted && def.st >= def.attack.dur * 0.5 - 0.14) {
      const mp = this.midBlade(att, def); this.hitFx(mp, 'clash', null, 1, att.sword); this.sfx('clang', 1.2); this.cam.shake = 0.25; this.hitstop = 0.06;
      const w = A.power - def.attack.power; att.stagger(w < -0.2 ? 0.75 : 0.4); def.stagger(w > 0.2 ? 0.75 : 0.4);
      att.push(V.mul(dir, -1), 0.4); def.push(dir, 0.4); att.stam = Math.max(0, att.stam - 6); def.stam = Math.max(0, def.stam - 6);
      this.ui.popup('СКРЕЩИВАНИЕ', V.add(mp, [0, 0.3, 0]), 'info'); return;
    }
    // защита
    if (def.state === 'guard') {
      const raise = this.guardRaise(def);
      if (def.gChange >= raise) {
        const cov = this.coverage(def, A), mp = this.midBlade(att, def);
        if (cov === 2) {
          const late = def.gChange - raise;
          if (late <= def.grp.parryWin * 0.9 * (att.lord ? 0.75 : 1)) {
            att.stagger(0.8); att.stam = Math.max(0, att.stam - 12); def.riposte = 1.1;
            this.hitFx(mp, 'clash', null, 1, att.sword); this.sfx('parry'); this.cam.shake = 0.22; this.hitstop = 0.08; att.push(V.mul(dir, -1), 0.5);
            this.ui.popup('ПАРИРОВАНИЕ!', this.pp(def, 2.0), 'good'); return;
          }
          const cost = A.dmg * 0.42 * def.stc.blockCost * def.grp.blockCost * def.arm.drain * (att.lord ? 1.45 : 1);
          this.hitFx(mp, 'metal', null, 1, att.sword); this.sfx('clang', 0.9); this.cam.shake = 0.14; att.push(V.mul(dir, -1), 0.25); def.push(dir, 0.18); att.recDur += 0.12;
          if (def.stam < cost) { def.stam = 0; def.stagger(0.9); this.ui.popup('ЗАЩИТА ПРОБИТА', this.pp(def, 2.0), 'bad'); }
          else { def.stam -= cost; this.ui.popup('БЛОК', this.pp(def, 2.0), 'info'); }
          return;
        }
        if (cov === 1) { this.hitFx(mp, 'metal', null, 1, att.sword); this.sfx('clang', 0.7); this.ui.popup('СЛАБЫЙ БЛОК', this.pp(def, 2.0), 'info'); this.applyHit(att, def, A, zp, dir, 0.4); def.stam = Math.max(0, def.stam - A.dmg * 0.3); return; }
      }
    }
    this.applyHit(att, def, A, zp, dir, 1);
  }
  applyHit(att, def, A, zp, dir, mul) {
    if (def.state === 'dead') return;
    const zone = A.zone, Z = ZONES[zone]; let coef = damageCoef(def.armor, A.kind, zone);
    if (att.lord) coef = Math.max(coef, 0.4);   // клинок лорда пробивает броню
    let counter = (def.state === 'windup' || def.state === 'strike') ? 1.15 : 1;
    let dmg = A.dmg * Z.mult * coef * mul * (att.riposte > 0 ? 1.3 : 1) * counter * (att.dmgMul || 1) * (def.lord ? 0.85 : 1);
    dmg = Math.max(coef < 0.3 ? 1 : 2, Math.round(dmg));
    def.hp -= dmg; def.flash = 1; def.lastHit = { zone, dmg }; def.zd[zone] = (def.zd[zone] || 0) + dmg; def.zf[zone] = 1;
    const armored = coef < 0.32;
    this.hitFx(zp, armored ? 'metal' : 'flesh', dir, dmg / 25, att.sword);
    this.sfx(armored ? 'plate' : 'flesh', clamp(dmg / 25, 0.5, 1.3));
    this.cam.shake = Math.max(this.cam.shake, clamp(dmg / 70, 0.1, 0.5)); if (dmg >= 14) this.hitstop = 0.07;
    this.ui.popup('-' + dmg + (armored ? ' (броня)' : ''), def === this.player ? 'self' : V.add(zp, [0, 0.35, 0]), def === this.player ? 'bad' : 'dmg');
    if (def === this.player) this.ui.hurt(clamp(dmg / 40, 0.2, 1));
    if (!def.lord) { if (zone === 'arm' && dmg >= 5) def.wound.arm = 7; if (zone === 'leg' && dmg >= 5) def.wound.leg = 7; }
    def.push(dir, clamp(dmg / 60, 0.1, 0.5));
    if (def.hp <= 0) { def.die(); def.push(dir, 0.6); this.hitFx(zp, 'flesh', dir, 2, att.sword); this.onDeath(def); return; }
    if (dmg >= 24) def.stagger(0.7); else if (dmg >= 12) def.stagger(0.42); else if (def.state === 'windup' || def.state === 'strike') def.stagger(0.28);
  }
  onDeath(f) {
    if (this.mode !== 'duel' && this.mode !== 'pvp') return;
    const R = this.round; if (R.state === 'end') return; R.state = 'end'; R.t = 3.4; const pw = f !== this.player;
    R.wins[pw ? 0 : 1]++; this.sfx(pw ? 'win' : 'lose');
    this.ui.banner(pw ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ', pw ? 'Враг повержен' : 'Вы пали', pw ? 'win' : 'lose');
  }

  // ===== обновление =====
  update(rdt) {
    if (this.paused || !this.player) return;
    let dt = Math.min(rdt, 0.05);
    if (this.hitstop > 0) { this.hitstop -= rdt; dt *= 0.08; }
    this.time += dt; this.world.update(dt);
    const pv = this.mode === 'pvp', p = pv ? this.fighters[0] : this.player, e = pv ? this.fighters[1] : this.foe, R = this.round;
    if (R.state === 'ready') { R.t -= dt; p.in.atk = p.in.grd = false; if (pv) e.in.atk = e.in.grd = false; if (R.t <= 0) { R.state = 'fight'; this.ui.banner('БОЙ!', '', 'fight'); this.sfx('whoosh', 1.2); } }
    else if (R.state === 'end') { R.t -= dt; if (R.t <= 0) { if (R.wins[0] >= 2 || R.wins[1] >= 2) { this.paused = true; this.ui.matchOver(R.wins[0] >= 2, R.wins); return; } this.newRound(); } }
    const fighting = R.state === 'fight' || R.state === 'train' || R.state === 'end';
    if (R.state === 'ready') { p.in.mx = p.in.mz = 0; if (pv) e.in.mx = e.in.mz = 0; }
    if (this.ai) { if (R.state === 'fight') this.ai.update(dt, p); else this.ai.idle(); }
    if (this.infStam && this.mode === 'train') p.stam = 100;
    p.update(dt);
    if (e.isDummy) e.update(dt, p); else e.update(dt);
    // дистанция, арена
    if (!e.isDummy) {
      const dx = e.pos[0] - p.pos[0], dz = e.pos[2] - p.pos[2], d = Math.hypot(dx, dz), min = 0.8;
      if (d < min && d > 0.001) { const k = (min - d) / 2 / d; p.pos[0] -= dx * k; p.pos[2] -= dz * k; e.pos[0] += dx * k; e.pos[2] += dz * k; }
    } else {
      const dx = e.pos[0] - p.pos[0], dz = e.pos[2] - p.pos[2], d = Math.hypot(dx, dz), min = 0.85;
      if (d < min) { p.pos[0] -= dx / d * (min - d); p.pos[2] -= dz / d * (min - d); }
    }
    for (const f of [p, e]) { if (f.isDummy) continue; const r = Math.hypot(f.pos[0], f.pos[2]); if (r > ARENA_R) { f.pos[0] *= ARENA_R / r; f.pos[2] *= ARENA_R / r; } }
    // след клинка
    for (const f of [p, e]) if (!f.isDummy && f.state !== 'dead' && !f.sword && f.state === 'strike' && f.rg) { const u = f.st / f.attack.dur; if (u > 0.25 && u < 0.9) this.particles.push({ pos: V.lerp(f.rg.swG, f.rg.swTip, rnd(0.6, 1)), vel: [0, 0, 0], col: [0.8, 0.85, 1], size: 2.2, life: 0.13, max: 0.13, g: 0 }); }
    this.swordTrail(p, dt); this.swordTrail(e, dt);
    if (e.lord && e.alive() && Math.random() < dt * 14) this.particles.push({ pos: [e.pos[0] + rnd(-0.35, 0.35), rnd(0.2, 1.8), e.pos[2] + rnd(-0.35, 0.35)], vel: [rnd(-0.1, 0.1), rnd(0.5, 1.2), rnd(-0.1, 0.1)], col: [0.55, 0.53, 0.6], size: 1.5, life: 1.1, max: 0.9, g: -0.5 });
    this.updateParticles(dt); this.updateCamera(dt);
  }
  snapCamera() { const p = this.player, e = this.foe; this.cam.yaw = Math.atan2(e.pos[0] - p.pos[0], e.pos[2] - p.pos[2]); this.cam.pitch = 0; this.updateCamera(1); }
  // камера от первого лица: глаза бойца, захват цели, покачивание при ходьбе, наклон при ударах
  updateCamera(dt) {
    const p = this.player, e = this.foe, c = this.cam;
    const dx = e.pos[0] - p.pos[0], dz = e.pos[2] - p.pos[2], dist = Math.hypot(dx, dz);
    c.yaw += angDiff(c.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-9 * dt));
    const spd = Math.hypot(p.vel[0], p.vel[1]), ba = Math.min(1, spd / 3.5);
    const bobY = Math.abs(Math.sin(p.walk)) * 0.04 * ba, bobX = Math.sin(p.walk) * 0.025 * ba;
    let eye = p.lw(p.upper([bobX, 0.72 + bobY, 0.0]));
    const ty = e.isDummy ? 1.35 : (e.state === 'dead' ? 0.5 : 1.45);
    let pt = clamp(Math.atan2(ty - eye[1], Math.max(0.6, dist)), -0.7, 0.45);
    let nod = 0, roll = clamp(V.dot([p.vel[0], 0, p.vel[1]], p.right) * 0.012, -0.05, 0.05), fov = 70 * Math.PI / 180;
    if (p.state === 'strike' && p.attack) { const u = clamp(p.st / p.attack.dur, 0, 1), b = Math.sin(u * Math.PI); nod = -0.05 * b; roll += 0.05 * b * (p.attack.thrust ? 0 : octVec(p.attack.oct)[0]); fov += 0.04 * b; }
    if (p.state === 'stagger') nod = 0.1 * Math.sin(clamp(p.st / Math.max(0.1, p.staggerT), 0, 1) * Math.PI);
    if (p.state === 'dodge') nod = -0.06;
    if (p.fall) nod += p.fall * 0.5;
    c.pitch += (pt + nod - c.pitch) * (1 - Math.exp(-9 * dt));
    c.shake = Math.max(0, c.shake - dt * 1.6);
    if (c.shake > 0.002) { eye = V.add(eye, [rnd(-1, 1) * c.shake * 0.07, rnd(-1, 1) * c.shake * 0.07, rnd(-1, 1) * c.shake * 0.07]); roll += rnd(-1, 1) * c.shake * 0.03; }
    const cp = Math.cos(c.pitch), dir = [Math.sin(c.yaw) * cp, Math.sin(c.pitch), Math.cos(c.yaw) * cp], rt = [-Math.cos(c.yaw), 0, Math.sin(c.yaw)];
    c.pos = eye; c.look = V.add(eye, V.mul(dir, 5)); c.up = V.norm(V.add([0, 1, 0], V.mul(rt, roll))); c.fov = fov;
    if (this.debugCam) { c.pos = this.debugCam.pos; c.look = this.debugCam.look; c.up = [0, 1, 0]; }
  }
  project(w) {
    const m = this.r.vp, x = m[0] * w[0] + m[4] * w[1] + m[8] * w[2] + m[12], y = m[1] * w[0] + m[5] * w[1] + m[9] * w[2] + m[13], wv = m[3] * w[0] + m[7] * w[1] + m[11] * w[2] + m[15];
    if (wv < 0.1) return null; return [(x / wv * 0.5 + 0.5), (1 - (y / wv * 0.5 + 0.5))];
  }
  render() {
    if (!this.player) return;
    const r = this.r, c = this.cam;
    r.setLights(this.world.lights(this.flash, this.player.pos, this.foe.pos)); r.begin(c.pos, c.look, c.fov, this.time, c.up, 0.05);
    this.world.draw(r);
    this.foe.render(r); if (this.debugCam) this.player.render(r); else this.player.renderFP(r);
    r.drawParticles(this.particles, this.world.amb);
  }
}
if (typeof module !== 'undefined') module.exports = { Game };
