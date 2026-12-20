'use strict';
/* SwordA — онлайн-дуэль.
   Схема lockstep: оба клиента считают один и тот же бой, обмениваясь только вводом (по тикам 1/60 с).
   Сервер лишь знакомит игроков и пересылает сообщения. Раз в секунду клиенты сверяют контрольные суммы,
   при расхождении (например, разные браузеры считают sin/cos чуть по-разному) гость получает снимок состояния хозяина. */
const TICK = 1 / 60;
const QI = v => Math.round(v * 1000) / 1000;
class Net {
  constructor(game, hooks) {
    this.game = game; this.h = hooks || {}; this.ws = null; this.state = 'off'; this.code = ''; this.side = 0; this.rtt = 80;
    this.live = Net.newLive(); this.rtts = []; this.stN = 0; this.tps = 0; this.tpsN = 0; this.tpsT = 0; this.stallsPS = 0; this.bump = 0; this.lastStall = 0; this.active = false; this.menuOpen = false; this.reset();
  }
  static newLive() { return { mx: 0, mz: 0, atk: false, grd: false, aim: [0, 0], gaim: [0, 1], stance: -1, grip: false, dodge: false, kick: false }; }
  reset() {
    this.tick = 0; this.sent = -1; this.D = 7; this.inp = [new Map(), new Map()]; this.acc = 0; this.stall = 0; this.stallWin = 0;
    this.myH = new Map(); this.peerH = new Map(); this.snapAt = 0; this.pendingSnap = null; this.lastResync = -9; this.resyncs = 0;
    this.hlog = {}; this.holdAt = -1; this.cfg = null; this.rm = [false, false]; this.ended = false;
  }
  // ---------- соединение ----------
  connect(url) {
    return new Promise((resolve, reject) => {
      this.close(); let done = false; this.state = 'connecting';
      let ws; try { ws = new WebSocket(url); } catch (e) { this.state = 'off'; return reject(new Error('Неверный адрес сервера')); }
      this.ws = ws;
      const to = setTimeout(() => { if (!done) { done = true; try { ws.close(); } catch (e) {} this.state = 'off'; reject(new Error('Сервер не отвечает (бесплатный Render просыпается до минуты — попробуйте ещё раз)')); } }, 70000);
      ws.onopen = () => { if (done) return; done = true; clearTimeout(to); this.state = 'idle'; this.pingT = setInterval(() => this.sendPing(), 1000); this.sendPing(); resolve(); };
      ws.onerror = () => { if (!done) { done = true; clearTimeout(to); this.state = 'off'; reject(new Error('Не удалось подключиться к серверу')); } };
      ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } this.onServer(m); };
      ws.onclose = () => { clearInterval(this.pingT); const was = this.state; this.state = 'off'; this.ws = null; if (!done) { done = true; clearTimeout(to); reject(new Error('Соединение закрыто')); } else this.h.onClosed && this.h.onClosed(was); };
    });
  }
  close() { if (this.ws) { try { this.ws.onclose = null; this.ws.close(); } catch (e) {} this.ws = null; } clearInterval(this.pingT); this.state = 'off'; this.active = false; }
  send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  rel(d) { this.send({ t: 'rel', d }); }
  sendPing() { this.send({ t: 'ping', c: performance.now() }); }
  create() { this.state = 'waiting'; this.send({ t: 'create' }); }
  join(code) { this.state = 'waiting'; this.send({ t: 'join', code }); }
  quick() { this.state = 'waiting'; this.send({ t: 'quick' }); }
  leave() { this.send({ t: 'leave' }); this.active = false; if (this.state !== 'off') this.state = 'idle'; }
  onServer(m) {
    switch (m.t) {
      case 'hi': this.h.onStatus && this.h.onStatus('online', m.online); break;
      case 'created': this.code = m.code; this.h.onCreated && this.h.onCreated(m.code); break;
      case 'queued': this.h.onQueued && this.h.onQueued(); break;
      case 'err': this.state = 'idle'; this.h.onError && this.h.onError(m.msg); break;
      case 'pong': { const r = performance.now() - m.c; this.rtts.push(r); if (this.rtts.length > 10) this.rtts.shift(); this.rtt = this.rtt * 0.6 + r * 0.4; this.adaptDelay(); break; }
      case 'matched': this.side = m.side; this.code = m.code; this.state = 'matched'; this.reset(); this.h.onMatched && this.h.onMatched(m.side, m.code); break;
      case 'opp_left': if (this.active || this.state === 'matched') { this.active = false; this.state = 'idle'; this.h.onOppLeft && this.h.onOppLeft(); } break;
      case 'rel': this.onRel(m.d || {}); break;
    }
  }
  adaptDelay() {
    // Ввод должен дойти до соперника за ОДИН путь (≈ RTT/2) + запас на разброс. Раньше брали полный RTT — это вдвое дольше нужного.
    const a = this.rtts, mn = Math.min(...a), mx = Math.max(...a), one = mn / 2 + (mx - mn) * 0.8;
    if (this.bump > 0 && performance.now() - this.lastStall > 20000) { this.bump--; this.lastStall = performance.now(); }
    const want = Math.max(6, Math.min(16, Math.ceil(one / (TICK * 1000)) + 3 + this.bump));
    // плавность важнее минимальной задержки: ожидание пакета = видимый «фриз», а затем рывок
    if (want > this.D) this.D = want; else if (want < this.D && performance.now() - (this.dDown || 0) > 5000) { this.D--; this.dDown = performance.now(); }       // растёт сразу, снижается плавно
  }
  // ---------- сообщения между игроками ----------
  onRel(d) {
    switch (d.k) {
      case 'g': if (this.side === 0) { if (this.hostInfo) this.hostStart(d); else this.pendG = d; } break;                      // гость сообщил выбранный меч → хозяин задаёт условия боя
      case 'cfg': if (this.side === 1) this.startMatch(d.cfg); break;
      case 'i': for (const [t, v] of d.a) this.inp[1 - this.side].set(t, this.unpack(v)); break;
      case 'h': this.peerH.set(d.t, d.h); this.checkHash(d.t); break;
      case 'rs': if (this.side === 0 && !this.snapAt) { this.snapAt = this.tick + 60; this.rel({ k: 'sat', t: this.snapAt }); } break;   // гость просит пересинхронизацию
      case 'sat': if (this.side === 1) this.holdAt = d.t; break;                   // хозяин назначил тик снимка: гость дожидается его на этом тике
      case 'snap': if (this.side === 1) this.pendingSnap = d; break;
      case 'rm': this.rm[1 - this.side] = true; this.tryRematch(); break;
    }
  }
  // ---------- старт боя ----------
  begin(sword, map, armor) {      // вызывается после 'matched'
    this.myCfg = { sword, map, armor };
    if (this.side === 1) this.rel({ k: 'g', sword });
    else { this.hostInfo = this.myCfg; if (this.pendG) { const g = this.pendG; this.pendG = null; this.hostStart(g); } }
  }
  hostStart(g) {
    const c = this.hostInfo, cfg = { map: c.map, armor: c.armor, swords: [c.sword, g.sword], seed: (Math.random() * 4294967295) >>> 0 };
    this.rel({ k: 'cfg', cfg }); this.startMatch(cfg);
  }
  startMatch(cfg) {
    const keepRtt = this.rtt, side = this.side; this.cfg = cfg; this.hlog = {}; this.holdAt = -1; this.tick = 0; this.sent = -1; this.inp = [new Map(), new Map()]; this.acc = 0;
    this.myH.clear(); this.peerH.clear(); this.pendingSnap = null; this.snapAt = 0; this.rm = [false, false]; this.ended = false; this.stall = 0;
    SimRng.seed(cfg.seed); this.live = Net.newLive(); this.active = true; this.state = 'playing';
    this.h.onStart && this.h.onStart(cfg, side);
  }
  tryRematch() {
    if (this.rm[0] && this.rm[1] && this.cfg) { const c = Object.assign({}, this.cfg, { seed: (this.cfg.seed + 7919) >>> 0 }); this.startMatch(c); }
  }
  askRematch() { this.rm[this.side] = true; this.rel({ k: 'rm' }); this.tryRematch(); }
  // ---------- ввод ----------
  sample() {
    const L = this.live, v = this.menuOpen ? Net.newLive() : L;
    const s = { mx: v.mx, mz: v.mz, atk: !!v.atk, grd: !!v.grd, aim: [QI(v.aim[0]), QI(v.aim[1])], gaim: [QI(v.gaim[0]), QI(v.gaim[1])], stance: v.stance, grip: !!v.grip, dodge: !!v.dodge, kick: !!v.kick };
    L.stance = -1; L.grip = false; L.dodge = false; L.kick = false;      // одноразовые команды «потрачены»
    if (this.menuOpen) { L.atk = false; L.grd = false; }
    return s;
  }
  pack(s) { return [s.mx, s.mz, s.atk ? 1 : 0, s.grd ? 1 : 0, s.aim[0], s.aim[1], s.gaim[0], s.gaim[1], s.stance, s.grip ? 1 : 0, s.dodge ? 1 : 0, s.kick ? 1 : 0]; }
  unpack(a) { return { mx: a[0], mz: a[1], atk: !!a[2], grd: !!a[3], aim: [a[4], a[5]], gaim: [a[6], a[7]], stance: a[8], grip: !!a[9], dodge: !!a[10], kick: !!a[11] }; }
  // ---------- главный шаг: вызывается каждый кадр ----------
  frame(dt) {
    const g = this.game; if (!this.active || !g.player || g.paused) return;
    this.acc = Math.min(0.1, this.acc + dt); let steps = 0, out = [];
    const me = this.side, op = 1 - me;
    while (this.acc >= TICK * 0.93 && steps < 2) {     // допуск 7% убирает «дребезг» 0/2 тика на кадр при vsync
      // отправляем свой ввод на D тиков вперёд
      while (this.sent < this.tick + this.D) { const s = this.sample(); this.sent++; this.inp[me].set(this.sent, s); out.push([this.sent, this.pack(s)]); }
      if (out.length) { this.rel({ k: 'i', a: out }); out = []; }
      const t = this.tick, a = this.inp[0].get(t), b = this.inp[1].get(t);
      if (!a || !b) { if (this.stall === 0) { const n = performance.now(); if (n - this.lastStall > 1000) { this.bump = Math.min(6, this.bump + 1); this.lastStall = n; this.D = Math.min(16, this.D + 1); } } this.stall += dt; break; }   // потерянное на ожидании время потом нагоняется (до 5 тиков за кадр), иначе игра идёт «в замедлении»
      if (this.holdAt === t && !(this.pendingSnap && this.pendingSnap.t === t)) { this.holdMs = (this.holdMs || 0) + dt; if (this.holdMs > 3) { this.holdAt = -1; this.holdMs = 0; } else { this.stall += dt; this.acc = Math.min(this.acc, TICK * 2); break; } }
      this.stall = 0;
      // снимки для пересинхронизации
      if (this.side === 0 && this.snapAt && t >= this.snapAt) { this.snapAt = 0; this.rel({ k: 'snap', t, s: g.snapshot() }); }
      if (this.pendingSnap && this.pendingSnap.t === t) { this.holdAt = -1; g.applySnapshot(this.pendingSnap.s); this.pendingSnap = null; this.myH.clear(); this.peerH.clear(); }
      else if (this.pendingSnap && this.pendingSnap.t < t) this.pendingSnap = null;
      this.tpsN++; g.netStep(a, b); this.inp[0].delete(t - 2); this.inp[1].delete(t - 2);
      this.tick++; this.acc -= TICK; steps++;
      if (this.tick % 60 === 0) { const h = g.stateHash(); this.myH.set(this.tick, h); this.hlog[this.tick] = h; this.rel({ k: 'h', t: this.tick, h }); this.checkHash(this.tick); }
      if (g.paused) { this.active = false; this.ended = true; break; }      // матч завершён (у обоих одновременно)
    }
    const nw = performance.now(); if (nw - this.tpsT > 1000) { this.tps = this.tpsN; this.tpsN = 0; this.tpsT = nw; }
    if (this.stall > 3) this.h.onStall && this.h.onStall(this.stall);
  }
  checkHash(t) {
    if (!this.myH.has(t) || !this.peerH.has(t)) return;
    const ok = this.myH.get(t) === this.peerH.get(t); this.myH.delete(t); this.peerH.delete(t);
    if (!ok && this.side === 1 && this.tick - this.lastResync > 180) { this.lastResync = this.tick; this.resyncs++; this.rel({ k: 'rs' }); }
  }
  get ping() { return Math.round(this.rtt); }
}
if (typeof module !== 'undefined') module.exports = { Net };
