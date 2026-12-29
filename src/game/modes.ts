import {
  ENDLESS_BOSS_INTERVAL,
  ENEMY_KINDS,
  STORY_BOSS_TIME,
  STORY_WAVE_COUNT,
  WAVE_DURATION,
} from './constants';
import { ENEMY_DEFS } from './enemies';
import type { EnemyKind, MiniBossKind, ModeId } from './types';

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
//  Сюжетный режим: 12 волн по 25 секунд (5:00), затем босс.
//  Новые виды вводятся постепенно: 4 базовых на 1-й волне и ровно один новый
//  вид на каждой следующей волне (со 2-й по 12-ю).
// ─────────────────────────────────────────────────────────────────────────────

export const STORY_WAVES: WaveDef[] = [
  {
    index: 0,
    name: 'Первые тени',
    subtitle: 'Сумрак пробует тебя на вкус',
    pool: [p('slime', 4.5), p('bat', 3.2), p('mushroom', 2.6), p('spider', 2.0)],
    spawnRate: 3.1,
    maxAlive: 50,
  },
  {
    index: 1,
    name: 'Костяной дозор',
    subtitle: 'Кости уже вышли на тропу',
    pool: [p('slime', 3.2), p('bat', 2.8), p('mushroom', 2.2), p('spider', 2.0), p('skeleton', 3.0)],
    spawnRate: 3.8,
    maxAlive: 58,
  },
  {
    index: 2,
    name: 'Туманные гости',
    subtitle: 'Не всё то, что видно, можно ранить',
    pool: [p('slime', 2.6), p('bat', 2.4), p('mushroom', 2.0), p('spider', 1.9), p('skeleton', 2.4), p('ghost', 3.0)],
    spawnRate: 4.5,
    maxAlive: 64,
  },
  {
    index: 3,
    name: 'Искры преисподней',
    subtitle: 'Жарко? Это только начало',
    pool: [p('slime', 2.2), p('bat', 2.4), p('mushroom', 1.8), p('spider', 1.8), p('skeleton', 2.0), p('ghost', 2.0), p('imp', 3.0)],
    spawnRate: 5,
    maxAlive: 70,
  },
  {
    index: 4,
    name: 'Сорвавшиеся с цепи',
    subtitle: 'Не стой на линии рывка',
    pool: [p('slime', 2.0), p('bat', 2.2), p('mushroom', 1.7), p('spider', 1.8), p('skeleton', 1.8), p('ghost', 1.8), p('imp', 2.2), p('hound', 3.0)],
    spawnRate: 5.4,
    maxAlive: 76,
  },
  {
    index: 5,
    name: 'Порох и фитили',
    subtitle: 'Держись подальше от дымящихся шляпок',
    pool: [
      p('slime', 1.8),
      p('bat', 2.0),
      p('mushroom', 1.6),
      p('spider', 1.7),
      p('skeleton', 1.7),
      p('ghost', 1.7),
      p('imp', 2.0),
      p('hound', 2.2),
      p('bomber', 3.0),
    ],
    spawnRate: 5.8,
    maxAlive: 82,
  },
  {
    index: 6,
    name: 'Каменный ход',
    subtitle: 'Земля дрожит от тяжёлых шагов',
    pool: [
      p('slime', 1.7),
      p('bat', 1.8),
      p('mushroom', 1.6),
      p('spider', 1.6),
      p('skeleton', 1.6),
      p('ghost', 1.6),
      p('imp', 1.9),
      p('hound', 2.0),
      p('bomber', 2.0),
      p('golem', 2.8),
    ],
    spawnRate: 6.3,
    maxAlive: 88,
  },
  {
    index: 7,
    name: 'Пернатый колдун',
    subtitle: 'Смотри в оба: в небе ворон',
    pool: [
      p('slime', 1.6),
      p('bat', 1.8),
      p('mushroom', 1.5),
      p('spider', 1.5),
      p('skeleton', 1.5),
      p('ghost', 1.5),
      p('imp', 1.8),
      p('hound', 1.8),
      p('bomber', 1.8),
      p('golem', 2.0),
      p('crow', 2.8),
    ],
    spawnRate: 6.6,
    maxAlive: 94,
  },
  {
    index: 8,
    name: 'Багровая жатва',
    subtitle: 'Рыцари без голов уже точат мечи',
    pool: [
      p('slime', 1.5),
      p('bat', 1.6),
      p('mushroom', 1.4),
      p('spider', 1.4),
      p('skeleton', 1.5),
      p('ghost', 1.4),
      p('imp', 1.7),
      p('hound', 1.7),
      p('bomber', 1.7),
      p('golem', 1.9),
      p('crow', 2.0),
      p('pumpkin', 2.8),
    ],
    spawnRate: 6.9,
    maxAlive: 100,
  },
  {
    index: 9,
    name: 'Дыхание стужи',
    subtitle: 'Мороз пробирается под шкуру',
    pool: [
      p('slime', 1.4),
      p('bat', 1.5),
      p('mushroom', 1.3),
      p('spider', 1.4),
      p('skeleton', 1.4),
      p('ghost', 1.4),
      p('imp', 1.6),
      p('hound', 1.6),
      p('bomber', 1.6),
      p('golem', 1.8),
      p('crow', 1.8),
      p('pumpkin', 2.0),
      p('frost', 2.8),
    ],
    spawnRate: 7.3,
    maxAlive: 106,
  },
  {
    index: 10,
    name: 'Тени из-под земли',
    subtitle: 'Пиявки уже нырнули в темноту',
    pool: [
      p('slime', 1.3),
      p('bat', 1.4),
      p('mushroom', 1.3),
      p('spider', 1.3),
      p('skeleton', 1.4),
      p('ghost', 1.4),
      p('imp', 1.5),
      p('hound', 1.5),
      p('bomber', 1.5),
      p('golem', 1.7),
      p('crow', 1.7),
      p('pumpkin', 1.8),
      p('frost', 2.0),
      p('leech', 2.8),
    ],
    spawnRate: 7.6,
    maxAlive: 112,
  },
  {
    index: 11,
    name: 'Полночь близко',
    subtitle: 'Блуждающие огни указывают путь к боссу',
    pool: [
      p('slime', 1.3),
      p('bat', 1.4),
      p('mushroom', 1.2),
      p('spider', 1.3),
      p('skeleton', 1.3),
      p('ghost', 1.3),
      p('imp', 1.5),
      p('hound', 1.5),
      p('bomber', 1.5),
      p('golem', 1.6),
      p('crow', 1.6),
      p('pumpkin', 1.7),
      p('frost', 1.8),
      p('leech', 1.8),
      p('wisp', 2.8),
    ],
    spawnRate: 8.1,
    maxAlive: 118,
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
  const maxWave = Math.min(12, waveIndex + 1);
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
    spawnRate: 3.5 + Math.min(15.5, 0.82 * n),
    maxAlive: Math.min(165, 54 + Math.round(6.5 * n)),
  };
}

/** Впервые появляющиеся виды на волне (для анонса). */
export function newKindsOnWave(mode: ModeId, waveIndex: number): EnemyKind[] {
  if (mode === 'debug') return [];
  return ENEMY_KINDS.filter((k) => ENEMY_DEFS[k].unlockWave === waveIndex + 1);
}

export function getWaveDef(mode: ModeId, waveIndex: number): WaveDef {
  if (mode === 'story') {
    return STORY_WAVES[Math.max(0, Math.min(STORY_WAVES.length - 1, waveIndex))];
  }
  if (mode === 'debug') {
    return {
      index: 0,
      name: 'Песочница',
      subtitle: 'Волны отключены — враги только по вызову',
      pool: [],
      spawnRate: 0,
      maxAlive: 0,
    };
  }
  return getEndlessWave(waveIndex);
}

/** Множители силы врагов для конкретной волны. */
export function enemyScaling(mode: ModeId, waveIndex: number): { hpMult: number; damageMult: number; speedMult: number } {
  if (mode === 'debug') {
    return { hpMult: 1, damageMult: 1, speedMult: 1 };
  }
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

/** Параметры минибосса (1-based номер появления) с учётом волны и режима. */
export function minibossScaling(mode: ModeId, waveIndex: number, count = 1): { hpMult: number; damageMult: number } {
  const base = enemyScaling(mode, waveIndex);
  const k = Math.max(1, count);
  return {
    hpMult: base.hpMult * (0.95 + 0.22 * (k - 1)),
    damageMult: base.damageMult * (1 + 0.08 * (k - 1)),
  };
}

/** Время до финального босса в сюжетном режиме. */
export const MINIBOSS_ROTATION: readonly MiniBossKind[] = ['slime_king', 'bone_baron', 'frost_queen'];

/**
 * Порядок минибоссов для конкретного сида забега: в сюжете успевает прийти
 * только один минибосс (на 4:00), поэтому случайное стартовое смещение
 * позволяет разным забегам показать разных минибоссов, а в бесконечном
 * режиме все трое чередуются по кругу.
 */
export function minibossOrderForSeed(seed: number): MiniBossKind[] {
  const offset = Math.abs(Math.floor(seed)) % MINIBOSS_ROTATION.length;
  return MINIBOSS_ROTATION.map((_, i) => MINIBOSS_ROTATION[(i + offset) % MINIBOSS_ROTATION.length]);
}

export interface WaveSpawnBudget {
  energy: number;
  pending: EnemyKind | null;
}

/** Первые две минуты забега пауки появляются на 30% реже. */
export const EARLY_SPIDER_NERF_DURATION = 120;
export const EARLY_SPIDER_WEIGHT_MULTIPLIER = 0.7;

/** Возвращает пул волны с пониженным весом пауков в течение первых двух минут. */
export function scaleEarlySpiderWeights(pool: WaveDef['pool'], elapsedSeconds: number): WaveDef['pool'] {
  if (elapsedSeconds >= EARLY_SPIDER_NERF_DURATION) return pool;
  return pool.map((entry) =>
    entry.kind === 'spider' ? { ...entry, weight: entry.weight * EARLY_SPIDER_WEIGHT_MULTIPLIER } : entry,
  );
}

/** Взвешенный выбор вида врага из всего пула волны (без фильтра по стоимости). */
export function pickWeightedEnemy(pool: WaveDef['pool'], rng: { next(): number }): EnemyKind {
  let total = 0;
  for (const entry of pool) total += Math.max(0, entry.weight);
  if (total <= 0) return pool[0].kind;
  let roll = rng.next() * total;
  for (const entry of pool) {
    roll -= Math.max(0, entry.weight);
    if (roll <= 0) return entry.kind;
  }
  return pool[pool.length - 1].kind;
}

/**
 * Копит энергию спавна и тратит её на выбранный по весам вид врага.
 * Важно: вид выбирается из ВСЕГО пула, а не только из уже доступных по цене,
 * иначе дешёвые слизни/мыши навсегда съедают энергию и дорогие враги не появляются.
 */
export function stepWaveSpawnBudget(
  budget: WaveSpawnBudget,
  wave: Pick<WaveDef, 'pool' | 'spawnRate'>,
  dt: number,
  rateMult: number,
  rng: { next(): number },
  maxSpawns = 12,
): EnemyKind[] {
  budget.energy = Math.min(30, budget.energy + wave.spawnRate * rateMult * dt);
  const spawned: EnemyKind[] = [];
  while (spawned.length < maxSpawns) {
    if (!budget.pending) {
      budget.pending = pickWeightedEnemy(wave.pool, rng);
    }
    const cost = ENEMY_DEFS[budget.pending].cost;
    if (budget.energy + 1e-9 < cost) break;
    budget.energy = Math.max(0, budget.energy - cost);
    spawned.push(budget.pending);
    budget.pending = null;
  }
  return spawned;
}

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
