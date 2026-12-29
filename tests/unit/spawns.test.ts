import { describe, expect, it } from 'vitest';
import {
  EARLY_SPIDER_NERF_DURATION,
  EARLY_SPIDER_WEIGHT_MULTIPLIER,
  MINIBOSS_ROTATION,
  STORY_WAVES,
  endlessUnlockedKinds,
  getEndlessWave,
  minibossOrderForSeed,
  newKindsOnWave,
  pickWeightedEnemy,
  scaleEarlySpiderWeights,
  stepWaveSpawnBudget,
  type WaveSpawnBudget,
} from '../../src/game/modes';
import { ENEMY_DEFS } from '../../src/game/enemies';
import { ENEMY_KINDS, STORY_WAVE_COUNT, WAVE_DURATION } from '../../src/game/constants';
import { RNG } from '../../src/game/rng';
import type { EnemyKind } from '../../src/game/types';

function simulateStory(seed: number): {
  total: Map<EnemyKind, number>;
  byWave: Array<Map<EnemyKind, number>>;
  freshByWave: EnemyKind[][];
} {
  const rng = new RNG(seed);
  const budget: WaveSpawnBudget = { energy: 0, pending: null };
  const total = new Map<EnemyKind, number>();
  const byWave: Array<Map<EnemyKind, number>> = [];
  const freshByWave: EnemyKind[][] = [];
  const dt = 1 / 60;
  for (let waveIdx = 0; waveIdx < STORY_WAVE_COUNT; waveIdx++) {
    const wave = STORY_WAVES[waveIdx];
    const fresh = newKindsOnWave('story', waveIdx);
    freshByWave.push(fresh);
    if (fresh.length === 1) budget.pending = fresh[0];
    else if (fresh.length === 0) budget.pending = null;
    const waveCounts = new Map<EnemyKind, number>();
    const steps = Math.round(WAVE_DURATION / dt);
    for (let i = 0; i < steps; i++) {
      const kinds = stepWaveSpawnBudget(budget, wave, dt, 1, rng);
      for (const kind of kinds) {
        total.set(kind, (total.get(kind) ?? 0) + 1);
        waveCounts.set(kind, (waveCounts.get(kind) ?? 0) + 1);
      }
    }
    byWave.push(waveCounts);
  }
  return { total, byWave, freshByWave };
}

describe('wave spawn budget', () => {
  it('saves energy for the chosen weighted kind instead of only buying cost-1 slimes/bats', () => {
    const rng = new RNG(7);
    // В пуле огромный вес дешёвых мышей, но выбран дорогой голем — энергия должна копиться на него
    const pool = [
      { kind: 'slime' as const, weight: 100 },
      { kind: 'bat' as const, weight: 100 },
      { kind: 'golem' as const, weight: 1 },
    ];
    const budget: WaveSpawnBudget = { energy: 0, pending: 'golem' };
    const wave = { pool, spawnRate: 2.4 };
    expect(stepWaveSpawnBudget(budget, wave, 1, 1, rng)).toEqual([]);
    expect(budget.energy).toBeCloseTo(2.4);
    expect(budget.pending).toBe('golem');
    // Меньше стоимости (5) — всё ещё копим
    expect(stepWaveSpawnBudget(budget, wave, 1, 1, rng)).toEqual([]);
    expect(budget.energy).toBeCloseTo(4.8);
    expect(budget.pending).toBe('golem');
    // Теперь хватает: рождается именно голем, а не дешёвые мыши
    const spawned = stepWaveSpawnBudget(budget, wave, 0.2, 1, rng);
    expect(spawned[0]).toBe('golem');
    expect(budget.energy).toBeLessThan(ENEMY_DEFS.golem.cost);
  });

  it('weighted pick sees the whole pool, including expensive enemies', () => {
    const rng = new RNG(123);
    const pool = STORY_WAVES[STORY_WAVE_COUNT - 1].pool;
    const counts = new Map<EnemyKind, number>();
    for (let i = 0; i < 4000; i++) {
      const kind = pickWeightedEnemy(pool, rng);
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }
    for (const kind of ENEMY_KINDS) {
      expect(counts.get(kind) ?? 0).toBeGreaterThan(0);
    }
    expect(pool.length).toBe(15);
  });

  it('a full story spawn simulation introduces all 15 mobs gradually over 12 waves', () => {
    for (const seed of [1, 42, 777, 12345, 20260214]) {
      const { total, byWave } = simulateStory(seed);
      // Все 15 обычных видов реально появились за сюжетные 12 волн
      for (const kind of ENEMY_KINDS) {
        expect(total.get(kind) ?? 0).toBeGreaterThan(0);
      }
      // Новый вид каждой волны успевает появиться именно в свою волну
      for (let wave = 0; wave < STORY_WAVE_COUNT; wave++) {
        const fresh = newKindsOnWave('story', wave);
        for (const kind of fresh) {
          expect(byWave[wave].get(kind) ?? 0).toBeGreaterThan(0);
        }
        // Разнообразие: на каждой волне появляется минимум 3 разных вида (на 1-й — все 4 базовых)
        expect(byWave[wave].size).toBeGreaterThanOrEqual(wave === 0 ? 4 : 3);
        // Враги из будущих волн не спавнятся раньше времени
        const unlocked = new Set(STORY_WAVES[wave].pool.map((p) => p.kind));
        for (const kind of byWave[wave].keys()) {
          expect(unlocked.has(kind)).toBe(true);
        }
      }
      // На ранних волнах не только слизни и мыши
      expect(byWave[0].size).toBe(4);
      expect(byWave[1].has('skeleton')).toBe(true);
      expect(byWave[3].has('imp')).toBe(true);
      expect(byWave[5].has('bomber')).toBe(true);
    }
  });

  it('story wave 1 really mixes slimes, bats, mushrooms and spiders', () => {
    const seed = 20260214;
    const { byWave } = simulateStory(seed);
    const first = byWave[0];
    for (const kind of ['slime', 'bat', 'mushroom', 'spider'] as const) {
      expect(first.get(kind) ?? 0).toBeGreaterThan(0);
    }
    // Ни одного скелета/призрака/беса на первой волне
    for (const kind of ['skeleton', 'ghost', 'imp', 'golem'] as const) {
      expect(first.get(kind) ?? 0).toBe(0);
    }
  });

  it('endless wave also uses the weighted budget and unlocks all 15 kinds over 12 waves', () => {
    const rng = new RNG(555);
    const budget: WaveSpawnBudget = { energy: 0, pending: null };
    const dt = 1 / 60;
    const seen = new Set<EnemyKind>();
    for (let waveIdx = 0; waveIdx < 12; waveIdx++) {
      const wave = getEndlessWave(waveIdx);
      const fresh = newKindsOnWave('endless', waveIdx);
      if (fresh.length === 1) budget.pending = fresh[0];
      else if (fresh.length === 0) budget.pending = null;
      expect(endlessUnlockedKinds(waveIdx).length).toBeGreaterThanOrEqual(4);
      for (let i = 0; i < Math.round(WAVE_DURATION / dt); i++) {
        for (const kind of stepWaveSpawnBudget(budget, wave, dt, 1, rng)) seen.add(kind);
      }
    }
    for (const kind of ENEMY_KINDS) expect(seen.has(kind)).toBe(true);
    expect(seen.size).toBe(15);
  });
});

describe('early spider spawn weighting', () => {
  it('reduces spider weight by 30% for the first two minutes without changing other mobs', () => {
    const pool = STORY_WAVES[0].pool;
    const baseSpider = pool.find((e) => e.kind === 'spider')!.weight;
    for (const elapsed of [0, 60, EARLY_SPIDER_NERF_DURATION - 0.01]) {
      const early = scaleEarlySpiderWeights(pool, elapsed);
      expect(early.find((e) => e.kind === 'spider')!.weight).toBeCloseTo(baseSpider * EARLY_SPIDER_WEIGHT_MULTIPLIER);
      for (const entry of pool) {
        if (entry.kind === 'spider') continue;
        expect(early.find((e) => e.kind === entry.kind)!.weight).toBe(entry.weight);
      }
    }
    // После двух минут вес пауков возвращается к обычному
    expect(scaleEarlySpiderWeights(pool, EARLY_SPIDER_NERF_DURATION)).toBe(pool);
  });
});

describe('miniboss rotation per run', () => {
  it('rotates all three minibosses and varies the first story miniboss by seed', () => {
    expect(MINIBOSS_ROTATION).toEqual(['slime_king', 'bone_baron', 'frost_queen']);
    const firsts = new Set<string>();
    for (let seed = 0; seed < 3; seed++) {
      const order = minibossOrderForSeed(seed);
      expect(order).toHaveLength(3);
      expect(new Set(order)).toEqual(new Set(MINIBOSS_ROTATION));
      firsts.add(order[0]);
    }
    expect(firsts).toEqual(new Set(MINIBOSS_ROTATION));
    expect(minibossOrderForSeed(0)[0]).toBe('slime_king');
    expect(minibossOrderForSeed(1)[0]).toBe('bone_baron');
    expect(minibossOrderForSeed(2)[0]).toBe('frost_queen');
    // Большие сиды не ломают смещение
    expect(minibossOrderForSeed(12345)).toEqual(minibossOrderForSeed(12345 % 3));
  });
});
