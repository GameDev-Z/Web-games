import { CORE_ATTR_IDS, HERO_IDS } from './constants';
import type { AbilityDef, AttrId, CoreAttrId, HeroId } from './types';

function ab(
  hero: HeroId,
  attr: CoreAttrId,
  threshold: number,
  name: string,
  description: string,
  icon: string,
): AbilityDef {
  return { id: `${hero}:${attr}:${threshold}`, hero, attr, threshold, name, short: name, description, icon };
}

// ─────────────────────────────────────────────────────────────────────────────
//  60 уникальных геройских способностей: по 12 на героя (4 атрибута × пороги 3/6/10)
// ─────────────────────────────────────────────────────────────────────────────

const RAW: AbilityDef[] = [
  // ── ИСКРА · огонь и звёздные болты ─────────────────────────────────────────
  ab('iskra', 'power', 3, 'Звёздное пробитие', 'Болты пробивают +1 врага и сильнее отбрасывают. Урон +10%.', '✦'),
  ab('iskra', 'power', 6, 'Двойная вспышка', '+1 болт за залп. Шанс критического удара +8%.', '»'),
  ab('iskra', 'power', 10, 'Раскалённые осколки', 'Урон +25%. Попадания взрываются огнём по области (35% урона).', '✹'),
  ab('iskra', 'agility', 3, 'Искристый шаг', '+1 заряд рывка. Перезарядка рывка −25%.', '»'),
  ab('iskra', 'agility', 6, 'Огненный след', 'Рывок оставляет огненный взрыв: радиус 95, 160% урона стихией огня.', '➤'),
  ab('iskra', 'agility', 10, 'Сверхсвет', 'Рывок даёт неуязвимость, а огненный след усиливается (радиус 125, 230%). Скорость +15%.', '➤'),
  ab('iskra', 'vitality', 3, 'Искра жизни', 'Регенерация +1,2 HP/с. Сразу восстанавливает 25% здоровья.', '✚'),
  ab('iskra', 'vitality', 6, 'Солнечная аура', 'Аура огня жжёт врагов рядом (радиус 95). Входящий урон −15%.', '❖'),
  ab('iskra', 'vitality', 10, 'Возрождение зари', 'Один раз за забег возрождает с 50% HP и выжигает врагов вокруг огнём. Макс. HP +25%.', '♛'),
  ab('iskra', 'arcana', 3, 'Магнит созвездий', 'Радиус сбора +60%, опыт +20%. Искры опыта лечат на 1 HP.', '✧'),
  ab('iskra', 'arcana', 6, 'Звездопад', 'Каждые 4,5 с две падающие звезды наносят огонь по области (радиус 85).', '☄'),
  ab('iskra', 'arcana', 10, 'Сверхновая', 'Каждые 9 с — огненная нова радиусом 420: урон и поджог. Сила способностей +25%.', '✺'),

  // ── БУМ · огонь и взрывы ───────────────────────────────────────────────────
  ab('bum', 'power', 3, 'Тяжёлая шишка', 'Радиус взрыва бомб +20%. Урон +10%.', '✦'),
  ab('bum', 'power', 6, 'Двойная порция', '+1 бомба за залп. Темп атак +10%.', '»'),
  ab('bum', 'power', 10, 'Двойной бум', 'Урон +25%. Взрывы бомб повторяются через 0,25 с (60% урона, радиус 75%).', '✹'),
  ab('bum', 'agility', 3, 'Ловкий толстяк', '+1 заряд рывка. Перезарядка рывка −25%.', '»'),
  ab('bum', 'agility', 6, 'Пороховая бочка', 'Рывок оставляет огненный взрыв: радиус 100, 160% урона огнём.', '➤'),
  ab('bum', 'agility', 10, 'Кувырок грома', 'Рывок даёт неуязвимость, а взрыв усиливается (радиус 130, 230%). Скорость +15%.', '➤'),
  ab('bum', 'vitality', 3, 'Медвежья регенерация', 'Регенерация +1,2 HP/с. Сразу восстанавливает 25% здоровья.', '✚'),
  ab('bum', 'vitality', 6, 'Колючая шуба', 'Аура вокруг жжёт врагов огнём (радиус 95). Входящий урон −15%.', '❖'),
  ab('bum', 'vitality', 10, 'Медвежье упрямство', 'Один раз за забег возрождает с 50% HP и выжигает врагов вокруг. Макс. HP +25%.', '♛'),
  ab('bum', 'arcana', 3, 'Медовый магнит', 'Радиус сбора +50%, опыт +15%. Искры опыта лечат на 2 HP. Макс. HP +10%.', '✧'),
  ab('bum', 'arcana', 6, 'Бомбардировка', 'Каждые 4,5 с миномётный залп накрывает скопление врагов (радиус 100, огонь).', '☄'),
  ab('bum', 'arcana', 10, 'Огненный шторм', 'Каждые 9 с — мощный взрыв вокруг героя (радиус 420): урон и поджог. Сила способностей +25%.', '✺'),

  // ── ВЬЮГА · лёд и замедление ───────────────────────────────────────────────
  ab('vyuga', 'power', 3, 'Ледяное шило', 'Льдинки пробивают +1 врага. Урон +10%.', '✦'),
  ab('vyuga', 'power', 6, 'Вьюжный веер', '+1 ледяной осколок за залп. Замедление от атак усилено.', '»'),
  ab('vyuga', 'power', 10, 'Раскол льда', 'Урон +25%. Попадания взрываются морозом по области (35% урона, замедление).', '✹'),
  ab('vyuga', 'agility', 3, 'Скольжение по льду', '+1 заряд рывка. Перезарядка рывка −25%.', '»'),
  ab('vyuga', 'agility', 6, 'Северное сияние', 'Каждый 5-й залп выпускает 6 льдинок по кругу (50% урона, замедление).', '✺'),
  ab('vyuga', 'agility', 10, 'Снежный вихрь', 'Рывок даёт неуязвимость и взрывается вьюгой (радиус 120, 210% урона, замедление). Скорость +15%.', '➤'),
  ab('vyuga', 'vitality', 3, 'Морозная свежесть', 'Регенерация +1,2 HP/с. Сразу восстанавливает 25% здоровья.', '✚'),
  ab('vyuga', 'vitality', 6, 'Ледяной панцирь', 'Морозная аура жжёт и замедляет врагов рядом. Входящий урон −15%.', '❖'),
  ab('vyuga', 'vitality', 10, 'Вечная мерзлота', 'Один раз за забег возрождает с 50% HP и замораживает врагов вокруг. Макс. HP +25%.', '♛'),
  ab('vyuga', 'arcana', 3, 'Снежный магнит', 'Радиус сбора +70%, опыт +25%. Сила способностей +8%.', '✧'),
  ab('vyuga', 'arcana', 6, 'Ледяная комета', 'Каждые 4,5 с комета падает на скопление врагов (радиус 95, лёд и замедление).', '☄'),
  ab('vyuga', 'arcana', 10, 'Ледниковый период', 'Каждые 9 с — морозная нова радиусом 430: урон и сильное замедление. Сила способностей +25%.', '✺'),

  // ── КЛЫК · яд, серп и лунная ярость ─────────────────────────────────────────
  ab('klyk', 'power', 3, 'Широкий замах', 'Дальность серпа +20%, угол взмаха +15%. Урон +10%.', '✦'),
  ab('klyk', 'power', 6, 'Двойной серп', '+1 волна серпа за атаку. Шанс критического удара +8%.', '»'),
  ab('klyk', 'power', 10, 'Лунный разрез', 'Урон +25%. Каждый взмах выпускает ядовитую волну-полумесяц (45% урона, пробивает 2 врагов).', '✹'),
  ab('klyk', 'agility', 3, 'Волчья прыть', '+1 заряд рывка. Перезарядка рывка −25%.', '»'),
  ab('klyk', 'agility', 6, 'Кровавый вихрь', 'Каждая 5-я атака — веер из 8 ядовитых клинков по кругу (50% урона).', '✺'),
  ab('klyk', 'agility', 10, 'Тень волка', 'Рывок даёт неуязвимость и отравленный взрыв (радиус 115, 200% урона). Скорость +15%.', '➤'),
  ab('klyk', 'vitality', 3, 'Волчий аппетит', 'Регенерация +1,2 HP/с. Сразу восстанавливает 25% здоровья.', '✚'),
  ab('klyk', 'vitality', 6, 'Шерсть дыбом', 'Терновая аура жжёт врагов рядом ядом. Входящий урон −15%.', '❖'),
  ab('klyk', 'vitality', 10, 'Несгибаемый вожак', 'Один раз за забег возрождает с 50% HP и выжигает врагов вокруг. Макс. HP +25%.', '♛'),
  ab('klyk', 'arcana', 3, 'Нюх на добычу', 'Радиус сбора +40%, опыт +10%. Искры опыта лечат на 1 HP. Скорость +10%.', '✧'),
  ab('klyk', 'arcana', 6, 'Лунный вой', 'Каждые 5 с вой оглушает врагов в радиусе 160 на 0,6 с и наносит им урон.', '☾'),
  ab('klyk', 'arcana', 10, 'Кровавая луна', 'Каждые 9 с вой оглушает врагов в радиусе 380 на 0,9 с и наносит большой урон. Сила способностей +25%.', '✺'),

  // ── МОЛЬФАР · гроза и цепные молнии ─────────────────────────────────────────
  ab('molfar', 'power', 3, 'Ветвистая молния', '+1 прыжок цепи. Урон +10%.', '✦'),
  ab('molfar', 'power', 6, 'Двойной разряд', '+2 прыжка цепи. Шанс критического удара +8%.', '»'),
  ab('molfar', 'power', 10, 'Гроза веков', 'Урон +25%, +2 прыжка цепи. Все поражённые молнией цели оглушаются на 0,4 с.', '✹'),
  ab('molfar', 'agility', 3, 'Громовой шаг', '+1 заряд рывка. Перезарядка рывка −25%.', '»'),
  ab('molfar', 'agility', 6, 'Цепной след', 'Рывок оставляет электрический разряд: радиус 100, 160% урона молнией.', '➤'),
  ab('molfar', 'agility', 10, 'Грозовой фронт', 'Рывок даёт неуязвимость, а разряд усиливается (радиус 130, 230%). Скорость +15%.', '➤'),
  ab('molfar', 'vitality', 3, 'Живительная гроза', 'Регенерация +1,2 HP/с. Сразу восстанавливает 25% здоровья.', '✚'),
  ab('molfar', 'vitality', 6, 'Электрический щит', 'Аура молний бьёт врагов рядом (радиус 95). Входящий урон −15%.', '❖'),
  ab('molfar', 'vitality', 10, 'Громовая душа', 'Один раз за забег возрождает с 50% HP и выжигает врагов вокруг молниями. Макс. HP +25%.', '♛'),
  ab('molfar', 'arcana', 3, 'Громоотвод-магнит', 'Радиус сбора +60%, опыт +20%. Искры опыта лечат на 1 HP. Сила способностей +8%.', '✧'),
  ab('molfar', 'arcana', 6, 'Метеор', 'Каждые 4,5 с метеор падает на скопление врагов (радиус 95, урон молнией).', '☄'),
  ab('molfar', 'arcana', 10, 'Гнев небес', 'Каждые 9 с — гроза радиусом 430: урон молнией, шок и краткое оглушение. Сила способностей +25%.', '✺'),
];

export const HERO_ABILITY_LIST: AbilityDef[] = RAW;

export const HERO_ABILITY_MAP: Record<string, AbilityDef> = Object.fromEntries(RAW.map((a) => [a.id, a]));

export function getHeroAbility(id: string): AbilityDef | undefined {
  return HERO_ABILITY_MAP[id];
}

export function getHeroAbilities(hero: HeroId): AbilityDef[] {
  return RAW.filter((a) => a.hero === hero);
}

export function getHeroAbilityAt(hero: HeroId, attr: AttrId, threshold: number): AbilityDef | undefined {
  return HERO_ABILITY_MAP[`${hero}:${attr}:${threshold}`];
}

/** Открытые способности конкретного героя при данных атрибутах. */
export function getUnlockedHeroAbilities(hero: HeroId, attrs: Record<AttrId, number>): AbilityDef[] {
  const result: AbilityDef[] = [];
  for (const attr of CORE_ATTR_IDS) {
    for (const threshold of [3, 6, 10]) {
      if ((attrs[attr] ?? 1) >= threshold) {
        const ability = HERO_ABILITY_MAP[`${hero}:${attr}:${threshold}`];
        if (ability) result.push(ability);
      }
    }
  }
  return result;
}

export function getUnlockedHeroAbilityIds(hero: HeroId, attrs: Record<AttrId, number>): string[] {
  return getUnlockedHeroAbilities(hero, attrs).map((a) => a.id);
}

/** Способности, открывшиеся при переходе значения attr со старого на новое. */
export function getNewlyUnlockedHeroAbilities(hero: HeroId, attr: AttrId, oldValue: number, newValue: number): AbilityDef[] {
  const result: AbilityDef[] = [];
  for (const threshold of [3, 6, 10]) {
    if (threshold > oldValue && threshold <= newValue) {
      const ability = HERO_ABILITY_MAP[`${hero}:${attr}:${threshold}`];
      if (ability) result.push(ability);
    }
  }
  return result;
}

export interface NextHeroAbility {
  threshold: number;
  ability: AbilityDef;
  stepsLeft: number;
  reachesNow: boolean;
}

export function getNextHeroAbility(hero: HeroId, attr: AttrId, value: number): NextHeroAbility | null {
  for (const threshold of [3, 6, 10]) {
    if (value < threshold) {
      const ability = HERO_ABILITY_MAP[`${hero}:${attr}:${threshold}`];
      if (!ability) return null;
      return { threshold, ability, stepsLeft: threshold - value, reachesNow: threshold === value + 1 };
    }
  }
  return null;
}

export function getHeroThresholdStatus(hero: HeroId, attr: AttrId, value: number): Array<{ ability: AbilityDef; unlocked: boolean }> {
  const result: Array<{ ability: AbilityDef; unlocked: boolean }> = [];
  for (const threshold of [3, 6, 10]) {
    const ability = HERO_ABILITY_MAP[`${hero}:${attr}:${threshold}`];
    if (ability) result.push({ ability, unlocked: value >= threshold });
  }
  return result;
}

/** Проверка, что у всех героев ровно по 12 способностей (используется в тестах). */
export function heroAbilityCount(hero: HeroId): number {
  return getHeroAbilities(hero).length;
}

export { HERO_IDS };
