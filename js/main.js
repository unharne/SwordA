'use strict';
/* SwordA — запуск, ввод (клавиатура/мышь), меню, главный цикл */
(function () {
  const $ = id => document.getElementById(id);
  const fail = e => { const d = $('err'); d.classList.remove('hidden'); d.textContent = 'Ошибка SwordA:\n' + (e && e.stack || e) + '\n\nНужен браузер с поддержкой WebGL2 (Chrome, Edge, Firefox, Safari 15+).'; };
  window.addEventListener('error', ev => fail(ev.error || ev.message));
  let R, snd, ui, game;
  try { R = new Renderer($('view')); snd = new Sound(); ui = new UI(); game = new Game(R, snd, ui); ui.game = game; ui.show('menu'); } catch (e) { fail(e); return; }

  const S = { sens: 1, vol: 0.8, music: 1, hints: 1, ctl: 1, res: 240, diff: 1, pArmor: 1, eArmor: 1, map: 0, camp: 0 };
  try { Object.assign(S, JSON.parse(localStorage.getItem('sworda') || '{}')); } catch (e) {}
  const save = () => { try { localStorage.setItem('sworda', JSON.stringify(S)); } catch (e) {} };
  const keys = {}; let playing = false, lastMode = 'duel';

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
    $('sSens').value = S.sens; $('sSensV').textContent = S.sens.toFixed(1); $('sVol').value = S.vol; $('sVolV').textContent = Math.round(S.vol * 100) + '%';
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
  $('sSens').oninput = e => { S.sens = +e.target.value; save(); applySettings(); };
  $('sVol').oninput = e => { S.vol = +e.target.value; save(); applySettings(); };

  // ---------- меню ----------
  let prevScreen = 'menu';
  function begin(mode) {
    snd.init(); lastMode = mode; ui.show(null); ui.hud(true);
    if (mode === 'camp') {
      if (S.camp >= CAMPAIGN.length || S.camp < 0) S.camp = 0; const st = CAMPAIGN[S.camp];
      game.start('duel', { stage: st, diff: st.lord ? 3 : 1, pArmor: S.pArmor, eArmor: st.armor, hints: !!S.hints, map: st.map });
    } else game.start(mode, { stage: null, diff: S.diff, pArmor: S.pArmor, eArmor: S.eArmor, hints: !!S.hints, map: MAPS[S.map].id });
    playing = true; lock();
  }
  function pause() { if (!playing || game.paused) return; game.paused = true; ui.show('pause'); releaseKeys(); }
  function resume() { ui.show(null); game.paused = false; lock(); }
  function quit() { playing = false; game.paused = true; game.player = null; ui.hud(false); ui.show('menu'); document.exitPointerLock && document.exitPointerLock(); }
  // ---------- прохождение ----------
  function renderCamp() {
    const row = $('campRow'), RN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
    row.innerHTML = CAMPAIGN.map((s, i) => `<div class="cs ${i < S.camp ? 'done' : i === S.camp ? 'cur' : 'lock'}" title="${s.name}"><b>${RN[i]}</b><span class="cimg">${PX.svg(PX.O[i > S.camp ? 'lock' : s.icon], 40)}${i < S.camp ? '<em>' + PX.svg(PX.O.check, 18) + '</em>' : ''}</span><small>${i <= S.camp ? s.name : '???'}</small></div>`).join('');
    $('campResetBtn').classList.toggle('hidden', S.camp === 0);
  }
  ui.onOver = (win, wins) => {
    if (lastMode !== 'camp') return false;
    if (win) {
      S.camp = Math.min(CAMPAIGN.length, S.camp + 1); save();
      if (S.camp >= CAMPAIGN.length) { $('overT').textContent = 'Тёмный лорд повержен'; $('overS').textContent = ''; $('overRetry').classList.add('hidden'); ui.show('over'); }
      else { game.player = null; playing = false; ui.hud(false); renderCamp(); ui.show('camp'); }
    } else { $('overT').textContent = 'Поражение'; $('overS').textContent = ''; $('overRetry').classList.remove('hidden'); ui.show('over'); }
    document.exitPointerLock && document.exitPointerLock(); return true;
  };
  const acts = {
    camp: () => { prevScreen = 'menu'; renderCamp(); ui.show('camp'); }, campGo: () => { if (S.camp >= CAMPAIGN.length) S.camp = 0; begin('camp'); },
    campReset: () => { S.camp = 0; save(); renderCamp(); },
    duel: () => { prevScreen = 'menu'; ui.show('duelSetup'); }, train: () => begin('train'),
    settings: () => { prevScreen = 'menu'; ui.show('settings'); }, help: () => { prevScreen = 'menu'; ui.show('help'); },
    help2: () => { prevScreen = 'pause'; ui.show('help'); },
    back: () => ui.show(prevScreen), startDuel: () => begin('duel'), resume, quit, restart: () => begin(lastMode),
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) { snd.init(); snd.play('ui'); acts[b.dataset.act](); } });

  // ---------- ввод ----------
  function lock() { try { const p = $('view').requestPointerLock && $('view').requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
  function releaseKeys() { for (const k in keys) keys[k] = false; const I = game.player && game.player.in; if (I) { I.atk = I.grd = false; } }
  document.addEventListener('pointerlockchange', () => { if (playing && !game.paused && document.pointerLockElement !== $('view')) pause(); });
  $('view').addEventListener('mousedown', e => { if (playing && !game.paused && document.pointerLockElement !== $('view')) lock(); });
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('mousedown', e => {
    if (!playing || game.paused) return; const I = game.player.in;
    if (e.button === 0) { I.atk = true; I.aim = [0, 0]; } else if (e.button === 2) { I.grd = true; }
  });
  document.addEventListener('mouseup', e => { if (!playing) return; const I = game.player.in; if (e.button === 0) I.atk = false; else if (e.button === 2) I.grd = false; });
  document.addEventListener('mousemove', e => {
    if (!playing || game.paused) return; const I = game.player.in, k = 0.0075 * S.sens, dx = e.movementX * k, dy = -e.movementY * k;
    const add = (v, nx, ny) => { let x = v[0] + nx, y = v[1] + ny; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } return [x, y]; };
    if (I.atk) I.aim = add(I.aim, dx, dy);
    if (I.grd) I.gaim = add(I.gaim, dx, dy);
  });
  document.addEventListener('wheel', e => { if (!playing || game.paused) return; const I = game.player.in; const cur = I.stance >= 0 ? I.stance : game.player.stance; I.stance = (cur + (e.deltaY > 0 ? 1 : 4)) % 5; });
  document.addEventListener('keydown', e => {
    if (e.repeat) return; keys[e.code] = true;
    if (!playing) return;
    if (e.code === 'KeyP' || (e.code === 'Escape' && game.paused === false)) { pause(); return; }
    if (e.code === 'Escape' && game.paused && !$('pause').classList.contains('hidden')) { resume(); return; }
    if (game.paused) return; const I = game.player.in;
    if (/^Digit[1-5]$/.test(e.code)) I.stance = +e.code[5] - 1;
    if (e.code === 'KeyF') I.grip = true;
    if (e.code === 'KeyE') I.kick = true;
    if (e.code === 'Space') { I.dodge = true; e.preventDefault(); }
    if (e.code === 'KeyR') game.resetTraining();
    if (e.code === 'KeyT') game.cycleDummyArmor();
    if (e.code === 'KeyY') game.moveDummy();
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
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    try {
      if (playing && game.player) {
        if (!game.paused) {
          const I = game.player.in;
          I.mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
          I.mz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
        }
        const sub = Math.min(3, Math.ceil(dt / 0.034)); for (let k = 0; k < sub; k++) game.update(dt / sub);   // при просадках FPS шаги делятся — меньше проскоков и артефактов
        ui.update(game);
      }
      if (game.player) game.render();   // в меню 3D не рисуем: фон закрыт дымом
    } catch (e) { fail(e); return; }
    requestAnimationFrame(frame);
  }
  ui.show('menu'); requestAnimationFrame(frame);
  window.__game = game; window.__S = S;
})();
