import type { ArtifactDef, ArtifactId, ArtifactRarity } from './types';
import type { RNG } from './rng';

// ─────────────────────────────────────────────────────────────────────────────
//  26 уникальных артефактов. Выдаются за каждые 10 уровней героя (10/20/30/40)
//  и выпадают с минибоссов. Повторные артефакты не выпадают.
//
//  Редкие — базовая подготовка к стилю.
//  Эпические — ключевые заготовки билда (процентный яд, мгновенное горение и т.п.).
//  Легендарные — ядро самостоятельного стиля игры.
// ─────────────────────────────────────────────────────────────────────────────

export const ARTIFACTS: Record<ArtifactId, ArtifactDef> = {
  // ── Редкие: стихийная подготовка ───────────────────────────────────────────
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
  toxic_sac: {
    id: 'toxic_sac',
    name: 'Ядовитая железа',
    icon: '🧪',
    color: '#a8e063',
    rarity: 'rare',
    category: 'Яд',
    description: 'Отравление длится на 50% дольше.',
    flavor: 'Пахнет так, будто уже пора бежать.',
  },
  burn_wick: {
    id: 'burn_wick',
    name: 'Тлеющий фитиль',
    icon: '🕯️',
    color: '#ffb347',
    rarity: 'rare',
    category: 'Пламя',
    description: 'Горение длится на 2 секунды дольше.',
    flavor: 'Сколько ни тлей, а всё равно дотлеет до конца.',
  },
  hunter_fang: {
    id: 'hunter_fang',
    name: 'Клык охотника',
    icon: '🦷',
    color: '#e6ddc7',
    rarity: 'rare',
    category: 'Трофей',
    description: 'Атаки оружием дополнительно наносят 1% максимального здоровья цели (минимум 1 ед.).',
    flavor: 'Чем крупнее добыча, тем вкуснее укус.',
  },
  giant_heart: {
    id: 'giant_heart',
    name: 'Сердце великана',
    icon: '💗',
    color: '#ff8fa3',
    rarity: 'rare',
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
  hourglass: {
    id: 'hourglass',
    name: 'Песочные часы',
    icon: '⏳',
    color: '#ffd15c',
    rarity: 'rare',
    category: 'Время',
    description: '+12% к темпу атак. Перезарядка способностей, артефактов и рывка −10%.',
    flavor: 'Песок в них сыплется чуть быстрее, чем должно.',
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
  experience_book: {
    id: 'experience_book',
    name: 'Книга опыта',
    icon: '📖',
    color: '#7ef0ff',
    rarity: 'rare',
    category: 'Знание',
    description: '+25% к получаемому опыту.',
    flavor: 'На первой странице написано: «Читай между строк».',
  },

  // ── Эпические: заготовки для билдов ────────────────────────────────────────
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
  // Яд: эпические заготовки
  toxic_tooth: {
    id: 'toxic_tooth',
    name: 'Ядовитый клык',
    icon: '🐍',
    color: '#b9ef5a',
    rarity: 'epic',
    category: 'Яд',
    description: 'Отравленные враги при гибели взрываются облаком яда; каждый тик яда дополнительно наносит 0,1% максимального здоровья цели.',
    flavor: 'Даже тень от него ядовита.',
  },
  venom_gland: {
    id: 'venom_gland',
    name: 'Змеиная железа',
    icon: '🧫',
    color: '#8ee05a',
    rarity: 'epic',
    category: 'Яд',
    description: 'Тики яда происходят на 20% быстрее.',
    flavor: 'Сердце бьётся реже, а яд — чаще.',
  },
  // Пламя: эпические заготовки
  flame_heart: {
    id: 'flame_heart',
    name: 'Пламенное сердце',
    icon: '❤️',
    color: '#ff7a45',
    rarity: 'epic',
    category: 'Пламя',
    description: 'Когда героя ранят, вокруг вспыхивает огненный взрыв (перезарядка 5 с).',
    flavor: 'Горит ярче, когда больно.',
  },
  pyre: {
    id: 'pyre',
    name: 'Погребальный костёр',
    icon: '♨️',
    color: '#ff7b3d',
    rarity: 'epic',
    category: 'Пламя',
    description: 'Горение врагов каждую секунду дополнительно наносит 20% урона, вызвавшего поджог.',
    flavor: 'Огонь не спрашивает, кого помнить.',
  },
  // Прочие эпические
  frost_beads: {
    id: 'frost_beads',
    name: 'Ледяные чётки',
    icon: '📿',
    color: '#9fe9ff',
    rarity: 'epic',
    category: 'Стужа',
    description: 'Каждые 6,5 с вокруг героя расходится морозная волна: урон и замедление.',
    flavor: 'Нанизаны на нить из северного сияния.',
  },
  second_heart: {
    id: 'second_heart',
    name: 'Второе сердце',
    icon: '💞',
    color: '#ff8fc7',
    rarity: 'epic',
    category: 'Жизнь',
    description: 'Один раз за забег спасает от гибели, возрождая с 50% HP. Складывается с возрождением героя.',
    flavor: 'Запасное. На всякий случай.',
  },

  // ── Легендарные: ядро стиля ─────────────────────────────────────────────────
  plague_idol: {
    id: 'plague_idol',
    name: 'Змеиный идол',
    icon: '🗿',
    color: '#7be05a',
    rarity: 'legendary',
    category: 'Чума',
    description: 'Яд можно накладывать многократно: каждое новое попадание добавляет свой урон к отравлению.',
    flavor: 'Каменный божок улыбается, когда яд капает с клыков.',
  },
  solar_flare: {
    id: 'solar_flare',
    name: 'Солнечное пламя',
    icon: '☀️',
    color: '#ffd15c',
    rarity: 'legendary',
    category: 'Испепеление',
    description: 'Весь урон от накладываемого горения наносится мгновенно.',
    flavor: 'Рассвет в миниатюре — только для тех, кто уже горит.',
  },
  lucky_coin: {
    id: 'lucky_coin',
    name: 'Счастливая монетка',
    icon: '💰',
    color: '#ffd15c',
    rarity: 'legendary',
    category: 'Удача',
    description: '+20% к эффектам всех остальных артефактов.',
    flavor: 'Вечно падает орлом вверх — если не смотреть.',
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
};

export const ARTIFACT_IDS = Object.keys(ARTIFACTS) as ArtifactId[];
export const ARTIFACT_LIST: ArtifactDef[] = ARTIFACT_IDS.map((id) => ARTIFACTS[id]);

export function getArtifact(id: ArtifactId): ArtifactDef {
  return ARTIFACTS[id];
}

/** Случайный ещё не собранный артефакт (или null, если собраны все). */
export function rollArtifact(owned: readonly ArtifactId[], rng: RNG): ArtifactDef | null {
  const remaining = ARTIFACT_LIST.filter((a) => !owned.includes(a.id));
  if (remaining.length === 0) return null;
  return rng.pick(remaining);
}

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

/**
 * Веса редкостей для выпадения карточек.
 * Базово эпические и легендарные редки, но каждое очко Удачи заметно повышает их шанс.
 */
export function artifactRarityWeights(luck: number): Record<ArtifactRarity, number> {
  const l = Math.max(1, luck);
  return {
    rare: 74,
    epic: 20 * (1 + 0.12 * (l - 1)),
    legendary: 6 * (1 + 0.18 * (l - 1)),
  };
}

/** Варианты для выбора из трёх карточек: только ещё не собранные артефакты, редкость зависит от Удачи. */
export function artifactChoices(owned: readonly ArtifactId[], rng: RNG, count = 3, luck = 1): ArtifactDef[] {
  const pool = ARTIFACT_LIST.filter((a) => !owned.includes(a.id));
  const result: ArtifactDef[] = [];
  const weightsByRarity = artifactRarityWeights(luck);
  while (result.length < count && pool.length > 0) {
    const weights = pool.map((a) => weightsByRarity[a.rarity]);
    const total = weights.reduce((sum, w) => sum + w, 0);
    let roll = rng.next() * total;
    let index = 0;
    for (; index < pool.length - 1; index++) {
      roll -= weights[index];
      if (roll < 0) break;
    }
    result.push(pool.splice(index, 1)[0]);
  }
  return result;
}

export function artifactPotency(luck: number, artifacts: readonly ArtifactId[]): number {
  return (1 + 0.04 * Math.max(0, luck - 1)) * (artifacts.includes('lucky_coin') ? 1.2 : 1);
}
