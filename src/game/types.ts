// ─────────────────────────────────────────────────────────────────────────────
//  СУМРАК — общие типы данных
// ─────────────────────────────────────────────────────────────────────────────

export type HeroId = 'iskra' | 'bum' | 'vyuga' | 'klyk' | 'molfar';

export type AttrId = 'power' | 'agility' | 'vitality' | 'arcana';

export type AbilityId =
  | 'heavy_shot'
  | 'double_shot'
  | 'shatter'
  | 'dash_charge'
  | 'bladestorm'
  | 'phantom_step'
  | 'second_wind'
  | 'thorn_armor'
  | 'phoenix'
  | 'star_magnet'
  | 'starfall'
  | 'eclipse';

export type ModeId = 'story' | 'endless';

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
export type AnyEnemyKind = EnemyKind | BossKind;

export type AttackType = 'bolt' | 'bomb' | 'shard' | 'slash' | 'chain';

export type GameState = 'idle' | 'running' | 'levelup' | 'paused' | 'victory' | 'defeat';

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
  | 'meteor';

export type ProjectileTeam = 'player' | 'enemy';

export type HazardKind = 'spore' | 'telegraph';

export type DelayedBlastSource = 'enemy' | 'bomber' | 'meteor' | 'shockwave' | 'phantom';

// ── Описания (статические данные) ────────────────────────────────────────────

export interface AbilityDef {
  id: AbilityId;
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
  thresholds: AbilityDef[];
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
  startAttrs: Record<AttrId, number>;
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
}

// ── Производные характеристики игрока ───────────────────────────────────────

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
  // Флаги способностей
  heavyShot: boolean;
  doubleShot: boolean;
  shatter: boolean;
  dashCharge: boolean;
  bladestorm: boolean;
  phantomStep: boolean;
  secondWind: boolean;
  thornArmor: boolean;
  phoenix: boolean;
  starMagnet: boolean;
  starfall: boolean;
  eclipse: boolean;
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
  starfallTimer: number;
  eclipseTimer: number;
  auraTimer: number;
  phoenixUsed: boolean;
  animTime: number;
  moving: boolean;
  slowUntil: number;
  slowFactor: number;
  pickupFlash: number;
  castFlash: number;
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
  boss?: BossState;
  hpScale: number;
  /** Зафиксированное направление рывка (пёс, босс) */
  lockedAngle?: number;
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

export interface GameEvents {
  levelup: LevelUpPayload;
  levelupResolved: { level: number; remaining: number };
  ability: AbilityUnlockPayload;
  banner: BannerPayload;
  bossSpawn: BossSpawnPayload;
  bossDefeated: { loop: number };
  victory: RunStats;
  defeat: RunStats;
  stateChanged: GameState;
}

export interface RunOptions {
  heroId: HeroId;
  mode: ModeId;
  seed?: number;
}
