import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  ABILITY_LIST,
  ABILITY_THRESHOLDS,
  ATTR_DEFS,
  ATTR_LIST,
  allAttrsMaxed,
  availableAttrs,
  deriveStats,
  describeNextThreshold,
  getNewlyUnlockedAbilities,
  getNextThreshold,
  getThresholdStatus,
  getUnlockedAbilities,
  getUnlockedAbilityIds,
  rollLevelUpChoices,
  xpRequired,
  totalXpForLevel,
} from '../../src/game/upgrades';
import { HEROES, HERO_LIST } from '../../src/game/heroes';
import { HERO_IDS, ATTR_IDS, ATTR_MAX } from '../../src/game/constants';
import { RNG } from '../../src/game/rng';
import type { AttrId } from '../../src/game/types';

const attrs = (p: number, a: number, v: number, m: number): Record<AttrId, number> => ({
  power: p,
  agility: a,
  vitality: v,
  arcana: m,
});

describe('heroes roster', () => {
  it('has exactly 5 unique playable heroes', () => {
    expect(HERO_LIST).toHaveLength(5);
    expect(HERO_LIST.map((h) => h.id).sort()).toEqual([...HERO_IDS].sort());
    expect(new Set(HERO_LIST.map((h) => h.attackType)).size).toBe(5);
  });

  it('every hero has unique weapon and passive descriptions and valid starting attributes', () => {
    expect(new Set(HERO_LIST.map((h) => h.weaponName)).size).toBe(5);
    expect(new Set(HERO_LIST.map((h) => h.passiveName)).size).toBe(5);
    for (const hero of HERO_LIST) {
      expect(hero.baseHp).toBeGreaterThan(50);
      expect(hero.moveSpeed).toBeGreaterThan(100);
      expect(hero.attackDamage).toBeGreaterThan(0);
      expect(hero.tags.length).toBeGreaterThanOrEqual(2);
      expect(Object.keys(hero.startAttrs).sort()).toEqual([...ATTR_IDS].sort());
      for (const id of ATTR_IDS) {
        expect(hero.startAttrs[id]).toBeGreaterThanOrEqual(1);
        expect(hero.startAttrs[id]).toBeLessThanOrEqual(ATTR_MAX);
      }
    }
  });

  it('all heroes are meaningfully different', () => {
    const hpValues = new Set(HERO_LIST.map((h) => h.baseHp));
    expect(hpValues.size).toBeGreaterThanOrEqual(4);
    expect(HEROES.molfar.startAttrs.arcana).toBe(3);
    expect(HEROES.bum.attackType).toBe('bomb');
    expect(HEROES.klyk.attackType).toBe('slash');
  });
});

describe('attribute system', () => {
  it('defines 4 attributes and 12 abilities at thresholds 3, 6 and 10', () => {
    expect(ATTR_LIST).toHaveLength(4);
    expect(ABILITY_LIST).toHaveLength(12);
    expect(new Set(ABILITY_LIST.map((a) => a.id)).size).toBe(12);
    expect(ABILITY_THRESHOLDS).toEqual([3, 6, 10]);
    for (const id of ATTR_IDS) {
      const def = ATTR_DEFS[id];
      expect(def.thresholds.map((a) => a.threshold)).toEqual([3, 6, 10]);
      for (const ability of def.thresholds) {
        expect(ability.attr).toBe(id);
        expect(ability.description.length).toBeGreaterThan(15);
        expect(ABILITIES[ability.id]).toBe(ability);
      }
    }
  });

  it('unlocks abilities exactly on thresholds', () => {
    expect(getUnlockedAbilities(attrs(2, 2, 2, 2))).toHaveLength(0);
    expect(getNewlyUnlockedAbilities('power', 2, 3).map((a) => a.id)).toEqual(['heavy_shot']);
    expect(getNewlyUnlockedAbilities('power', 3, 4)).toHaveLength(0);
    expect(getNewlyUnlockedAbilities('power', 2, 6).map((a) => a.id)).toEqual(['heavy_shot', 'double_shot']);
    expect(getUnlockedAbilities(attrs(10, 10, 10, 10))).toHaveLength(12);
    expect(getUnlockedAbilityIds(attrs(3, 3, 3, 3))).toEqual([
      'heavy_shot',
      'dash_charge',
      'second_wind',
      'star_magnet',
    ]);
    // Molfar starts with arcana 3 → star magnet is already active
    expect(getUnlockedAbilityIds(HEROES.molfar.startAttrs)).toEqual(['star_magnet']);
  });

  it('reports next thresholds and progress', () => {
    expect(getNextThreshold('power', 1)).toBe(3);
    expect(getNextThreshold('power', 3)).toBe(6);
    expect(getNextThreshold('power', 6)).toBe(10);
    expect(getNextThreshold('power', 10)).toBeNull();
    const next = describeNextThreshold('agility', 5);
    expect(next?.threshold).toBe(6);
    expect(next?.ability.id).toBe('bladestorm');
    expect(next?.reachesNow).toBe(true);
    expect(describeNextThreshold('agility', 4)?.reachesNow).toBe(false);
    const statuses = getThresholdStatus('vitality', 6);
    expect(statuses.map((s) => s.unlocked)).toEqual([true, true, false]);
  });

  it('derives stats from attributes and unlocks ability flags at 3/6/10', () => {
    const hero = HEROES.iskra;
    const low = deriveStats(hero, attrs(1, 1, 1, 1));
    expect(low.maxHp).toBe(hero.baseHp);
    expect(low.damageMult).toBeCloseTo(1);
    expect(low.moveSpeed).toBeCloseTo(hero.moveSpeed);
    expect(low.attackSpeedMult).toBeCloseTo(1);
    expect(low.dashCharge).toBe(false);
    expect(low.starfall).toBe(false);

    const mid = deriveStats(hero, attrs(3, 3, 3, 3));
    expect(mid.damageMult).toBeCloseTo((1 + 0.14) * 1.1);
    expect(mid.maxHp).toBe(hero.baseHp + 20);
    expect(mid.dashCharge).toBe(true);
    expect(mid.secondWind).toBe(true);
    expect(mid.starMagnet).toBe(true);
    expect(mid.pickupRadius).toBeCloseTo(86 * 1.12 * 1.6);
    expect(mid.regen).toBeCloseTo(0.1 + 0.24 + 1.2);

    const high = deriveStats(hero, attrs(10, 10, 10, 10));
    expect(high.heavyShot && high.doubleShot && high.shatter).toBe(true);
    expect(high.bladestorm && high.phantomStep).toBe(true);
    expect(high.thornArmor && high.phoenix).toBe(true);
    expect(high.eclipse && high.starfall).toBe(true);
    expect(high.maxHp).toBe(Math.round((hero.baseHp + 90) * 1.25));
    expect(high.damageTakenMult).toBeCloseTo(0.85);
    expect(high.damageMult).toBeCloseTo((1 + 0.63) * 1.1 * 1.25);
  });

  it('applies hero-specific passive modifiers', () => {
    const a = attrs(1, 1, 1, 1);
    const bum = deriveStats(HEROES.bum, a);
    const iskra = deriveStats(HEROES.iskra, a);
    expect(bum.damageTakenMult).toBeCloseTo(0.82);
    expect(iskra.damageTakenMult).toBeCloseTo(1);
  });

  it('XP curve is steeper, grows monotonically and requires 12 XP for level 2', () => {
    expect(xpRequired(1)).toBe(12);
    let prev = 0;
    for (let l = 1; l <= 40; l++) {
      const need = xpRequired(l);
      expect(need).toBeGreaterThan(prev);
      prev = need;
    }
    expect(totalXpForLevel(10)).toBeGreaterThan(450);
    expect(totalXpForLevel(25)).toBeGreaterThan(4500);
  });

  it('rolls up to three distinct non-maxed attributes', () => {
    const rng = new RNG(42);
    for (let i = 0; i < 30; i++) {
      const choices = rollLevelUpChoices(attrs(5, 5, 5, 5), rng);
      expect(choices).toHaveLength(3);
      expect(new Set(choices).size).toBe(3);
    }
    // Если максимум у трёх атрибутов — остаётся только один вариант
    const nearMax = attrs(10, 10, 10, 4);
    expect(rollLevelUpChoices(nearMax, rng)).toEqual(['arcana']);
    expect(availableAttrs(nearMax)).toEqual(['arcana']);
    expect(allAttrsMaxed(nearMax)).toBe(false);
    expect(allAttrsMaxed(attrs(10, 10, 10, 10))).toBe(true);
  });
});
