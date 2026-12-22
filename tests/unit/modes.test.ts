import { describe, expect, it } from 'vitest';
import {
  STORY_BOSS_TIME,
  STORY_WAVE_COUNT,
  STORY_WAVES,
  WAVE_DURATION,
  endlessUnlockedKinds,
  endlessBossScaling,
  enemyScaling,
  getEndlessWave,
  getWaveDef,
  newKindsOnWave,
  storyTimeLeft,
} from '../../src/game/modes';
import { ENDLESS_BOSS_INTERVAL, ENEMY_KINDS, STORY_BOSS_TIME as BOSS_TIME } from '../../src/game/constants';
import { ENEMY_DEFS } from '../../src/game/enemies';

describe('story mode structure', () => {
  it('has 12 waves of 25 seconds and boss at 5:00', () => {
    expect(STORY_WAVES).toHaveLength(12);
    expect(STORY_WAVE_COUNT).toBe(12);
    expect(WAVE_DURATION).toBe(25);
    expect(STORY_BOSS_TIME).toBe(300);
    expect(BOSS_TIME).toBe(300);
    expect(STORY_WAVES[0].index).toBe(0);
    expect(STORY_WAVES[11].index).toBe(11);
    expect(storyTimeLeft(0)).toBe(300);
    expect(storyTimeLeft(299)).toBe(1);
    expect(storyTimeLeft(350)).toBe(0);
  });

  it('every wave has a unique name, valid pool and increasing pressure', () => {
    const names = new Set(STORY_WAVES.map((w) => w.name));
    expect(names.size).toBe(12);
    for (const wave of STORY_WAVES) {
      expect(wave.pool.length).toBeGreaterThanOrEqual(2);
      for (const entry of wave.pool) {
        expect(ENEMY_KINDS).toContain(entry.kind);
        expect(entry.weight).toBeGreaterThan(0);
      }
      expect(wave.spawnRate).toBeGreaterThan(0);
      expect(wave.maxAlive).toBeGreaterThan(30);
      // На каждой волне есть доступные враги, а энергии хватает на спавн за разумное время
      const cheapest = Math.min(...wave.pool.map((e) => ENEMY_DEFS[e.kind].cost));
      expect(cheapest).toBeLessThanOrEqual(3);
      expect(wave.spawnRate / cheapest).toBeGreaterThanOrEqual(1.5);
    }
    expect(STORY_WAVES[11].spawnRate).toBeGreaterThan(STORY_WAVES[0].spawnRate);
    expect(STORY_WAVES[11].maxAlive).toBeGreaterThan(STORY_WAVES[0].maxAlive);
  });

  it('all 15 enemy kinds appear in story mode on the wave listed in the bestiary', () => {
    const firstWaveByKind = new Map<string, number>();
    STORY_WAVES.forEach((wave) => {
      for (const entry of wave.pool) {
        if (!firstWaveByKind.has(entry.kind)) firstWaveByKind.set(entry.kind, wave.index + 1);
      }
    });
    for (const kind of ENEMY_KINDS) {
      expect(firstWaveByKind.get(kind)).toBe(ENEMY_DEFS[kind].unlockWave);
    }
    expect(firstWaveByKind.size).toBe(15);
  });

  it('introduces enemies gradually: 4 base kinds on wave 1 and one new kind per wave afterwards', () => {
    expect(newKindsOnWave('story', 0).sort()).toEqual(['bat', 'mushroom', 'slime', 'spider']);
    expect(newKindsOnWave('story', 1)).toEqual(['skeleton']);
    expect(newKindsOnWave('story', 2)).toEqual(['ghost']);
    expect(newKindsOnWave('story', 3)).toEqual(['imp']);
    expect(newKindsOnWave('story', 4)).toEqual(['hound']);
    expect(newKindsOnWave('story', 5)).toEqual(['bomber']);
    expect(newKindsOnWave('story', 6)).toEqual(['golem']);
    expect(newKindsOnWave('story', 7)).toEqual(['crow']);
    expect(newKindsOnWave('story', 8)).toEqual(['pumpkin']);
    expect(newKindsOnWave('story', 9)).toEqual(['frost']);
    expect(newKindsOnWave('story', 10)).toEqual(['leech']);
    expect(newKindsOnWave('story', 11)).toEqual(['wisp']);
    // На каждой волне ровно один новый вид, кроме первой (там базовый набор)
    for (let i = 1; i < STORY_WAVES.length; i++) {
      expect(newKindsOnWave('story', i)).toHaveLength(1);
    }
  });

  it('every wave keeps previously unlocked kinds in its pool', () => {
    for (let i = 1; i < STORY_WAVES.length; i++) {
      const prev = new Set(STORY_WAVES[i - 1].pool.map((e) => e.kind));
      const current = new Set(STORY_WAVES[i].pool.map((e) => e.kind));
      for (const kind of prev) expect(current.has(kind)).toBe(true);
      const fresh = newKindsOnWave('story', i);
      for (const kind of fresh) {
        expect(current.has(kind)).toBe(true);
        const weight = STORY_WAVES[i].pool.find((e) => e.kind === kind)?.weight ?? 0;
        // Новый вид в своей волне получает повышенный вес
        expect(weight).toBeGreaterThanOrEqual(2.5);
      }
    }
  });

  it('scales enemy stats through the story', () => {
    const w0 = enemyScaling('story', 0);
    const w11 = enemyScaling('story', 11);
    expect(w0).toEqual({ hpMult: 1, damageMult: 1, speedMult: 1 });
    expect(w11.hpMult).toBeGreaterThan(1.5);
    expect(w11.damageMult).toBeGreaterThan(1.3);
  });
});

describe('endless mode', () => {
  it('unlocks kinds gradually over the first 12 waves and keeps all afterwards', () => {
    expect(endlessUnlockedKinds(0).sort()).toEqual(['bat', 'mushroom', 'slime', 'spider']);
    expect(endlessUnlockedKinds(1)).toHaveLength(5);
    expect(endlessUnlockedKinds(7)).toHaveLength(11);
    expect(endlessUnlockedKinds(10)).toHaveLength(14);
    expect(endlessUnlockedKinds(11)).toHaveLength(15);
    expect(endlessUnlockedKinds(30)).toHaveLength(15);
  });

  it('has no wave cap and keeps growing', () => {
    const w0 = getEndlessWave(0);
    const w5 = getEndlessWave(5);
    const w12 = getEndlessWave(12);
    const w40 = getEndlessWave(40);
    expect(w0.index).toBe(0);
    expect(w12.index).toBe(12);
    expect(w40.index).toBe(40);
    expect(w40.name).toBe(STORY_WAVES[40 % 12].name);
    expect(w5.spawnRate).toBeGreaterThan(w0.spawnRate);
    expect(w12.spawnRate).toBeGreaterThan(w5.spawnRate);
    expect(w12.maxAlive).toBeGreaterThan(w5.maxAlive);
    expect(w40.maxAlive).toBeLessThanOrEqual(165);
    expect(w40.spawnRate).toBeGreaterThan(w12.spawnRate - 4);
    expect(getWaveDef('endless', 99).index).toBe(99);
  });

  it('enemy scaling keeps rising in endless mode', () => {
    const n0 = enemyScaling('endless', 0);
    const n10 = enemyScaling('endless', 10);
    const n25 = enemyScaling('endless', 25);
    expect(n0.hpMult).toBe(1);
    expect(n10.hpMult).toBeGreaterThan(2);
    expect(n25.hpMult).toBeGreaterThan(n10.hpMult);
    expect(n25.damageMult).toBeGreaterThan(n10.damageMult);
    expect(n25.speedMult).toBeLessThanOrEqual(1.25);
  });

  it('boss arrives every five waves', () => {
    expect(ENDLESS_BOSS_INTERVAL).toBe(125);
    expect(ENDLESS_BOSS_INTERVAL / WAVE_DURATION).toBe(5);
  });

  it('endless bosses start softer than the story boss and grow with each circle', () => {
    // Первый босс приходит на 6-й волне (индекс 5) — он должен быть по силам герою ~10–12 уровня
    const first = endlessBossScaling(1, 5);
    expect(first.hpMult).toBeLessThan(1);
    expect(first.damageMult).toBeLessThan(1.2);
    const second = endlessBossScaling(2, 10);
    const third = endlessBossScaling(3, 15);
    expect(second.hpMult).toBeGreaterThan(first.hpMult);
    expect(third.hpMult).toBeGreaterThan(second.hpMult);
    expect(second.damageMult).toBeGreaterThan(first.damageMult);
    expect(third.damageMult).toBeGreaterThan(second.damageMult);
    expect(first.hpMult).toBeGreaterThan(0.4);
  });
});
