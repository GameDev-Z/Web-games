import { BOSS_BASE_HP, ENEMY_KINDS } from './constants';
import type { AnyEnemyKind, Enemy, EnemyDef, EnemyKind, MiniBossKind } from './types';
import type { Game } from './Game';
import { updateBossAI } from './bossAI';
import { updateMinibossAI } from './minibossAI';

/** Разброс прицеливания стреляющих мобов: ±15° от изначального направления. */
const ENEMY_SHOT_SPREAD = (15 * Math.PI) / 180;

function spreadShot(game: Game, angle: number): number {
  return angle + game.rng.range(-ENEMY_SHOT_SPREAD, ENEMY_SHOT_SPREAD);
}

// ─────────────────────────────────────────────────────────────────────────────
//  15 враждебных мобов + босс. У каждого — свой ИИ, сила и особенность.
// ─────────────────────────────────────────────────────────────────────────────

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  slime: {
    kind: 'slime',
    name: 'Слизень-зубастик',
    title: 'Липкая мелочь',
    description: 'Прыгучий комок слизи с вечной ухмылкой. Поодиночке безобиден, но полчища слизней заполоняют всю поляну.',
    feature: 'Лопается на двух маленьких слизняков.',
    threat: 1,
    unlockWave: 1,
    radius: 17,
    hp: 24,
    speed: 66,
    damage: 7,
    xp: 3,
    cost: 1,
    color: '#8fe06b',
    element: 'poison', resist: { fire: -0.3, poison: 0.6 },
  },
  bat: {
    kind: 'bat',
    name: 'Летучая мышь-кусюка',
    title: 'Пискунья',
    description: 'Ночная хулиганка с острыми зубками. Не летит по прямой, а петляет, так и норовя цапнуть за ухо.',
    feature: 'Петляет зигзагом и внезапно ускоряется.',
    threat: 1,
    unlockWave: 1,
    radius: 15,
    hp: 16,
    speed: 118,
    damage: 6,
    xp: 3,
    cost: 1,
    color: '#b18cff',
    element: 'physical', resist: { storm: -0.3, poison: 0.3 },
  },
  mushroom: {
    kind: 'mushroom',
    name: 'Гриб-топтун',
    title: 'Ходячая плесень',
    description: 'Топает на коротеньких ножках и сердито пыхтит. Лучше не топтать его рядом с собой — облако спор ещё долго висит в воздухе.',
    feature: 'После гибели оставляет ядовитое облако спор.',
    threat: 2,
    unlockWave: 1,
    radius: 20,
    hp: 42,
    speed: 52,
    damage: 9,
    xp: 4,
    cost: 2,
    color: '#ff7a8a',
    element: 'poison', resist: { fire: -0.4, poison: 0.8 },
  },
  skeleton: {
    kind: 'skeleton',
    name: 'Скелет-лучник',
    title: 'Костлявый снайпер',
    description: 'Древний стражник, который так и не научился сдаваться. Держится поодаль и осыпает героя стрелами, а после гибели рассыпается на кости.',
    feature: 'Стреляет издалека и отступает вплотную. После гибели остаётся куча костей: растопчи её, иначе через 6 секунд скелет соберётся снова (с 70% HP). Яд на него не действует.',
    threat: 2,
    unlockWave: 2,
    radius: 18,
    hp: 38,
    speed: 64,
    damage: 8,
    xp: 5,
    cost: 2.5,
    color: '#e8e3d5',
    element: 'physical', resist: { fire: -0.15, poison: 0.6 },
    poisonImmune: true,
  },
  ghost: {
    kind: 'ghost',
    name: 'Призрак',
    title: 'Туманный гость',
    description: 'Неупокоенная душа из старой сказки. То сгущается в сияющий силуэт, то тает в тумане, не давая себя ударить.',
    feature: 'Периодически уходит в туман: его нельзя ранить, но он быстрее. Яд на него не действует.',
    threat: 2,
    unlockWave: 3,
    radius: 20,
    hp: 34,
    speed: 88,
    damage: 9,
    xp: 5,
    cost: 2.5,
    color: '#9fe9ff',
    element: 'frost', resist: { frost: 0.6, poison: 0.6, fire: -0.2, storm: -0.25 },
    poisonImmune: true,
  },
  spider: {
    kind: 'spider',
    name: 'Паук-ткач',
    title: 'Восьмилапый охотник',
    description: 'Плетёт липкую паутину и не любит, когда к нему подходят слишком близко. Меткий плевок сковывает героя по рукам и ногам.',
    feature: 'Стреляет паутиной: попадание оцепеняет героя на 0,75 с. Если герой уже в паутине, с шансом 30% прыгает на него, травит и отступает на дистанцию выстрела.',
    threat: 2,
    unlockWave: 1,
    radius: 20,
    hp: 36,
    speed: 74,
    damage: 8,
    xp: 5,
    cost: 2.5,
    color: '#9b7bff',
    element: 'poison', resist: { fire: -0.35, poison: 0.4 },
  },
  bomber: {
    kind: 'bomber',
    name: 'Бомбер-поганка',
    title: 'Ходячий фитиль',
    description: 'Ядовито-зелёный гриб с дымящимся фитилём вместо шляпки. Подбегает вплотную, чтобы устроить большой бум.',
    feature: 'Взрывается рядом с героем или после смерти. Успей отбежать!',
    threat: 3,
    unlockWave: 6,
    radius: 21,
    hp: 34,
    speed: 72,
    damage: 8,
    xp: 5,
    cost: 2.5,
    color: '#ffb347',
    element: 'fire', resist: { fire: 0.7, frost: -0.3, poison: -0.2 },
  },
  hound: {
    kind: 'hound',
    name: 'Костяной пёс',
    title: 'Сорвавшийся с цепи',
    description: 'Когда-то он охранял кладбище, а теперь сам гоняет живых. Перед броском приседает и рычит, а после рывка на миг замирает, переводя дух.',
    feature: 'Приседает, целится и совершает рывок, наносящий 160% урона. После броска замирает на 0,7 с и получает +25% урона — лучший момент для удара.',
    threat: 3,
    unlockWave: 5,
    radius: 21,
    hp: 48,
    speed: 86,
    damage: 11,
    xp: 6,
    cost: 3,
    color: '#e6ddc7',
    element: 'physical', resist: { frost: 0.3, poison: 0.2, storm: -0.2 },
  },
  golem: {
    kind: 'golem',
    name: 'Каменный голем',
    title: 'Живая скала',
    description: 'Медлительная глыба, поросшая мхом. Пока он топает к герою, кажется, что время остановилось, — но лучше не стоять рядом.',
    feature: 'Очень крепок. Обрушивает вокруг себя град каменных осколков.',
    threat: 4,
    unlockWave: 7,
    radius: 32,
    hp: 180,
    speed: 38,
    damage: 15,
    xp: 12,
    cost: 5,
    color: '#9aa7b5',
    element: 'physical', resist: { fire: 0.2, frost: 0.25, storm: -0.25, poison: 0.9 },
  },
  imp: {
    kind: 'imp',
    name: 'Огненный бес',
    title: 'Искра из преисподней',
    description: 'Маленький, наглый и очень быстрый. Не бежит напрямик, а нарезает круги вокруг героя и швыряет огненные шары.',
    feature: 'Кружится вокруг героя и стреляет фаерболами.',
    threat: 3,
    unlockWave: 4,
    radius: 17,
    hp: 30,
    speed: 104,
    damage: 8,
    xp: 6,
    cost: 3,
    color: '#ff7a45',
    element: 'fire', resist: { fire: 0.8, frost: -0.4, poison: -0.1 },
  },
  pumpkin: {
    kind: 'pumpkin',
    name: 'Тыквенный рыцарь',
    title: 'Страж с грядки',
    description: 'Рыцарь без головы, но с отличной тыквой. Медленно шагает на героя, прикрываясь большим щитом.',
    feature: 'Периодически поднимает щит: в это время получает лишь 30% урона. Яд на него не действует.',
    threat: 4,
    unlockWave: 9,
    radius: 28,
    hp: 120,
    speed: 52,
    damage: 14,
    xp: 10,
    cost: 4,
    color: '#ff9f43',
    element: 'physical', resist: { fire: 0.35, frost: 0.2, poison: 0.5, storm: -0.2 },
    poisonImmune: true,
  },
  crow: {
    kind: 'crow',
    name: 'Ворон-некромант',
    title: 'Пернатый колдун',
    description: 'Старый ворон в лиловой шляпе, знающий пару тёмных трюков. Сам в драку не лезет — предпочитает наблюдать со стороны.',
    feature: 'Держится вдалеке и призывает на помощь летучих мышей.',
    threat: 4,
    unlockWave: 8,
    radius: 24,
    hp: 62,
    speed: 70,
    damage: 9,
    xp: 8,
    cost: 4,
    color: '#6d6aa8',
    element: 'physical', resist: { storm: 0.5, fire: -0.2, poison: 0.3 },
  },
  frost: {
    kind: 'frost',
    name: 'Ледяной дух',
    title: 'Дыхание стужи',
    description: 'Кристаллик вечного холода, парящий над землёй. Его льдинки не только ранят, но и сковывают движения.',
    feature: 'Стреляет веером льдинок, которые замедляют героя на 35%.',
    threat: 3,
    unlockWave: 10,
    radius: 22,
    hp: 55,
    speed: 80,
    damage: 10,
    xp: 8,
    cost: 3.5,
    color: '#8fe0ff',
    element: 'frost', resist: { frost: 0.9, fire: -0.45, poison: 0.2 },
  },
  leech: {
    kind: 'leech',
    name: 'Пиявка-тень',
    title: 'Из-под земли',
    description: 'Скользкий сгусток тьмы, который обожает появляться там, где его совсем не ждут. Смотрите под ноги!',
    feature: 'Ныряет в тень, становится неуязвимой и быстро выныривает рядом с героем.',
    threat: 3,
    unlockWave: 11,
    radius: 18,
    hp: 44,
    speed: 138,
    damage: 12,
    xp: 8,
    cost: 3,
    color: '#7b5bc9',
    element: 'poison', resist: { poison: 0.5, fire: -0.25, frost: -0.15 },
  },
  wisp: {
    kind: 'wisp',
    name: 'Ведьмин огонёк',
    title: 'Блуждающий огонь',
    description: 'Озорной огонёк с единственным глазом. Любит кружить по спирали и пускает вдогонку самонаводящиеся искры.',
    feature: 'Парит по спирали и запускает самонаводящиеся огоньки.',
    threat: 4,
    unlockWave: 12,
    radius: 19,
    hp: 50,
    speed: 92,
    damage: 10,
    xp: 9,
    cost: 4,
    color: '#ff8fc7',
    element: 'storm', resist: { storm: 0.5, poison: 0.3, frost: -0.2, fire: -0.1 },
  },
};

export const BOSS_DEF: EnemyDef = {
  kind: 'boss',
  name: 'Пожиратель Сумрака',
  title: 'Властелин ночи',
  description:
    'Древнее чудовище, укравшее рассвет и укрывшее лес вечной тьмой. Тень с короной из звёзд и тремя горящими глазами. Только победа над ним вернёт солнце.',
  feature: 'Три атаки: залпы сфер, таран и призыв свиты. Во второй фазе впадает в ярость.',
  threat: 5,
  unlockWave: 12,
  radius: 62,
  hp: BOSS_BASE_HP,
  speed: 74,
  damage: 16,
  xp: 150,
  cost: 999,
  color: '#7b4bd1',
    element: 'storm', resist: { fire: 0.15, frost: -0.15, storm: 0.15, poison: 0.2 },
  isBoss: true,
};

// ─────────────────────────────────────────────────────────────────────────────
//  Минибоссы: приходят каждые 4 минуты и роняют артефакт
// ─────────────────────────────────────────────────────────────────────────────

export const MINIBOSS_DEFS: Record<MiniBossKind, EnemyDef> = {
  slime_king: {
    kind: 'slime_king',
    name: 'Король слизней',
    title: 'Липкий владыка',
    description:
      'Огромный слизень в короне, который считает всю поляну своим королевством. Любит прыгать на героя с разбегу и оставляет после себя ядовитые лужи и мелких слизняков.',
    feature: 'Прыжок с ударной волной, веер ядовитых плевков и призыв слизняков. Роняет артефакт.',
    threat: 4,
    unlockWave: 12,
    radius: 44,
    hp: 620,
    speed: 60,
    damage: 15,
    xp: 45,
    cost: 999,
    color: '#6fe06b',
    isMiniboss: true,
    element: 'poison',
    resist: { fire: -0.3, poison: 0.8, frost: 0.0, storm: 0.0 },
  },
  bone_baron: {
    kind: 'bone_baron',
    name: 'Костяной барон',
    title: 'Властелин старого кургана',
    description:
      'Древний полководец, который и после смерти не расстался с любимым луком. Держит дистанцию, осыпает героя костяными стрелами и зовёт на подмогу своих лучников.',
    feature: 'Веер костяных стрел, призыв скелетов-лучников и разгон с тараном. Роняет артефакт.',
    threat: 4,
    unlockWave: 12,
    radius: 38,
    hp: 700,
    speed: 68,
    damage: 16,
    xp: 50,
    cost: 999,
    color: '#d9d2c0',
    isMiniboss: true,
    element: 'physical',
    resist: { fire: -0.15, poison: 0.6, frost: 0.15, storm: 0.1 },
  },
  frost_queen: {
    kind: 'frost_queen',
    name: 'Ледяная королева',
    title: 'Хозяйка стужи',
    description:
      'Холодная и гордая повелительница зимнего леса. Не подпускает героя близко, осыпает веером льдинок и исчезает в снежной дымке, чтобы появиться в другом месте.',
    feature: 'Веер и круговая нова льдинок с замедлением, телепорт-метель. Роняет артефакт.',
    threat: 4,
    unlockWave: 12,
    radius: 36,
    hp: 600,
    speed: 76,
    damage: 14,
    xp: 50,
    cost: 999,
    color: '#8fe0ff',
    isMiniboss: true,
    element: 'frost',
    resist: { fire: -0.4, frost: 0.9, storm: 0.15, poison: 0.2 },
  },
};

export const ENEMY_DEF_LIST: EnemyDef[] = ENEMY_KINDS.map((k) => ENEMY_DEFS[k]);
export const MINIBOSS_LIST: EnemyDef[] = [MINIBOSS_DEFS.slime_king, MINIBOSS_DEFS.bone_baron, MINIBOSS_DEFS.frost_queen];
export const ALL_ENEMY_DEFS: EnemyDef[] = [...ENEMY_DEF_LIST, BOSS_DEF, ...MINIBOSS_LIST];

const DEF_MAP: Record<AnyEnemyKind, EnemyDef> = {
  ...ENEMY_DEFS,
  ...MINIBOSS_DEFS,
  boss: BOSS_DEF,
};

export function getEnemyDef(kind: AnyEnemyKind): EnemyDef {
  return DEF_MAP[kind];
}

// ─────────────────────────────────────────────────────────────────────────────
//  Создание врага
// ─────────────────────────────────────────────────────────────────────────────

export interface SpawnEnemyOptions {
  x?: number;
  y?: number;
  mini?: boolean;
  summoned?: boolean;
  fromSummon?: boolean;
  hpMult?: number;
  damageMult?: number;
}

export function createEnemy(game: Game, def: EnemyDef, id: number, x: number, y: number, opts: SpawnEnemyOptions = {}): Enemy {
  const mini = opts.mini ?? false;
  const hpMult = opts.hpMult ?? 1;
  const dmgMult = opts.damageMult ?? 1;
  const scale = mini ? 0.68 : 1;
  const hp = def.hp * hpMult * (mini ? 0.45 : 1);
  let xp = def.xp * (mini ? 0.4 : 1);
  if (opts.fromSummon || opts.summoned) xp = 1;

  const enemy: Enemy = {
    id,
    kind: def.kind,
    x,
    y,
    radius: def.radius * scale,
    hp,
    maxHp: hp,
    speed: def.speed * (mini ? 1.12 : 1),
    damage: def.damage * dmgMult,
    baseDamage: def.damage * dmgMult,
    xp,
    facing: Math.atan2(game.player.y - y, game.player.x - x),
    animTime: 0,
    state: 'chase',
    timer: game.rng.range(0.4, 1.6),
    attackCd: game.rng.range(0.3, 1.1),
    hitFlash: 0,
    slowUntil: 0,
    slowFactor: 1,
    stunUntil: 0,
    knockVx: 0,
    knockVy: 0,
    mini,
    summoned: opts.summoned ?? false,
    intangible: false,
    shieldUp: false,
    telegraph: 0,
    seed: game.rng.angle(),
    isBoss: def.kind === 'boss',
    isMiniboss: def.isMiniboss ?? false,
    hpScale: hpMult,
    element: def.element,
    resist: def.resist ? { ...def.resist } : {},
    poisonImmune: def.poisonImmune ?? false,
    burnUntil: 0,
    burnDps: 0,
    burnTriggerDps: 0,
    burnTick: 0,
    poisonUntil: 0,
    poisonDps: 0,
    poisonTick: 0,
    shockUntil: 0,
    slowElapsed: 0,
    frozenUntil: 0,
    klykMarked: false,
  };

  if (def.kind === 'boss') {
    enemy.state = 'intro';
    enemy.timer = 1.6;
    enemy.attackCd = 2.2;
    enemy.boss = {
      phase: 1,
      mode: 'intro',
      modeTimer: 1.6,
      attackIndex: 0,
      chargeX: 0,
      chargeY: 0,
      burstLeft: 0,
      burstAngle: 0,
      spiralLeft: 0,
      spiralAngle: 0,
      summonCooldown: 0,
      loop: game.bossLoop,
      enragedShown: false,
      pending: null,
    };
  } else if (def.kind === 'ghost') {
    enemy.state = 'visible';
    enemy.timer = game.rng.range(1.8, 2.8);
  } else if (def.kind === 'crow') {
    enemy.attackCd = game.rng.range(2.2, 4.2);
  } else if (enemy.isMiniboss) {
    enemy.state = 'intro';
    enemy.timer = 1.3;
    enemy.attackCd = 1.8;
    enemy.miniState = {
      mode: 'intro',
      timer: 1.3,
      attackIndex: 0,
      targetX: x,
      targetY: y,
      burstLeft: 0,
      pending: null,
    };
  }

  return enemy;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Особые эффекты смерти
// ─────────────────────────────────────────────────────────────────────────────

export function handleEnemyDeath(game: Game, enemy: Enemy): void {
  switch (enemy.kind) {
    case 'slime': {
      if (!enemy.mini) {
        for (const side of [-1, 1] as const) {
          const angle = game.rng.angle();
          game.spawnEnemy('slime', {
            x: enemy.x + Math.cos(angle) * 16 + side * 11,
            y: enemy.y + Math.sin(angle) * 12 + 6,
            mini: true,
            hpMult: enemy.hpScale,
            damageMult: 0.65 * Math.max(0.7, enemy.hpScale),
          });
        }
        game.fx.ring(enemy.x, enemy.y, 46, 0.3, '#c6f58c', 4);
      }
      break;
    }
    case 'mushroom': {
      game.spawnSporeCloud(enemy.x, enemy.y, 74, 3.4, 9, '#b6e36b');
      break;
    }
    case 'bomber': {
      game.scheduleEnemyBlast(enemy.x, enemy.y, 100, 0.55, enemy.baseDamage * 2.3, 'bomber', '#ff8a3d', 'fire');
      break;
    }
    default:
      break;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  ИИ врагов
// ─────────────────────────────────────────────────────────────────────────────

function approach(game: Game, enemy: Enemy, dt: number, speed: number, targetX = game.player.x, targetY = game.player.y): void {
  const dx = targetX - enemy.x;
  const dy = targetY - enemy.y;
  const d = Math.hypot(dx, dy) || 1;
  enemy.x += (dx / d) * speed * dt;
  enemy.y += (dy / d) * speed * dt;
}

function clampEnemyToArena(game: Game, enemy: Enemy): void {
  const b = game.playBounds;
  enemy.x = Math.max(b.minX, Math.min(b.maxX, enemy.x));
  enemy.y = Math.max(b.minY, Math.min(b.maxY, enemy.y));
}

/** Основной диспетчер ИИ. Вызывается из Game.updateEnemies. */
export function updateEnemyAI(game: Game, enemy: Enemy, dt: number): void {
  if (enemy.hp <= 0) return;
  enemy.attackCd = Math.max(0, enemy.attackCd - dt);

  if (enemy.stunUntil > game.time) {
    return;
  }

  const p = game.player;
  const dx = p.x - enemy.x;
  const dy = p.y - enemy.y;
  const d = Math.hypot(dx, dy) || 1;
  const ang = Math.atan2(dy, dx);
  const slow = game.time < enemy.slowUntil ? enemy.slowFactor : 1;
  const speed = enemy.speed * slow;

  if (enemy.isBoss) {
    updateBossAI(game, enemy, dt);
    clampEnemyToArena(game, enemy);
    return;
  }
  if (enemy.isMiniboss) {
    updateMinibossAI(game, enemy, dt);
    clampEnemyToArena(game, enemy);
    return;
  }

  switch (enemy.kind) {
    // ── Слизень: скачет с покачиванием ───────────────────────────────────────
    case 'slime': {
      const wobble = Math.sin(enemy.animTime * 6.5 + enemy.seed) * (enemy.mini ? 0.55 : 0.3);
      const hop = 0.72 + Math.abs(Math.sin(enemy.animTime * 5.2 + enemy.seed)) * 0.5;
      const a = ang + wobble;
      enemy.facing = ang;
      enemy.x += Math.cos(a) * speed * hop * dt;
      enemy.y += Math.sin(a) * speed * hop * dt;
      break;
    }

    // ── Летучая мышь: зигзаг и ускорения ─────────────────────────────────────
    case 'bat': {
      enemy.facing = ang;
      const zig = Math.sin(enemy.animTime * 7.5 + enemy.seed) * (enemy.summoned ? 0.7 : 0.95);
      const burst = 1 + 0.4 * Math.max(0, Math.sin(enemy.animTime * 2.4 + enemy.seed * 2));
      const a = ang + zig;
      enemy.x += Math.cos(a) * speed * burst * dt;
      enemy.y += Math.sin(a) * speed * burst * dt;
      break;
    }

    // ── Гриб: медленно топает ────────────────────────────────────────────────
    case 'mushroom': {
      enemy.facing = ang;
      const stomp = 0.7 + Math.abs(Math.sin(enemy.animTime * 4.2 + enemy.seed)) * 0.45;
      approach(game, enemy, dt, speed * stomp);
      break;
    }

    // ── Скелет-лучник: держит дистанцию и стреляет ───────────────────────────
    case 'skeleton': {
      enemy.facing = ang;
      if (enemy.state === 'aim') {
        enemy.timer -= dt;
        if (enemy.timer <= 0) {
          const aim = spreadShot(game, ang);
          const mx = enemy.x + Math.cos(ang) * 22;
          const my = enemy.y + Math.sin(ang) * 22 - 12;
          game.spawnEnemyProjectile({
            kind: 'arrow',
            x: mx,
            y: my,
            vx: Math.cos(aim) * 320,
            vy: Math.sin(aim) * 320,
            radius: 8,
            damage: enemy.damage * 1.2,
            color: '#e8e3d5',
            life: 4.5,
          });
          game.fx.burst(mx, my, 4, {
            colors: ['#ffe27a', '#ffffff'],
            speedMin: 20,
            speedMax: 80,
            sizeMin: 2,
            sizeMax: 4,
            lifeMin: 0.12,
            lifeMax: 0.25,
            shape: 'spark',
            angle: aim,
            spread: 0.6,
          });
          enemy.attackCd = 2.3;
          enemy.state = 'chase';
        }
        break;
      }
      const strafeSign = Math.sin(enemy.seed * 3.1) >= 0 ? 1 : -1;
      if (d < 235) {
        // отступает
        enemy.x -= Math.cos(ang) * speed * dt;
        enemy.y -= Math.sin(ang) * speed * dt;
      } else if (d > 345) {
        approach(game, enemy, dt, speed);
      } else {
        // боковое скольжение
        enemy.x += Math.cos(ang + (Math.PI / 2) * strafeSign) * speed * 0.45 * dt;
        enemy.y += Math.sin(ang + (Math.PI / 2) * strafeSign) * speed * 0.45 * dt;
      }
      if (enemy.attackCd <= 0 && d < 520) {
        enemy.state = 'aim';
        enemy.timer = 0.45;
        enemy.telegraph = 0.45;
      }
      break;
    }

    // ── Призрак: чередует материальность и туман ─────────────────────────────
    case 'ghost': {
      enemy.facing = ang;
      const isHidden = enemy.state === 'hidden';
      enemy.timer -= dt;
      if (enemy.timer <= 0) {
        if (isHidden) {
          enemy.state = 'visible';
          enemy.intangible = false;
          enemy.timer = game.rng.range(2.0, 2.8);
          game.fx.ring(enemy.x, enemy.y, 48, 0.35, '#bfefff', 4);
          game.fx.burst(enemy.x, enemy.y, 8, {
            colors: ['#bfefff', '#ffffff'],
            speedMin: 30,
            speedMax: 110,
            sizeMin: 3,
            sizeMax: 6,
            lifeMin: 0.25,
            lifeMax: 0.45,
            shape: 'dot',
          });
        } else {
          enemy.state = 'hidden';
          enemy.intangible = true;
          enemy.timer = 1.25;
          game.fx.ring(enemy.x, enemy.y, 42, 0.3, '#bfefff', 3);
        }
      }
      const ghostSpeed = speed * (isHidden ? 1.45 : 1) * 0.9;
      const drift = Math.sin(enemy.animTime * 3.2 + enemy.seed) * 0.35;
      enemy.x += Math.cos(ang + drift) * ghostSpeed * dt;
      enemy.y += Math.sin(ang + drift) * ghostSpeed * dt;
      break;
    }

    // ── Паук: плетёт паутину, кружит на дистанции и прыгает на запутанного героя ──
    case 'spider': {
      enemy.facing = ang;
      if (enemy.state === 'leap') {
        enemy.timer -= dt;
        enemy.x += Math.cos(ang) * 560 * dt;
        enemy.y += Math.sin(ang) * 560 * dt;
        const hitDist = enemy.radius + p.radius + 6;
        if (d <= hitDist || enemy.timer <= 0) {
          if (d <= hitDist + 12) {
            game.damagePlayer(enemy.damage * 0.8, enemy.x, enemy.y, 'poison', `enemy:${enemy.id}`);
            // Отравление — эффект, требующий урона: при полном поглощении щитом его нет
            if (game.lastPlayerDamageHp > 0) {
              game.inflictPlayerPoison(enemy.baseDamage * 0.4, 3.2);
              game.fx.ring(p.x, p.y, 46, 0.32, '#b9ef5a', 4);
              game.fx.burst(p.x, p.y, 10, {
                colors: ['#b9ef5a', '#9b7bff', '#ffffff'],
                speedMin: 30,
                speedMax: 130,
                sizeMin: 3,
                sizeMax: 6,
                lifeMin: 0.2,
                lifeMax: 0.45,
                shape: 'dot',
              });
            }
          }
          enemy.state = 'retreat';
          enemy.timer = 1.5;
          enemy.attackCd = Math.max(enemy.attackCd, 1.8);
        }
        break;
      }
      if (enemy.state === 'retreat') {
        enemy.timer -= dt;
        enemy.x -= Math.cos(ang) * speed * 1.7 * dt;
        enemy.y -= Math.sin(ang) * speed * 1.7 * dt;
        if (d >= 280 || enemy.timer <= 0) enemy.state = 'chase';
        break;
      }
      if (enemy.state === 'cast') {
        enemy.timer -= dt;
        if (enemy.timer <= 0) {
          const a = spreadShot(game, ang);
          game.spawnEnemyProjectile({
            kind: 'web',
            x: enemy.x + Math.cos(ang) * 20,
            y: enemy.y + Math.sin(ang) * 20 - 8,
            vx: Math.cos(a) * 280,
            vy: Math.sin(a) * 280,
            radius: 10,
            damage: enemy.damage * 0.8,
            color: '#eaf6ff',
            life: 3.8,
            stunDuration: 0.75,
            element: 'physical',
          });
          enemy.attackCd = 2.6;
          enemy.state = 'chase';
          // Даём шанс на прыжок, пока герой ещё не успел выпутаться из паутины.
          enemy.timer = 0.55;
        }
        break;
      }
      // Проверка прыжка на запутанного героя (30% при каждой возможности)
      enemy.timer -= dt;
      if (enemy.timer <= 0) {
        enemy.timer = 0.85;
        if (p.stunUntil > game.time && d < 500 && d > enemy.radius + p.radius + 8 && game.chanceForEnemy(0.3)) {
          enemy.state = 'leap';
          enemy.timer = 0.42;
          enemy.telegraph = 0.42;
          enemy.lockedAngle = ang;
          enemy.attackCd = Math.max(enemy.attackCd, 1.2);
          game.fx.ring(enemy.x, enemy.y, 38, 0.28, '#eaf6ff', 4);
          game.fx.burst(enemy.x, enemy.y, 8, {
            colors: ['#eaf6ff', '#9b7bff', '#ffffff'],
            speedMin: 30,
            speedMax: 120,
            sizeMin: 3,
            sizeMax: 6,
            lifeMin: 0.18,
            lifeMax: 0.35,
            shape: 'dot',
          });
          break;
        }
      }
      const orbit = Math.sin(enemy.seed * 2.7) >= 0 ? 1 : -1;
      if (d > 280) {
        approach(game, enemy, dt, speed);
      } else if (d < 185) {
        enemy.x -= Math.cos(ang) * speed * dt;
        enemy.y -= Math.sin(ang) * speed * dt;
      } else {
        const a = ang + (Math.PI / 2) * orbit;
        enemy.x += Math.cos(a) * speed * 0.6 * dt;
        enemy.y += Math.sin(a) * speed * 0.6 * dt;
      }
      if (enemy.attackCd <= 0 && d < 500) {
        enemy.state = 'cast';
        enemy.timer = 0.38;
        enemy.telegraph = 0.38;
      }
      break;
    }

    // ── Бомбер: подбегает и взрывается ───────────────────────────────────────
    case 'bomber': {
      if (enemy.state === 'fuse') {
        enemy.timer -= dt;
        if (enemy.timer <= 0) {
          game.scheduleEnemyBlast(enemy.x, enemy.y, 100, 0.06, enemy.baseDamage * 2.3, 'bomber', '#ff8a3d', 'fire');
          enemy.hp = 0;
        }
        break;
      }
      enemy.facing = ang;
      const waddle = 0.8 + Math.abs(Math.sin(enemy.animTime * 6 + enemy.seed)) * 0.4;
      approach(game, enemy, dt, speed * waddle);
      if (d < 82) {
        enemy.state = 'fuse';
        enemy.timer = 0.58;
        enemy.telegraph = 0.58;
        game.fx.ring(enemy.x, enemy.y, 44, 0.3, '#ff8a3d', 4);
      }
      break;
    }

    // ── Костяной пёс: прицел и рывок ─────────────────────────────────────────
    case 'hound': {
      if (enemy.state === 'windup') {
        enemy.timer -= dt;
        enemy.facing = enemy.lockedAngle ?? ang;
        if (enemy.timer <= 0) {
          enemy.state = 'dash';
          enemy.timer = 0.42;
          enemy.lockedAngle = ang;
          enemy.facing = ang;
          enemy.attackCd = 1.9;
          game.fx.burst(enemy.x, enemy.y + 10, 8, {
            colors: ['#e6ddc7', '#ff6b6b', '#ffffff'],
            speedMin: 30,
            speedMax: 130,
            sizeMin: 3,
            sizeMax: 6,
            lifeMin: 0.2,
            lifeMax: 0.4,
            shape: 'dot',
            angle: ang + Math.PI,
            spread: 1.2,
          });
        }
        break;
      }
      if (enemy.state === 'dash') {
        enemy.timer -= dt;
        const la = enemy.lockedAngle ?? ang;
        enemy.x += Math.cos(la) * 460 * slow * dt;
        enemy.y += Math.sin(la) * 460 * slow * dt;
        // Рывок пса наносит повышенный урон (160% базового)
        if (d < enemy.radius + p.radius + 4) {
          const dealt = game.damagePlayer(enemy.damage * 1.6, enemy.x, enemy.y, enemy.element, `enemy:${enemy.id}`);
          if (dealt > 0) {
            game.fx.burst(p.x, p.y, 10, {
              colors: ['#e6ddc7', '#ff6b6b', '#ffffff'],
              speedMin: 50,
              speedMax: 190,
              sizeMin: 3,
              sizeMax: 7,
              lifeMin: 0.2,
              lifeMax: 0.4,
              shape: 'spark',
            });
            game.addShake(4, 0.16);
          }
        }
        if (game.chanceForPlayer(0.5)) {
          game.fx.burst(enemy.x, enemy.y + 8, 1, {
            colors: ['#e6ddc7', '#ffe27a'],
            speedMin: 5,
            speedMax: 25,
            sizeMin: 4,
            sizeMax: 7,
            lifeMin: 0.18,
            lifeMax: 0.32,
            shape: 'dot',
            behind: true,
          });
        }
        if (enemy.timer <= 0) {
          enemy.state = 'recover';
          enemy.timer = 0.72;
        }
        break;
      }
      if (enemy.state === 'recover') {
        enemy.timer -= dt;
        if (enemy.timer <= 0) enemy.state = 'chase';
        break;
      }
      // chase
      enemy.facing = ang;
      const trot = 0.85 + Math.abs(Math.sin(enemy.animTime * 8 + enemy.seed)) * 0.35;
      approach(game, enemy, dt, speed * trot);
      if (d < 355 && enemy.attackCd <= 0) {
        enemy.state = 'windup';
        enemy.timer = 0.62;
        enemy.telegraph = 0.62;
        enemy.lockedAngle = ang;
        enemy.facing = ang;
      }
      break;
    }

    // ── Голем: медленный, с залпом осколков ──────────────────────────────────
    case 'golem': {
      enemy.facing = ang;
      if (enemy.state === 'slam') {
        enemy.timer -= dt;
        if (enemy.timer <= 0) {
          const count = 8;
          const offset = game.rng.angle();
          for (let i = 0; i < count; i++) {
            const a = offset + (i / count) * Math.PI * 2;
            game.spawnEnemyProjectile({
              kind: 'rock',
              x: enemy.x + Math.cos(a) * 22,
              y: enemy.y + Math.sin(a) * 22 - 10,
              vx: Math.cos(a) * 195,
              vy: Math.sin(a) * 195,
              radius: 11,
              damage: enemy.damage * 0.8,
              color: '#9aa7b5',
              life: 4.2,
            });
          }
          game.fx.ring(enemy.x, enemy.y, 92, 0.38, '#c2ccd8', 7);
          game.fx.burst(enemy.x, enemy.y + 10, 16, {
            colors: ['#9aa7b5', '#c2ccd8', '#7f8a98'],
            speedMin: 60,
            speedMax: 220,
            sizeMin: 4,
            sizeMax: 8,
            lifeMin: 0.3,
            lifeMax: 0.55,
            shape: 'dot',
            gravity: 60,
          });
          enemy.attackCd = 4.3;
          enemy.state = 'chase';
        }
        break;
      }
      const heavy = 0.85 + Math.abs(Math.sin(enemy.animTime * 3.2 + enemy.seed)) * 0.3;
      approach(game, enemy, dt, speed * heavy);
      if (enemy.attackCd <= 0 && d < 250) {
        enemy.state = 'slam';
        enemy.timer = 0.72;
        enemy.telegraph = 0.72;
      }
      break;
    }

    // ── Бес: кружит и кидает фаерболы ────────────────────────────────────────
    case 'imp': {
      enemy.facing = ang;
      if (enemy.state === 'cast') {
        enemy.timer -= dt;
        if (enemy.timer <= 0) {
          const aim = spreadShot(game, ang);
          game.spawnEnemyProjectile({
            kind: 'fireball',
            x: enemy.x + Math.cos(ang) * 18,
            y: enemy.y + Math.sin(ang) * 18 - 8,
            vx: Math.cos(aim) * 300,
            vy: Math.sin(aim) * 300,
            radius: 9,
            damage: enemy.damage * 1.15,
            color: '#ff8a3d',
            life: 4.4,
            element: 'fire',
          });
          enemy.attackCd = 1.95;
          enemy.state = 'chase';
        }
        break;
      }
      const orbit = Math.sin(enemy.seed * 4.3) >= 0 ? 1 : -1;
      if (d > 255) {
        approach(game, enemy, dt, speed);
      } else if (d < 165) {
        enemy.x -= Math.cos(ang) * speed * dt;
        enemy.y -= Math.sin(ang) * speed * dt;
      } else {
        const a = ang + (Math.PI / 2) * orbit;
        enemy.x += Math.cos(a) * speed * 0.8 * dt;
        enemy.y += Math.sin(a) * speed * 0.8 * dt;
      }
      if (enemy.attackCd <= 0 && d < 560) {
        enemy.state = 'cast';
        enemy.timer = 0.36;
        enemy.telegraph = 0.36;
      }
      break;
    }

    // ── Тыквенный рыцарь: щит по циклу ───────────────────────────────────────
    case 'pumpkin': {
      enemy.facing = ang;
      const wasUp = enemy.shieldUp;
      enemy.shieldUp = ((enemy.animTime + enemy.seed * 3.5) % 4.6) < 2.4;
      if (wasUp && !enemy.shieldUp) {
        game.fx.ring(enemy.x, enemy.y, 56, 0.28, '#9fe9ff', 3);
      }
      const march = 0.8 + Math.abs(Math.sin(enemy.animTime * 4.5 + enemy.seed)) * 0.3;
      approach(game, enemy, dt, speed * march * (enemy.shieldUp ? 0.82 : 1.12));
      break;
    }

    // ── Ворон-некромант: призывает мышей ─────────────────────────────────────
    case 'crow': {
      enemy.facing = ang;
      if (enemy.state === 'summon') {
        enemy.timer -= dt;
        if (enemy.timer <= 0) {
          if (game.aliveEnemies.length < 150) {
            for (let i = 0; i < 2; i++) {
              const sx = enemy.x + (i === 0 ? -1 : 1) * 36 + game.rng.range(-8, 8);
              const sy = enemy.y + game.rng.range(14, 34);
              game.spawnEnemy('bat', { x: sx, y: sy, summoned: true, fromSummon: true });
            }
            game.fx.ring(enemy.x, enemy.y, 74, 0.4, '#b18cff', 5);
            game.fx.burst(enemy.x, enemy.y, 12, {
              colors: ['#b18cff', '#6d4bd1', '#ff8fc7'],
              speedMin: 40,
              speedMax: 140,
              sizeMin: 3,
              sizeMax: 6,
              lifeMin: 0.25,
              lifeMax: 0.5,
              shape: 'dot',
            });
            enemy.attackCd = 5.6;
          } else {
            enemy.attackCd = 1.5;
          }
          enemy.state = 'chase';
        }
        break;
      }
      const orbit = Math.sin(enemy.seed * 5.1) >= 0 ? 1 : -1;
      if (d > 350) {
        approach(game, enemy, dt, speed);
      } else if (d < 265) {
        enemy.x -= Math.cos(ang) * speed * dt;
        enemy.y -= Math.sin(ang) * speed * dt;
      } else {
        const a = ang + (Math.PI / 2) * orbit;
        enemy.x += Math.cos(a) * speed * 0.55 * dt;
        enemy.y += Math.sin(a) * speed * 0.55 * dt;
      }
      if (enemy.attackCd <= 0 && d < 640) {
        enemy.state = 'summon';
        enemy.timer = 0.72;
        enemy.telegraph = 0.72;
      }
      break;
    }

    // ── Ледяной дух: веер льдинок ────────────────────────────────────────────
    case 'frost': {
      enemy.facing = ang;
      if (enemy.state === 'cast') {
        enemy.timer -= dt;
        if (enemy.timer <= 0) {
          const count = 5;
          const fanAim = spreadShot(game, ang);
          for (let i = 0; i < count; i++) {
            const a = fanAim + (i - (count - 1) / 2) * 0.19;
            game.spawnEnemyProjectile({
              kind: 'iceshard',
              x: enemy.x + Math.cos(a) * 20,
              y: enemy.y + Math.sin(a) * 20 - 8,
              vx: Math.cos(a) * 250,
              vy: Math.sin(a) * 250,
              radius: 8,
              damage: enemy.damage * 0.9,
              color: '#8fe0ff',
              life: 4.0,
              slowFactor: 0.65,
              slowDuration: 1.3,
              element: 'frost',
            });
          }
          game.fx.burst(enemy.x, enemy.y - 8, 10, {
            colors: ['#c9f5ff', '#8fe0ff', '#ffffff'],
            speedMin: 30,
            speedMax: 120,
            sizeMin: 3,
            sizeMax: 6,
            lifeMin: 0.2,
            lifeMax: 0.4,
            shape: 'star',
            angle: fanAim,
            spread: 1.0,
          });
          enemy.attackCd = 3.0;
          enemy.state = 'chase';
        }
        break;
      }
      const drift = 1 + Math.sin(enemy.animTime * 2.6 + enemy.seed) * 0.12;
      if (d > 300) {
        approach(game, enemy, dt, speed * drift);
      } else if (d < 215) {
        enemy.x -= Math.cos(ang) * speed * drift * dt;
        enemy.y -= Math.sin(ang) * speed * drift * dt;
      } else {
        const orbit = Math.sin(enemy.seed * 6.3) >= 0 ? 1 : -1;
        const a = ang + (Math.PI / 2) * orbit;
        enemy.x += Math.cos(a) * speed * 0.45 * dt;
        enemy.y += Math.sin(a) * speed * 0.45 * dt;
      }
      if (enemy.attackCd <= 0 && d < 540) {
        enemy.state = 'cast';
        enemy.timer = 0.48;
        enemy.telegraph = 0.48;
      }
      break;
    }

    // ── Пиявка-тень: ныряет и выныривает рядом ───────────────────────────────
    case 'leech': {
      if (enemy.state === 'submerge') {
        enemy.timer -= dt;
        enemy.intangible = true;
        if (enemy.timer <= 0) {
          // Выныриваем в 95–135 px от героя
          const a = game.rng.angle();
          const r = game.rng.range(95, 135);
          const b = game.playBounds;
          const nx = Math.max(b.minX, Math.min(b.maxX, p.x + Math.cos(a) * r));
          const ny = Math.max(b.minY, Math.min(b.maxY, p.y + Math.sin(a) * r));
          game.fx.ring(enemy.x, enemy.y, 36, 0.25, '#7b5bc9', 4);
          enemy.x = nx;
          enemy.y = ny;
          enemy.state = 'emerge';
          enemy.timer = 0.42;
          enemy.telegraph = 0.42;
          enemy.intangible = false;
          enemy.attackCd = 3.8;
          game.fx.ring(enemy.x, enemy.y, 50, 0.4, '#b18cff', 5);
          game.fx.burst(enemy.x, enemy.y, 10, {
            colors: ['#7b5bc9', '#2e1f5c', '#ff8fc7'],
            speedMin: 30,
            speedMax: 120,
            sizeMin: 3,
            sizeMax: 6,
            lifeMin: 0.2,
            lifeMax: 0.45,
            shape: 'dot',
          });
        }
        break;
      }
      if (enemy.state === 'emerge') {
        enemy.timer -= dt;
        if (enemy.timer <= 0) enemy.state = 'chase';
        break;
      }
      // chase: быстрый хищник
      enemy.facing = ang;
      const slither = Math.sin(enemy.animTime * 9 + enemy.seed) * 0.22;
      const a = ang + slither;
      enemy.x += Math.cos(a) * speed * dt;
      enemy.y += Math.sin(a) * speed * dt;
      if (enemy.attackCd <= 0 && d < 430) {
        enemy.state = 'submerge';
        enemy.timer = 0.52;
        enemy.intangible = true;
        game.fx.burst(enemy.x, enemy.y, 10, {
          colors: ['#7b5bc9', '#2e1f5c', '#b18cff'],
          speedMin: 30,
          speedMax: 120,
          sizeMin: 3,
          sizeMax: 6,
          lifeMin: 0.2,
          lifeMax: 0.45,
          shape: 'dot',
        });
      }
      break;
    }

    // ── Ведьмин огонёк: спираль и самонаводящиеся искры ──────────────────────
    case 'wisp': {
      enemy.facing = ang;
      if (enemy.state === 'cast') {
        enemy.timer -= dt;
        if (enemy.timer <= 0) {
          for (const spread of [-0.28, 0.28]) {
            const a = spreadShot(game, ang + spread);
            game.spawnEnemyProjectile({
              kind: 'hex',
              x: enemy.x + Math.cos(a) * 16,
              y: enemy.y + Math.sin(a) * 16 - 8,
              vx: Math.cos(a) * 195,
              vy: Math.sin(a) * 195,
              radius: 9,
              damage: enemy.damage * 0.9,
              color: '#ff8fc7',
              life: 3.4,
              homing: 1.9,
              element: 'storm',
            });
          }
          enemy.attackCd = 3.1;
          enemy.state = 'chase';
        }
        break;
      }
      const orbit = Math.sin(enemy.seed * 1.9) >= 0 ? 1 : -1;
      // Спиральное маневрирование: радиус плавно колеблется
      const desired = 230 + Math.sin(enemy.animTime * 1.7 + enemy.seed) * 60;
      if (d > desired + 45) {
        approach(game, enemy, dt, speed);
      } else if (d < desired - 45) {
        enemy.x -= Math.cos(ang) * speed * dt;
        enemy.y -= Math.sin(ang) * speed * dt;
      }
      const tangent = ang + (Math.PI / 2) * orbit;
      enemy.x += Math.cos(tangent) * speed * 0.95 * dt;
      enemy.y += Math.sin(tangent) * speed * 0.95 * dt;
      if (enemy.attackCd <= 0 && d < 600) {
        enemy.state = 'cast';
        enemy.timer = 0.4;
        enemy.telegraph = 0.4;
      }
      break;
    }
  }

  clampEnemyToArena(game, enemy);
}
