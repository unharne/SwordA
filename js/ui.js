'use strict';
/* SwordA — интерфейс: полосы здоровья, колесо направлений, стойки, всплывающие числа, журнал ударов, меню */
const OCT_NAMES = ['справа', 'справа-сверху', 'сверху', 'слева-сверху', 'слева', 'слева-снизу', 'снизу', 'справа-снизу'];

// ===== пиксельные значки (рисуются в SVG из клеток) =====
const PX = (() => {
  const mk = (w, h) => Array.from({ length: h }, () => Array(w).fill(null));
  const line = (g, x0, y0, x1, y1, c) => { const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx - dy; for (;;) { if (g[y0] && x0 >= 0 && x0 < g[0].length) g[y0][x0] = c; if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 > -dy) { e -= dy; x0 += sx; } if (e2 < dx) { e += dx; y0 += sy; } } };
  const rect = (g, x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (g[j] && i >= 0 && i < g[0].length) g[j][i] = c; };
  const bmp = (rows, pal) => rows.map(r => [...r].map(ch => pal[ch] || null));
  const svg = (g, size) => { const h = g.length, w = g[0].length; let s = `<svg class="px" width="${size}" height="${Math.round(size * h / w)}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">`; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y][x]) s += `<rect x="${x}" y="${y}" width="1" height="1" fill="${g[y][x]}"/>`; return s + '</svg>'; };
  const K = '#000', BONE = '#d8ccb2', RED = '#c8281c', RED2 = '#ff7a5a', DK = '#5a0a0a', STEEL = '#9aa0a8', FIG = '#6a5a50';
  const O = {};
  O.heart = bmp(['.11...11.', '1221.1221', '123221221', '122222221', '.1222221.', '..12221..', '...121...', '....1....'], { 1: K, 2: RED, 3: RED2 });
  O.bolt = (() => { const g = mk(9, 11), c = '#d8c9a0'; for (const d of [0, 1]) { line(g, 6 + d, 0, 2 + d, 5, c); line(g, 2 + d, 5, 6 + d, 5, c); line(g, 6 + d, 5, 3 + d, 10, c); } return g; })();
  O.inf = bmp(['.111.111.', '122212221', '.111.111.'], { 1: K, 2: '#d8c9a0' });
  O.x = bmp(['1.....1', '.1...1.', '..1.1..', '...1...', '..1.1..', '.1...1.', '1.....1'], { 1: RED });
  const shield = (c, c2) => bmp(['1111111', '1222221', '1222221', '1222221', '.12221.', '..121..', '...1...'], { 1: K, 2: c, 3: c2 });
  O.block = shield(STEEL); O.weak = shield('#5a5e64'); O.broken = bmp(['1111111', '1222221', '12.1.21', '121.121', '.12.21.', '..121..', '...1...'], { 1: K, 2: RED }); O.armor = shield('#7a8088');
  const sw = () => { const g = mk(11, 11); line(g, 1, 9, 9, 1, BONE); line(g, 9, 9, 1, 1, BONE); rect(g, 4, 4, 3, 3, '#ffe9a0'); line(g, 0, 8, 2, 10, RED); line(g, 10, 8, 8, 10, RED); return g; };
  O.parry = sw();
  O.clash = (() => { const g = mk(11, 11); line(g, 0, 0, 10, 10, '#ffd060'); line(g, 10, 0, 0, 10, '#ffd060'); line(g, 5, 0, 5, 10, BONE); line(g, 0, 5, 10, 5, BONE); rect(g, 4, 4, 3, 3, '#fff'); return g; })();
  O.dodge = (() => { const g = mk(11, 9); line(g, 0, 1, 7, 1, BONE); line(g, 2, 4, 10, 4, BONE); line(g, 0, 7, 7, 7, BONE); rect(g, 8, 0, 2, 3, BONE); rect(g, 8, 6, 2, 3, BONE); return g; })();
  O.kick = bmp(['..1111...', '..1221...', '..1221...', '..1221...', '1112221..', '12222221.', '11111111.'], { 1: K, 2: '#a89070' });
  // значки меню дуэли
  O.foe = bmp(['..11111..', '.1222221.', '122222221', '123121321', '122222221', '.1222221.', '..12121..', '..11111..'], { 1: K, 2: BONE, 3: K });
  O.you = bmp(['...111...', '..12221..', '.1222221.', '122222221', '123333321', '122121221', '122121221', '.1111111.'], { 1: K, 2: STEEL, 3: K });
  O.diff0 = (() => { const g = mk(11, 11); line(g, 1, 9, 8, 2, '#a07a4a'); line(g, 2, 9, 9, 2, '#7a5a30'); rect(g, 0, 8, 3, 3, '#5a3a20'); return g; })();
  O.diff1 = (() => { const g = mk(11, 11); line(g, 2, 8, 9, 1, BONE); line(g, 3, 8, 10, 1, STEEL); line(g, 1, 6, 4, 9, '#a89c82'); line(g, 1, 7, 3, 9, '#a89c82'); rect(g, 0, 9, 2, 2, RED); return g; })();
  O.diff2 = sw();
  O.diff3 = (() => { const g = mk(11, 11); line(g, 2, 4, 0, 0, RED); line(g, 3, 4, 1, 0, RED); line(g, 8, 4, 10, 0, RED); line(g, 7, 4, 9, 0, RED); rect(g, 2, 4, 7, 5, '#2a2a30'); rect(g, 3, 5, 5, 3, '#4a4a52'); g[6][3] = RED; g[6][4] = RED; g[6][6] = RED; g[6][7] = RED; rect(g, 4, 8, 3, 2, '#2a2a30'); return g; })();
  O.arm0 = (() => { const g = mk(11, 10); rect(g, 2, 1, 7, 8, '#8a7a60'); rect(g, 0, 1, 2, 4, '#8a7a60'); rect(g, 9, 1, 2, 4, '#8a7a60'); rect(g, 4, 1, 3, 1, null); g[1][4] = null; g[1][6] = null; rect(g, 3, 6, 5, 1, '#6a5a44'); return g; })();
  O.arm1 = (() => { const g = mk(11, 10); rect(g, 2, 1, 7, 8, '#7a8088'); rect(g, 0, 1, 2, 4, '#7a8088'); rect(g, 9, 1, 2, 4, '#7a8088'); for (let y = 1; y < 9; y++) for (let x = 0; x < 11; x++) if (g[y][x] && (x + y) % 2) g[y][x] = '#4a4e54'; rect(g, 4, 1, 3, 1, null); return g; })();
  O.arm2 = (() => { const g = mk(11, 10); rect(g, 2, 0, 7, 9, STEEL); rect(g, 3, 4, 5, 1, K); rect(g, 5, 4, 1, 5, K); rect(g, 4, 0, 3, 1, '#c8ccd2'); rect(g, 1, 3, 1, 5, '#7a8088'); rect(g, 9, 3, 1, 5, '#7a8088'); return g; })();
  O.check = (() => { const g = mk(9, 7); line(g, 0, 3, 3, 6, '#9ad07a'); line(g, 3, 6, 8, 0, '#9ad07a'); line(g, 0, 2, 3, 5, '#9ad07a'); line(g, 4, 5, 8, 1, '#9ad07a'); return g; })();
  O.lock = bmp(['..111..', '.1...1.', '.1...1.', '1111111', '1222221', '1222221', '1111111'], { 1: K, 2: '#6a6a70' });
  const fig = g => { rect(g, 4, 1, 2, 2, FIG); rect(g, 4, 3, 2, 5, FIG); rect(g, 3, 8, 1, 3, FIG); rect(g, 6, 8, 1, 3, FIG); };
  const stance = (hand, tip) => { const g = mk(12, 11); fig(g); line(g, hand[0], hand[1], tip[0], tip[1], BONE); line(g, hand[0] - 1, hand[1] + 1, hand[0] + 1, hand[1] - 1, '#a89c82'); g[hand[1]][hand[0]] = RED; return g; };
  O.st0 = stance([7, 4], [3, 0]); O.st1 = stance([7, 1], [11, 4]); O.st2 = stance([7, 7], [11, 3]); O.st3 = stance([7, 5], [10, 10]); O.st4 = stance([7, 4], [11, 4]);
  const grip = kind => { const g = mk(9, 11); if (kind === 2) { rect(g, 2, 2, 5, 2, '#a89c82'); line(g, 4, 4, 4, 10, BONE); rect(g, 3, 0, 3, 2, '#6a5040'); g[0][4] = RED; g[1][4] = RED; } else { line(g, 4, 0, 4, 6, BONE); rect(g, 1, 7, 7, 1, '#a89c82'); rect(g, 4, 8, 1, 3, '#6a5040'); if (kind === 0) { g[8][4] = RED; g[10][4] = RED; } else { g[3][4] = RED; g[9][4] = RED; } } return g; };
  O.grip0 = grip(0); O.grip1 = grip(1); O.grip2 = grip(2);
  return { O, svg };
})();
const ICON_POP = { 'ПИНОК!': 'kick', 'УВОРОТ': 'dodge', 'СКРЕЩИВАНИЕ': 'clash', 'ПАРИРОВАНИЕ!': 'parry', 'ЗАЩИТА ПРОБИТА': 'broken', 'БЛОК': 'block', 'СЛАБЫЙ БЛОК': 'weak' };
class UI {
  constructor() {
    const $ = this.$ = id => document.getElementById(id);
    this.game = null; this.logN = 0; this.wctx = $('wheel').getContext('2d'); this.wctx.imageSmoothingEnabled = false;
    this.stEls = STANCES.map((s, i) => { const d = document.createElement('div'); d.className = 'st'; d.title = s.name; d.innerHTML = `<b>${s.key}</b>${PX.svg(PX.O['st' + i], 40)}`; $('stances').appendChild(d); return d; });
    document.querySelectorAll('[data-ic]').forEach(el => { el.innerHTML = PX.svg(PX.O[el.dataset.ic], +el.dataset.sz || 20); });
    this.bannerT = 0; this.ghost = {};
  }
  show(id) {
    for (const s of document.querySelectorAll('.screen')) s.classList.add('hidden'); if (id) this.$(id).classList.remove('hidden');
    const cv = this.$('smoke'); cv.classList.toggle('hidden', !id); cv.style.opacity = this.game && this.game.player ? 0.72 : 1;
    if (id) this.smokeOn();
  }
  // красный дым из крупных пикселей (палитра из 5 тонов + упорядоченный дизеринг)
  smokeOn() {
    if (this.smokeT) return;
    const cv = this.$('smoke'), x = cv.getContext('2d'), W = 160, H = 90, img = x.createImageData(W, H);
    const PAL = [[3, 1, 1], [20, 4, 4], [52, 7, 7], [96, 11, 11], [150, 20, 16]], BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const tick = () => {
      if (cv.classList.contains('hidden')) { clearInterval(this.smokeT); this.smokeT = 0; return; }
      const t = performance.now() / 1000;
      for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
        const u = px / W * 3.2, v = py / H * 2.2;
        const a = Math.sin(u * 1.7 + t * 0.14 + Math.sin(v * 2.3 + t * 0.1) * 1.7), b = Math.sin(v * 2.4 - t * 0.12 + Math.sin(u * 1.9 - t * 0.08) * 1.5);
        const rib = Math.pow(1 - Math.abs((a + b) * 0.5), 4), dx = px / W - 0.5, dy = py / H - 0.5, vg = Math.max(0, 1 - (dx * dx * 0.9 + dy * dy * 1.3) * 2.0);
        const val = rib * vg * 4.4 + (BAY[(py & 3) * 4 + (px & 3)] / 16 - 0.5) * 0.9, l = val < 0 ? 0 : val > 4 ? 4 : Math.floor(val), c = PAL[l], o = (py * W + px) * 4;
        img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
      }
      x.putImageData(img, 0, 0);
    };
    tick(); this.smokeT = setInterval(tick, 140);
  }
  hud(on) { this.$('hud').classList.toggle('hidden', !on); }
  banner(t, sub, cls) {
    const b = this.$('banner'); b.className = ''; void b.offsetWidth;
    b.innerHTML = t; b.className = 'show ' + (cls || '');
  }
  popup(text, w, cls) {
    const g = this.game, p = w === 'self' ? [0.5 + (Math.random() - 0.5) * 0.18, 0.6] : g && g.project(w); if (!p) return;
    const d = document.createElement('div'); d.className = 'pop ' + (cls || '');
    const ic = ICON_POP[text];
    if (ic) d.innerHTML = PX.svg(PX.O[ic], 44);
    else { const m = /^(-?\d+)(\s*\(броня\))?$/.exec(text); if (m) d.innerHTML = m[1] + (m[2] ? PX.svg(PX.O.armor, 22) : ''); else d.textContent = text; }
    d.style.left = (p[0] * 100 + (Math.random() - 0.5) * 4) + '%'; d.style.top = (p[1] * 100) + '%';
    this.$('popups').appendChild(d); setTimeout(() => d.remove(), 1150);
    while (this.$('popups').children.length > 8) this.$('popups').firstChild.remove();
  }
  hitLog(e) {
    const d = document.createElement('div'); this.logN++;
    const arm = ['без брони', 'кольчуга', 'латы'][e.armor], hit = ['', 'Хват: рубящий', 'Укол'][0];
    d.innerHTML = `<span class="${e.coef < 0.3 ? 'a' : 'd'}">${e.dmg}</span> · ${e.zone} · ×${e.coef.toFixed(2)}`;
    const L = this.$('log'); L.prepend(d); while (L.children.length > 7) L.lastChild.remove();
  }
  clearLog() { this.$('log').innerHTML = ''; }
  hurt(v) { const h = this.$('hurt'); h.style.opacity = v; setTimeout(() => h.style.opacity = 0, 120); }
  matchOver(win, wins) {
    if (this.onOver && this.onOver(win, wins)) return;
    const foe = this.game && this.game.foe ? this.game.foe.name : 'Враг';
    this.$('overRetry').classList.remove('hidden');
    this.$('overT').textContent = win ? 'Победа' : 'Поражение';
    this.$('overS').textContent = win ? `Вы выстояли на арене. Счёт ${wins[0]} : ${wins[1]}.` : `${foe} победил. Счёт ${wins[0]} : ${wins[1]}.`;
    this.show('over'); document.exitPointerLock && document.exitPointerLock();
  }
  // силуэт тела: цвет зоны = накопленный урон, пульсация = свежее попадание / рана
  paintDoll(id, f) {
    for (const el of this.$(id + 'Doll').querySelectorAll('[data-z]')) {
      const z = el.dataset.z, d = f.zd ? f.zd[z] || 0 : 0, lv = d >= 25 ? 3 : d >= 10 ? 2 : d > 0 ? 1 : 0;
      const w = (z === 'arm' || z === 'leg') && f.wound && f.wound[z] > 0, hit = f.zf && f.zf[z] > 0.4;
      const cls = 'lv' + lv + (w ? ' wnd' : '') + (hit ? ' hit' : ''); if (el.dataset.c !== cls) { el.dataset.c = cls; el.setAttribute('class', cls); }
    }
  }
  unit(id, f, dt) {
    const $ = this.$, pct = v => Math.max(0, Math.min(100, v)) + '%', hp = Math.max(0, f.hp);
    $(id + 'Hp').style.width = pct(hp / f.maxHp * 100);
    const g = this.ghost[id] = Math.max(f.stam, (this.ghost[id] ?? f.stam) - dt * 30);
    $(id + 'St').style.width = pct(f.stam); $(id + 'StGhost').style.width = pct(g);
    const bar = $(id + 'StBar'); bar.classList.toggle('exh', !!f.exhaust && !f.lord); bar.classList.toggle('low', f.stam < 25 && !f.exhaust && !f.lord); bar.classList.toggle('mid', f.stam >= 25 && f.stam < 50);
    const key = f.lord ? 'inf' : f.exhaust ? 'x' : 'bolt', ic = $(id + 'StIc'); if (ic.dataset.k !== key) { ic.dataset.k = key; ic.innerHTML = PX.svg(PX.O[key], 20); }
    ic.classList.toggle('blink', !!f.exhaust && !f.lord);
    this.paintDoll(id, f);
  }
  update(g) {
    const p = g.player, e = g.foe; if (!p) return;
    const $ = this.$, now = performance.now(), dt = Math.min(0.1, (now - (this.lastT || now)) / 1000); this.lastT = now;
    this.unit('p', p, dt);
    const duel = g.mode === 'duel' || g.mode === 'pvp';
    $('topR').classList.toggle('hidden', !duel); $('pips').classList.toggle('hidden', !duel); $('trainPanel').classList.toggle('hidden', duel);
    if (duel) {
      this.unit('e', e, dt);
      $('eName').textContent = e.name.toUpperCase();
      const w = g.round.wins.map(v => Math.max(0, Math.min(2, v))); const pip = (n, k) => [0, 1].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join(''); const ph = `<span class="w">${pip(w[0])}</span><span>†</span><span class="e">${pip(w[1])}</span>`; if (this.pipH !== ph) { this.pipH = ph; $('pips').innerHTML = ph; }
    } else {
    }
    this.stEls.forEach((el, i) => el.classList.toggle('on', i === p.stance));
    const gk = 'grip' + p.grip; if (this.gripK !== gk) { this.gripK = gk; $('gripBox').innerHTML = PX.svg(PX.O[gk], 22); $('gripBox').title = p.grp.name; }
    $('hint').classList.toggle('gone', g.time > 12);
    this.drawWheel(g, p, e);
  }
  drawWheel(g, p, e) {
    const c = this.wctx, S = 150, C = 75, R = 54; c.clearRect(0, 0, S, S);
    const atk = p.state === 'windup', grd = p.state === 'guard' || p.in.grd;
    this.$('wheelBox').classList.toggle('act', atk || grd);
    const pos = (i, r = R) => { const v = octVec(i); return [C + v[0] * r, C - v[1] * r]; };
    c.lineWidth = 3; c.strokeStyle = '#3a3a3a'; c.fillStyle = 'rgba(10,10,10,.6)'; c.beginPath(); c.arc(C, C, R + 10, 0, 7); c.fill(); c.stroke();
    c.strokeStyle = '#c8c8c8'; c.lineWidth = 2; c.beginPath(); c.arc(C, C, R + 10, 0, 7); c.stroke();
    // подсказка защиты
    const th = g.opts.hints && e && e.threat && e.threat();
    if (th && !p.isDummy) {
      const pulse = 0.55 + 0.45 * Math.sin(g.time * 14); c.fillStyle = `rgba(240,240,240,${pulse})`;
      let octs = []; if (th.thrust) octs = th.zone === 'head' ? [2] : th.zone === 'leg' ? [6] : [0, 4]; else { const t = octVec(th.oct); octs = [octOf(t[0], -t[1])]; }
      for (const o of octs) { const q = pos(o); c.beginPath(); c.arc(q[0], q[1], 10, 0, 7); c.fill(); }
    }
    for (let i = 0; i < 8; i++) { const q = pos(i); c.fillStyle = '#1a1a1a'; c.strokeStyle = '#c8c8c8'; c.lineWidth = 2; c.beginPath(); c.arc(q[0], q[1], 5, 0, 7); c.fill(); c.stroke(); }
    let txt = '';
    if (atk) {
      const a = p.atk, v = p.in.aim, m = Math.hypot(v[0], v[1]);
      if (!a.thrust) {
        const o = a.oct, q = pos(o), q2 = pos((o + 4) % 8); c.strokeStyle = '#f0f0f0'; c.lineWidth = 4; c.beginPath(); c.moveTo(q2[0], q2[1]); c.lineTo(q[0], q[1]); c.stroke();
        c.fillStyle = '#ffffff'; c.beginPath(); c.arc(q[0], q[1], 8, 0, 7); c.fill(); txt = CUTS[o].name;
      } else { const zn = ZONES[p.thrustZone()].name; txt = THRUST_NAME + ' · ' + zn; c.strokeStyle = '#f0f0f0'; c.lineWidth = 4; c.beginPath(); c.arc(C, C, 14, 0, 7); c.stroke(); }
      c.fillStyle = '#e0e0e0'; c.fillRect(C + v[0] * R - 3, C - v[1] * R - 3, 6, 6);
    } else if (grd) {
      const o = p.gOct, q = pos(o); c.fillStyle = '#bdbdbd'; c.beginPath(); c.arc(q[0], q[1], 9, 0, 7); c.fill();
      c.strokeStyle = '#bdbdbd'; c.lineWidth = 3; c.beginPath(); c.arc(C, C, 6, 0, 7); c.stroke();
      txt = 'Защита: ' + OCT_NAMES[o];
    }
    // выносливость силы удара
    if (atk) { const ch = clamp((p.wt - p.windMin()) / 0.5, 0, 1); c.fillStyle = '#000'; c.fillRect(C - 24, S - 12, 48, 6); c.fillStyle = ch >= 1 ? '#ffffff' : '#cfcfcf'; c.fillRect(C - 23, S - 11, 46 * (p.wt < p.windMin() ? 0 : ch), 4); }
    if (p.thrustCd > 0.05) { c.strokeStyle = '#f0f0f0'; c.lineWidth = 4; c.beginPath(); c.arc(C, C, 22, -Math.PI / 2, -Math.PI / 2 + Math.min(1, p.thrustCd / 2.8) * 2 * Math.PI); c.stroke(); }
  }
}
if (typeof module !== 'undefined') module.exports = { UI };
