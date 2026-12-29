import { describe, expect, it } from 'vitest';
import {
  ATTR_DEFS,
  ATTR_LIST,
  CORE_ATTR_LIST,
  allAttrsMaxed,
  availableAttrs,
  baseAttrs,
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
  vyugaColdBloodDecayFraction,
  getAttrPerPoint,
} from '../../src/game/upgrades';
import {
  HERO_ABILITY_LIST,
  HERO_ABILITY_MAP,
  getHeroAbilities,
  getHeroAbilityAt,
  getNextHeroAbility,
  getUnlockedHeroAbilities,
  heroAbilityCount,
} from '../../src/game/heroAbilities';
import { HEROES, HERO_LIST } from '../../src/game/heroes';
import {
  ATTR_IDS,
  ATTR_MAX,
  CORE_ATTR_IDS,
  HERO_IDS,
  LEVEL_CAP,
  MAX_ATTR_POINTS,
  MAX_CONE_ARC,
  clampConeArc,
} from '../../src/game/constants';
import { RNG } from '../../src/game/rng';
import type { AttrId } from '../../src/game/types';

const attrs = (p: number, a: number, v: number, ar: number, el = 1, res = 1, lk = 1): Record<AttrId, number> => ({
  power: p,
  agility: a,
  vitality: v,
  arcana: ar,
  element: el,
  resilience: res,
  luck: lk,
});

const all10 = attrs(10, 10, 10, 10, 10, 10, 10);

describe('heroes roster', () => {
  it('has exactly 5 unique playable heroes; only mages have innate elemental weapons', () => {
    expect(HERO_LIST).toHaveLength(5);
    expect(HERO_LIST.map((h) => h.id).sort()).toEqual([...HERO_IDS].sort());
    expect(new Set(HERO_LIST.map((h) => h.attackType)).size).toBe(5);
    for (const hero of HERO_LIST) {
      expect(['physical', 'fire', 'frost', 'storm', 'poison']).toContain(hero.element);
      expect(hero.elementName.length).toBeGreaterThanOrEqual(2);
      expect(hero.elementColor).toMatch(/^#[0-9a-f]{6}$/i);
    }
    // Немаги начинают с физическим оружием и открывают стихии через атрибут «Стихия»
    expect(HEROES.iskra.element).toBe('physical');
    expect(HEROES.bum.element).toBe('physical');
    expect(HEROES.klyk.element).toBe('physical');
    // Маги сохраняют врождённую стихию
    expect(HEROES.vyuga.element).toBe('frost');
    expect(HEROES.molfar.element).toBe('storm');
    expect(new Set(HERO_LIST.map((h) => h.element))).toEqual(new Set(['physical', 'frost', 'storm']));
  });

  it('every hero has unique weapon and passive descriptions and 7 valid starting attributes', () => {
    expect(new Set(HERO_LIST.map((h) => h.weaponName)).size).toBe(5);
    expect(new Set(HERO_LIST.map((h) => h.passiveName)).size).toBe(5);
    for (const hero of HERO_LIST) {
      expect(hero.baseHp).toBeGreaterThan(15);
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
    expect(HEROES.vyuga.startAttrs.element).toBe(2);
    expect(HEROES.vyuga.baseHp).toBe(20);
    expect(HEROES.vyuga.passiveDesc).toContain('Особенность выживания: Стылая кровь');
    expect(HEROES.molfar.attackDamage).toBe(8);
    expect(HEROES.molfar.chainJumps).toBe(4);
    expect(HEROES.molfar.passiveDesc).toContain('расстоянием');
    expect(HEROES.iskra.attackInterval).toBeCloseTo(0.42 / 1.3);
    expect(HEROES.iskra.passiveDesc.toLowerCase()).toContain('крит');
    for (const hero of HERO_LIST) {
      expect(hero.weaponDesc.length).toBeLessThan(120);
      expect(hero.passiveDesc.length).toBeLessThan(260);
    }
    // Конусные способности не шире полуокружности (180°)
    expect(MAX_CONE_ARC).toBe(Math.PI);
    expect(clampConeArc(Math.PI * 1.55)).toBe(Math.PI);
    expect(clampConeArc(Math.PI * 3)).toBe(Math.PI);
    expect(clampConeArc(Math.PI / 2)).toBeCloseTo(Math.PI / 2);
    expect(clampConeArc(-1)).toBe(0);
    expect(clampConeArc(Number.NaN)).toBe(0);
  });
});

describe('attribute system: 7 attributes with thresholds on all of them', () => {
  it('defines 7 attributes, each with thresholds 3/6/10', () => {
    expect(ATTR_LIST).toHaveLength(7);
    expect(ATTR_IDS).toHaveLength(7);
    expect(CORE_ATTR_IDS).toHaveLength(7);
    expect(CORE_ATTR_LIST.map((a) => a.id)).toEqual([...CORE_ATTR_IDS]);
    for (const id of ATTR_IDS) {
      expect(ATTR_DEFS[id].thresholds).toEqual([3, 6, 10]);
      expect(ATTR_DEFS[id].perPoint.length).toBeGreaterThan(4);
      expect(ATTR_DEFS[id].tagline.length).toBeGreaterThan(5);
    }
    expect(new Set(ATTR_LIST.map((a) => a.name)).size).toBe(7);
    expect(ATTR_DEFS.element.perPoint).toContain('стихийн');
    expect(ATTR_DEFS.resilience.perPoint).toContain('сопротивление');
    expect(ATTR_DEFS.luck.perPoint).toContain('крит');
  });

  it('grants level-up choices from 7 attributes, respecting maxed ones', () => {
    const rng = new RNG(42);
    for (let i = 0; i < 40; i++) {
      const choices = rollLevelUpChoices(attrs(5, 5, 5, 5, 3, 2, 4), rng);
      expect(choices).toHaveLength(3);
      expect(new Set(choices).size).toBe(3);
    }
    const nearMax = attrs(10, 10, 10, 10, 10, 10, 4);
    expect(rollLevelUpChoices(nearMax, rng)).toEqual(['luck']);
    expect(availableAttrs(nearMax)).toEqual(['luck']);
    expect(allAttrsMaxed(nearMax)).toBe(false);
    expect(allAttrsMaxed(all10)).toBe(true);
    expect(MAX_ATTR_POINTS).toBe(63);
  });
});

describe('hero-specific abilities: 105 unique abilities (21 per hero)', () => {
  it('defines 105 abilities: 21 per hero across all 7 attributes, unique ids and names', () => {
    expect(HERO_ABILITY_LIST).toHaveLength(105);
    expect(new Set(HERO_ABILITY_LIST.map((a) => a.id)).size).toBe(105);
    expect(new Set(HERO_ABILITY_LIST.map((a) => a.name)).size).toBe(105);
    for (const heroId of HERO_IDS) {
      expect(heroAbilityCount(heroId)).toBe(21);
      const list = getHeroAbilities(heroId);
      expect(list).toHaveLength(21);
      for (const attr of ATTR_IDS) {
        expect(list.filter((a) => a.attr === attr).map((a) => a.threshold)).toEqual([3, 6, 10]);
      }
      expect(list.every((a) => a.hero === heroId)).toBe(true);
      expect(list.every((a) => a.description.length > 20)).toBe(true);
    }
    for (const a of HERO_ABILITY_LIST) {
      expect(ATTR_IDS).toContain(a.attr);
      expect([3, 6, 10]).toContain(a.threshold);
      expect(getHeroAbilityAt(a.hero, a.attr, a.threshold)).toBe(a);
      expect(HERO_ABILITY_MAP[a.id]).toBe(a);
    }
  });

  it('every hero has different abilities at the same threshold, including support attributes', () => {
    for (const attr of ATTR_IDS) {
      for (const threshold of [3, 6, 10] as const) {
        const names = HERO_IDS.map((hero) => getHeroAbilityAt(hero, attr, threshold)?.name);
        expect(new Set(names).size).toBe(5);
        expect(names.every((n) => typeof n === 'string' && n.length > 3)).toBe(true);
      }
    }
    // Никакого общего «метеорита» у Клыка: его Магия 6/10 — вой и кровавая луна
    expect(getHeroAbilityAt('klyk', 'arcana', 6)?.name).toBe('Кровавая метка');
    expect(getHeroAbilityAt('molfar', 'arcana', 6)?.name).toBe('Грозовая туча');
    expect(getHeroAbilityAt('iskra', 'arcana', 6)?.name).toBe('Сверхзаряд');
    // Способности поддержки для новых атрибутов
    expect(getHeroAbilityAt('iskra', 'element', 3)?.name).toBe('Искра стихии');
    expect(getHeroAbilityAt('bum', 'element', 6)?.name).toBe('Двойной фитиль');
    expect(getHeroAbilityAt('vyuga', 'element', 6)?.name).toBe('Морозная завеса');
    expect(getHeroAbilityAt('klyk', 'element', 3)?.name).toBe('Клык стихии');
    expect(getHeroAbilityAt('molfar', 'element', 10)?.name).toBe('Грозовая клетка');
    expect(getHeroAbilityAt('iskra', 'resilience', 3)?.name).toBe('Искровой щит');
    expect(getHeroAbilityAt('bum', 'luck', 10)?.name).toBe('Бочка удачи');
  });

  it('unlocks abilities exactly on thresholds of any attribute', () => {
    expect(getUnlockedAbilities('iskra', baseAttrs())).toHaveLength(0);
    expect(getNewlyUnlockedAbilities('iskra', 'element', 2, 3).map((a) => a.id)).toEqual(['iskra:element:3']);
    expect(getNewlyUnlockedAbilities('iskra', 'power', 3, 4)).toHaveLength(0);
    expect(getNewlyUnlockedAbilities('iskra', 'power', 2, 6).map((a) => a.id)).toEqual(['iskra:power:3', 'iskra:power:6']);
    expect(getUnlockedAbilities('iskra', all10)).toHaveLength(21);
    expect(getUnlockedAbilities('klyk', all10)).toHaveLength(21);
    expect(getUnlockedAbilities('bum', attrs(3, 3, 3, 3)).map((a) => a.name)).toEqual([
      'Тяжёлая шишка',
      'Ловкий толстяк',
      'Медвежья регенерация',
      'Дальнобойная шишка',
    ]);
    expect(getUnlockedAbilityIds('iskra', attrs(3, 3, 3, 3))).toEqual([
      'iskra:power:3',
      'iskra:agility:3',
      'iskra:vitality:3',
      'iskra:arcana:3',
    ]);
    expect(getUnlockedAbilities('iskra', attrs(1, 1, 1, 1, 10, 10, 10))).toHaveLength(9);
    expect(getUnlockedAbilities('iskra', attrs(1, 1, 1, 1, 10, 10, 10)).every((a) => ['element', 'resilience', 'luck'].includes(a.attr))).toBe(true);
    // Мольфар начинает с Магией 3 и сразу имеет свою способность
    expect(getUnlockedAbilityIds('molfar', HEROES.molfar.startAttrs)).toEqual(['molfar:arcana:3']);
    expect(getUnlockedHeroAbilities('molfar', HEROES.molfar.startAttrs)[0].name).toBe('Дальний разряд');
  });

  it('reports thresholds, next abilities and progress per hero', () => {
    expect(getNextThreshold('power', 1)).toBe(3);
    expect(getNextThreshold('power', 3)).toBe(6);
    expect(getNextThreshold('power', 6)).toBe(10);
    expect(getNextThreshold('power', 10)).toBeNull();
    expect(getNextThreshold('element', 1)).toBe(3);
    expect(getNextThreshold('resilience', 3)).toBe(6);
    expect(getNextHeroAbility('iskra', 'power', 5)?.ability.name).toBe('Звёздный толчок');
    expect(getNextHeroAbility('iskra', 'power', 10)).toBeNull();
    expect(getNextHeroAbility('klyk', 'arcana', 5)?.ability.name).toBe('Кровавая метка');
    expect(getNextHeroAbility('iskra', 'element', 2)?.ability.name).toBe('Искра стихии');
    const next = describeNextThreshold('bum', 'agility', 5);
    expect(next?.threshold).toBe(6);
    expect(next?.ability.id).toBe('bum:agility:6');
    expect(next?.reachesNow).toBe(true);
    expect(describeNextThreshold('bum', 'element', 5)?.ability.id).toBe('bum:element:6');
    expect(describeNextThreshold('bum', 'luck', 10)).toBeNull();
    expect(getThresholdStatus('vyuga', 'vitality', 6).map((s) => s.unlocked)).toEqual([true, true, false]);
    expect(getThresholdStatus('vyuga', 'luck', 6).map((s) => s.unlocked)).toEqual([true, true, false]);
  });
});

describe('derived stats: attributes, elements, infusions and hero kits', () => {
  it('computes base stats from seven attributes at level 1 values', () => {
    const hero = HEROES.iskra;
    const s = deriveStats(hero, baseAttrs());
    expect(s.maxHp).toBe(hero.baseHp);
    expect(s.damageMult).toBeCloseTo(1);
    expect(s.moveSpeed).toBeCloseTo(hero.moveSpeed);
    expect(s.attackSpeedMult).toBeCloseTo(1);
    expect(s.dashCharges).toBe(1);
    expect(s.dashCooldownMult).toBe(1);
    expect(s.elementResist).toBeCloseTo(0);
    expect(s.critChance).toBeCloseTo(0.18);
    expect(s.critMult).toBe(2);
    expect(s.regen).toBeCloseTo(0.1);
    expect(s.aura).toBeNull();
    expect(s.periodicStrike).toBeNull();
    expect(s.periodicNova).toBeNull();
    // У немага Искры нет врождённой стихии: все множители стихий равны 1
    expect(s.elementMult.fire).toBeCloseTo(1);
    expect(s.elementMult.frost).toBeCloseTo(1);
    expect(s.elementMult.storm).toBeCloseTo(1);
    expect(s.elementMult.poison).toBeCloseTo(1);
    expect(s.elementMult.physical).toBe(1);
    expect(s.weaponInfusions).toEqual([]);
    expect(s.supportPulses).toEqual([]);
    expect(s.statusDurationBonus).toBe(0);
    expect(s.statusResist).toBe(0);
    expect(s.chillAura).toBeNull();
    expect(s.bombStunDuration).toBe(0);
    // Врождённая стихия есть у магов: Вьюга получает +15% к льду
    const vyuga = deriveStats(HEROES.vyuga, baseAttrs());
    expect(vyuga.elementMult.frost).toBeCloseTo(1.15);
    expect(vyuga.elementMult.fire).toBeCloseTo(1);
    // Пассивки и артефактные поля на месте
    expect(deriveStats(HEROES.klyk, baseAttrs()).lifesteal).toBeCloseTo(0.1);
    expect(deriveStats(HEROES.bum, baseAttrs()).damageTakenMult).toBeCloseTo(0.88);
  });

  it('Vyuga survival feature: 20 base HP, fixed 1 HP/s regen and frost-shield scaling data', () => {
    expect(HEROES.vyuga.baseHp).toBe(20);
    expect(deriveStats(HEROES.vyuga, baseAttrs()).maxHp).toBe(20);
    // Живучесть Вьюги даёт +2.5 HP за очко, а не +10
    expect(deriveStats(HEROES.vyuga, attrs(1, 1, 3, 1)).maxHp).toBe(25);
    expect(deriveStats(HEROES.vyuga, attrs(1, 1, 6, 1)).maxHp).toBe(33);
    expect(deriveStats(HEROES.vyuga, attrs(1, 1, 10, 1)).maxHp).toBe(Math.round(42.5 * 1.25));
    // Ни Живучесть, ни способности, ни артефакты не меняют фиксированную регенерацию
    expect(deriveStats(HEROES.vyuga, all10).regen).toBe(1);
    expect(deriveStats(HEROES.vyuga, attrs(1, 1, 10, 1), ['giant_heart', 'second_heart']).regen).toBe(1);
    // Другие герои по-прежнему получают бонусы к регенерации от Живучести
    expect(deriveStats(HEROES.iskra, attrs(1, 1, 3, 1)).regen).toBeCloseTo(0.1 + 0.24 + 1.2);
    // Скорость таяния щита: 25% HP/с, каждый порог Живучести снижает её на 5 п.п.
    expect(vyugaColdBloodDecayFraction(1)).toBeCloseTo(0.25);
    expect(vyugaColdBloodDecayFraction(3)).toBeCloseTo(0.2);
    expect(vyugaColdBloodDecayFraction(6)).toBeCloseTo(0.15);
    expect(vyugaColdBloodDecayFraction(10)).toBeCloseTo(0.1);
    // Карточки Живучести показывают реальный бонус героя
    expect(getAttrPerPoint('vyuga', 'vitality')).toContain('+2,5 макс. HP');
    expect(getAttrPerPoint('vyuga', 'vitality')).not.toContain('+10');
    expect(getAttrPerPoint('iskra', 'vitality')).toBe(ATTR_DEFS.vitality.perPoint);
    expect(getAttrPerPoint('vyuga', 'power')).toBe(ATTR_DEFS.power.perPoint);
    // Описания порогов Живучести Вьюги упоминают замедление таяния щита «Стылой крови»
    for (const threshold of [3, 6, 10] as const) {
      const ability = getHeroAbilityAt('vyuga', 'vitality', threshold);
      expect(ability?.description).toContain('таяния щита «Стылой крови»');
    }
    // Искра, Живучесть 6: замедление от критических попаданий вместо ауры
    const iskraVitality6 = getHeroAbilityAt('iskra', 'vitality', 6);
    expect(iskraVitality6?.name).toBe('Звёздный мороз');
    expect(iskraVitality6?.description).toContain('замедляют врага на 30%');
    expect(iskraVitality6?.description).toContain('на 1 с');
    // Искра, Живучесть 10: лечение от критических попаданий вместо возрождения
    const iskraVitality10 = getHeroAbilityAt('iskra', 'vitality', 10);
    expect(iskraVitality10?.name).toBe('Живительный заряд');
    expect(iskraVitality10?.description).toContain('Критические попадания исцеляют');
    expect(iskraVitality10?.description).toContain('1 × критический урон');
  });

  it('applies per-point scaling for power, agility, vitality, arcana and new attributes', () => {
    const hero = HEROES.iskra;
    const s = deriveStats(hero, attrs(4, 5, 4, 3, 5, 5, 5));
    // Сила 4 даёт +21%, а порог Силы 3 у Искры добавляет ещё +10% урона
    expect(s.damageMult).toBeCloseTo((1 + 0.07 * 3) * 1.1);
    expect(s.moveSpeed).toBeCloseTo(hero.moveSpeed * (1 + 0.03 * 4));
    expect(s.attackSpeedMult).toBeCloseTo(1 + 0.035 * 4);
    // Живучесть 4: базовый реген + порог Живучести 3 (+1,2 HP/с)
    expect(s.regen).toBeCloseTo(0.1 + 0.12 * 3 + 1.2);
    expect(s.areaMult).toBeCloseTo(1 + 0.06 * 2);
    // Стихия 5: 1 + 7%·4 = 1.28 для всех стихий (у Искры нет врождённой)
    expect(s.elementMult.frost).toBeCloseTo(1.28);
    expect(s.elementMult.fire).toBeCloseTo(1.28);
    // Стойкость 5: 2,2%·4 сопротивление стихиям и 1%·4 броня
    expect(s.elementResist).toBeCloseTo(0.088);
    // Старые значения урона: базовая броня только у Бума, Стойкость 5 снижает входящий урон на 4%
    expect(s.damageTakenMult).toBeCloseTo(0.96);
    // Удача 5: +2.5% крита за очко сверх 1
    expect(s.critChance).toBeCloseTo(0.18 + 0.1);
    expect(s.maxHp).toBe(hero.baseHp + 30);
  });

  it('applies unique first agility thresholds per hero', () => {
    const iskra3 = deriveStats(HEROES.iskra, attrs(1, 3, 1, 1));
    expect(iskra3.dashCharges).toBe(2);
    expect(iskra3.dashCooldownMult).toBeCloseTo(1);
    expect(iskra3.moveSpeed).toBeCloseTo(HEROES.iskra.moveSpeed * (1 + 0.03 * 2));

    const klyk3 = deriveStats(HEROES.klyk, attrs(1, 3, 1, 1));
    expect(klyk3.dashCharges).toBe(2);
    expect(klyk3.dashCooldownMult).toBeCloseTo(1);
    expect(klyk3.moveSpeed).toBeCloseTo(HEROES.klyk.moveSpeed * (1 + 0.03 * 2));

    const bum3 = deriveStats(HEROES.bum, attrs(1, 3, 1, 1));
    expect(bum3.dashCharges).toBe(1);
    expect(bum3.dashCooldownMult).toBeCloseTo(1);
    expect(bum3.moveSpeed).toBeCloseTo(HEROES.bum.moveSpeed * (1 + 0.03 * 2) * 1.15);

    const vyuga3 = deriveStats(HEROES.vyuga, attrs(1, 3, 1, 1));
    expect(vyuga3.dashCharges).toBe(1);
    expect(vyuga3.dashCooldownMult).toBeCloseTo(0.8);

    const molfar3 = deriveStats(HEROES.molfar, attrs(1, 3, 1, 1));
    expect(molfar3.dashCharges).toBe(1);
    expect(molfar3.dashCooldownMult).toBeCloseTo(1);
    expect(molfar3.dashDistanceMult).toBeCloseTo(2.0);
  });

  it('applies common vitality thresholds for every hero', () => {
    for (const hero of HERO_LIST) {
      const v3 = deriveStats(hero, attrs(1, 1, 3, 1));
      // У Вьюги регенерация «Стылой крови» фиксирована на 1 HP/с и не зависит от модификаторов
      expect(v3.regen).toBeCloseTo(hero.id === 'vyuga' ? 1 : 0.1 + 0.24 + 1.2);
      expect(v3.aura).toBeNull();
      const v6 = deriveStats(hero, attrs(1, 1, 6, 1));
      expect(v6.iskraCritSlow).toBe(hero.id === 'iskra');
      if (hero.id === 'iskra') {
        expect(v6.aura).toBeNull();
      } else {
        expect(v6.aura).not.toBeNull();
        expect(v6.aura!.dps).toBeGreaterThan(10);
      }
      expect(v6.damageTakenMult).toBeCloseTo((hero.id === 'bum' ? 0.88 : 1) * 0.85);
      const v10 = deriveStats(hero, attrs(1, 1, 10, 1));
      expect(v10.phoenix).toBe(hero.id !== 'iskra');
      expect(v10.iskraCritHeal).toBe(hero.id === 'iskra');
      const hpPerVitality = hero.id === 'vyuga' ? 2.5 : 10;
      const hpMult = hero.id === 'iskra' ? 1 : 1.25;
      expect(v10.maxHp).toBe(Math.round((hero.baseHp + hpPerVitality * 9) * hpMult));
    }
  });

  it('gives each hero a unique power threshold kit', () => {
    const iskraPower3 = getHeroAbilityAt('iskra', 'power', 3);
    expect(iskraPower3?.name).toBe('Звёздное пробитие');
    expect(iskraPower3?.description).toContain('пробивают +1 врага');
    const iskraPower6 = getHeroAbilityAt('iskra', 'power', 6);
    expect(iskraPower6?.name).toBe('Звёздный толчок');
    expect(iskraPower6?.description).toContain('Отбрасывание болтов +80%');
    const iskraPower10 = getHeroAbilityAt('iskra', 'power', 10);
    expect(iskraPower10?.name).toBe('Звёздный натиск');
    expect(iskraPower10?.description).toContain('Урон +15%');
    expect(iskraPower10?.description).toContain('скорострельность +25%');
    expect(iskraPower10?.description).toContain('критического удара +12%');
    const iskra3 = deriveStats(HEROES.iskra, attrs(3, 1, 1, 1));
    expect(iskra3.pierce).toBe(1);
    expect(iskra3.damageMult).toBeCloseTo((1 + 0.14) * 1.1);
    expect(iskra3.knockbackMult).toBeCloseTo(1.8);
    expect(iskra3.attackSpeedMult).toBeCloseTo(1);
    expect(iskra3.critChance).toBeCloseTo(0.18);
    const iskra6 = deriveStats(HEROES.iskra, attrs(6, 1, 1, 1));
    expect(iskra6.extraProjectiles).toBe(0);
    expect(iskra6.knockbackMult).toBeCloseTo(1.8 * 1.8);
    expect(iskra6.critChance).toBeCloseTo(0.18 + 0.08);
    const iskra10 = deriveStats(HEROES.iskra, attrs(10, 1, 1, 1));
    expect(iskra10.splash).toBeNull();
    expect(iskra10.damageMult).toBeCloseTo((1 + 0.63) * 1.1 * 1.15);
    expect(iskra10.attackSpeedMult).toBeCloseTo(1.25);
    expect(iskra10.critChance).toBeCloseTo(0.18 + 0.08 + 0.12);

    const bum3 = deriveStats(HEROES.bum, attrs(3, 1, 1, 1));
    expect(bum3.bombRadiusMult).toBeCloseTo(1.2);
    expect(bum3.bombDoubleBlast).toBe(false);
    const bum6 = deriveStats(HEROES.bum, attrs(6, 1, 1, 1));
    expect(bum6.extraProjectiles).toBe(1);
    expect(bum6.attackSpeedMult).toBeCloseTo(1.1);
    const bum10 = deriveStats(HEROES.bum, attrs(10, 1, 1, 1));
    expect(bum10.bombDoubleBlast).toBe(true);

    const vyugaBase = deriveStats(HEROES.vyuga, baseAttrs());
    expect(vyugaBase.pierce).toBe(1);
    const vyuga3 = deriveStats(HEROES.vyuga, attrs(3, 1, 1, 1));
    expect(vyuga3.pierce).toBe(2);
    const vyuga6 = deriveStats(HEROES.vyuga, attrs(6, 1, 1, 1));
    expect(vyuga6.extraProjectiles).toBe(1);
    expect(vyuga6.slowPower).toBeCloseTo(0.1);
    const vyuga10 = deriveStats(HEROES.vyuga, attrs(10, 1, 1, 1));
    expect(vyuga10.splash).toEqual({ radius: 64, frac: 0.35 });

    const klyk3 = deriveStats(HEROES.klyk, attrs(3, 1, 1, 1));
    expect(klyk3.meleeRangeMult).toBeCloseTo(1.2);
    expect(klyk3.meleeArcMult).toBeCloseTo(1.15);
    expect(klyk3.pierce).toBe(0);
    const klyk10 = deriveStats(HEROES.klyk, attrs(10, 1, 1, 1));
    expect(klyk10.slashWave).toBe(true);
    expect(klyk10.splash).toBeNull();
    expect(klyk10.periodicStrike).toBeNull();

    const molfar3 = deriveStats(HEROES.molfar, attrs(3, 1, 1, 1));
    expect(molfar3.chainJumpsBonus).toBe(1);
    const molfar6 = deriveStats(HEROES.molfar, attrs(6, 1, 1, 1));
    expect(molfar6.chainJumpsBonus).toBe(3);
    const molfar10 = deriveStats(HEROES.molfar, attrs(10, 1, 1, 1));
    expect(molfar10.chainJumpsBonus).toBe(5);
    expect(molfar10.chainStunAll).toBeCloseTo(0.4);
  });

  it('gives each hero a unique agility threshold kit', () => {
    const iskra6 = deriveStats(HEROES.iskra, attrs(1, 6, 1, 1));
    expect(iskra6.dashRingShots).toBe(8);
    expect(iskra6.dashCharges).toBe(2);
    expect(iskra6.phantomDash).toBe(false);
    const iskra10 = deriveStats(HEROES.iskra, attrs(1, 10, 1, 1));
    expect(iskra10.phantomDash).toBe(true);
    expect(iskra10.dashRingShots).toBe(16);
    expect(iskra10.moveSpeed).toBeCloseTo(HEROES.iskra.moveSpeed * (1 + 0.03 * 9));

    const bum6 = deriveStats(HEROES.bum, attrs(1, 6, 1, 1));
    expect(bum6.dashBombCount).toBe(1);
    expect(bum6.phantomDash).toBe(false);
    const bum10 = deriveStats(HEROES.bum, attrs(1, 10, 1, 1));
    expect(bum10.dashBombCount).toBe(3);
    expect(bum10.phantomDash).toBe(false);

    const vyuga6 = deriveStats(HEROES.vyuga, attrs(1, 6, 1, 1));
    expect(vyuga6.dashFrostCone).toBe(true);
    expect(vyuga6.dashIcicleCount).toBe(0);
    expect(vyuga6.dashCharges).toBe(1);
    const vyuga10 = deriveStats(HEROES.vyuga, attrs(1, 10, 1, 1));
    expect(vyuga10.dashFrostCone).toBe(true);
    expect(vyuga10.dashIcicleCount).toBe(5);
    expect(vyuga10.phantomDash).toBe(false);

    const klyk6 = deriveStats(HEROES.klyk, attrs(1, 6, 1, 1));
    expect(klyk6.dashSlashThrough).toBe(true);
    expect(klyk6.dashSlashEmpowered).toBe(false);
    expect(klyk6.dashCharges).toBe(2);
    const klyk10 = deriveStats(HEROES.klyk, attrs(1, 10, 1, 1));
    expect(klyk10.dashSlashEmpowered).toBe(true);
    expect(klyk10.phantomDash).toBe(false);

    const molfar6 = deriveStats(HEROES.molfar, attrs(1, 6, 1, 1));
    expect(molfar6.dashTalisman).toBe(true);
    expect(molfar6.dashTalismanEchoes).toBe(0);
    const molfar10 = deriveStats(HEROES.molfar, attrs(1, 10, 1, 1));
    expect(molfar10.dashTalismanEchoes).toBe(9);
    expect(molfar10.phantomDash).toBe(false);
    expect(molfar10.dashCharges).toBe(1);
  });

  it('describes the reworked agility abilities in the ability list', () => {
    expect(getHeroAbilityAt('iskra', 'agility', 3)?.description).toContain('дополнительный заряд рывка');
    expect(getHeroAbilityAt('iskra', 'agility', 3)?.description).not.toContain('не меняется');
    expect(getHeroAbilityAt('klyk', 'agility', 3)?.description).not.toContain('не меняется');
    expect(getHeroAbilityAt('iskra', 'arcana', 6)?.description).not.toContain('след');
    expect(getHeroAbilityAt('iskra', 'agility', 6)?.description).toContain('8 последовательных болтов');
    expect(getHeroAbilityAt('iskra', 'agility', 10)?.description).toContain('16 болтов');
    expect(getHeroAbilityAt('bum', 'agility', 3)?.description).toContain('+15%');
    expect(getHeroAbilityAt('bum', 'agility', 6)?.description).toContain('бомбу на месте');
    expect(getHeroAbilityAt('bum', 'agility', 10)?.description).toContain('треугольника');
    expect(getHeroAbilityAt('vyuga', 'agility', 3)?.description).toContain('−20%');
    expect(getHeroAbilityAt('vyuga', 'agility', 6)?.description).toContain('конусе');
    expect(getHeroAbilityAt('vyuga', 'agility', 10)?.description).toContain('5 льдинок');
    expect(getHeroAbilityAt('klyk', 'agility', 6)?.description).toContain('через которых проходит');
    expect(getHeroAbilityAt('klyk', 'agility', 10)?.description).toContain('150%');
    expect(getHeroAbilityAt('molfar', 'agility', 3)?.description).toContain('+100%');
    expect(getHeroAbilityAt('molfar', 'agility', 6)?.description).toContain('талисман');
    expect(getHeroAbilityAt('molfar', 'agility', 10)?.description).toContain('9 молний');
  });

  it('reworked arcana: shared pickup radius and per-hero thresholds without xp/pickup heal', () => {
    expect(deriveStats(HEROES.iskra, attrs(1, 1, 1, 1)).pickupRadius).toBeCloseTo(86);
    expect(deriveStats(HEROES.iskra, attrs(1, 1, 1, 6)).pickupRadius).toBeCloseTo(86 * 1.5);
    expect(deriveStats(HEROES.iskra, attrs(1, 1, 1, 6)).xpMult).toBeCloseTo(1);
    expect(deriveStats(HEROES.iskra, attrs(1, 1, 1, 6)).pickupHeal).toBe(0);
    for (const hero of HERO_LIST) {
      const s3 = deriveStats(hero, attrs(1, 1, 1, 3));
      expect(s3.xpMult).toBeCloseTo(1);
      expect(s3.pickupHeal).toBe(0);
      expect(s3.pickupRadius).toBeCloseTo(86 * 1.2);
    }
    // Магия 6/10 больше не даёт общих периодических атак
    const iskra6 = deriveStats(HEROES.iskra, attrs(1, 1, 1, 6));
    expect(iskra6.iskraEmpoweredShotEvery).toBe(5);
    expect(iskra6.iskraEmpoweredShotSpeedMult).toBeCloseTo(1.5);
    expect(iskra6.iskraEmpoweredShotDamageMult).toBeCloseTo(1.5);
    expect(iskra6.iskraCritExplosion).toBe(false);
    expect(iskra6.periodicStrike).toBeNull();
    expect(iskra6.periodicNova).toBeNull();
    const iskra3 = deriveStats(HEROES.iskra, attrs(1, 1, 1, 3));
    expect(iskra3.iskraDoubleShotChance).toBeCloseTo(0.25);
    const iskra10 = deriveStats(HEROES.iskra, attrs(1, 1, 1, 10));
    expect(iskra10.iskraFullHpBonusChance).toBeCloseTo(0.3);
    expect(iskra10.iskraFullHpBonusPct).toBeCloseTo(0.05);

    const bum3 = deriveStats(HEROES.bum, attrs(1, 1, 1, 3));
    expect(bum3.bombAttackRangeMult).toBeCloseTo(1.1);
    expect(bum3.bombRadiusMult).toBeCloseTo(1.1);
    const bum6 = deriveStats(HEROES.bum, attrs(1, 1, 1, 6));
    expect(bum6.bumMineInterval).toBe(3);
    expect(bum6.periodicStrike).toBeNull();
    const bum10 = deriveStats(HEROES.bum, attrs(1, 1, 1, 10));
    expect(bum10.bumCarUnlocked).toBe(true);
    expect(bum10.bumCarCooldown).toBe(10);

    expect(deriveStats(HEROES.vyuga, attrs(1, 1, 1, 3)).vyugaFrostSlowAmp).toBe(true);
    const vyuga6 = deriveStats(HEROES.vyuga, attrs(1, 1, 1, 6));
    expect(vyuga6.vyugaBlizzard).toBe(true);
    expect(vyuga6.vyugaBlizzardRadius).toBe(250);
    expect(vyuga6.vyugaBlizzardDamage).toBe(2);
    expect(vyuga6.periodicStrike).toBeNull();
    const vyuga10 = deriveStats(HEROES.vyuga, attrs(1, 1, 1, 10));
    expect(vyuga10.vyugaFreeze).toBe(true);
    expect(vyuga10.periodicNova).toBeNull();

    expect(deriveStats(HEROES.klyk, attrs(1, 1, 1, 3)).meleeRangeMult).toBeCloseTo(1.3);
    const klyk6 = deriveStats(HEROES.klyk, attrs(1, 1, 1, 6));
    expect(klyk6.klykMarkInterval).toBe(3);
    expect(klyk6.klykMaxMarks).toBe(1);
    expect(klyk6.periodicNova).toBeNull();
    const klyk10 = deriveStats(HEROES.klyk, attrs(1, 1, 1, 10));
    expect(klyk10.klykMarkInterval).toBe(1);
    expect(klyk10.klykMaxMarks).toBe(3);

    const molfar3 = deriveStats(HEROES.molfar, attrs(1, 1, 1, 3));
    expect(molfar3.molfarDistanceMaxMult).toBeCloseTo(2 * 1.75);
    expect(getHeroAbilityAt('molfar', 'arcana', 3)?.description).toContain('800');
    const molfar6 = deriveStats(HEROES.molfar, attrs(1, 1, 1, 6));
    expect(molfar6.molfarStormCloudInterval).toBe(5);
    expect(molfar6.molfarStormCloudAttacks).toBe(3);
    expect(molfar6.periodicStrike).toBeNull();
    const molfar10 = deriveStats(HEROES.molfar, attrs(1, 1, 1, 10));
    expect(molfar10.molfarStormCloudAttacks).toBe(5);
    expect(molfar10.molfarStormCloudFollow).toBe(true);
    expect(molfar10.periodicNova).toBeNull();
  });

  it('themed auras differ by hero element', () => {
    const auras = HERO_LIST.filter((hero) => hero.id !== 'iskra').map(
      (hero) => deriveStats(hero, attrs(1, 1, 6, 1)).aura!,
    );
    expect(auras.map((a) => a.element)).toEqual(['fire', 'frost', 'poison', 'storm']);
    expect(auras[1].slowFactor).toBeCloseTo(0.8);
    expect(auras[1].slowDuration).toBeCloseTo(0.8);
    expect(new Set(auras.map((a) => a.color)).size).toBeGreaterThanOrEqual(4);
  });

  it('non-mages start with physical weapons and choose their own elemental infusions on Element thresholds', () => {
    // Без выбора игрока инфузии не появляются автоматически
    expect(deriveStats(HEROES.iskra, attrs(1, 1, 1, 1, 3)).weaponInfusions).toEqual([]);

    // Искра: лёд отключён, огонь/гроза/яд можно выбрать дважды с повышением уровня
    const iskra3 = deriveStats(HEROES.iskra, attrs(1, 1, 1, 1, 3), [], { 3: 'frost' });
    expect(iskra3.weaponInfusions).toEqual([]);
    expect(iskra3.iskraFireInfusionLevel).toBe(0);
    const iskraFire1 = deriveStats(HEROES.iskra, attrs(1, 1, 1, 1, 3), [], { 3: 'fire' });
    expect(iskraFire1.weaponInfusions).toEqual(['fire']);
    expect(iskraFire1.iskraFireInfusionLevel).toBe(1);
    const iskraFire2 = deriveStats(HEROES.iskra, attrs(1, 1, 1, 1, 6), [], { 3: 'fire', 6: 'fire' });
    expect(iskraFire2.weaponInfusions).toEqual(['fire']);
    expect(iskraFire2.iskraFireInfusionLevel).toBe(2);
    const iskraStorm2Poison = deriveStats(HEROES.iskra, attrs(1, 1, 1, 1, 10), [], {
      3: 'storm',
      6: 'storm',
      10: 'poison',
    });
    expect(iskraStorm2Poison.weaponInfusions).toEqual(['storm', 'poison']);
    expect(iskraStorm2Poison.iskraStormInfusionLevel).toBe(2);
    expect(iskraStorm2Poison.iskraPoisonInfusionLevel).toBe(1);
    expect(iskraStorm2Poison.statusDurationBonus).toBeCloseTo(0.3);

    const bum6 = deriveStats(HEROES.bum, attrs(1, 1, 1, 1, 6), [], { 3: 'poison', 6: 'storm' });
    expect(bum6.weaponInfusions).toEqual(['poison', 'storm']);
    const bum10 = deriveStats(HEROES.bum, attrs(1, 1, 1, 1, 10), [], { 3: 'poison', 6: 'storm', 10: 'fire' });
    expect(bum10.weaponInfusions).toEqual(['poison', 'storm', 'fire']);
    expect(bum10.bombStunDuration).toBeCloseTo(0.35);

    const klyk10 = deriveStats(HEROES.klyk, attrs(1, 1, 1, 1, 10), [], { 3: 'fire', 6: 'forge' as never });
    // Некорректный id не добавляется, а корректные выборы работают
    expect(klyk10.weaponInfusions).toEqual(['fire']);
    const klykValid = deriveStats(HEROES.klyk, attrs(1, 1, 1, 1, 10), [], { 3: 'fire', 6: 'frost', 10: 'storm' });
    expect(klykValid.weaponInfusions).toEqual(['fire', 'frost', 'storm']);
    expect(klykValid.weaponStunChance).toBeCloseTo(0.2);
    expect(klykValid.weaponStunDuration).toBeCloseTo(0.45);

    const iskraElement3 = getHeroAbilityAt('iskra', 'element', 3);
    expect(iskraElement3?.description).toContain('повышает её до 2 уровня');
    expect(getHeroAbilityAt('iskra', 'element', 6)?.description).toContain('ту же стихию');
  });

  it('mages get support/control Element abilities instead of infusions', () => {
    const vyuga3 = deriveStats(HEROES.vyuga, attrs(1, 1, 1, 1, 3));
    expect(vyuga3.weaponInfusions).toEqual([]);
    expect(vyuga3.slowPower).toBeCloseTo(0.12);
    expect(vyuga3.statusDurationBonus).toBeCloseTo(0.25);
    const vyuga6 = deriveStats(HEROES.vyuga, attrs(1, 1, 1, 1, 6));
    expect(vyuga6.supportPulses.map((p) => p.kind)).toEqual(['slowNova']);
    expect(vyuga6.supportPulses[0]).toMatchObject({ interval: 7, radius: 175, factor: 0.55, duration: 2 });
    const vyuga10 = deriveStats(HEROES.vyuga, attrs(1, 1, 1, 1, 10));
    expect(vyuga10.chillAura).toMatchObject({ radius: 130, factor: 0.75 });
    expect(vyuga10.slowPower).toBeCloseTo(0.22);

    const molfar3 = deriveStats(HEROES.molfar, attrs(1, 1, 1, 1, 3));
    expect(molfar3.statusDurationBonus).toBeCloseTo(0.5);
    const molfar6 = deriveStats(HEROES.molfar, attrs(1, 1, 1, 1, 6));
    expect(molfar6.supportPulses).toHaveLength(1);
    expect(molfar6.supportPulses[0]).toMatchObject({ kind: 'stunNova', interval: 7, radius: 260, duration: 0.5, targets: 3 });
    const molfar10 = deriveStats(HEROES.molfar, attrs(1, 1, 1, 1, 10));
    expect(molfar10.supportPulses).toHaveLength(1);
    expect(molfar10.supportPulses[0]).toMatchObject({ kind: 'stunNova', interval: 8.5, radius: 230, duration: 0.8 });
    expect(molfar10.weaponInfusions).toEqual([]);
  });

  it('Resilience thresholds give barrier / status protection / greater barrier for every hero', () => {
    for (const hero of HERO_LIST) {
      const r3 = deriveStats(hero, attrs(1, 1, 1, 1, 1, 3, 1));
      expect(r3.supportPulses).toHaveLength(1);
      expect(r3.supportPulses[0].kind).toBe('barrier');
      expect(r3.supportPulses[0].amount).toBeGreaterThan(0.1);
      const r6 = deriveStats(hero, attrs(1, 1, 1, 1, 1, 6, 1));
      expect(r6.statusResist).toBeGreaterThanOrEqual(0.4);
      expect(r6.supportPulses.map((p) => p.kind)).toContain('cleanse');
      const r10 = deriveStats(hero, attrs(1, 1, 1, 1, 1, 10, 1));
      const barriers = r10.supportPulses.filter((p) => p.kind === 'barrier');
      expect(barriers).toHaveLength(2);
      expect(Math.max(...barriers.map((p) => p.amount ?? 0))).toBeGreaterThanOrEqual(0.32);
    }
    // Названия способностей Стойкости уникальны для каждого героя
    const names = HERO_IDS.map((h) => getHeroAbilityAt(h, 'resilience', 10)?.name);
    expect(new Set(names).size).toBe(5);
  });

  it('Luck thresholds give Iskra heart drops / double rolls and support pulses for other heroes', () => {
    for (const hero of HERO_LIST) {
      const l3 = deriveStats(hero, attrs(1, 1, 1, 1, 1, 1, 3));
      const l6 = deriveStats(hero, attrs(1, 1, 1, 1, 1, 1, 6));
      const l10 = deriveStats(hero, attrs(1, 1, 1, 1, 1, 1, 10));
      if (hero.id === 'iskra') {
        expect(l3.supportPulses).toEqual([]);
        expect(l3.iskraHeartDropChance).toBeCloseTo(0.05);
        expect(l6.supportPulses.map((p) => p.kind)).toEqual(['haste']);
        expect(l10.supportPulses.map((p) => p.kind)).toEqual(['haste']);
        expect(l10.iskraLuckyDoubleRoll).toBe(true);
      } else {
        expect(l3.supportPulses.map((p) => p.kind)).toEqual(['gift']);
        expect(l6.supportPulses.map((p) => p.kind)).toEqual(['gift', 'haste']);
        const haste = l6.supportPulses.find((p) => p.kind === 'haste')!;
        expect(haste.factor).toBeGreaterThanOrEqual(1.25);
        expect(haste.duration).toBeGreaterThanOrEqual(3.5);
        expect(l10.supportPulses.map((p) => p.kind)).toEqual(['gift', 'haste', 'jackpot']);
        expect(l10.supportPulses.every((p) => p.label.length > 3 && p.color.startsWith('#'))).toBe(true);
        expect(l10.iskraHeartDropChance).toBe(0);
        expect(l10.iskraLuckyDoubleRoll).toBe(false);
      }
    }
    expect(getHeroAbilityAt('iskra', 'luck', 3)?.name).toBe('Звёздное сердечко');
    expect(getHeroAbilityAt('iskra', 'luck', 3)?.description).toContain('5%');
    expect(getHeroAbilityAt('iskra', 'luck', 10)?.name).toBe('Двойная удача');
    expect(getHeroAbilityAt('iskra', 'luck', 10)?.description).toContain('дважды');
  });

  it('caps status resistance, status duration and slow power', () => {
    const s = deriveStats(HEROES.iskra, all10);
    expect(s.statusResist).toBeLessThanOrEqual(0.75);
    // У Искры нет замедления от способностей, но проверяем общий предохранитель
    expect(s.slowPower).toBeLessThanOrEqual(0.35);
    expect(s.elementResist).toBeLessThanOrEqual(0.7);
  });
});

describe('XP curve and progression pacing', () => {
  it('XP curve grows monotonically up to level 30 and then stays flat for long endless runs', () => {
    expect(xpRequired(1)).toBe(12);
    let prev = 0;
    for (let l = 1; l <= 30; l++) {
      const need = xpRequired(l);
      expect(need).toBeGreaterThan(prev);
      prev = need;
    }
    // С 30-го уровня и выше стоимость следующего уровня одинаковая — опыт не «замедляется» после 20 минут бесконечного режима.
    const cap = xpRequired(30);
    for (let l = 31; l <= LEVEL_CAP; l++) {
      expect(xpRequired(l)).toBe(cap);
    }
    expect(totalXpForLevel(10)).toBeGreaterThan(450);
    expect(totalXpForLevel(25)).toBeGreaterThan(4500);
  });

  it('maxing all seven attributes requires far more levels than a story run can provide', () => {
    expect(MAX_ATTR_POINTS).toBe(63);
    expect(totalXpForLevel(31)).toBeGreaterThan(7500);
    expect(totalXpForLevel(61) - totalXpForLevel(31)).toBe(30 * xpRequired(30));
    expect(totalXpForLevel(61)).toBeGreaterThan(25000);
    expect(totalXpForLevel(61) / totalXpForLevel(31)).toBeGreaterThan(3.2);
  });
});
