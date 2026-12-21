import {
  ENDLESS_BOSS_INTERVAL,
  ENEMY_KINDS,
  STORY_BOSS_TIME,
  STORY_WAVE_COUNT,
  WAVE_DURATION,
} from './constants';
import { ENEMY_DEFS } from './enemies';
import type { EnemyKind, ModeId } from './types';

export interface WaveDef {
  index: number;
  name: string;
  subtitle: string;
  pool: Array<{ kind: EnemyKind; weight: number }>;
  /** Энергия спавна в секунду */
  spawnRate: number;
  /** Максимум живых врагов (не считая призванных боссом/вороном) */
  maxAlive: number;
}

const p = (kind: EnemyKind, weight: number): { kind: EnemyKind; weight: number } => ({ kind, weight });

// ─────────────────────────────────────────────────────────────────────────────
//  Сюжетный режим: 12 волн по 25 секунд (5:00), затем босс
// ─────────────────────────────────────────────────────────────────────────────

export const STORY_WAVES: WaveDef[] = [
  {
    index: 0,
    name: 'Первые тени',
    subtitle: 'Сумрак пробует тебя на вкус',
    pool: [p('slime', 5), p('bat', 3)],
    spawnRate: 1.9,
    maxAlive: 48,
  },
  {
    index: 1,
    name: 'Шёпот грибницы',
    subtitle: 'Что-то шуршит в траве',
    pool: [p('slime', 4), p('bat', 3), p('mushroom', 2.4)],
    spawnRate: 2.4,
    maxAlive: 56,
  },
  {
    index: 2,
    name: 'Костяной дозор',
    subtitle: 'Восемь ног и одна стрела',
    pool: [p('slime', 2.4), p('bat', 2.4), p('mushroom', 2), p('spider', 2.2), p('skeleton', 2.2)],
    spawnRate: 2.9,
    maxAlive: 62,
  },
  {
    index: 3,
    name: 'Туманные гости',
    subtitle: 'Не всё то, что видно, можно ранить',
    pool: [p('bat', 2.4), p('spider', 2), p('skeleton', 2.2), p('ghost', 2.4), p('mushroom', 1.6)],
    spawnRate: 3.3,
    maxAlive: 68,
  },
  {
    index: 4,
    name: 'Порох и клыки',
    subtitle: 'Держись подальше от фитилей',
    pool: [p('slime', 2), p('bat', 2.2), p('bomber', 2.4), p('hound', 2.2), p('imp', 2.2), p('skeleton', 1.5)],
    spawnRate: 3.7,
    maxAlive: 76,
  },
  {
    index: 5,
    name: 'Каменный ход',
    subtitle: 'Земля дрожит от тяжёлых шагов',
    pool: [p('golem', 1.5), p('imp', 2.2), p('mushroom', 2), p('skeleton', 1.8), p('slime', 1.8), p('ghost', 1.5)],
    spawnRate: 4.1,
    maxAlive: 82,
  },
  {
    index: 6,
    name: 'Багровая жатва',
    subtitle: 'Рыцари без голов, вороны с планами',
    pool: [p('pumpkin', 2), p('crow', 2), p('hound', 2), p('bat', 2.2), p('imp', 1.6), p('spider', 1.5)],
    spawnRate: 4.4,
    maxAlive: 88,
  },
  {
    index: 7,
    name: 'Стужа и мгла',
    subtitle: 'Лёд, тени и блуждающие огни',
    pool: [p('frost', 2.2), p('leech', 2.2), p('wisp', 2.2), p('ghost', 1.8), p('spider', 1.5), p('bomber', 1.5)],
    spawnRate: 4.7,
    maxAlive: 94,
  },
  {
    index: 8,
    name: 'Сумрачный карнавал',
    subtitle: 'Все твари леса вышли на охоту',
    pool: [
      p('slime', 2),
      p('bat', 1.5),
      p('bomber', 1.8),
      p('hound', 1.5),
      p('imp', 1.6),
      p('frost', 1.8),
      p('leech', 1.6),
      p('wisp', 1.5),
    ],
    spawnRate: 5.0,
    maxAlive: 102,
  },
  {
    index: 9,
    name: 'Последний час',
    subtitle: 'Рассвет уже близко — не сдавайся',
    pool: [
      p('skeleton', 1.6),
      p('golem', 1.2),
      p('pumpkin', 1.5),
      p('crow', 1.8),
      p('frost', 1.8),
      p('wisp', 1.6),
      p('ghost', 1.4),
      p('leech', 1.5),
    ],
    spawnRate: 5.4,
    maxAlive: 110,
  },
  {
    index: 10,
    name: 'Перед рассветом',
    subtitle: 'Небо наливается золотом',
    pool: [
      p('slime', 1.6),
      p('bat', 1.6),
      p('mushroom', 1.5),
      p('spider', 1.5),
      p('skeleton', 1.5),
      p('ghost', 1.4),
      p('bomber', 1.6),
      p('hound', 1.5),
      p('golem', 1.2),
      p('imp', 1.6),
      p('pumpkin', 1.3),
      p('crow', 1.4),
      p('frost', 1.5),
      p('leech', 1.4),
      p('wisp', 1.5),
    ],
    spawnRate: 5.8,
    maxAlive: 118,
  },
  {
    index: 11,
    name: 'Полночь близко',
    subtitle: 'Последняя волна перед властелином ночи',
    pool: [
      p('bat', 1.6),
      p('mushroom', 1.4),
      p('spider', 1.4),
      p('skeleton', 1.5),
      p('ghost', 1.5),
      p('bomber', 1.5),
      p('hound', 1.5),
      p('golem', 1.3),
      p('imp', 1.6),
      p('pumpkin', 1.5),
      p('crow', 1.5),
      p('frost', 1.6),
      p('leech', 1.5),
      p('wisp', 1.6),
    ],
    spawnRate: 6.3,
    maxAlive: 126,
  },
];

export const STORY_WAVE_NAMES: string[] = STORY_WAVES.map((w) => w.name);

// ─────────────────────────────────────────────────────────────────────────────
//  Бесконечный режим
// ─────────────────────────────────────────────────────────────────────────────

const ENDLESS_WEIGHTS: Record<EnemyKind, number> = {
  slime: 3,
  bat: 2.6,
  mushroom: 2.2,
  spider: 2.2,
  skeleton: 2.2,
  ghost: 2.0,
  bomber: 2.1,
  hound: 2.0,
  golem: 1.2,
  imp: 2.2,
  pumpkin: 1.5,
  crow: 1.5,
  frost: 1.8,
  leech: 1.7,
  wisp: 1.6,
};

/** Доступные виды врагов на волне бесконечного режима (волна 0 — первая). */
export function endlessUnlockedKinds(waveIndex: number): EnemyKind[] {
  const maxWave = Math.min(8, waveIndex + 1);
  return ENEMY_KINDS.filter((k) => ENEMY_DEFS[k].unlockWave <= maxWave);
}

export function getEndlessWave(waveIndex: number): WaveDef {
  const unlocked = endlessUnlockedKinds(waveIndex);
  const n = Math.max(0, waveIndex);
  return {
    index: n,
    name: STORY_WAVES[n % STORY_WAVES.length].name,
    subtitle: `Бесконечная ночь · волна ${n + 1}`,
    pool: unlocked.map((kind) => ({ kind, weight: ENDLESS_WEIGHTS[kind] })),
    spawnRate: 2.3 + Math.min(10.5, 0.55 * n),
    maxAlive: Math.min(165, 54 + Math.round(6.5 * n)),
  };
}

/** Впервые появляющиеся виды на волне (для анонса). */
export function newKindsOnWave(mode: ModeId, waveIndex: number): EnemyKind[] {
  void mode;
  return ENEMY_KINDS.filter((k) => ENEMY_DEFS[k].unlockWave === waveIndex + 1);
}

export function getWaveDef(mode: ModeId, waveIndex: number): WaveDef {
  if (mode === 'story') {
    return STORY_WAVES[Math.max(0, Math.min(STORY_WAVES.length - 1, waveIndex))];
  }
  return getEndlessWave(waveIndex);
}

/** Множители силы врагов для конкретной волны. */
export function enemyScaling(mode: ModeId, waveIndex: number): { hpMult: number; damageMult: number; speedMult: number } {
  if (mode === 'story') {
    return {
      hpMult: 1 + 0.055 * waveIndex,
      damageMult: 1 + 0.035 * waveIndex,
      speedMult: 1,
    };
  }
  const n = Math.max(0, waveIndex);
  return {
    hpMult: 1 + 0.13 * n + 0.012 * Math.pow(n, 1.45),
    damageMult: 1 + 0.075 * n,
    speedMult: 1 + Math.min(0.25, 0.008 * n),
  };
}

/** Параметры босса для бесконечного режима (1-based номер круга). */
export function endlessBossScaling(bossNumber: number, waveIndex: number): { hpMult: number; damageMult: number } {
  const k = Math.max(1, bossNumber);
  return {
    hpMult: (0.45 + 0.4 * (k - 1)) * (1 + 0.03 * waveIndex),
    damageMult: (0.68 + 0.06 * waveIndex) * (1 + 0.11 * (k - 1)),
  };
}

/** Время до финального босса в сюжетном режиме. */
export function storyTimeLeft(time: number): number {
  return Math.max(0, STORY_BOSS_TIME - time);
}

/** Момент следующего босса в бесконечном режиме. */
export function nextEndlessBossTime(currentNext: number, elapsed: number, interval = ENDLESS_BOSS_INTERVAL): number {
  let next = currentNext;
  if (next <= elapsed) next = (Math.floor(elapsed / interval) + 1) * interval;
  return next;
}

export { STORY_BOSS_TIME, STORY_WAVE_COUNT, WAVE_DURATION };
