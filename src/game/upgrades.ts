import { ATTR_IDS, ATTR_MAX, ATTR_MIN, ELEMENT_IDS } from './constants';
import {
  getHeroThresholdStatus,
  getNewlyUnlockedHeroAbilities,
  getNextHeroAbility,
  getUnlockedHeroAbilities,
  getUnlockedHeroAbilityIds,
  heroAbilityCount,
} from './heroAbilities';
import { RNG } from './rng';
import type {
  AbilityDef,
  ArtifactId,
  AttrDef,
  AttrId,
  CoreAttrId,
  DerivedStats,
  ElementId,
  HeroDef,
  HeroId,
  SupportPulseSpec,
} from './types';

// ─────────────────────────────────────────────────────────────────────────────
//  Семь атрибутов: у каждого пороги 3 / 6 / 10 с уникальными способностями
// ─────────────────────────────────────────────────────────────────────────────

export const CORE_THRESHOLDS = [3, 6, 10] as const;

/** Доля максимального HP, которую щит «Стылой крови» Вьюги теряет за секунду. */
export const VYUGA_COLD_SHIELD_DECAY_BASE = 0.25;
/** Каждый достигнутый порог Живучести (3/6/10) снижает таяние щита на 5 п.п. */
export const VYUGA_COLD_SHIELD_DECAY_PER_THRESHOLD = 0.05;

export function vyugaColdBloodDecayFraction(vitality: number): number {
  const reached = CORE_THRESHOLDS.filter((threshold) => vitality >= threshold).length;
  return Math.max(0, VYUGA_COLD_SHIELD_DECAY_BASE - VYUGA_COLD_SHIELD_DECAY_PER_THRESHOLD * reached);
}

export const ATTR_DEFS: Record<AttrId, AttrDef> = {
  power: {
    id: 'power',
    name: 'Сила',
    short: 'СИЛ',
    tagline: 'Больнее бьёшь',
    perPoint: '+7% к урону',
    icon: '⚔',
    color: '#ff7a6b',
    thresholds: [...CORE_THRESHOLDS],
  },
  agility: {
    id: 'agility',
    name: 'Ловкость',
    short: 'ЛОВ',
    tagline: 'Быстрее двигаешься и стреляешь',
    perPoint: '+3% скорость, +3,5% темп атак',
    icon: '⚡',
    color: '#69c8ff',
    thresholds: [...CORE_THRESHOLDS],
  },
  vitality: {
    id: 'vitality',
    name: 'Живучесть',
    short: 'ЖИВ',
    tagline: 'Крепче здоровье и регенерация',
    perPoint: '+10 макс. HP, +0,12 HP/с',
    icon: '♥',
    color: '#8fe07a',
    thresholds: [...CORE_THRESHOLDS],
  },
  arcana: {
    id: 'arcana',
    name: 'Магия',
    short: 'МАГ',
    tagline: 'Сильнее способности и сбор опыта',
    perPoint: '+6% область, +6% сбор, +2% опыт, +5% сила способностей',
    icon: '✦',
    color: '#c49bff',
    thresholds: [...CORE_THRESHOLDS],
  },
  element: {
    id: 'element',
    name: 'Стихия',
    short: 'СТИ',
    tagline: 'Стихии оружия и поддержка',
    perPoint: '+7% стихийного урона',
    icon: '❂',
    color: '#ffb347',
    thresholds: [...CORE_THRESHOLDS],
  },
  resilience: {
    id: 'resilience',
    name: 'Стойкость',
    short: 'СТО',
    tagline: 'Щиты и защита от статусов',
    perPoint: '+2,2% сопротивление стихиям, +1% броня',
    icon: '⬢',
    color: '#5fe3c0',
    thresholds: [...CORE_THRESHOLDS],
  },
  luck: {
    id: 'luck',
    name: 'Удача',
    short: 'УДЧ',
    tagline: 'Подарки, ускорение и криты',
    perPoint: '+2,5% шанс крита, +4% сила артефактов',
    icon: '☘',
    color: '#ff8fc7',
    thresholds: [...CORE_THRESHOLDS],
  },
};

export const ATTR_LIST: AttrDef[] = ATTR_IDS.map((id) => ATTR_DEFS[id]);
export const CORE_ATTR_LIST: AttrDef[] = ATTR_LIST;

/** Текст «за очко» для карточек повышения уровня с учётом особенностей героя. */
export function getAttrPerPoint(heroId: HeroId, attrId: AttrId): string {
  if (heroId === 'vyuga' && attrId === 'vitality') {
    return '+2,5 макс. HP, регенерация фиксирована (1 HP/с)';
  }
  return ATTR_DEFS[attrId].perPoint;
}

export { heroAbilityCount };

// ─────────────────────────────────────────────────────────────────────────────
//  Обёртки над геройскими способностями (пороги 3 / 6 / 10)
// ─────────────────────────────────────────────────────────────────────────────

export function getUnlockedAbilities(heroId: HeroId, attrs: Record<AttrId, number>): AbilityDef[] {
  return getUnlockedHeroAbilities(heroId, attrs);
}

export function getUnlockedAbilityIds(heroId: HeroId, attrs: Record<AttrId, number>): string[] {
  return getUnlockedHeroAbilityIds(heroId, attrs);
}

export function getNewlyUnlockedAbilities(heroId: HeroId, attr: AttrId, oldValue: number, newValue: number): AbilityDef[] {
  return getNewlyUnlockedHeroAbilities(heroId, attr, oldValue, newValue);
}

export function getNextThreshold(attr: AttrId, value: number): number | null {
  return ATTR_DEFS[attr].thresholds.find((t) => value < t) ?? null;
}

export function describeNextThreshold(heroId: HeroId, attr: AttrId, value: number) {
  return getNextHeroAbility(heroId, attr, value);
}

export function getThresholdStatus(heroId: HeroId, attr: AttrId, value: number) {
  return getHeroThresholdStatus(heroId, attr, value);
}

// ─────────────────────────────────────────────────────────────────────────────
//  Производные характеристики
// ─────────────────────────────────────────────────────────────────────────────

export function baseAttrs(): Record<AttrId, number> {
  return { power: 1, agility: 1, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 };
}

export function cloneAttrs(attrs: Record<AttrId, number>): Record<AttrId, number> {
  return {
    power: attrs.power,
    agility: attrs.agility,
    vitality: attrs.vitality,
    arcana: attrs.arcana,
    element: attrs.element,
    resilience: attrs.resilience,
    luck: attrs.luck,
  };
}

/**
 * Считает все характеристики героя с учётом атрибутов, уникальных пороговых
 * способностей и (в будущем) артефактов.
 */
export function deriveStats(
  hero: HeroDef,
  attrs: Record<AttrId, number>,
  artifacts: readonly ArtifactId[] = [],
  infusionChoices: Partial<Record<number, ElementId>> = {},
): DerivedStats {
  const p = attrs.power;
  const a = attrs.agility;
  const v = attrs.vitality;
  const ar = attrs.arcana;
  const el = attrs.element;
  const res = attrs.resilience;
  const lk = attrs.luck;
  const hasArt = (id: ArtifactId): boolean => artifacts.includes(id);
  // Сила артефактов растёт от Удачи и «Счастливой монетки»
  const artifactPower = (1 + 0.04 * Math.max(0, lk - 1)) * (hasArt('lucky_coin') ? 1.2 : 1);

  const elemBase = 1 + 0.07 * (el - 1);
  const elementMult: Record<ElementId, number> = {
    physical: 1,
    fire: elemBase,
    frost: elemBase,
    storm: elemBase,
    poison: elemBase,
  };
  // Врождённая стихия есть только у магов; немаги начинают с физического оружия
  if (hero.element !== 'physical') {
    elementMult[hero.element] += 0.15;
  }

  let maxHpMult = 1;

  const stats: DerivedStats = {
    maxHp: 0,
    damageMult: 1 + 0.07 * (p - 1),
    moveSpeed: hero.moveSpeed * (1 + 0.03 * (a - 1)),
    attackSpeedMult: 1 + 0.035 * (a - 1),
    areaMult: 1 + 0.06 * (ar - 1),
    pickupRadius: 86 * (1 + 0.06 * (ar - 1)),
    xpMult: 1 + 0.02 * (ar - 1),
    abilityMult: 1 + 0.05 * (ar - 1),
    regen: 0.1 + 0.12 * (v - 1),
    damageTakenMult: (hero.id === 'bum' ? 0.88 : 1) * (1 - 0.01 * (res - 1)),
    elementResist: 0.022 * (res - 1),
    elementMult,
    weaponInfusions: [],
    statusDurationBonus: 0,
    bombStunDuration: 0,
    weaponStunChance: 0,
    weaponStunDuration: 0,
    statusResist: 0,
    supportPulses: [],
    chillAura: null,
    critChance: 0.025 * (lk - 1) + (hero.id === 'iskra' ? 0.18 : 0),
    critMult: 2.0,
    extraProjectiles: 0,
    pierce: 0,
    knockbackMult: 1,
    splash: null,
    meleeRangeMult: 1,
    meleeArcMult: 1,
    chainJumpsBonus: 0,
    chainStunAll: 0,
    slashWave: false,
    dashCharges: 1,
    dashCooldownMult: 1,
    phantomDash: false,
    dashBlast: null,
    bladeStormEvery: 0,
    bladeStormCount: 6,
    bladeStormFrac: 0.45,
    aura: null,
    periodicStrike: null,
    periodicNova: null,
    bombRadiusMult: 1,
    bombDoubleBlast: false,
    pickupHeal: 0,
    lifesteal: hero.id === 'klyk' ? 0.1 : 0,
    slowPower: 0,
    phoenix: false,
    executeThreshold: 0,
    executeBonus: 0,
    contactThorns: 0,
    stormHorseshoe: false,
    flameHeart: false,
    frostBeads: false,
    toxicTooth: false,
    secondHeart: false,
    cooldownMult: 1,
    weaponMaxHpPct: 0,
    burnDurationBonus: 0,
    burnTriggerRatio: 0,
    instantBurn: false,
    poisonDurationBonus: 0,
    poisonTickIntervalMult: 1,
    poisonMaxHpTickPct: 0,
    poisonStacking: false,
  };

  const addInfusion = (elementId: ElementId): void => {
    if ((ELEMENT_IDS as readonly string[]).includes(elementId) && !stats.weaponInfusions.includes(elementId)) {
      stats.weaponInfusions.push(elementId);
    }
  };
  const addPulse = (id: string, pulse: Omit<SupportPulseSpec, 'id'>): void => {
    stats.supportPulses.push({ id, ...pulse });
  };

  // ── Общие для всех героев пороги Ловкости и Живучести ──────────────────────
  if (a >= 3) {
    stats.dashCharges += 1;
    stats.dashCooldownMult *= 0.75;
  }
  if (v >= 3) {
    stats.regen += 1.2;
  }
  if (v >= 6) {
    stats.damageTakenMult *= 0.85;
  }
  if (ar >= 10) {
    stats.abilityMult *= 1.25;
  }

  // ── Уникальные пороги для каждого героя ────────────────────────────────────
  switch (hero.id) {
    case 'iskra': {
      // Сила — звёздные болты
      if (p >= 3) {
        stats.pierce += 1;
        stats.knockbackMult *= 1.8;
        stats.damageMult *= 1.1;
      }
      if (p >= 6) {
        stats.extraProjectiles += 1;
        stats.critChance += 0.08;
      }
      if (p >= 10) {
        stats.damageMult *= 1.25;
        stats.splash = { radius: 62, frac: 0.35 };
      }
      // Ловкость — огненный след
      if (a >= 6) {
        stats.dashBlast = { radius: 95, damageMult: 1.6, element: 'fire' };
      }
      if (a >= 10) {
        stats.phantomDash = true;
        stats.moveSpeed *= 1.15;
        stats.dashBlast = { radius: 125, damageMult: 2.3, element: 'fire' };
      }
      // Живучесть — солнечная аура
      if (v >= 6) stats.aura = { radius: 95, dps: 16, element: 'fire', color: '#ff8a4c' };
      if (v >= 10) stats.phoenix = true;
      // Магия — звёздопад и сверхновая
      if (ar >= 3) {
        stats.pickupRadius *= 1.6;
        stats.xpMult += 0.2;
        stats.pickupHeal += 1;
      }
      if (ar >= 6) {
        stats.periodicStrike = { interval: 4.5, radius: 85, damage: 18, element: 'fire', count: 2, color: '#ffb347', kind: 'stars' };
      }
      if (ar >= 10) {
        stats.periodicNova = { interval: 9, radius: 420, damage: 46, element: 'fire', color: '#ff8a3d', kind: 'fire' };
      }
      // Стихия — игрок сам выбирает стихийные части оружия на порогах 3/6/10
      if (el >= 3 && infusionChoices[3]) addInfusion(infusionChoices[3]);
      if (el >= 6 && infusionChoices[6]) addInfusion(infusionChoices[6]);
      if (el >= 10) {
        if (infusionChoices[10]) addInfusion(infusionChoices[10]);
        stats.statusDurationBonus += 0.3;
      }
      // Стойкость — щиты и защита от статусов
      if (res >= 3) addPulse('iskra:resilience:3', { kind: 'barrier', interval: 12, amount: 0.15, color: '#ffd15c', label: 'Искровой щит' });
      if (res >= 6) {
        stats.statusResist += 0.4;
        addPulse('iskra:resilience:6', { kind: 'cleanse', interval: 9, color: '#8fe0ff', label: 'Звёздная закалка' });
      }
      if (res >= 10) addPulse('iskra:resilience:10', { kind: 'barrier', interval: 16, amount: 0.32, color: '#ffb347', label: 'Солнечный бастион' });
      // Удача — подарки, ускорение и джекпот
      if (lk >= 3) addPulse('iskra:luck:3', { kind: 'gift', interval: 15, amount: 0.08, color: '#ffe27a', label: 'Звёздный подарок' });
      if (lk >= 6) addPulse('iskra:luck:6', { kind: 'haste', interval: 18, factor: 1.25, duration: 4, color: '#ffe27a', label: 'Попутный ветер' });
      if (lk >= 10) addPulse('iskra:luck:10', { kind: 'jackpot', interval: 16, amount: 0.1, factor: 1.3, duration: 3.5, color: '#ffd15c', label: 'Падающая звезда' });
      break;
    }

    case 'bum': {
      if (p >= 3) {
        stats.bombRadiusMult *= 1.2;
        stats.damageMult *= 1.1;
      }
      if (p >= 6) {
        stats.extraProjectiles += 1;
        stats.attackSpeedMult *= 1.1;
      }
      if (p >= 10) {
        stats.damageMult *= 1.25;
        stats.bombDoubleBlast = true;
      }
      if (a >= 6) {
        stats.dashBlast = { radius: 100, damageMult: 1.6, element: 'fire' };
      }
      if (a >= 10) {
        stats.phantomDash = true;
        stats.moveSpeed *= 1.15;
        stats.dashBlast = { radius: 130, damageMult: 2.3, element: 'fire' };
      }
      if (v >= 6) stats.aura = { radius: 100, dps: 18, element: 'fire', color: '#ff9f43' };
      if (v >= 10) stats.phoenix = true;
      if (ar >= 3) {
        stats.pickupRadius *= 1.5;
        stats.xpMult += 0.15;
        stats.pickupHeal += 2;
        maxHpMult *= 1.1;
      }
      if (ar >= 6) {
        stats.periodicStrike = { interval: 4.5, radius: 100, damage: 24, element: 'fire', count: 1, color: '#ff9f2e', kind: 'mortar' };
      }
      if (ar >= 10) {
        stats.periodicNova = { interval: 9, radius: 420, damage: 52, element: 'fire', color: '#ff8a3d', kind: 'fire' };
      }
      // Стихия — игрок сам выбирает стихийные части бомб на порогах 3/6/10
      if (el >= 3 && infusionChoices[3]) addInfusion(infusionChoices[3]);
      if (el >= 6 && infusionChoices[6]) addInfusion(infusionChoices[6]);
      if (el >= 10) {
        if (infusionChoices[10]) addInfusion(infusionChoices[10]);
        stats.bombStunDuration = Math.max(stats.bombStunDuration, 0.35);
      }
      // Стойкость — щиты и защита от статусов
      if (res >= 3) addPulse('bum:resilience:3', { kind: 'barrier', interval: 14, amount: 0.2, color: '#f2a65a', label: 'Медвежья шкура' });
      if (res >= 6) {
        stats.statusResist += 0.45;
        addPulse('bum:resilience:6', { kind: 'cleanse', interval: 9, color: '#ffd15c', label: 'Упрямый характер' });
      }
      if (res >= 10) addPulse('bum:resilience:10', { kind: 'barrier', interval: 17, amount: 0.38, color: '#ffb347', label: 'Несокрушимая туша' });
      // Удача — подарки, ускорение и джекпот
      if (lk >= 3) addPulse('bum:luck:3', { kind: 'gift', interval: 16, amount: 0.09, color: '#ffd15c', label: 'Медовый гостинец' });
      if (lk >= 6) addPulse('bum:luck:6', { kind: 'haste', interval: 20, factor: 1.3, duration: 4, color: '#ffb347', label: 'Медвежий разгон' });
      if (lk >= 10) addPulse('bum:luck:10', { kind: 'jackpot', interval: 17, amount: 0.12, factor: 1.3, duration: 4, color: '#ffd15c', label: 'Бочка удачи' });
      break;
    }

    case 'vyuga': {
      // Вьюга сразу пробивает льдинками одного врага; «Ледяное шило» добавляет ещё один
      stats.pierce += 1;
      if (p >= 3) {
        stats.pierce += 1;
        stats.damageMult *= 1.1;
      }
      if (p >= 6) {
        stats.extraProjectiles += 1;
        stats.slowPower += 0.1;
      }
      if (p >= 10) {
        stats.damageMult *= 1.25;
        stats.splash = { radius: 64, frac: 0.35 };
      }
      if (a >= 6) {
        stats.bladeStormEvery = 5;
        stats.bladeStormCount = 6;
        stats.bladeStormFrac = 0.5;
      }
      if (a >= 10) {
        stats.phantomDash = true;
        stats.moveSpeed *= 1.15;
        stats.dashBlast = { radius: 120, damageMult: 2.1, element: 'frost', slowFactor: 0.6, slowDuration: 1.6 };
      }
      if (v >= 6) stats.aura = { radius: 95, dps: 14, element: 'frost', color: '#8fe0ff', slowFactor: 0.8, slowDuration: 0.8 };
      if (v >= 10) stats.phoenix = true;
      if (ar >= 3) {
        stats.pickupRadius *= 1.7;
        stats.xpMult += 0.25;
        stats.abilityMult *= 1.08;
      }
      if (ar >= 6) {
        stats.periodicStrike = {
          interval: 4.5,
          radius: 95,
          damage: 20,
          element: 'frost',
          count: 1,
          color: '#9fe9ff',
          kind: 'comet',
          slowFactor: 0.6,
          slowDuration: 1.8,
        };
      }
      if (ar >= 10) {
        stats.periodicNova = {
          interval: 9,
          radius: 430,
          damage: 44,
          element: 'frost',
          color: '#9fe9ff',
          kind: 'frost',
          slowFactor: 0.5,
          slowDuration: 2.2,
        };
      }
      // Стихия — усиление стужи и морозные волны (без урона)
      if (el >= 3) {
        stats.slowPower += 0.12;
        stats.statusDurationBonus += 0.25;
      }
      if (el >= 6) {
        addPulse('vyuga:element:6', { kind: 'slowNova', interval: 7, radius: 175, factor: 0.55, duration: 2, color: '#8fe0ff', label: 'Морозная завеса' });
      }
      if (el >= 10) {
        stats.slowPower += 0.1;
        stats.chillAura = { radius: 130, factor: 0.75, color: '#8fe0ff' };
      }
      // Стойкость — щиты и защита от статусов
      if (res >= 3) addPulse('vyuga:resilience:3', { kind: 'barrier', interval: 12, amount: 0.15, color: '#8fe0ff', label: 'Ледяной покров' });
      if (res >= 6) {
        stats.statusResist += 0.45;
        addPulse('vyuga:resilience:6', { kind: 'cleanse', interval: 8.5, color: '#c9f5ff', label: 'Хрустальная ясность' });
      }
      if (res >= 10) addPulse('vyuga:resilience:10', { kind: 'barrier', interval: 16, amount: 0.34, color: '#9fe9ff', label: 'Айсберг' });
      // Удача — подарки, ускорение и джекпот
      if (lk >= 3) addPulse('vyuga:luck:3', { kind: 'gift', interval: 15, amount: 0.08, color: '#9fe9ff', label: 'Снежный кристалл' });
      if (lk >= 6) addPulse('vyuga:luck:6', { kind: 'haste', interval: 18, factor: 1.25, duration: 4, color: '#8fe0ff', label: 'Северный ветер' });
      if (lk >= 10) addPulse('vyuga:luck:10', { kind: 'jackpot', interval: 16, amount: 0.1, factor: 1.3, duration: 3.5, color: '#a7e6ff', label: 'Метелица удачи' });
      break;
    }

    case 'klyk': {
      if (p >= 3) {
        stats.meleeRangeMult *= 1.2;
        stats.meleeArcMult *= 1.15;
        stats.damageMult *= 1.1;
      }
      if (p >= 6) {
        stats.extraProjectiles += 1;
        stats.critChance += 0.08;
      }
      if (p >= 10) {
        stats.damageMult *= 1.25;
        stats.slashWave = true;
      }
      if (a >= 6) {
        stats.bladeStormEvery = 5;
        stats.bladeStormCount = 8;
        stats.bladeStormFrac = 0.5;
      }
      if (a >= 10) {
        stats.phantomDash = true;
        stats.moveSpeed *= 1.15;
        stats.dashBlast = { radius: 115, damageMult: 2.0, element: 'poison' };
      }
      if (v >= 6) stats.aura = { radius: 95, dps: 16, element: 'poison', color: '#b9ef5a' };
      if (v >= 10) stats.phoenix = true;
      if (ar >= 3) {
        stats.pickupRadius *= 1.4;
        stats.xpMult += 0.1;
        stats.pickupHeal += 1;
        stats.moveSpeed *= 1.1;
      }
      if (ar >= 6) {
        stats.periodicNova = {
          interval: 5,
          radius: 160,
          damage: 20,
          element: 'physical',
          color: '#ff8fa3',
          kind: 'howl',
          stunDuration: 0.6,
        };
      }
      if (ar >= 10) {
        stats.periodicNova = {
          interval: 9,
          radius: 380,
          damage: 50,
          element: 'poison',
          color: '#ff6b8a',
          kind: 'blood_moon',
          stunDuration: 0.9,
        };
      }
      // Стихия — игрок сам выбирает стихийные части серпа на порогах 3/6/10
      if (el >= 3 && infusionChoices[3]) addInfusion(infusionChoices[3]);
      if (el >= 6 && infusionChoices[6]) addInfusion(infusionChoices[6]);
      if (el >= 10) {
        if (infusionChoices[10]) addInfusion(infusionChoices[10]);
        stats.weaponStunChance = Math.max(stats.weaponStunChance, 0.2);
        stats.weaponStunDuration = Math.max(stats.weaponStunDuration, 0.45);
      }
      // Стойкость — щиты и защита от статусов
      if (res >= 3) addPulse('klyk:resilience:3', { kind: 'barrier', interval: 13, amount: 0.18, color: '#b9ef5a', label: 'Волчья шкура' });
      if (res >= 6) {
        stats.statusResist += 0.4;
        addPulse('klyk:resilience:6', { kind: 'cleanse', interval: 9, color: '#c8f57a', label: 'Дикий инстинкт' });
      }
      if (res >= 10) addPulse('klyk:resilience:10', { kind: 'barrier', interval: 16, amount: 0.36, color: '#b9ef5a', label: 'Сердце вожака' });
      // Удача — подарки, ускорение и джекпот
      if (lk >= 3) addPulse('klyk:luck:3', { kind: 'gift', interval: 14, amount: 0.08, color: '#b9ef5a', label: 'Запасной кусок' });
      if (lk >= 6) addPulse('klyk:luck:6', { kind: 'haste', interval: 17, factor: 1.25, duration: 3.5, color: '#b9ef5a', label: 'Охотничий азарт' });
      if (lk >= 10) addPulse('klyk:luck:10', { kind: 'jackpot', interval: 15, amount: 0.11, factor: 1.32, duration: 3.5, color: '#d7f58a', label: 'Лунный фарт' });
      break;
    }

    case 'molfar': {
      if (p >= 3) {
        stats.chainJumpsBonus += 1;
        stats.damageMult *= 1.1;
      }
      if (p >= 6) {
        stats.chainJumpsBonus += 2;
        stats.critChance += 0.08;
      }
      if (p >= 10) {
        stats.damageMult *= 1.25;
        stats.chainJumpsBonus += 2;
        stats.chainStunAll = 0.4;
      }
      if (a >= 6) {
        stats.dashBlast = { radius: 100, damageMult: 1.6, element: 'storm' };
      }
      if (a >= 10) {
        stats.phantomDash = true;
        stats.moveSpeed *= 1.15;
        stats.dashBlast = { radius: 130, damageMult: 2.3, element: 'storm' };
      }
      if (v >= 6) stats.aura = { radius: 95, dps: 16, element: 'storm', color: '#ffe27a' };
      if (v >= 10) stats.phoenix = true;
      if (ar >= 3) {
        stats.pickupRadius *= 1.6;
        stats.xpMult += 0.2;
        stats.pickupHeal += 1;
        stats.abilityMult *= 1.08;
      }
      if (ar >= 6) {
        stats.periodicStrike = { interval: 4.5, radius: 95, damage: 24, element: 'storm', count: 1, color: '#ffe27a', kind: 'meteor' };
      }
      if (ar >= 10) {
        stats.periodicNova = {
          interval: 9,
          radius: 430,
          damage: 48,
          element: 'storm',
          color: '#ffe27a',
          kind: 'storm',
          stunDuration: 0.25,
        };
      }
      // Стихия — усиление шока и громовые ловушки (без урона)
      if (el >= 3) {
        stats.statusDurationBonus += 0.5;
      }
      if (el >= 10) {
        addPulse('molfar:element:10', { kind: 'stunNova', interval: 8.5, radius: 230, duration: 0.8, color: '#ffe27a', label: 'Грозовая клетка' });
      } else if (el >= 6) {
        addPulse('molfar:element:6', { kind: 'stunNova', interval: 7, radius: 260, duration: 0.5, targets: 3, color: '#ffe27a', label: 'Громоотвод-ловушка' });
      }
      // Стойкость — щиты и защита от статусов
      if (res >= 3) addPulse('molfar:resilience:3', { kind: 'barrier', interval: 12, amount: 0.16, color: '#ffe27a', label: 'Электрический контур' });
      if (res >= 6) {
        stats.statusResist += 0.45;
        addPulse('molfar:resilience:6', { kind: 'cleanse', interval: 8.5, color: '#fff1a8', label: 'Заземление' });
      }
      if (res >= 10) addPulse('molfar:resilience:10', { kind: 'barrier', interval: 16, amount: 0.34, color: '#ffe27a', label: 'Грозовой бастион' });
      // Удача — подарки, ускорение и джекпот
      if (lk >= 3) addPulse('molfar:luck:3', { kind: 'gift', interval: 15, amount: 0.08, color: '#ffe27a', label: 'Заряженный талисман' });
      if (lk >= 6) addPulse('molfar:luck:6', { kind: 'haste', interval: 19, factor: 1.28, duration: 4, color: '#ffe27a', label: 'Вихрь мыслей' });
      if (lk >= 10) addPulse('molfar:luck:10', { kind: 'jackpot', interval: 16, amount: 0.1, factor: 1.3, duration: 3.5, color: '#fff1a8', label: 'Колесо грозы' });
      break;
    }
  }

  // ── Артефакты (25 уникальных предметов) ───────────────────────────────────
  if (hasArt('ember')) stats.elementMult.fire += 0.3 * artifactPower;
  if (hasArt('frost_vein')) stats.elementMult.frost += 0.3 * artifactPower;
  if (hasArt('lightning_rod')) stats.elementMult.storm += 0.3 * artifactPower;
  if (hasArt('venom_vial')) stats.elementMult.poison += 0.3 * artifactPower;
  if (hasArt('hunter_fang')) stats.weaponMaxHpPct += 0.01 * artifactPower;
  if (hasArt('giant_heart')) {
    maxHpMult *= 1 + 0.25 * artifactPower;
  }
  if (hasArt('wind_feather')) {
    stats.moveSpeed *= 1 + 0.1 * artifactPower;
    stats.dashCooldownMult *= Math.max(0.5, 1 - 0.2 * artifactPower);
  }
  if (hasArt('raven_claw')) {
    stats.critChance += 0.08 * artifactPower;
    stats.critMult += 0.25 * artifactPower;
  }
  if (hasArt('hourglass')) {
    stats.attackSpeedMult *= 1 + 0.12 * artifactPower;
    stats.cooldownMult *= Math.max(0.5, 1 - 0.1 * artifactPower);
  }
  if (hasArt('star_lens')) {
    stats.areaMult *= 1 + 0.18 * artifactPower;
    stats.pickupRadius *= 1 + 0.15 * artifactPower;
  }
  if (hasArt('blood_chalice')) stats.lifesteal += 0.04 * artifactPower;
  if (hasArt('wanderer_magnet')) {
    stats.pickupRadius *= 1 + 0.25 * artifactPower;
    stats.pickupHeal += 1;
  }
  if (hasArt('mirror_shield')) {
    stats.elementResist += 0.12 * artifactPower;
    stats.damageTakenMult *= Math.max(0.5, 1 - 0.05 * artifactPower);
  }
  if (hasArt('flame_heart')) stats.flameHeart = true;
  if (hasArt('frost_beads')) stats.frostBeads = true;
  if (hasArt('storm_horseshoe')) stats.stormHorseshoe = true;
  if (hasArt('second_heart')) stats.secondHeart = true;
  // Яд
  if (hasArt('toxic_sac')) stats.poisonDurationBonus += 0.5 * artifactPower;
  if (hasArt('toxic_tooth')) {
    stats.toxicTooth = true;
    stats.poisonMaxHpTickPct += 0.001 * artifactPower;
  }
  if (hasArt('venom_gland')) {
    stats.poisonTickIntervalMult *= 1 / (1 + 0.2 * artifactPower);
  }
  if (hasArt('plague_idol')) stats.poisonStacking = true;
  // Пламя
  if (hasArt('burn_wick')) stats.burnDurationBonus += 2 * artifactPower;
  if (hasArt('pyre')) stats.burnTriggerRatio += 0.2 * artifactPower;
  if (hasArt('solar_flare')) stats.instantBurn = true;

  // «Песочные часы»: ускоряют перезарядки способностей, артефактов и рывка
  if (stats.cooldownMult !== 1) {
    stats.dashCooldownMult *= stats.cooldownMult;
    if (stats.periodicStrike) stats.periodicStrike.interval *= stats.cooldownMult;
    if (stats.periodicNova) stats.periodicNova.interval *= stats.cooldownMult;
    for (const pulse of stats.supportPulses) pulse.interval *= stats.cooldownMult;
  }

  // Ограничения, чтобы бонусы не ломали баланс
  stats.elementResist = Math.max(0, Math.min(0.7, stats.elementResist));
  stats.cooldownMult = Math.max(0.4, stats.cooldownMult);
  stats.dashCooldownMult = Math.max(0.4, stats.dashCooldownMult);
  stats.lifesteal = Math.min(0.35, stats.lifesteal);
  stats.statusResist = Math.max(0, Math.min(0.75, stats.statusResist));
  stats.statusDurationBonus = Math.max(0, Math.min(0.8, stats.statusDurationBonus));
  stats.slowPower = Math.max(0, Math.min(0.35, stats.slowPower));

  // «Стылая кровь» Вьюги: регенерация всегда ровно 1 HP/с, модификаторы её не меняют
  if (hero.id === 'vyuga') stats.regen = 1;

  // У Вьюги Живучесть даёт меньше здоровья: +2.5 за очко вместо +10
  const hpPerVitality = hero.id === 'vyuga' ? 2.5 : 10;
  stats.maxHp = Math.round((hero.baseHp + hpPerVitality * (v - 1)) * maxHpMult * (stats.phoenix ? 1.25 : 1));
  return stats;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Опыт и выбор карточек при повышении уровня
// ─────────────────────────────────────────────────────────────────────────────

/** После 30-го уровня стоимость следующего уровня больше не растёт — иначе бесконечный режим после 20 минут почти перестаёт давать уровни. */
export const XP_FLAT_FROM_LEVEL = 30;

/** Сколько опыта нужно, чтобы подняться с уровня `level` на следующий. */
export function xpRequired(level: number): number {
  const effectiveLevel = Math.min(Math.max(1, level), XP_FLAT_FROM_LEVEL);
  const l = effectiveLevel - 1;
  return Math.floor(12 + l * 6.5 + Math.pow(l, 1.7) * 1.4);
}

/** Суммарный опыт для достижения уровня (начиная с 1). Используется в тестах/балансе. */
export function totalXpForLevel(level: number): number {
  let total = 0;
  for (let l = 1; l < level; l++) total += xpRequired(l);
  return total;
}

export function isAttrMaxed(attrs: Record<AttrId, number>, attr: AttrId): boolean {
  return attrs[attr] >= ATTR_MAX;
}

export function availableAttrs(attrs: Record<AttrId, number>): AttrId[] {
  return ATTR_IDS.filter((id) => attrs[id] < ATTR_MAX);
}

export function allAttrsMaxed(attrs: Record<AttrId, number>): boolean {
  return ATTR_IDS.every((id) => attrs[id] >= ATTR_MAX);
}

/** Три карточки атрибутов для окна повышения уровня (из 7 доступных, не достигших 10). */
export function rollLevelUpChoices(attrs: Record<AttrId, number>, rng: RNG): AttrId[] {
  const available = availableAttrs(attrs);
  const shuffled = rng.shuffle(available);
  return shuffled.slice(0, Math.min(3, shuffled.length));
}

/** Ограничивает значение атрибута допустимым диапазоном. */
export function clampAttr(value: number): number {
  return Math.max(ATTR_MIN, Math.min(ATTR_MAX, Math.round(value)));
}

export type { CoreAttrId };
