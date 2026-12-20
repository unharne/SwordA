'use strict';
/* SwordA — запуск, ввод (клавиатура/мышь), меню, главный цикл */
(function () {
  const $ = id => document.getElementById(id);
  const fail = e => { const d = $('err'); d.classList.remove('hidden'); d.textContent = 'Ошибка SwordA:\n' + (e && e.stack || e) + '\n\nНужен браузер с поддержкой WebGL2 (Chrome, Edge, Firefox, Safari 15+).'; };
  window.addEventListener('error', ev => fail(ev.error || ev.message));
  let R, snd, ui, game;
  try { R = new Renderer($('view')); snd = new Sound(); ui = new UI(); game = new Game(R, snd, ui); ui.game = game; ui.show('menu'); } catch (e) { fail(e); return; }

  const S = { aim: 0.55, sens: 1, vol: 0.8, music: 1, hints: 1, ctl: 1, res: 240, diff: 1, pArmor: 1, eArmor: 1, map: 0, camp: 0, sword: 0 };
  try { Object.assign(S, JSON.parse(localStorage.getItem('sworda') || '{}')); } catch (e) {}
  const save = () => { try { localStorage.setItem('sworda', JSON.stringify(S)); } catch (e) {} };
  const keys = {}; let playing = false, lastMode = 'duel', menuOpen = false;
  const pvp = () => game.mode === 'pvp';
  const LIVE = () => pvp() ? net.live : game.player.in;          // куда писать ввод игрока
  const blocked = () => !playing || game.paused || menuOpen;

  // мини-картинки полей битвы для меню
  const PREV = [
    '<rect width="150" height="78" fill="#120d1c"/><g fill="#7a1e3a"><path d="M22 70V34q0-18 12-18t12 18v36z"/></g><g fill="#2a5a9a"><path d="M64 70V30q0-22 14-22t14 22v40z"/></g><g fill="#c98a2a"><path d="M106 70V34q0-18 12-18t12 18v36z"/></g><rect y="66" width="150" height="12" fill="#2a2630"/><g fill="#050408"><rect x="20" y="16" width="2" height="54"/><rect x="62" y="8" width="2" height="62"/><rect x="104" y="16" width="2" height="54"/></g>',
    '<defs><radialGradient id="mg"><stop offset="0" stop-color="#fff3c0"/><stop offset="1" stop-color="#fff3c0" stop-opacity="0"/></radialGradient></defs><rect width="150" height="78" fill="#0a1634"/><circle cx="112" cy="20" r="22" fill="url(#mg)" opacity=".5"/><circle cx="112" cy="20" r="8" fill="#f8efc0"/><path d="M0 52q40-14 80-4t70-6v36H0z" fill="#0d2a1c"/><path d="M12 78V40l10-8 10 8v38z" fill="#04100a"/><g fill="#050d12"><path d="M30 60q-4-30 12-34t22 8q6 12-2 26z"/><rect x="40" y="48" width="6" height="26"/></g><g fill="#6aa0ff"><rect x="90" y="64" width="3" height="3"/><rect x="104" y="68" width="3" height="3"/><rect x="124" y="62" width="3" height="3"/></g><g fill="#d6f070"><rect x="76" y="54" width="2" height="2"/><rect x="132" y="50" width="2" height="2"/></g>',
    '<rect width="150" height="78" fill="#8d90a6"/><path d="M0 50q30-12 60-4t90-8v40H0z" fill="#d8dcea"/><g fill="#1c2c26"><path d="M18 56l10-30 10 30z"/><path d="M110 54l12-34 12 34z"/><path d="M128 58l8-22 8 22z"/></g><g fill="#eef1fa"><path d="M18 46l10-20 10 20z"/><path d="M112 40l10-20 10 20z"/></g><g fill="#7a1a20"><rect x="52" y="60" width="26" height="5"/><rect x="84" y="64" width="20" height="5"/></g><g fill="#233a7a"><rect x="62" y="68" width="22" height="5"/></g><circle cx="44" cy="62" r="4" fill="#ff9a2a"/><g fill="#fff"><rect x="20" y="10" width="2" height="2"/><rect x="70" y="20" width="2" height="2"/><rect x="100" y="8" width="2" height="2"/><rect x="132" y="24" width="2" height="2"/></g>'];
  const mp = $('mapPick');
  MAPS.forEach((m, i) => { const b = document.createElement('button'); b.className = 'mapc'; b.dataset.i = i; b.innerHTML = `<svg viewBox="0 0 150 78" preserveAspectRatio="none" shape-rendering="crispEdges">${PREV[i]}</svg><b>${m.name}</b>`; mp.appendChild(b); });
  mp.addEventListener('click', e => { const b = e.target.closest('.mapc'); if (!b) return; S.map = +b.dataset.i; save(); snd.init(); snd.play('ui'); applySettings(); });
  const em = $('embers'); for (let i = 0; i < 26; i++) { const d = document.createElement('i'); d.style.cssText = `left:${Math.random() * 100}%;animation-duration:${7 + Math.random() * 9}s;animation-delay:${-Math.random() * 14}s;width:${2 + Math.random() * 3}px;height:${2 + Math.random() * 3}px`; em.appendChild(d); }

  function applySettings() {
    $('sAim').value = S.aim; $('sAimV').textContent = Math.round(S.aim * 100) + '%'; $('sSens').value = S.sens; $('sSensV').textContent = S.sens.toFixed(1); $('sVol').value = S.vol; $('sVolV').textContent = Math.round(S.vol * 100) + '%';
    snd.setVolume(S.vol); snd.setMusic(!!S.music); game.opts.hints = !!S.hints; R.lineH = S.res; R.resize();
    if (!MAPS[S.map]) S.map = 0; if (!DIFFS[S.diff]) S.diff = 1;
    $('hud').classList.toggle('noctl', !S.ctl);
    $('eArmorRow').classList.toggle('dim', S.diff === 3);
    $('mapDesc').textContent = MAPS[S.map].desc;
    for (const c of document.querySelectorAll('.mapc')) c.classList.toggle('on', +c.dataset.i === +S.map);
    for (const seg of document.querySelectorAll('.seg')) { const k = seg.dataset.key; for (const b of seg.children) b.classList.toggle('on', +b.dataset.v === +S[k]); }
  }
  applySettings();
  for (const seg of document.querySelectorAll('.seg')) seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; S[seg.dataset.key] = +b.dataset.v; save(); snd.init(); snd.play('ui'); applySettings();
  });
  $('sAim').oninput = e => { S.aim = +e.target.value; save(); applySettings(); };
  $('sSens').oninput = e => { S.sens = +e.target.value; save(); applySettings(); };
  $('sVol').oninput = e => { S.vol = +e.target.value; save(); applySettings(); };

  // ---------- меню ----------
  let prevScreen = 'menu';
  function begin(mode) {
    snd.init(); lastMode = mode; ui.show(null); ui.hud(true);
    if (mode === 'camp') {
      if (S.camp >= CAMPAIGN.length || S.camp < 0) S.camp = 0; const st = CAMPAIGN[S.camp];
      game.start('duel', { sword: S.sword, stage: st, diff: st.lord ? 3 : 1, pArmor: S.pArmor, eArmor: st.armor, hints: !!S.hints, map: st.map });
    } else game.start(mode, { sword: S.sword, stage: null, diff: S.diff, pArmor: S.pArmor, eArmor: S.eArmor, hints: !!S.hints, map: MAPS[S.map].id });
    playing = true; lock();
  }
  // ---------- выбор меча ----------
  let pendingMode = 'duel', swBack = 'menu';
  const swCv = $('swCv'), swPrevw = new SwordPreview(swCv);
  function renderSwords() {
    if (!SWORDS[S.sword]) S.sword = 0;
    $('swList').innerHTML = SWORDS.map((s, i) => `<button data-i="${i}" title="${s.name}" class="${i === S.sword ? 'on' : ''}">${swordSvg(s, 52)}</button>`).join('');
    const sw = SWORDS[S.sword]; $('swName').textContent = sw.name; $('swFx').textContent = sw.fx + ' · ' + sw.hit; $('swDesc').textContent = sw.desc;
    swPrevw.set(sw);
  }
  function pickSword(mode, back) { pendingMode = mode; swBack = back; renderSwords(); ui.show('swords'); }
  $('swList').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.sword = +b.dataset.i; save(); snd.init(); snd.play('ui'); renderSwords(); });
  function pause() {
    if (!playing || game.paused || menuOpen) return;
    if (pvp()) { menuOpen = true; net.menuOpen = true; $('pauseRestart').classList.add('hidden'); } else { game.paused = true; $('pauseRestart').classList.remove('hidden'); }
    ui.show('pause'); releaseKeys();
  }
  function resume() { ui.show(null); menuOpen = false; net.menuOpen = false; if (!pvp()) game.paused = false; lock(); }
  function quit() {
    if (pvp() || net.state !== 'off') { net.leave(); net.close(); }
    menuOpen = false; net.menuOpen = false; playing = false; game.paused = true; game.player = null; game.mode = null; ui.hud(false); $('netBar').classList.add('hidden'); ui.show('menu'); document.exitPointerLock && document.exitPointerLock();
  }
  // ---------- онлайн ----------
  const net = new Net(game, {
    onStatus: () => {},
    onCreated: code => olSay('Код комнаты: ' + code + ' — отправьте его сопернику. Ждём…'),
    onQueued: () => olSay('Ищем соперника…'),
    onError: m => olSay(m, true),
    onMatched: () => { olSay('Соперник найден!'); net.begin(S.sword, MAPS[S.map].id, S.pArmor); },
    onStart: (cfg, side) => {
      snd.init(); lastMode = 'pvp'; menuOpen = false; net.menuOpen = false; ui.show(null); ui.hud(true); $('netBar').classList.remove('hidden');
      game.start('pvp', { side, map: cfg.map, armor: cfg.armor, swords: cfg.swords, hints: !!S.hints });
      $('overRetry').textContent = 'Реванш'; playing = true; lock();
    },
    onOppLeft: () => endOnline('Соперник отключился'),
    onClosed: was => { if (playing && pvp() && !net.ended) endOnline('Связь с сервером потеряна'); else if (was !== 'idle') olSay('Связь с сервером потеряна', true); },
    onStall: t => $('netBar').classList.toggle('stall', t > 0.4),
  });
  function olSay(t, bad) { const e = $('olStatus'); e.textContent = t; e.classList.toggle('bad', !!bad); }
  function endOnline(msg) {
    net.active = false; if (game.player) game.paused = true; menuOpen = false; net.menuOpen = false; playing = false;
    $('overT').textContent = 'Дуэль окончена'; $('overS').textContent = msg; $('overRetry').classList.add('hidden'); $('netBar').classList.add('hidden');
    ui.show('over'); document.exitPointerLock && document.exitPointerLock();
  }
  function serverUrl() {
    let u = $('olUrl').value.trim() || window.SWORDA_SERVER || '';
    if (!u) u = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host;
    if (/^https?:\/\//.test(u)) u = u.replace(/^http/, 'ws'); else if (!/^wss?:\/\//.test(u)) u = 'wss://' + u;
    return u;
  }
  async function olGo(fn) {
    snd.init(); const u = serverUrl(); try { S.server = $('olUrl').value.trim(); save(); } catch (e) {}
    try { if (net.state === 'off') { olSay('Подключаемся к серверу…'); await net.connect(u); } fn(); } catch (e) { olSay(e.message, true); }
  }
  // ---------- прохождение ----------
  function renderCamp() {
    const row = $('campRow'), RN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
    row.innerHTML = CAMPAIGN.map((s, i) => `<div class="cs ${i < S.camp ? 'done' : i === S.camp ? 'cur' : 'lock'}" title="${s.name}"><b>${RN[i]}</b><span class="cimg">${PX.svg(PX.O[i > S.camp ? 'lock' : s.icon], 40)}${i < S.camp ? '<em>' + PX.svg(PX.O.check, 18) + '</em>' : ''}</span><small>${i <= S.camp ? s.name : '???'}</small></div>`).join('');
    $('campResetBtn').classList.toggle('hidden', S.camp === 0);
  }
  ui.onOver = (win, wins) => {
    if (pvp()) {
      net.active = false; menuOpen = false; net.menuOpen = false;
      $('overT').textContent = win ? 'Победа' : 'Поражение'; $('overS').textContent = `Счёт ${wins[0]} : ${wins[1]}`; $('overRetry').classList.remove('hidden'); $('overRetry').textContent = 'Реванш';
      $('netBar').classList.add('hidden'); ui.show('over'); document.exitPointerLock && document.exitPointerLock(); return true;
    }
    if (lastMode !== 'camp') return false;
    if (win) {
      S.camp = Math.min(CAMPAIGN.length, S.camp + 1); save();
      if (S.camp >= CAMPAIGN.length) { $('overT').textContent = 'Тёмный лорд повержен'; $('overS').textContent = ''; $('overRetry').classList.add('hidden'); ui.show('over'); }
      else { game.player = null; playing = false; ui.hud(false); renderCamp(); ui.show('camp'); }
    } else { $('overT').textContent = 'Поражение'; $('overS').textContent = ''; $('overRetry').classList.remove('hidden'); ui.show('over'); }
    document.exitPointerLock && document.exitPointerLock(); return true;
  };
  const acts = {
    camp: () => { prevScreen = 'menu'; renderCamp(); ui.show('camp'); }, campGo: () => { if (S.camp >= CAMPAIGN.length) S.camp = 0; begin('camp'); }, swBack: () => ui.show('menu'), inv: () => { renderSwords(); ui.show('swords'); },
    campReset: () => { S.camp = 0; save(); renderCamp(); },
    duel: () => { prevScreen = 'menu'; ui.show('duelSetup'); }, train: () => begin('train'),
    settings: () => { prevScreen = 'menu'; ui.show('settings'); }, 
    settings2: () => { prevScreen = 'pause'; ui.show('settings'); },
    back: () => ui.show(prevScreen), startDuel: () => begin('duel'), resume, quit, restart: () => { if (lastMode === 'pvp') { net.askRematch(); $('overS').textContent = 'Ждём согласия соперника…'; } else begin(lastMode); },
    online: () => { prevScreen = 'menu'; $('olUrl').value = S.server || window.SWORDA_SERVER || ''; olSay(''); ui.show('online'); },
    olBack: () => { net.leave(); net.close(); ui.show('menu'); },
    olQuick: () => olGo(() => { olSay('Ищем соперника…'); net.quick(); }),
    olCreate: () => olGo(() => net.create()),
    olJoin: () => { const c = $('olCode').value.trim().toUpperCase(); if (c.length !== 4) return olSay('Введите код из 4 символов', true); olGo(() => net.join(c)); },

  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) { snd.init(); snd.play('ui'); acts[b.dataset.act](); } });

  // ---------- ввод ----------
  function lock() { try { const p = $('view').requestPointerLock && $('view').requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
  function releaseKeys() { for (const k in keys) keys[k] = false; const I = game.player && LIVE(); if (I) { I.atk = I.grd = false; } }
  document.addEventListener('pointerlockchange', () => { if (playing && !game.paused && !menuOpen && document.pointerLockElement !== $('view')) pause(); });
  $('view').addEventListener('mousedown', e => { if (!blocked() && document.pointerLockElement !== $('view')) lock(); });
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('mousedown', e => {
    if (blocked()) return; const I = LIVE();
    if (e.button === 0) { I.atk = true; I.aim = [0, 0]; } else if (e.button === 2) { I.grd = true; }
  });
  document.addEventListener('mouseup', e => { if (!playing) return; const I = LIVE(); if (e.button === 0) I.atk = false; else if (e.button === 2) I.grd = false; });
  document.addEventListener('mousemove', e => {
    if (blocked()) return; const I = LIVE(), k = 0.0075 * S.sens * S.aim, dx = e.movementX * k, dy = -e.movementY * k;
    const add = (v, nx, ny) => { let x = v[0] + nx, y = v[1] + ny; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } return [x, y]; };
    if (I.atk) I.aim = add(I.aim, dx, dy);
    if (I.grd) I.gaim = add(I.gaim, dx, dy);
  });
  document.addEventListener('wheel', e => { if (blocked()) return; const I = LIVE(); const cur = I.stance >= 0 ? I.stance : game.player.stance; I.stance = (cur + (e.deltaY > 0 ? 1 : 4)) % 5; });
  document.addEventListener('keydown', e => {
    if (e.repeat) return; keys[e.code] = true;
    if (!playing) return;
    if (e.code === 'KeyP' || (e.code === 'Escape' && !game.paused && !menuOpen)) { pause(); return; }
    if (e.code === 'Escape' && (game.paused || menuOpen) && !$('pause').classList.contains('hidden')) { resume(); return; }
    if (blocked()) return; const I = LIVE();
    if (/^Digit[1-5]$/.test(e.code)) I.stance = +e.code[5] - 1;
    if (e.code === 'KeyF') I.grip = true;
    if (e.code === 'KeyE') I.kick = true;
    if (e.code === 'Space') { I.dodge = true; e.preventDefault(); }
    if (e.code === 'KeyR' && game.mode === 'train') game.resetTraining();
    if (e.code === 'KeyT' && game.mode === 'train') game.cycleDummyArmor();
    if (e.code === 'KeyY' && game.mode === 'train') game.moveDummy();
    if (e.code === 'KeyG' && game.mode === 'train') { game.infStam = !game.infStam; }
    if (e.code === 'KeyH') { S.hints = S.hints ? 0 : 1; save(); applySettings(); }
  });
  document.addEventListener('keyup', e => { keys[e.code] = false; });
  window.addEventListener('blur', () => { if (playing) pause(); });
  window.addEventListener('resize', () => R.resize());

  // фон меню: медленный облёт выбранной карты
  function menuScene(t, dt) {
    const id = MAPS[S.map].id; game.setMap(id); const w = game.world; w.update(dt); R.setLights(w.lights(null, null, null));
    R.begin([Math.cos(t * 0.1) * 6, 2.6, Math.sin(t * 0.1) * 6], [0, 1.9, 0], 1.0, t); w.draw(R); if (w.amb.length) R.drawParticles(w.amb);
  }
  // ---------- цикл ----------
  let lastDraw = 0, last = performance.now(), fps = 0, fpsN = 0, fpsT = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!$('swords').classList.contains('hidden')) swPrevw.tick(dt);
    let drawNow = false;
    try {
      if (playing && game.player) {
        if (!game.paused) {
          const I = LIVE();
          I.mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
          I.mz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
        }
        if (pvp()) { net.frame(dt); fpsN++; if (now - fpsT > 1000) { fps = fpsN; fpsN = 0; fpsT = now; } $('netPing').textContent = net.ping + ' мс · ' + fps + ' fps · ' + net.tps + ' т/с · D' + net.D; if (net.stall < 0.3) $('netBar').classList.remove('stall'); }
        else { const sub = Math.min(3, Math.ceil(dt / 0.034)); for (let k = 0; k < sub; k++) game.update(dt / sub); }   // при просадках FPS шаги делятся — меньше проскоков и артефактов
        if (!pvp() || now - lastDraw >= 13) { ui.update(game); drawNow = true; }   // онлайн: рисуем не чаще ~70 раз/с — на мониторах 144–240 Гц это снимает лишнюю нагрузку
      }
      if (game.player && (drawNow || !playing || !pvp())) { game.render(); if (drawNow) lastDraw = now; }   // в меню 3D не рисуем: фон закрыт дымом
    } catch (e) { fail(e); return; }
    requestAnimationFrame(frame);
  }
  // вкладка в фоне: rAF встаёт, а онлайн-бой не должен тормозить соперника — крутим сеть по таймеру
  let bgLast = performance.now();
  setInterval(() => { const n = performance.now(), dt = Math.min(0.25, (n - bgLast) / 1000); bgLast = n; if (document.hidden && playing && pvp() && game.player) { try { net.frame(dt); } catch (e) {} } }, 50);
  ui.show('menu'); requestAnimationFrame(frame);
  window.__net = net; window.__game = game; window.__S = S;
})();
