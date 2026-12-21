import { ATTR_IDS, ATTR_MAX, ATTR_MIN } from './constants';
import { RNG } from './rng';
import type {
  AbilityDef,
  AbilityId,
  AttrDef,
  AttrId,
  DerivedStats,
  HeroDef,
} from './types';

// ─────────────────────────────────────────────────────────────────────────────
//  Атрибуты и способности на порогах 3 / 6 / 10
// ─────────────────────────────────────────────────────────────────────────────

export const ABILITY_THRESHOLDS = [3, 6, 10] as const;

export const ABILITIES: Record<AbilityId, AbilityDef> = {
  heavy_shot: {
    id: 'heavy_shot',
    attr: 'power',
    threshold: 3,
    name: 'Тяжёлый залп',
    short: 'Тяжёлый залп',
    description: 'Снаряды пробивают +1 врага и сильнее отбрасывают. Урон +10%.',
    icon: '✦',
  },
  double_shot: {
    id: 'double_shot',
    attr: 'power',
    threshold: 6,
    name: 'Двойной удар',
    short: 'Двойной удар',
    description: '+1 снаряд, +1 цель цепи или +1 волна у всех атак героя.',
    icon: '»',
  },
  shatter: {
    id: 'shatter',
    attr: 'power',
    threshold: 10,
    name: 'Сокрушитель',
    short: 'Сокрушитель',
    description: 'Урон +25%. Каждое попадание взрывается по области (35% урона).',
    icon: '✹',
  },
  dash_charge: {
    id: 'dash_charge',
    attr: 'agility',
    threshold: 3,
    name: 'Лёгкий шаг',
    short: 'Лёгкий шаг',
    description: 'Второй заряд рывка. Перезарядка рывка −25%.',
    icon: '»',
  },
  bladestorm: {
    id: 'bladestorm',
    attr: 'agility',
    threshold: 6,
    name: 'Веер клинков',
    short: 'Веер клинков',
    description: 'Каждый 5-й залп выпускает по кругу 6 клинков (45% урона).',
    icon: '✺',
  },
  phantom_step: {
    id: 'phantom_step',
    attr: 'agility',
    threshold: 10,
    name: 'Призрачный шаг',
    short: 'Призрачный шаг',
    description: 'Рывок даёт неуязвимость и взрывает пространство по пути. Скорость +15%.',
    icon: '➤',
  },
  second_wind: {
    id: 'second_wind',
    attr: 'vitality',
    threshold: 3,
    name: 'Второе дыхание',
    short: 'Второе дыхание',
    description: 'Регенерация +1,2 HP/с. Сразу восстанавливает 25% здоровья.',
    icon: '✚',
  },
  thorn_armor: {
    id: 'thorn_armor',
    attr: 'vitality',
    threshold: 6,
    name: 'Терновый панцирь',
    short: 'Терновый панцирь',
    description: 'Аура вокруг жжёт врагов рядом. Входящий урон −15%.',
    icon: '❖',
  },
  phoenix: {
    id: 'phoenix',
    attr: 'vitality',
    threshold: 10,
    name: 'Феникс',
    short: 'Феникс',
    description: 'Один раз за забег возрождает с 50% HP и выжигает врагов вокруг. Макс. HP +25%.',
    icon: '♛',
  },
  star_magnet: {
    id: 'star_magnet',
    attr: 'arcana',
    threshold: 3,
    name: 'Звёздный магнит',
    short: 'Звёздный магнит',
    description: 'Радиус сбора +60%, опыт +20%. Искры опыта лечат на 1 HP.',
    icon: '✧',
  },
  starfall: {
    id: 'starfall',
    attr: 'arcana',
    threshold: 6,
    name: 'Звёздный дождь',
    short: 'Звёздный дождь',
    description: 'Каждые 4,5 с с неба падает звезда: урон по области 95.',
    icon: '☄',
  },
  eclipse: {
    id: 'eclipse',
    attr: 'arcana',
    threshold: 10,
    name: 'Затмение',
    short: 'Затмение',
    description: 'Каждые 9 с — тёмная нова радиусом 430. Урон врагам и замедление. Сила магии +25%.',
    icon: '☾',
  },
};

export const ATTR_DEFS: Record<AttrId, AttrDef> = {
  power: {
    id: 'power',
    name: 'Сила',
    short: 'СИЛ',
    tagline: 'Больнее бьёшь',
    perPoint: '+8% к урону',
    icon: '⚔',
    color: '#ff7a6b',
    thresholds: [ABILITIES.heavy_shot, ABILITIES.double_shot, ABILITIES.shatter],
  },
  agility: {
    id: 'agility',
    name: 'Ловкость',
    short: 'ЛОВ',
    tagline: 'Быстрее двигаешься и стреляешь',
    perPoint: '+3,5% скорость, +4% темп атак',
    icon: '⚡',
    color: '#69c8ff',
    thresholds: [ABILITIES.dash_charge, ABILITIES.bladestorm, ABILITIES.phantom_step],
  },
  vitality: {
    id: 'vitality',
    name: 'Живучесть',
    short: 'ЖИВ',
    tagline: 'Крепче здоровье и регенерация',
    perPoint: '+12 макс. HP, +0,15 HP/с',
    icon: '♥',
    color: '#8fe07a',
    thresholds: [ABILITIES.second_wind, ABILITIES.thorn_armor, ABILITIES.phoenix],
  },
  arcana: {
    id: 'arcana',
    name: 'Магия',
    short: 'МАГ',
    tagline: 'Сильнее способности и сбор опыта',
    perPoint: '+7% область, +8% сбор, +5% опыт, +6% сила способностей',
    icon: '✦',
    color: '#c49bff',
    thresholds: [ABILITIES.star_magnet, ABILITIES.starfall, ABILITIES.eclipse],
  },
};

export const ATTR_LIST: AttrDef[] = ATTR_IDS.map((id) => ATTR_DEFS[id]);

export const ABILITY_LIST: AbilityDef[] = ATTR_LIST.flatMap((a) => a.thresholds);

export function getAbility(id: AbilityId): AbilityDef {
  return ABILITIES[id];
}

export function getAbilityAt(attr: AttrId, threshold: number): AbilityDef | undefined {
  return ATTR_DEFS[attr].thresholds.find((a) => a.threshold === threshold);
}

/** Все способности, открытые при текущих значениях атрибутов. */
export function getUnlockedAbilities(attrs: Record<AttrId, number>): AbilityDef[] {
  const result: AbilityDef[] = [];
  for (const attr of ATTR_LIST) {
    for (const ability of attr.thresholds) {
      if (attrs[attr.id] >= ability.threshold) result.push(ability);
    }
  }
  return result;
}

export function getUnlockedAbilityIds(attrs: Record<AttrId, number>): AbilityId[] {
  return getUnlockedAbilities(attrs).map((a) => a.id);
}

/** Способности, которые открылись ровно при переходе значения attr со старого на новое. */
export function getNewlyUnlockedAbilities(attr: AttrId, oldValue: number, newValue: number): AbilityDef[] {
  return ATTR_DEFS[attr].thresholds.filter((a) => a.threshold > oldValue && a.threshold <= newValue);
}

/** Следующий порог способности для атрибута (или null, если все взяты). */
export function getNextThreshold(attr: AttrId, value: number): number | null {
  return ATTR_DEFS[attr].thresholds.find((a) => value < a.threshold)?.threshold ?? null;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Производные характеристики
// ─────────────────────────────────────────────────────────────────────────────

export function baseAttrs(): Record<AttrId, number> {
  return { power: ATTR_MIN, agility: ATTR_MIN, vitality: ATTR_MIN, arcana: ATTR_MIN };
}

export function cloneAttrs(attrs: Record<AttrId, number>): Record<AttrId, number> {
  return { power: attrs.power, agility: attrs.agility, vitality: attrs.vitality, arcana: attrs.arcana };
}

export function deriveStats(hero: HeroDef, attrs: Record<AttrId, number>): DerivedStats {
  const power = attrs.power;
  const agility = attrs.agility;
  const vitality = attrs.vitality;
  const arcana = attrs.arcana;

  const heavyShot = power >= 3;
  const doubleShot = power >= 6;
  const shatter = power >= 10;
  const dashCharge = agility >= 3;
  const bladestorm = agility >= 6;
  const phantomStep = agility >= 10;
  const secondWind = vitality >= 3;
  const thornArmor = vitality >= 6;
  const phoenix = vitality >= 10;
  const starMagnet = arcana >= 3;
  const starfall = arcana >= 6;
  const eclipse = arcana >= 10;

  const baseMaxHp = hero.baseHp + 12 * (vitality - 1);
  const heroDamageTaken = hero.id === 'bum' ? 0.82 : 1;

  return {
    maxHp: Math.round(baseMaxHp * (phoenix ? 1.25 : 1)),
    damageMult: (1 + 0.08 * (power - 1)) * (heavyShot ? 1.1 : 1) * (shatter ? 1.25 : 1),
    moveSpeed: hero.moveSpeed * (1 + 0.035 * (agility - 1)) * (phantomStep ? 1.15 : 1),
    attackSpeedMult: 1 + 0.04 * (agility - 1),
    areaMult: 1 + 0.07 * (arcana - 1),
    pickupRadius: 86 * (1 + 0.08 * (arcana - 1)) * (starMagnet ? 1.6 : 1),
    xpMult: 1 + 0.05 * (arcana - 1) + (starMagnet ? 0.2 : 0),
    abilityMult: (1 + 0.06 * (arcana - 1)) * (eclipse ? 1.25 : 1),
    regen: 0.12 + 0.15 * (vitality - 1) + (secondWind ? 1.2 : 0),
    damageTakenMult: heroDamageTaken * (thornArmor ? 0.85 : 1),
    heavyShot,
    doubleShot,
    shatter,
    dashCharge,
    bladestorm,
    phantomStep,
    secondWind,
    thornArmor,
    phoenix,
    starMagnet,
    starfall,
    eclipse,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
//  Опыт и выбор карточек при повышении уровня
// ─────────────────────────────────────────────────────────────────────────────

/** Сколько опыта нужно, чтобы подняться с уровня `level` на следующий. */
export function xpRequired(level: number): number {
  const l = Math.max(0, level - 1);
  return Math.floor(8 + l * 4.5 + Math.pow(l, 1.55) * 1.1);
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

/**
 * Три карточки атрибутов для окна повышения уровня.
 * Берутся только атрибуты ниже максимума (10); если их меньше трёх — показываются все.
 */
export function rollLevelUpChoices(attrs: Record<AttrId, number>, rng: RNG): AttrId[] {
  const available = availableAttrs(attrs);
  const shuffled = rng.shuffle(available);
  return shuffled.slice(0, Math.min(3, shuffled.length));
}

/** Короткое описание следующей награды за атрибут — для карточек и HUD. */
export function describeNextThreshold(attr: AttrId, value: number): { threshold: number; ability: AbilityDef; stepsLeft: number; reachesNow: boolean } | null {
  const next = ATTR_DEFS[attr].thresholds.find((a) => value < a.threshold);
  if (!next) return null;
  return {
    threshold: next.threshold,
    ability: next,
    stepsLeft: next.threshold - value,
    reachesNow: next.threshold === value + 1,
  };
}

/** Полный список порогов и их статус для панели атрибутов. */
export function getThresholdStatus(attr: AttrId, value: number): Array<{ ability: AbilityDef; unlocked: boolean }> {
  return ATTR_DEFS[attr].thresholds.map((ability) => ({ ability, unlocked: value >= ability.threshold }));
}

/** Ограничивает значение атрибута допустимым диапазоном. */
export function clampAttr(value: number): number {
  return Math.max(ATTR_MIN, Math.min(ATTR_MAX, Math.round(value)));
}
