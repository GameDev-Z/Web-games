// ─────────────────────────────────────────────────────────────────────────────
//  СУМРАК — общие типы данных
// ─────────────────────────────────────────────────────────────────────────────

export type HeroId = 'iskra' | 'bum' | 'vyuga' | 'klyk' | 'molfar';

export type AttrId = 'power' | 'agility' | 'vitality' | 'arcana' | 'element' | 'resilience' | 'luck';

/** Все семь атрибутов открывают уникальные способности героя на 3 / 6 / 10. */
export type CoreAttrId = AttrId;

/** Стихии: физический урон и 4 стихийных типа. */
export type ElementId = 'physical' | 'fire' | 'frost' | 'storm' | 'poison';

/** Идентификатор геройской способности: `hero:attr:threshold` (например, `iskra:power:3`). */
export type AbilityId = string;

export type ArtifactId =
  | 'ember'
  | 'frost_vein'
  | 'lightning_rod'
  | 'venom_vial'
  | 'hunter_fang'
  | 'giant_heart'
  | 'wind_feather'
  | 'raven_claw'
  | 'hourglass'
  | 'star_lens'
  | 'blood_chalice'
  | 'wanderer_magnet'
  | 'burn_wick'
  | 'toxic_sac'
  | 'pyre'
  | 'venom_gland'
  | 'plague_idol'
  | 'solar_flare'
  | 'lucky_coin'
  | 'mirror_shield'
  | 'flame_heart'
  | 'frost_beads'
  | 'storm_horseshoe'
  | 'toxic_tooth'
  | 'second_heart'
  | 'experience_book';

export type ArtifactRarity = 'rare' | 'epic' | 'legendary';

export interface ArtifactDef {
  id: ArtifactId;
  name: string;
  /** Эмодзи-иконка для UI и всплывающих уведомлений */
  icon: string;
  color: string;
  /** Редкость для величия карточек выбора */
  rarity: ArtifactRarity;
  /** Короткая тематическая категория («Пламя», «Ветер», «Жизнь»...) */
  category: string;
  description: string;
  flavor: string;
}

export type ModeId = 'story' | 'endless' | 'debug';

export type EnemyKind =
  | 'slime'
  | 'bat'
  | 'mushroom'
  | 'skeleton'
  | 'ghost'
  | 'spider'
  | 'bomber'
  | 'hound'
  | 'golem'
  | 'imp'
  | 'pumpkin'
  | 'crow'
  | 'frost'
  | 'leech'
  | 'wisp';

export type BossKind = 'boss';
export type MiniBossKind = 'slime_king' | 'bone_baron' | 'frost_queen';
export type AnyEnemyKind = EnemyKind | BossKind | MiniBossKind;

export type AttackType = 'bolt' | 'bomb' | 'shard' | 'slash' | 'chain';

export type GameState = 'idle' | 'running' | 'levelup' | 'artifact' | 'infusion' | 'paused' | 'victory' | 'defeat';

export type ProjectileKind =
  | 'bolt'
  | 'blade'
  | 'bomb'
  | 'shard'
  | 'arrow'
  | 'web'
  | 'fireball'
  | 'rock'
  | 'iceshard'
  | 'hex'
  | 'orb'
  | 'boss_orb'
  | 'meteor'
  | 'crescent';

export type ProjectileTeam = 'player' | 'enemy';

export type HazardKind = 'spore' | 'telegraph' | 'poison_cloud';

export type DelayedBlastSource =
  | 'enemy'
  | 'bomber'
  | 'meteor'
  | 'shockwave'
  | 'phantom'
  | 'bomb'
  | 'miniboss'
  | 'icicle'
  | 'talisman'
  | 'talisman_extra';

// ── Описания (статические данные) ────────────────────────────────────────────

export interface AbilityDef {
  id: AbilityId;
  hero: HeroId;
  attr: AttrId;
  threshold: number;
  name: string;
  short: string;
  description: string;
  /** Короткий символ для UI-иконки */
  icon: string;
}

export interface AttrDef {
  id: AttrId;
  name: string;
  short: string;
  tagline: string;
  perPoint: string;
  icon: string;
  color: string;
  /** Пороги способностей: 3, 6, 10 */
  thresholds: number[];
}

export interface HeroDef {
  id: HeroId;
  name: string;
  title: string;
  role: string;
  /** 1..3 — насколько сложно играть */
  difficulty: number;
  weaponName: string;
  weaponDesc: string;
  passiveName: string;
  passiveDesc: string;
  attackType: AttackType;
  baseHp: number;
  moveSpeed: number;
  attackInterval: number;
  attackDamage: number;
  /** Скорость снаряда (болт/осколок), px/с */
  projectileSpeed?: number;
  /** Радиус взрыва бомбы Бума (до множителя области) */
  bombRadius?: number;
  /** Время полёта бомбы, с */
  bombFlightTime?: number;
  /** Дальность серпа Клыка */
  meleeRange?: number;
  /** Угол серпа Клыка, рад */
  meleeArc?: number;
  /** Параметры цепи Мольфара */
  chainJumps?: number;
  chainRange?: number;
  chainJumpRange?: number;
  chainFalloff?: number;
  /** Шанс крита Искры */
  critChance?: number;
  /** Базовая перезарядка рывка, с (по умолчанию 2.2) */
  dashCooldown?: number;
  startAttrs: Record<AttrId, number>;
  /**
   * Врождённая стихия оружия. У немагов — physical (обычный урон),
   * стихии подключаются способностями атрибута «Стихия».
   */
  element: ElementId;
  elementName: string;
  elementColor: string;
  colors: {
    primary: string;
    secondary: string;
    accent: string;
    ui: string;
  };
  /** Короткие метки для карточки героя */
  tags: string[];
}

export interface EnemyDef {
  kind: AnyEnemyKind;
  name: string;
  title: string;
  description: string;
  /** Что отличает этого врага от остальных */
  feature: string;
  /** 1..5 */
  threat: number;
  /** Номер волны в сюжете, где впервые появляется (1..12) */
  unlockWave: number;
  radius: number;
  hp: number;
  speed: number;
  damage: number;
  xp: number;
  /** Стоимость спавна в «энергии волны» */
  cost: number;
  color: string;
  isBoss?: boolean;
  isMiniboss?: boolean;
  /** Стихия контактных атак и снарядов по умолчанию */
  element: ElementId;
  /** Сопротивления стихиям: -0.3 = уязвимость +30%, 0.8 = сопротивление 80% */
  resist?: Partial<Record<ElementId, number>>;
  /** Полный иммунитет к урону ядом (скилеты, призраки, тыквенные рыцари) */
  poisonImmune?: boolean;
}

// ── Производные характеристики игрока ───────────────────────────────────────

export interface SplashSpec {
  radius: number;
  frac: number;
}

export interface AuraSpec {
  radius: number;
  /** Базовый урон в секунду (до множителей) */
  dps: number;
  element: ElementId;
  color: string;
  slowFactor?: number;
  slowDuration?: number;
}

export interface PeriodicStrikeSpec {
  interval: number;
  radius: number;
  /** Базовый урон (до множителей) */
  damage: number;
  element: ElementId;
  count: number;
  color: string;
  kind: 'stars' | 'mortar' | 'comet' | 'meteor';
  slowFactor?: number;
  slowDuration?: number;
}

export interface PeriodicNovaSpec {
  interval: number;
  radius: number;
  damage: number;
  element: ElementId;
  color: string;
  kind: 'fire' | 'frost' | 'storm' | 'howl' | 'blood_moon';
  slowFactor?: number;
  slowDuration?: number;
  stunDuration?: number;
}

export type SupportPulseKind = 'barrier' | 'slowNova' | 'stunNova' | 'cleanse' | 'heal' | 'gift' | 'haste' | 'jackpot';

/** Периодический поддерживающий импульс (не наносит прямого урона). */
export interface SupportPulseSpec {
  id: string;
  kind: SupportPulseKind;
  interval: number;
  /** Доля макс. HP для щита/лечения/подарка */
  amount?: number;
  radius?: number;
  duration?: number;
  /** Множитель ускорения / замедления */
  factor?: number;
  /** Сколько целей максимум (для оглушающей волны) */
  targets?: number;
  color: string;
  label: string;
}

/** Данные для кружка перезарядки способности/артефакта в HUD. */
export interface CooldownIndicator {
  id: string;
  kind: 'ability' | 'artifact';
  name: string;
  icon: string;
  color: string;
  /** Оставшееся время перезарядки, с (0 — готово) */
  remaining: number;
  /** Полная длительность перезарядки, с */
  total: number;
  ready: boolean;
}

export interface DerivedStats {
  maxHp: number;
  damageMult: number;
  moveSpeed: number;
  attackSpeedMult: number;
  areaMult: number;
  pickupRadius: number;
  xpMult: number;
  abilityMult: number;
  regen: number;
  damageTakenMult: number;
  /** Сопротивление стихийному урону (0..0.8) */
  elementResist: number;
  /** Множители урона по стихиям (включая стихию героя и артефакты) */
  elementMult: Record<ElementId, number>;
  /** Стихии, добавленные к оружию способностями атрибута «Стихия» (30% урона каждая) */
  weaponInfusions: ElementId[];
  /** Искра: уровни стихийных частей оружия (0..2) */
  iskraFireInfusionLevel: number;
  iskraStormInfusionLevel: number;
  iskraPoisonInfusionLevel: number;
  /** Увеличение длительности горения/яда/шока/замедления (доля) */
  statusDurationBonus: number;
  /** Оглушение врагов взрывами бомб, с */
  bombStunDuration: number;
  /** Шанс и длительность оглушения при попадании оружием */
  weaponStunChance: number;
  weaponStunDuration: number;
  /** Снижение длительности/силы замедления и оцепенения (0..0.75) */
  statusResist: number;
  /** Периодические поддерживающие импульсы (Стойкость / Удача / Стихия) */
  supportPulses: SupportPulseSpec[];
  /** Постоянная аура холода: замедляет врагов рядом, не нанося урона */
  chillAura: { radius: number; factor: number; color: string } | null;
  critChance: number;
  critMult: number;
  extraProjectiles: number;
  pierce: number;
  knockbackMult: number;
  splash: SplashSpec | null;
  meleeRangeMult: number;
  meleeArcMult: number;
  chainJumpsBonus: number;
  chainStunAll: number;
  slashWave: boolean;
  dashCharges: number;
  dashCooldownMult: number;
  /** Множитель длины рывка (Ловкость 3 Мольфара) */
  dashDistanceMult: number;
  /** Расширенная неуязвимость после рывка (Ловкость 10 Искры) */
  phantomDash: boolean;
  /** Круговой залп болтов при рывке: 0 / 8 / 16 (Искра, Ловкость 6/10) */
  dashRingShots: number;
  /** Бомбы при рывке: 0 — нет, 1 — на месте старта, 3 — треугольником (Бум, Ловкость 6/10) */
  dashBombCount: number;
  /** Морозный конус за спиной при рывке (Вьюга, Ловкость 6) */
  dashFrostCone: boolean;
  /** Число льдинок вдоль траектории рывка (Вьюга, Ловкость 10) */
  dashIcicleCount: number;
  /** Урон автоатаки всем врагам, через которых прошёл рывок (Клык, Ловкость 6) */
  dashSlashThrough: boolean;
  /** Усиленный взмах перед рывком (Клык, Ловкость 10) */
  dashSlashEmpowered: boolean;
  /** Талисман молнии на месте старта рывка (Мольфар, Ловкость 6) */
  dashTalisman: boolean;
  /** Дополнительные молнии вокруг талисмана (Мольфар, Ловкость 10) */
  dashTalismanEchoes: number;
  aura: AuraSpec | null;
  periodicStrike: PeriodicStrikeSpec | null;
  periodicNova: PeriodicNovaSpec | null;
  /** Искра, Магия 3: шанс выпустить дополнительную пулю */
  iskraDoubleShotChance: number;
  /** Искра, Магия 6: каждая N-я пуля усилена (скорость/урон ×1.5, бесконечное пробивание) */
  iskraEmpoweredShotEvery: number;
  iskraEmpoweredShotSpeedMult: number;
  iskraEmpoweredShotDamageMult: number;
  /** Устаревшие поля (оставлены для совместимости, эффект отключён) */
  iskraCritExplosion: boolean;
  iskraCritExplosionFrac: number;
  iskraCritExplosionRadius: number;
  /** Искра, Магия 10: шанс и доля макс. HP дополнительного урона по цели с полным здоровьем */
  iskraFullHpBonusChance: number;
  iskraFullHpBonusPct: number;
  /** Бум, Магия 3: множитель дальности атаки */
  bombAttackRangeMult: number;
  /** Бум, Магия 6: мина */
  bumMineInterval: number;
  bumMineDamageMult: number;
  bumMineTriggerRadius: number;
  bumMineBlastRadius: number;
  /** Бум, Магия 10: машина вместо рывка */
  bumCarUnlocked: boolean;
  bumCarCooldown: number;
  /** Вьюга, Магия 3: замедление усиливает ледяной урон */
  vyugaFrostSlowAmp: boolean;
  /** Вьюга, Магия 6: метель вокруг героя */
  vyugaBlizzard: boolean;
  vyugaBlizzardRadius: number;
  vyugaBlizzardDamage: number;
  vyugaBlizzardSlowBonus: number;
  /** Вьюга, Магия 10: превращение замедленных врагов в лёд */
  vyugaFreeze: boolean;
  /** Клык, Магия 6/10: метки и теневые копии */
  klykMarkInterval: number;
  klykMaxMarks: number;
  /** Мольфар: пассивный урон на дистанции и грозовые тучи */
  molfarDistanceMaxMult: number;
  molfarStormCloudInterval: number;
  molfarStormCloudAttacks: number;
  molfarStormCloudFollow: boolean;
  bombRadiusMult: number;
  bombDoubleBlast: boolean;
  pickupHeal: number;
  lifesteal: number;
  slowPower: number;
  phoenix: boolean;
  /** Искра, Живучесть 6: критические попадания замедляют цель */
  iskraCritSlow: boolean;
  /** Искра, Живучесть 10: критические попадания восстанавливают здоровье */
  iskraCritHeal: boolean;
  /** Искра, Удача 3: шанс выпадения сердечка с врага */
  iskraHeartDropChance: number;
  /** Искра, Удача 10: все проверки шанса выполняются дважды в пользу игрока */
  iskraLuckyDoubleRoll: boolean;
  // Поля, подключаемые артефактами (ветка artifacts)
  executeThreshold: number;
  executeBonus: number;
  contactThorns: number;
  stormHorseshoe: boolean;
  flameHeart: boolean;
  frostBeads: boolean;
  toxicTooth: boolean;
  secondHeart: boolean;
  /** Множитель перезарядок способностей, артефактов и рывка («Песочные часы») */
  cooldownMult: number;
  /** Дополнительный процент максимального HP цели от ударов оружием («Клык охотника») */
  weaponMaxHpPct: number;
  /** Добавка к длительности горения в секундах («Тлеющий фитиль») */
  burnDurationBonus: number;
  /** Доля урона, вызвавшего горение, в секунду («Погребальный костёр») */
  burnTriggerRatio: number;
  /** Весь урон горения наносится мгновенно («Солнечное пламя») */
  instantBurn: boolean;
  /** Добавка к длительности яда (доля) («Ядовитая железа») */
  poisonDurationBonus: number;
  /** Множитель интервала тиков яда: меньше — быстрее («Змеиная железа») */
  poisonTickIntervalMult: number;
  /** Доля максимального HP врага за каждый тик яда («Ядовитый клык») */
  poisonMaxHpTickPct: number;
  /** Яд складывается от каждого попадания («Змеиный идол») */
  poisonStacking: boolean;
}

// ── Сущности во время забега ─────────────────────────────────────────────────

export interface PlayerState {
  heroId: HeroId;
  x: number;
  y: number;
  radius: number;
  hp: number;
  level: number;
  xp: number;
  xpToNext: number;
  pendingLevelUps: number;
  attrs: Record<AttrId, number>;
  facing: number;
  aim: number;
  attackTimer: number;
  dashCharges: number;
  maxDashCharges: number;
  dashRecharge: number;
  dashTime: number;
  dashDirX: number;
  dashDirY: number;
  invuln: number;
  hitFlash: number;
  attackCounter: number;
  /** Всего выстрелов-болтов сделано (пассивка Искры: +1% крит. урона за каждые 50) */
  shotsFired: number;
  starfallTimer: number;
  eclipseTimer: number;
  auraTimer: number;
  phoenixUsed: boolean;
  animTime: number;
  moving: boolean;
  slowUntil: number;
  slowFactor: number;
  /** Оцепенение от паутины: до этого времени герой не может двигаться и делать рывок */
  stunUntil: number;
  /** Отравление героя (прыжок паука): периодический урон до этого времени */
  poisonUntil: number;
  poisonDps: number;
  poisonTick: number;
  pickupFlash: number;
  castFlash: number;
  /** Собранные артефакты (уникальные) */
  artifacts: ArtifactId[];
  /** Выбранные стихийные части оружия на порогах Стихии 3/6/10 (для немагов) */
  infusionChoices: Partial<Record<number, ElementId>>;
  /** Использовано ли возрождение артефакта «Второе сердце» */
  secondHeartUsed: boolean;
  /** Момент, когда снова сработает «Пламенное сердце» */
  flameHeartReadyAt: number;
  /** Таймер периодической «Ледяных чёток» */
  frostBeadsTimer: number;
  /** Таймеры поддерживающих импульсов (щиты, волны, подарки) по id способности */
  pulseTimers: Record<string, number>;
  /** Суммарный щит (поглощает урон до HP): обычные барьеры + «Стылая кровь» */
  barrierHp: number;
  /** Максимум обычного барьера (щиты способностей и джекпота) */
  barrierMax: number;
  barrierFlash: number;
  /** Часть щита от особенности Вьюги «Стылая кровь» (тает и ограничена 200% HP) */
  coldShieldHp: number;
  /** Временное ускорение от способностей Удачи */
  hasteUntil: number;
  hasteFactor: number;
  /** Таймеры новых способностей Магии */
  bumMineTimer: number;
  bumCarReadyAt: number;
  blizzardTimer: number;
  klykMarkTimer: number;
  molfarCloudTimer: number;
  /** Импульс отбрасывания игрока (например, взрыв мины Бума) */
  knockVx: number;
  knockVy: number;
  /**
   * Недавние источники урона: каждая уникальная сущность (враг, снаряд,
   * взрыв, облако) не может ранить героя повторно в течение 0,5 с.
   */
  damageSources: Array<{ id: string; until: number }>;
}

export type BossMode = 'intro' | 'idle' | 'windup' | 'charge' | 'burst' | 'spiral' | 'summon' | 'recover';

export interface BossState {
  phase: 1 | 2;
  mode: BossMode;
  modeTimer: number;
  attackIndex: number;
  chargeX: number;
  chargeY: number;
  burstLeft: number;
  burstAngle: number;
  spiralLeft: number;
  spiralAngle: number;
  summonCooldown: number;
  loop: number;
  enragedShown: boolean;
  pending: 'burst' | 'charge' | 'summon' | 'spiral' | null;
}

/** Состояние ИИ минибосса (ветка minibosses). */
export interface MiniBossState {
  mode: 'intro' | 'idle' | 'windup' | 'cast' | 'dash' | 'blink' | 'slam' | 'recover';
  timer: number;
  attackIndex: number;
  targetX: number;
  targetY: number;
  burstLeft: number;
  pending: 'slam' | 'spit' | 'volley' | 'summon' | 'charge' | 'fan' | 'nova' | 'blink' | null;
}

export interface Enemy {
  id: number;
  kind: AnyEnemyKind;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  baseDamage: number;
  xp: number;
  facing: number;
  animTime: number;
  state: string;
  timer: number;
  attackCd: number;
  hitFlash: number;
  slowUntil: number;
  slowFactor: number;
  stunUntil: number;
  knockVx: number;
  knockVy: number;
  /** Маленькая копия (например, слизень после деления) */
  mini: boolean;
  summoned: boolean;
  intangible: boolean;
  shieldUp: boolean;
  telegraph: number;
  seed: number;
  isBoss: boolean;
  isMiniboss: boolean;
  boss?: BossState;
  miniState?: MiniBossState;
  hpScale: number;
  /** Зафиксированное направление рывка (пёс, босс) */
  lockedAngle?: number;
  /** Стихия и сопротивления врага */
  element: ElementId;
  resist: Partial<Record<ElementId, number>>;
  /** Полный иммунитет к урону ядом */
  poisonImmune: boolean;
  /** Горение (огонь) */
  burnUntil: number;
  burnDps: number;
  /** Дополнительный урон в секунду от «Погребального костра» (доля урона, вызвавшего поджог) */
  burnTriggerDps: number;
  burnTick: number;
  /** Отравление (яд) */
  poisonUntil: number;
  poisonDps: number;
  poisonTick: number;
  /** Шок (гроза): +12% получаемого урона */
  shockUntil: number;
  /** Непрерывное время под замедлением (Вьюга, Магия 10) */
  slowElapsed: number;
  /** Заморозка в ледяной кристалл до этого времени */
  frozenUntil: number;
  /** Метка Клыка (Магия 6/10) */
  klykMarked: boolean;
}

/** Мина Бума (Магия 6). */
export interface BumMine {
  id: number;
  x: number;
  y: number;
  triggerRadius: number;
  blastRadius: number;
  damage: number;
}

/** Машина Бума (Магия 10). */
export interface BumCar {
  id: number;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  life: number;
  maxLife: number;
  driverInside: boolean;
}

/** Грозовая туча Мольфара (Магия 6/10). */
export interface StormCloud {
  id: number;
  x: number;
  y: number;
  timer: number;
  attacksLeft: number;
  follow: boolean;
  radius: number;
}

/** Теневая копия Клыка (Магия 6/10). */
export interface KlykShadow {
  id: number;
  x: number;
  y: number;
  angle: number;
  timer: number;
  maxTimer: number;
  enemyId: number;
  attacked: boolean;
}

/** Красная линия, оставленная рывком Клыка (Ловкость 6) до разрыва через 0,3 с. */
export interface KlykDashLine {
  id: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Радиус коллизии (равен радиусу автоатаки Клыка) */
  radius: number;
  phase: 'dash' | 'fuse';
  /** Оставшееся время до разрыва после окончания рывка */
  timer: number;
}

/** Ледяная копия Вьюги, оставленная на месте рывка. */
export interface IceClone {
  id: number;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  damage: number;
  tauntRadius: number;
}

export interface LobData {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  arc: number;
}

export interface Projectile {
  id: number;
  team: ProjectileTeam;
  kind: ProjectileKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  color: string;
  pierce: number;
  bounce: number;
  hitIds: Set<number>;
  crit: boolean;
  /** Усиленная пуля Искры (каждая 5-я): 1.5× скорость/урон и бесконечное пробивание */
  empowered?: boolean;
  fromHero: boolean;
  knockback: number;
  slowFactor?: number;
  slowDuration?: number;
  stunDuration?: number;
  splashOnHit?: boolean;
  homing?: number;
  wobble?: number;
  seed: number;
  lob?: LobData;
  source?: 'weapon' | 'bladestorm' | 'shatter' | 'phantom';
  /** Стихия снаряда (по умолчанию — стихия героя для геройских, physical для вражеских) */
  element: ElementId;
  /** Дополнительные стихии оружия (из способностей атрибута «Стихия») */
  infusions?: ElementId[];
}

/** Неподвижная куча костей, оставшаяся от скелета. Растоптать или собраться обратно. */
export interface BonePile {
  id: number;
  x: number;
  y: number;
  timer: number;
  maxTimer: number;
  xp: number;
  hpMult: number;
  damageMult: number;
  seed: number;
  /** Был ли скелет отравлен (для артефакта «Ядовитый клык») */
  wasPoisoned: boolean;
}

export interface Pickup {
  id: number;
  x: number;
  y: number;
  value: number;
  radius: number;
  vx: number;
  vy: number;
  magnet: boolean;
  anim: number;
  seed: number;
  heal: number;
  /** Если true — это выпавшая с минибосса реликвия, дающая выбор артефакта */
  artifactReward?: boolean;
}

export interface Hazard {
  id: number;
  kind: HazardKind;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  damagePerSec: number;
  tickTimer: number;
  color: string;
  element: ElementId;
}

export interface DelayedBlast {
  id: number;
  source: DelayedBlastSource;
  x: number;
  y: number;
  radius: number;
  delay: number;
  maxDelay: number;
  damage: number;
  color: string;
  fromHero: boolean;
  slowFactor?: number;
  slowDuration?: number;
  stunDuration?: number;
  element?: ElementId;
  infusions?: ElementId[];
  /** Талисман Мольфара: сколько дополнительных молний призвать после основного удара */
  echoCount?: number;
  echoDamage?: number;
  echoRadius?: number;
  echoSpread?: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  shape: 'dot' | 'spark' | 'star' | 'ring' | 'leaf';
  gravity: number;
  drag: number;
  rotation: number;
  vr: number;
  behind: boolean;
}

export interface FloatingText {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  size: number;
  crit: boolean;
}

export interface RingFx {
  x: number;
  y: number;
  startRadius: number;
  endRadius: number;
  life: number;
  maxLife: number;
  color: string;
  width: number;
  fill: boolean;
}

/** Расходящаяся от героя волна в форме конуса (не шире полуокружности). */
export interface ConeWaveFx {
  x: number;
  y: number;
  angle: number;
  arc: number;
  endRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface LightningFx {
  points: Vec[];
  life: number;
  maxLife: number;
  color: string;
  width: number;
}

export interface SlashFx {
  x: number;
  y: number;
  angle: number;
  range: number;
  arc: number;
  life: number;
  maxLife: number;
  color: string;
  dir: 1 | -1;
}

export interface Vec {
  x: number;
  y: number;
}

// ── События и итоги ──────────────────────────────────────────────────────────

export interface RunStats {
  heroId: HeroId;
  mode: ModeId;
  victory: boolean;
  time: number;
  kills: number;
  level: number;
  wave: number;
  bossKills: number;
  damageDealt: number;
  damageTaken: number;
  score: number;
  abilities: AbilityId[];
  attrs: Record<AttrId, number>;
  artifacts: ArtifactId[];
}

export interface LevelUpPayload {
  level: number;
  choices: AttrId[];
}

export interface AbilityUnlockPayload {
  ability: AbilityDef;
}

export interface BannerPayload {
  title: string;
  subtitle?: string;
  tone?: 'info' | 'warn' | 'boss' | 'good';
  duration?: number;
}

export interface BossSpawnPayload {
  name: string;
  subtitle: string;
  isLoop: boolean;
  loop: number;
}

export interface ArtifactGrantedPayload {
  /** null — все 20 артефактов уже собраны, начислена компенсация */
  artifact: ArtifactDef | null;
  source: 'level' | 'miniboss' | 'overflow';
  count: number;
}

export interface ArtifactChoicePayload {
  choices: ArtifactId[];
  source: 'level' | 'miniboss';
  /** Сколько артефактов уже собрано до выбора */
  count: number;
  /** Всего артефактов в коллекции (20) */
  total: number;
  /** Текущая сила артефактов (Удача + «Счастливая монетка») */
  power: number;
  /** Сколько рероллов осталось в забеге */
  rerollsLeft: number;
  /** Можно ли сейчас перевыбрать карточки */
  canReroll: boolean;
  /** true, если окно открыто после реролла */
  rerolled: boolean;
}

export interface InfusionChoicePayload {
  threshold: number;
  ability: AbilityDef;
  choices: ElementId[];
  /** Сколько раз уже выбрана каждая стихия (для отображения уровня) */
  infusionLevels?: Partial<Record<ElementId, number>>;
}

export interface GameEvents {
  levelup: LevelUpPayload;
  levelupResolved: { level: number; remaining: number };
  ability: AbilityUnlockPayload;
  banner: BannerPayload;
  bossSpawn: BossSpawnPayload;
  bossDefeated: { loop: number };
  artifact: ArtifactGrantedPayload;
  artifactChoice: ArtifactChoicePayload;
  artifactResolved: { remaining: number };
  infusionChoice: InfusionChoicePayload;
  infusionResolved: { threshold: number; element: ElementId };
  rerollGained: { total: number };
  victory: RunStats;
  defeat: RunStats;
  stateChanged: GameState;
}

export interface RunOptions {
  heroId: HeroId;
  mode: ModeId;
  seed?: number;
}
