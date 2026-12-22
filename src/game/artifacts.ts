import type { ArtifactDef, ArtifactId } from './types';
import type { RNG } from './rng';

// ─────────────────────────────────────────────────────────────────────────────
//  20 уникальных артефактов. Выдаются за каждые 10 уровней героя (10/20/30/40)
//  и выпадают с минибоссов. Повторные артефакты не выпадают.
// ─────────────────────────────────────────────────────────────────────────────

export const ARTIFACTS: Record<ArtifactId, ArtifactDef> = {
  ember: {
    id: 'ember',
    name: 'Уголёк Искры',
    icon: '🔥',
    color: '#ff8a4c',
    rarity: 'rare',
    category: 'Пламя',
    description: '+30% к урону огнём.',
    flavor: 'Тёплый камешек, который никак не хочет остывать.',
  },
  frost_vein: {
    id: 'frost_vein',
    name: 'Ледяная жила',
    icon: '❄️',
    color: '#8fe0ff',
    rarity: 'rare',
    category: 'Стужа',
    description: '+30% к урону льдом.',
    flavor: 'Внутри всё ещё слышен хруст зимнего ветра.',
  },
  lightning_rod: {
    id: 'lightning_rod',
    name: 'Громоотвод',
    icon: '⚡',
    color: '#ffe27a',
    rarity: 'rare',
    category: 'Гроза',
    description: '+30% к урону грозой.',
    flavor: 'Притягивает неприятности и молнии в равной мере.',
  },
  venom_vial: {
    id: 'venom_vial',
    name: 'Флакон с ядом',
    icon: '☠️',
    color: '#b9ef5a',
    rarity: 'rare',
    category: 'Яд',
    description: '+30% к урону ядом.',
    flavor: 'Пробка запечатана воском и добрым словом.',
  },
  hunter_fang: {
    id: 'hunter_fang',
    name: 'Клык охотника',
    icon: '🦷',
    color: '#e6ddc7',
    rarity: 'rare',
    category: 'Трофей',
    description: '+30% урона врагам, у которых осталось меньше 35% здоровья.',
    flavor: 'Хищник всегда чувствует, когда добыча выдыхается.',
  },
  giant_heart: {
    id: 'giant_heart',
    name: 'Сердце великана',
    icon: '💗',
    color: '#ff8fa3',
    rarity: 'epic',
    category: 'Сердце',
    description: '+25% к максимальному здоровью. При получении сразу лечит 25 HP.',
    flavor: 'Бьётся медленно, но так громко, что дрожит земля.',
  },
  wind_feather: {
    id: 'wind_feather',
    name: 'Пёрышко ветра',
    icon: '🍃',
    color: '#d7f7ff',
    rarity: 'rare',
    category: 'Ветер',
    description: '+10% к скорости передвижения. Перезарядка рывка −20%.',
    flavor: 'Его обронил ветер, спешивший на север.',
  },
  raven_claw: {
    id: 'raven_claw',
    name: 'Коготь ворона',
    icon: '🗡️',
    color: '#b18cff',
    rarity: 'epic',
    category: 'Тень',
    description: '+8% шанс критического удара. Криты наносят +25% урона.',
    flavor: 'Острый, как сплетня, и такой же тёмный.',
  },
  hourglass: {
    id: 'hourglass',
    name: 'Песочные часы',
    icon: '⏳',
    color: '#ffd15c',
    rarity: 'rare',
    category: 'Время',
    description: '+12% к темпу атак.',
    flavor: 'Песок в них сыплется чуть быстрее, чем должно.',
  },
  star_lens: {
    id: 'star_lens',
    name: 'Линза звездочёта',
    icon: '🔭',
    color: '#c49bff',
    rarity: 'epic',
    category: 'Звёзды',
    description: '+18% к радиусу способностей и взрывов. +15% к радиусу сбора искр.',
    flavor: 'В неё видно не только звёзды, но и пару лишних врагов.',
  },
  blood_chalice: {
    id: 'blood_chalice',
    name: 'Кровавый кубок',
    icon: '🍷',
    color: '#ff6b6b',
    rarity: 'epic',
    category: 'Кровь',
    description: 'Лечит на 4% от нанесённого урона (от способностей — на 2%).',
    flavor: 'На дне — рубиновая капля, которая никогда не заканчивается.',
  },
  thorn_carapace: {
    id: 'thorn_carapace',
    name: 'Шипастый панцирь',
    icon: '🌵',
    color: '#8fe07a',
    rarity: 'epic',
    category: 'Тернии',
    description: 'Входящий урон −8%. Обидчики при контакте получают 14 урона.',
    flavor: 'Обниматься с ним решительно не рекомендуется.',
  },
  wanderer_magnet: {
    id: 'wanderer_magnet',
    name: 'Магнит странника',
    icon: '🧲',
    color: '#7ef0ff',
    rarity: 'rare',
    category: 'Странник',
    description: '+25% к радиусу сбора искр. Каждая поднятая искра опыта лечит на 1 HP.',
    flavor: 'Всегда указывает туда, где что-то плохо лежит.',
  },
  lucky_coin: {
    id: 'lucky_coin',
    name: 'Счастливая монетка',
    icon: '💰',
    color: '#ffd15c',
    rarity: 'epic',
    category: 'Удача',
    description: '+20% к эффектам всех остальных артефактов.',
    flavor: 'Вечно падает орлом вверх — если не смотреть.',
  },
  mirror_shield: {
    id: 'mirror_shield',
    name: 'Зеркальный щит',
    icon: '🛡️',
    color: '#b6f5ff',
    rarity: 'epic',
    category: 'Зеркало',
    description: '+12% к сопротивлению стихиям. Входящий урон −5%.',
    flavor: 'Отражает не всё, но достаточно, чтобы обидеться.',
  },
  flame_heart: {
    id: 'flame_heart',
    name: 'Пламенное сердце',
    icon: '❤️',
    color: '#ff7a45',
    rarity: 'legendary',
    category: 'Пламя',
    description: 'Когда героя ранят, вокруг вспыхивает огненный взрыв (перезарядка 5 с).',
    flavor: 'Горит ярче, когда больно.',
  },
  frost_beads: {
    id: 'frost_beads',
    name: 'Ледяные чётки',
    icon: '📿',
    color: '#9fe9ff',
    rarity: 'legendary',
    category: 'Стужа',
    description: 'Каждые 6,5 с вокруг героя расходится морозная волна: урон и замедление.',
    flavor: 'Нанизаны на нить из северного сияния.',
  },
  storm_horseshoe: {
    id: 'storm_horseshoe',
    name: 'Громовая подкова',
    icon: '🐴',
    color: '#ffe27a',
    rarity: 'legendary',
    category: 'Гроза',
    description: 'Каждая 5-я атака призывает молнию, бьющую по 3 ближайшим врагам.',
    flavor: 'Потеряна самым быстрым конём в округе.',
  },
  toxic_tooth: {
    id: 'toxic_tooth',
    name: 'Ядовитый клык',
    icon: '🐍',
    color: '#b9ef5a',
    rarity: 'legendary',
    category: 'Яд',
    description: 'Отравленные враги при гибели взрываются облаком яда.',
    flavor: 'Даже тень от него ядовита.',
  },
  second_heart: {
    id: 'second_heart',
    name: 'Второе сердце',
    icon: '💞',
    color: '#ff8fc7',
    rarity: 'legendary',
    category: 'Жизнь',
    description: 'Один раз за забег спасает от гибели, возрождая с 50% HP. Складывается с возрождением героя.',
    flavor: 'Запасное. На всякий случай.',
  },
};

export const ARTIFACT_IDS = Object.keys(ARTIFACTS) as ArtifactId[];
export const ARTIFACT_LIST: ArtifactDef[] = ARTIFACT_IDS.map((id) => ARTIFACTS[id]);

export function getArtifact(id: ArtifactId): ArtifactDef {
  return ARTIFACTS[id];
}

/** Случайный ещё не собранный артефакт (или null, если собраны все 20). */
export function rollArtifact(owned: readonly ArtifactId[], rng: RNG): ArtifactDef | null {
  const remaining = ARTIFACT_LIST.filter((a) => !owned.includes(a.id));
  if (remaining.length === 0) return null;
  return rng.pick(remaining);
}

/** Множитель силы артефактов от Удачи и «Счастливой монетки». */
export const ARTIFACT_RARITY_LABEL: Record<ArtifactDef['rarity'], string> = {
  rare: 'Редкий',
  epic: 'Эпический',
  legendary: 'Легендарный',
};

export const ARTIFACT_RARITY_ORDER: Record<ArtifactDef['rarity'], number> = {
  rare: 1,
  epic: 2,
  legendary: 3,
};

/** Варианты для выбора из трёх карточек: только ещё не собранные артефакты. */
export function artifactChoices(owned: readonly ArtifactId[], rng: RNG, count = 3): ArtifactDef[] {
  const remaining = ARTIFACT_LIST.filter((a) => !owned.includes(a.id));
  if (remaining.length === 0) return [];
  return rng.shuffle(remaining).slice(0, Math.min(count, remaining.length));
}

export function artifactPotency(luck: number, artifacts: readonly ArtifactId[]): number {
  return (1 + 0.04 * Math.max(0, luck - 1)) * (artifacts.includes('lucky_coin') ? 1.2 : 1);
}
