'use strict';
/* SwordA — данные боя: стойки (Fechtbuch), хваты, доспехи, названия ударов */

// Направление реза задаётся октантом движения клинка (0=→ 1=↗ 2=↑ 3=↖ 4=← 5=↙ 6=↓ 7=↘) в системе бойца (право = +x)
const CUTS = [
  { name: 'Миттельхау', desc: 'горизонтально слева направо', zones: [['torso', .6], ['arm', .4]] },
  { name: 'Унтерхау слева', desc: 'снизу слева вверх-вправо', zones: [['leg', .45], ['torso', .35], ['arm', .2]] },
  { name: 'Восходящий', desc: 'снизу вверх', zones: [['leg', .4], ['torso', .4], ['arm', .2]] },
  { name: 'Унтерхау справа', desc: 'снизу справа вверх-влево', zones: [['leg', .45], ['torso', .35], ['arm', .2]] },
  { name: 'Цверхау', desc: 'горизонтально справа налево', zones: [['torso', .55], ['arm', .25], ['head', .2]] },
  { name: 'Цорнхау', desc: 'сверху справа наискось', zones: [['head', .3], ['torso', .4], ['arm', .3]] },
  { name: 'Шайтельхау', desc: 'сверху вертикально', zones: [['head', .5], ['torso', .3], ['arm', .2]] },
  { name: 'Шильхау', desc: 'сверху слева наискось', zones: [['head', .3], ['torso', .4], ['arm', .3]] },
];
const THRUST_NAME = 'Штос';

const ZONES = {
  head:  { name: 'Голова', mult: 1.7, y: 1.62, x: 0 },
  torso: { name: 'Корпус', mult: 1.0, y: 1.2, x: 0 },
  arm:   { name: 'Рука',   mult: 0.55, y: 1.25, x: 0.34 },
  leg:   { name: 'Нога',   mult: 0.7, y: 0.5, x: 0.12 },
};

// cutReady[8] — множитель времени замаха для каждого реза; thrustReady — для укола
const STANCES = [
  { name: 'Вом Таг', sub: 'С крыши', key: '1',
    desc: 'Меч над плечом. Быстрые рубящие сверху, сильный урон; медленные уколы.',
    h: [0.28, 1.74, 0.08], d: [0.1, 0.72, -0.68],
    cutReady: [1.15, 1.3, 1.3, 1.3, 1.0, 0.62, 0.6, 0.62], thrustReady: 1.3,
    dmgCut: 1.12, reach: 0, speed: 0.95, regen: 1.0, blockCost: 1.1, guardFast: [1, 2, 3], guardTime: 1.0, thrustAim: 'head' },
  { name: 'Окс', sub: 'Бык', key: '2',
    desc: 'Остриё у лица врага. Быстрые уколы в голову, надёжная верхняя защита.',
    h: [0.3, 1.64, 0.2], d: [-0.14, 0.12, 0.98],
    cutReady: [1.0, 1.2, 1.2, 1.2, 0.95, 0.88, 0.95, 0.88], thrustReady: 0.7,
    dmgCut: 0.95, reach: 0.05, speed: 1.0, regen: 1.0, blockCost: 0.95, guardFast: [2, 1, 3], guardTime: 0.9, thrustAim: 'head' },
  { name: 'Плуг', sub: 'Пфлуг', key: '3',
    desc: 'Низкая стойка, остриё вверх-вперёд. Быстрые восходящие удары и уколы в корпус.',
    h: [0.26, 1.0, 0.24], d: [-0.1, 0.38, 0.92],
    cutReady: [1.0, 0.66, 0.62, 0.66, 1.0, 1.15, 1.25, 1.15], thrustReady: 0.78,
    dmgCut: 1.0, reach: 0.03, speed: 1.0, regen: 1.0, blockCost: 1.0, guardFast: [6, 5, 7, 0, 4], guardTime: 0.9, thrustAim: 'torso' },
  { name: 'Альбер', sub: 'Дурак', key: '4',
    desc: 'Остриё вниз — «приглашение». Быстрое восстановление сил и ход, но защита медленная.',
    h: [0.16, 0.96, 0.3], d: [0.05, -0.82, 0.57],
    cutReady: [1.3, 0.8, 0.78, 0.8, 1.3, 1.35, 1.35, 1.35], thrustReady: 1.15,
    dmgCut: 0.95, reach: 0, speed: 1.12, regen: 1.7, blockCost: 1.2, guardFast: [], guardTime: 1.5, thrustAim: 'torso' },
  { name: 'Лангорт', sub: 'Длинное остриё', key: '5',
    desc: 'Меч прямо на врага. Наибольшая дальность, очень быстрый укол, экономная защита.',
    h: [0.1, 1.42, 0.46], d: [0.0, 0.03, 1.0],
    cutReady: [1.15, 1.25, 1.25, 1.25, 1.15, 1.15, 1.15, 1.15], thrustReady: 0.6,
    dmgCut: 0.92, reach: 0.22, speed: 0.92, regen: 1.0, blockCost: 0.8, guardFast: [0, 4, 2], guardTime: 0.9, thrustAim: 'torso' },
];

// cutMul/thrustMul — урон; cutTime/thrustTime — длительность замаха; reach — вытянутая рука + клинок
const GRIPS = [
  { name: 'Двуручный хват', short: 'МЕЧ', cutMul: 1.0, thrustMul: 1.0, cutTime: 1.0, thrustTime: 1.0, reach: 1.5, thrustKind: 'thrust', cutKind: 'cut', blockCost: 1.0, parryWin: 0.18,
    desc: 'Классический хват: сильные рубящие, длинные уколы.' },
  { name: 'Полмеча', short: 'ПОЛМЕЧА', cutMul: 0.5, thrustMul: 1.0, cutTime: 1.3, thrustTime: 0.85, reach: 1.28, thrustKind: 'hthrust', cutKind: 'cut', blockCost: 0.6, parryWin: 0.26,
    desc: 'Левая рука на клинке: точные уколы сквозь доспех, надёжная защита; рубить слабо.' },
  { name: 'Мордхау', short: 'МОРДХАУ', cutMul: 0.9, thrustMul: 0.8, cutTime: 1.2, thrustTime: 1.1, reach: 1.2, thrustKind: 'blunt', cutKind: 'blunt', blockCost: 1.3, parryWin: 0.14,
    desc: 'Меч перевёрнут: удар гардой и навершием, как молотом. Пробивает латы, но дальность мала.' },
];

const ARMORS = [
  { name: 'Без доспеха', short: 'ТКАНЬ', speed: 1.0, regen: 1.0, drain: 1.0, coef: { cut: 1.0, thrust: 1.0, hthrust: 1.0, blunt: 0.95 } },
  { name: 'Гамбезон и кольчуга', short: 'КОЛЬЧУГА', speed: 0.94, regen: 0.92, drain: 1.05, coef: { cut: 0.55, thrust: 0.75, hthrust: 0.85, blunt: 0.8 } },
  { name: 'Латный доспех', short: 'ЛАТЫ', speed: 0.86, regen: 0.8, drain: 1.2, coef: { cut: 0.10, thrust: 0.22, hthrust: 0.5, blunt: 0.55 } },
];

const DIFFS = [
  { name: 'Новичок', react: 0.42, acc: 0.5, aggr: 0.55, think: 0.8, perfect: 0.06, iq: 0.3, hp: 100, dmg: 0.95 },
  { name: 'Воин', react: 0.24, acc: 0.8, aggr: 0.8, think: 0.5, perfect: 0.2, iq: 0.62, hp: 115, dmg: 1.05 },
  { name: 'Мастер', react: 0.12, acc: 0.96, aggr: 0.96, think: 0.3, perfect: 0.5, iq: 0.9, hp: 140, dmg: 1.15 },
  { name: 'Тёмный лорд', react: 0.1, acc: 1, aggr: 1, think: 0.15, perfect: 0.8, iq: 0.9, cheat: true },   // нечестный: читает замах и защиту, не устаёт, почти не шатается
];
// Прохождение: восемь боёв с нарастающей сложностью
const CAMPAIGN = [
  { name: 'Ополченец', armor: 0, map: 'cathedral', icon: 'diff0', ai: { react: 0.46, acc: 0.45, aggr: 0.5, think: 0.9, perfect: 0.04, iq: 0.2 }, hp: 90, dmg: 0.9 },
  { name: 'Наёмник', armor: 1, map: 'meadow', icon: 'diff0', ai: { react: 0.38, acc: 0.58, aggr: 0.62, think: 0.7, perfect: 0.08, iq: 0.32 }, hp: 100, dmg: 0.95 },
  { name: 'Стражник', armor: 1, map: 'winter', icon: 'diff1', ai: { react: 0.3, acc: 0.7, aggr: 0.74, think: 0.6, perfect: 0.14, iq: 0.46 }, hp: 110, dmg: 1 },
  { name: 'Рыцарь', armor: 2, map: 'cathedral', icon: 'diff1', ai: { react: 0.24, acc: 0.8, aggr: 0.82, think: 0.5, perfect: 0.22, iq: 0.6 }, hp: 120, dmg: 1.05 },
  { name: 'Дуэлянт', armor: 1, map: 'meadow', icon: 'diff2', ai: { react: 0.18, acc: 0.9, aggr: 0.9, think: 0.4, perfect: 0.34, iq: 0.74 }, hp: 125, dmg: 1.1 },
  { name: 'Чемпион', armor: 2, map: 'winter', icon: 'diff2', ai: { react: 0.13, acc: 0.95, aggr: 0.95, think: 0.3, perfect: 0.46, iq: 0.86 }, hp: 140, dmg: 1.15 },
  { name: 'Чёрный маршал', armor: 2, map: 'cathedral', icon: 'foe', ai: { react: 0.09, acc: 0.98, aggr: 0.98, think: 0.22, perfect: 0.62, iq: 0.95 }, hp: 155, dmg: 1.2 },
  { name: 'Тёмный лорд', armor: 2, map: 'meadow', icon: 'diff3', lord: true, ai: DIFFS[3], hp: 150, dmg: 1 },
];

const BASE_DMG = { cut: 31, thrust: 27, hthrust: 25, blunt: 25 };

function damageCoef(armor, kind, zone) {
  let c = ARMORS[armor].coef[kind];
  if (armor === 2) {
    if (zone === 'head' && (kind === 'hthrust' || kind === 'thrust')) c = kind === 'hthrust' ? 0.85 : 0.5; // щель визора
    else if (zone === 'arm' || zone === 'leg') c *= 1.3;                                                   // сочленения
  }
  if (armor === 1 && zone === 'head') c = Math.min(1, c * 1.15);
  return c;
}
// генератор для сетевой игры: у обоих игроков одинаковая последовательность (иначе зоны попаданий разойдутся)
const SimRng = { f: null, s: 1, seed(n) { this.s = (n >>> 0) || 1; this.f = () => { let t = this.s += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); this.s = this.s >>> 0; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }, off() { this.f = null; }, rand() { return this.f ? this.f() : Math.random(); } };
function pickZone(oct) {
  const z = CUTS[oct].zones; let r = SimRng.rand(), s = 0;
  for (const [n, w] of z) { s += w; if (r <= s) return n; }
  return z[0][0];
}
if (typeof module !== 'undefined') module.exports = { CAMPAIGN, CUTS, THRUST_NAME, ZONES, STANCES, GRIPS, ARMORS, DIFFS, BASE_DMG, damageCoef, pickZone };
