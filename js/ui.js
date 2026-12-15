'use strict';
/* SwordA — интерфейс: полосы здоровья, колесо направлений, стойки, всплывающие числа, журнал ударов, меню */
const OCT_NAMES = ['справа', 'справа-сверху', 'сверху', 'слева-сверху', 'слева', 'слева-снизу', 'снизу', 'справа-снизу'];
class UI {
  constructor() {
    const $ = this.$ = id => document.getElementById(id);
    this.game = null; this.logN = 0; this.wctx = $('wheel').getContext('2d'); this.wctx.imageSmoothingEnabled = false;
    this.stEls = STANCES.map((s, i) => { const d = document.createElement('div'); d.className = 'st'; d.innerHTML = `<b>${s.key}</b><span>${s.name}</span>`; $('stances').appendChild(d); return d; });
    this.bannerT = 0; this.ghost = {};
  }
  show(id) { for (const s of document.querySelectorAll('.screen')) s.classList.add('hidden'); if (id) this.$(id).classList.remove('hidden'); }
  hud(on) { this.$('hud').classList.toggle('hidden', !on); }
  banner(t, sub, cls) {
    const b = this.$('banner'); b.className = ''; void b.offsetWidth;
    b.innerHTML = t + (sub ? `<small>${sub}</small>` : ''); b.className = 'show ' + (cls || '');
  }
  popup(text, w, cls) {
    const g = this.game, p = w === 'self' ? [0.5 + (Math.random() - 0.5) * 0.18, 0.6] : g && g.project(w); if (!p) return;
    const d = document.createElement('div'); d.className = 'pop ' + (cls || ''); d.textContent = text;
    d.style.left = (p[0] * 100 + (Math.random() - 0.5) * 4) + '%'; d.style.top = (p[1] * 100) + '%';
    this.$('popups').appendChild(d); setTimeout(() => d.remove(), 1150);
    while (this.$('popups').children.length > 8) this.$('popups').firstChild.remove();
  }
  hitLog(e) {
    const d = document.createElement('div'); this.logN++;
    const arm = ['без брони', 'кольчуга', 'латы'][e.armor], hit = ['', 'Хват: рубящий', 'Укол'][0];
    d.innerHTML = `<span class="${e.coef < 0.3 ? 'a' : 'd'}">${e.dmg}</span> · ${e.zone} · ${e.name} · ${e.kind === 'blunt' ? 'дробящий' : e.kind === 'hthrust' ? 'укол полмеча' : e.thrust ? 'укол' : 'рубящий'} · сила ${Math.round(e.power * 100)}% · ${arm} ×${e.coef.toFixed(2)}`;
    const L = this.$('log'); L.prepend(d); while (L.children.length > 7) L.lastChild.remove();
  }
  clearLog() { this.$('log').innerHTML = ''; }
  hurt(v) { const h = this.$('hurt'); h.style.opacity = v; setTimeout(() => h.style.opacity = 0, 120); }
  matchOver(win, wins) {
    const foe = this.game && this.game.foe ? this.game.foe.name : 'Враг';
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
  chips(id, f) {
    const L = [], sec = v => Math.ceil(v) + ' с';
    if (f.state === 'dead') L.push(['bad', 'ПОВЕРЖЕН', '']);
    else {
      if (f.exhaust && !f.lord) L.push(['bad blink', 'ИЗМОТАН', 'удары и защита закрыты, пока силы не вернутся']);
      else if (f.stam < 25 && !f.lord) L.push(['warn', 'МАЛО СИЛ', 'остановитесь — силы восстановятся']);
      if (f.wound.arm > 0) L.push(['wound', 'РУКА РАНЕНА', 'удары медленнее · ' + sec(f.wound.arm)]);
      if (f.wound.leg > 0) L.push(['wound', 'НОГА РАНЕНА', 'ходьба медленнее · ' + sec(f.wound.leg)]);
      if (f.state === 'stagger') L.push(['warn', 'ОГЛУШЁН', '']);
      if (f.riposte > 0) L.push(['good', 'ОТВЕТ!', 'следующий удар сильнее']);
    }
    if (!L.length && id === 'p') L.push(['ok', 'ран нет', 'зоны тела окрашиваются по полученному урону']);
    const html = L.map(c => `<div class="chip ${c[0]}"><b>${c[1]}</b>${c[2] ? '<small>' + c[2] + '</small>' : ''}</div>`).join('');
    const el = this.$(id + 'Chips'); if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
  }
  unit(id, f, dt) {
    const $ = this.$, pct = v => Math.max(0, Math.min(100, v)) + '%', hp = Math.max(0, f.hp);
    $(id + 'Hp').style.width = pct(hp / f.maxHp * 100); $(id + 'HpT').textContent = Math.ceil(hp) + ' / ' + f.maxHp;
    const g = this.ghost[id] = Math.max(f.stam, (this.ghost[id] ?? f.stam) - dt * 30);
    $(id + 'St').style.width = pct(f.stam); $(id + 'StGhost').style.width = pct(g); $(id + 'StT').textContent = Math.round(f.stam);
    const bar = $(id + 'StBar'); bar.classList.toggle('exh', !!f.exhaust && !f.lord); bar.classList.toggle('low', f.stam < 25 && !f.exhaust && !f.lord); bar.classList.toggle('mid', f.stam >= 25 && f.stam < 50);
    $(id + 'StNote').textContent = f.lord ? '· НЕУТОМИМ' : f.exhaust ? '· ИЗМОТАН' : '';
    this.paintDoll(id, f); this.chips(id, f);
  }
  update(g) {
    const p = g.player, e = g.foe; if (!p) return;
    const $ = this.$, now = performance.now(), dt = Math.min(0.1, (now - (this.lastT || now)) / 1000); this.lastT = now;
    this.unit('p', p, dt);
    const duel = g.mode === 'duel';
    $('topR').classList.toggle('hidden', !duel); $('pips').classList.toggle('hidden', !duel); $('trainPanel').classList.toggle('hidden', duel);
    if (duel) {
      this.unit('e', e, dt);
      $('eName').textContent = e.lord ? e.name.toUpperCase() : e.name.toUpperCase() + ' · ' + DIFFS[g.opts.diff].name.toUpperCase();
      const w = g.round.wins; $('pips').innerHTML = `<span class="w">${'◆'.repeat(w[0])}${'◇'.repeat(2 - w[0])}</span> † <span class="e">${'◇'.repeat(2 - w[1])}${'◆'.repeat(w[1])}</span>`;
    } else {
      $('dummyInfo').textContent = `Мишень: ${ARMORS[e.armor].name} · Выносливость: ${g.infStam ? '∞' : 'обычная'}`;
    }
    this.stEls.forEach((el, i) => el.classList.toggle('on', i === p.stance));
    $('gripBox').innerHTML = `ХВАТ <em>${p.grp.name}</em> · ДОСПЕХ <em>${p.arm.short}</em>`;
    $('stanceDesc').textContent = `${p.stc.name} («${p.stc.sub}»): ${p.stc.desc}`;
    this.drawWheel(g, p, e);
  }
  drawWheel(g, p, e) {
    const c = this.wctx, S = 150, C = 75, R = 54; c.clearRect(0, 0, S, S);
    const atk = p.state === 'windup', grd = p.state === 'guard' || p.in.grd;
    this.$('wheelBox').classList.toggle('act', atk || grd);
    const pos = (i, r = R) => { const v = octVec(i); return [C + v[0] * r, C - v[1] * r]; };
    c.lineWidth = 3; c.strokeStyle = '#3a3326'; c.fillStyle = 'rgba(8,6,9,.6)'; c.beginPath(); c.arc(C, C, R + 10, 0, 7); c.fill(); c.stroke();
    c.strokeStyle = '#6b5a34'; c.lineWidth = 2; c.beginPath(); c.arc(C, C, R + 10, 0, 7); c.stroke();
    // подсказка защиты
    const th = g.opts.hints && e && e.threat && e.threat();
    if (th && !p.isDummy) {
      const pulse = 0.55 + 0.45 * Math.sin(g.time * 14); c.fillStyle = `rgba(240,200,80,${pulse})`;
      let octs = []; if (th.thrust) octs = th.zone === 'head' ? [2] : th.zone === 'leg' ? [6] : [0, 4]; else { const t = octVec(th.oct); octs = [octOf(t[0], -t[1])]; }
      for (const o of octs) { const q = pos(o); c.beginPath(); c.arc(q[0], q[1], 10, 0, 7); c.fill(); }
    }
    for (let i = 0; i < 8; i++) { const q = pos(i); c.fillStyle = '#2a2420'; c.strokeStyle = '#6b5a34'; c.lineWidth = 2; c.beginPath(); c.arc(q[0], q[1], 5, 0, 7); c.fill(); c.stroke(); }
    let txt = '';
    if (atk) {
      const a = p.atk, v = p.in.aim, m = Math.hypot(v[0], v[1]);
      if (!a.thrust) {
        const o = a.oct, q = pos(o), q2 = pos((o + 4) % 8); c.strokeStyle = '#e24a3a'; c.lineWidth = 4; c.beginPath(); c.moveTo(q2[0], q2[1]); c.lineTo(q[0], q[1]); c.stroke();
        c.fillStyle = '#ff6a50'; c.beginPath(); c.arc(q[0], q[1], 8, 0, 7); c.fill(); txt = CUTS[o].name;
      } else { const zn = ZONES[p.thrustZone()].name; txt = THRUST_NAME + ' · ' + zn; c.strokeStyle = '#e24a3a'; c.lineWidth = 4; c.beginPath(); c.arc(C, C, 14, 0, 7); c.stroke(); }
      c.fillStyle = '#ffd0a0'; c.fillRect(C + v[0] * R - 3, C - v[1] * R - 3, 6, 6);
    } else if (grd) {
      const o = p.gOct, q = pos(o); c.fillStyle = '#6aa0d8'; c.beginPath(); c.arc(q[0], q[1], 9, 0, 7); c.fill();
      c.strokeStyle = '#6aa0d8'; c.lineWidth = 3; c.beginPath(); c.arc(C, C, 6, 0, 7); c.stroke();
      txt = 'Защита: ' + OCT_NAMES[o];
    }
    // выносливость силы удара
    if (atk) { const ch = clamp((p.wt - p.windMin()) / 0.5, 0, 1); c.fillStyle = '#000'; c.fillRect(C - 24, S - 12, 48, 6); c.fillStyle = ch >= 1 ? '#ff6040' : '#d8b24a'; c.fillRect(C - 23, S - 11, 46 * (p.wt < p.windMin() ? 0 : ch), 4); }
    this.$('wheelTxt').textContent = txt;
  }
}
if (typeof module !== 'undefined') module.exports = { UI };
