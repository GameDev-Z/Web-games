import { describe, expect, it } from 'vitest';
import { MINIBOSS_INTERVAL, STORY_BOSS_TIME } from '../../src/game/constants';
import { MINIBOSS_DEFS, MINIBOSS_LIST } from '../../src/game/enemies';
import { minibossScaling } from '../../src/game/modes';
import { ARTIFACTS } from '../../src/game/artifacts';

describe('minibosses', () => {
  it('arrive every 4 minutes; in story mode the first one comes at 4:00 before the 5:00 boss', () => {
    expect(MINIBOSS_INTERVAL).toBe(240);
    expect(STORY_BOSS_TIME).toBe(300);
    expect(MINIBOSS_INTERVAL).toBeLessThan(STORY_BOSS_TIME);
    // Расписание бесконечного режима: 4:00, 8:00, 12:00...
    const times = [1, 2, 3].map((n) => n * MINIBOSS_INTERVAL);
    expect(times).toEqual([240, 480, 720]);
  });

  it('there are three distinct minibosses with their own mechanics and elements', () => {
    expect(MINIBOSS_LIST).toHaveLength(3);
    expect(new Set(MINIBOSS_LIST.map((m) => m.name)).size).toBe(3);
    expect(new Set(MINIBOSS_LIST.map((m) => m.feature)).size).toBe(3);
    expect(new Set(MINIBOSS_LIST.map((m) => m.element))).toEqual(new Set(['poison', 'physical', 'frost']));
    expect(MINIBOSS_DEFS.slime_king.feature).toContain('Прыжок');
    expect(MINIBOSS_DEFS.bone_baron.feature).toContain('лучников');
    expect(MINIBOSS_DEFS.frost_queen.feature).toContain('телепорт');
    for (const mini of MINIBOSS_LIST) {
      expect(mini.isMiniboss).toBe(true);
      expect(mini.hp).toBeGreaterThan(500);
      expect(mini.hp).toBeLessThan(1000);
      expect(mini.xp).toBeGreaterThanOrEqual(40);
      // С каждого минибосса падает артефакт из общего пула
      expect(Object.keys(ARTIFACTS).length).toBe(20);
    }
  });

  it('miniboss scaling grows with wave and with each next miniboss', () => {
    const firstStory = minibossScaling('story', 9, 1); // 4:00 = 10-я волна (индекс 9)
    expect(firstStory.hpMult).toBeGreaterThan(1.3);
    expect(firstStory.hpMult).toBeLessThan(1.7);
    expect(firstStory.damageMult).toBeGreaterThan(1.2);
    const secondStoryWave = minibossScaling('story', 9, 2);
    expect(secondStoryWave.hpMult).toBeGreaterThan(firstStory.hpMult);
    expect(secondStoryWave.damageMult).toBeGreaterThan(firstStory.damageMult);
    const endlessFirst = minibossScaling('endless', 9, 1);
    const endlessSecond = minibossScaling('endless', 19, 2);
    expect(endlessSecond.hpMult).toBeGreaterThan(endlessFirst.hpMult * 2);
    expect(endlessSecond.damageMult).toBeGreaterThan(endlessFirst.damageMult * 1.5);
  });
});
