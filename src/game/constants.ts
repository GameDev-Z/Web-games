export const ARENA_W = 3200;
export const ARENA_H = 2400;
/** Ширина декоративной лесной каймы по краям арены */
export const ARENA_MARGIN = 150;
export const PLAY_MIN_X = ARENA_MARGIN + 40;
export const PLAY_MAX_X = ARENA_W - ARENA_MARGIN - 40;
export const PLAY_MIN_Y = ARENA_MARGIN + 40;
export const PLAY_MAX_Y = ARENA_H - ARENA_MARGIN - 40;
export const ARENA_CX = ARENA_W / 2;
export const ARENA_CY = ARENA_H / 2;

/** Фиксированный шаг симуляции */
export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.1;

/** Верхний предел угла конусных способностей — полуокружность (180°) */
export const MAX_CONE_ARC = Math.PI;
export function clampConeArc(arc: number): number {
  if (!Number.isFinite(arc)) return 0;
  return Math.max(0, Math.min(MAX_CONE_ARC, arc));
}

export const ATTR_MIN = 1;
export const ATTR_MAX = 10;
export const LEVEL_CAP = 70;
export const ATTR_IDS = ['power', 'agility', 'vitality', 'arcana', 'element', 'resilience', 'luck'] as const;
/** Все семь атрибутов открывают способности на порогах 3 / 6 / 10 */
export const CORE_ATTR_IDS = ATTR_IDS;
/** Суммарное число очков атрибутов (7 атрибутов × 9 возможных прибавок) */
export const MAX_ATTR_POINTS = 7 * (ATTR_MAX - ATTR_MIN);

export const WAVE_DURATION = 25;
export const STORY_WAVE_COUNT = 12;
export const STORY_BOSS_TIME = WAVE_DURATION * STORY_WAVE_COUNT; // 300 секунд = 5:00
export const BOSS_BASE_HP = 2300;
export const ENDLESS_BOSS_INTERVAL = 125; // каждые 5 волн
/** Минибоссы приходят каждые 4 минуты и роняют артефакт */
export const MINIBOSS_INTERVAL = 240;
/** Пассивка Искры: каждые 50 выстрелов +1% критического урона */
export const ISKRA_CRIT_SHOTS_STEP = 50;
export const ISKRA_CRIT_DAMAGE_BONUS = 0.01;

/** Ночная палитра и обводка */
export const COLORS = {
  ink: '#17152f',
  inkSoft: '#28254d',
  night: '#101128',
  cream: '#fff4d6',
  gold: '#ffd15c',
  goldDeep: '#f59e3b',
  coral: '#ff6b6b',
  red: '#e84a5f',
  mint: '#5fe3c0',
  sky: '#69c8ff',
  violet: '#b18cff',
  pink: '#ff8fc7',
  lime: '#b9ef5a',
  white: '#ffffff',
  xp: '#7ef0ff',
  hp: '#ff5d73',
  shadow: 'rgba(10, 9, 30, 0.28)',
} as const;

export const HERO_IDS = ['iskra', 'bum', 'vyuga', 'klyk', 'molfar'] as const;
export const ENEMY_KINDS = [
  'slime',
  'bat',
  'mushroom',
  'skeleton',
  'ghost',
  'spider',
  'bomber',
  'hound',
  'golem',
  'imp',
  'pumpkin',
  'crow',
  'frost',
  'leech',
  'wisp',
] as const;

export const ELEMENT_IDS = ['fire', 'frost', 'storm', 'poison'] as const;
export type ElementKey = (typeof ELEMENT_IDS)[number];

export const ELEMENTS: Record<'physical' | ElementKey, { name: string; color: string; icon: string; effect: string }> = {
  physical: { name: 'Физический', color: '#e6ddc7', icon: '◇', effect: 'обычный удар' },
  fire: { name: 'Огонь', color: '#ff8a4c', icon: '🔥', effect: 'поджигает: 3 с горения' },
  frost: { name: 'Лёд', color: '#8fe0ff', icon: '❄', effect: 'замедляет цель' },
  storm: { name: 'Гроза', color: '#ffe27a', icon: '⚡', effect: 'шокирует: +12% получаемого урона' },
  poison: { name: 'Яд', color: '#b9ef5a', icon: '☠', effect: 'отравляет: 4 с урона' },
};

export const STORAGE_KEYS = {
  endlessBest: 'sumrak.endlessBest.v1',
  storyBest: 'sumrak.storyBest.v1',
  sound: 'sumrak.sound.v1',
  music: 'sumrak.music.v1',
  lastHero: 'sumrak.lastHero.v1',
  seenHowTo: 'sumrak.seenHowTo.v1',
} as const;
