import {
  ARENA_CX,
  ARENA_CY,
  ATTR_MAX,
  COLORS,
  ISKRA_CRIT_DAMAGE_BONUS,
  ISKRA_CRIT_SHOTS_STEP,
  ELEMENT_IDS,
  ELEMENTS,
  ENDLESS_BOSS_INTERVAL,
  FIXED_DT,
  LEVEL_CAP,
  MAX_FRAME_DT,
  MINIBOSS_INTERVAL,
  PLAY_MAX_X,
  PLAY_MAX_Y,
  PLAY_MIN_X,
  PLAY_MIN_Y,
  STORY_BOSS_TIME,
  STORY_WAVE_COUNT,
  WAVE_DURATION,
  clampConeArc,
} from './constants';
import { Camera } from './camera';
import { getHero } from './heroes';
import { Input } from './input';
import { FxSystem } from './render/fx';
import { BackgroundRenderer } from './render/background';
import { drawHeroArt } from './render/heroArt';
import {
  Ctx,
  circlePath,
  drawStar,
  fillCircle,
  fillEllipse,
  fillRoundRect,
  glow,
  groundShadow,
  highlight,
  inkLine,
  outlinedText,
  drawHeart,
} from './render/primitives';
import { angleDiff, clamp, lerp, RNG } from './rng';
import { drawEnemyArt } from './render/enemyArt';
import { deriveStats, getNewlyUnlockedAbilities, getUnlockedAbilityIds, rollLevelUpChoices, xpRequired, allAttrsMaxed, vyugaColdBloodDecayFraction } from './upgrades';
import { HERO_ABILITY_MAP } from './heroAbilities';
import type { ArtifactId, BonePile, ElementId } from './types';
import type {
  AnyEnemyKind,
  AttrId,
  BossSpawnPayload,
  BumCar,
  BumMine,
  KlykShadow,
  StormCloud,
  CooldownIndicator,
  DelayedBlast,
  DerivedStats,
  Enemy,
  FloatingText,
  GameEvents,
  GameState,
  HeroDef,
  HeroId,
  IceClone,
  KlykDashLine,
  LevelUpPayload,
  MiniBossKind,
  ModeId,
  EnemyKind,
  SupportPulseSpec,
  Hazard,
  Pickup,
  PlayerState,
  Projectile,
  ProjectileKind,
  RunOptions,
  RunStats,
  Vec,
} from './types';
import { getEnemyDef, createEnemy, updateEnemyAI, handleEnemyDeath, BOSS_DEF, ENEMY_DEFS, MINIBOSS_DEFS } from './enemies';
import { ARTIFACT_LIST, artifactChoices, artifactPotency, getArtifact } from './artifacts';
import { bossChargeTarget } from './bossAI';
import { clampDebugAttr, DEBUG_GROUP_TOTAL_LIMIT, DEBUG_MODE_AVAILABLE, isValidEnemyKind } from './debug';
import {
  MINIBOSS_ROTATION,
  STORY_WAVES,
  enemyScaling,
  endlessBossScaling,
  minibossScaling,
  minibossOrderForSeed,
  getWaveDef,
  newKindsOnWave,
  scaleEarlySpiderWeights,
  stepWaveSpawnBudget,
  storyTimeLeft,
} from './modes';
import type { WaveSpawnBudget } from './modes';

function uniqueFirstElement(infusions: ElementId[] | undefined): ElementId {
  return infusions?.find((e) => e !== 'physical') ?? 'physical';
}

function infusionsColor(infusions: ElementId[] | undefined, fallback: string): string {
  const first = infusions?.find((e) => e !== 'physical');
  return first ? ELEMENTS[first].color : fallback;
}

const INFUSION_DAMAGE_FRACTION = 0.3;

// Параметры рывка и способностей Ловкости
const DASH_DURATION = 0.17;
/** Базовая дистанция рывка увеличена в 1,5 раза относительно прежних 3.5 */
const DASH_SPEED_MULT = 3.5 * 1.5;
const BUM_DASH_TRIANGLE_RADIUS = 95;
const BUM_DASH_BOMB_DURATION = 2.0;
const BUM_DASH_BOMB_RADIUS_MULT = 1.5;
const VYUGA_CONE_RADIUS_MULT = 1.5;
const VYUGA_CONE_ARC = clampConeArc(Math.PI / 2);
const VYUGA_CONE_DAMAGE_MULT = 1.6;
const VYUGA_ICICLE_FIRST_DELAY = 0.1;
const VYUGA_ICICLE_STEP = 0.1;
const VYUGA_ICICLE_RADIUS = 70;
const VYUGA_ICICLE_DAMAGE_MULT = 0.8;
const KLYK_DASH_SLASH_DAMAGE_MULT = 1.5;
const KLYK_DASH_SLASH_RANGE_MULT = 2;
const KLYK_DASH_LINE_FUSE = 0.3;
const MOLFAR_TALISMAN_DELAY = 1;
const MOLFAR_TALISMAN_RADIUS = 100;
const MOLFAR_TALISMAN_DAMAGE_MULT = 1.6;
const MOLFAR_ECHO_INTERVAL = 0.05;
const MOLFAR_ECHO_DAMAGE_FRAC = 0.33;
const MOLFAR_ECHO_SPREAD = 85;
const MOLFAR_ECHO_RADIUS = 60;
const MOLFAR_DISTANCE_DAMAGE_RANGE = 800;

interface RingShotQueue {
  timer: number;
  interval: number;
  fired: number;
  total: number;
  startAngle: number;
}

function distanceToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

interface Firefly {
  x: number;
  y: number;
  phase: number;
  speed: number;
  radius: number;
  color: string;
  driftX: number;
  driftY: number;
  baseX: number;
  baseY: number;
}

interface WaveStatus {
  index: number;
  name: string;
  subtitle: string;
  totalWaves: number | null;
}

type Listener<K extends keyof GameEvents> = (payload: GameEvents[K]) => void;

export interface DamageOptions {
  source?: Projectile['source'] | 'ability' | 'shatter' | 'contact' | 'blast';
  /** Стихия удара (по умолчанию физическая) */
  element?: ElementId;
  /** Дополнительные стихии оружия (30% урона каждая, накладывают свои статусы) */
  infusions?: ElementId[];
  /** Периодический урон (огонь/яд): не усиливается стихией и не накладывает статусы повторно */
  dot?: boolean;
  crit?: boolean;
  slowFactor?: number;
  slowDuration?: number;
  stunDuration?: number;
  knockback?: number;
  allowSplash?: boolean;
  splashOnHit?: boolean;
  silent?: boolean;
  color?: string;
  size?: number;
  fromX?: number;
  fromY?: number;
  /** Фиксированный урон без стихийных множителей иresist-ов (например, ледяной плен босса) */
  fixedDamage?: boolean;
}

/**
 * Ядро игры: игровой цикл, герой, снаряды, урон, способности,
 * волны, босс, повышение уровня и отрисовка мира.
 */
export class Game {
  readonly ctx: Ctx;
  readonly camera = new Camera();
  readonly input: Input;
  readonly fx: FxSystem;
  readonly background: BackgroundRenderer;
  readonly rng = new RNG(20260214);

  state: GameState = 'idle';
  renderTime = 0;

  // ── Данные забега ──────────────────────────────────────────────────────────
  hero!: HeroDef;
  player!: PlayerState;
  stats!: DerivedStats;
  mode: ModeId = 'story';
  time = 0;
  kills = 0;
  damageDealt = 0;
  damageTaken = 0;
  /** Сколько урона последний вызов damagePlayer нанёс по HP (0, если всё поглотил щит) */
  lastPlayerDamageHp = 0;
  /** Сколько урона последний вызов damagePlayer поглотил щитом */
  lastPlayerDamageAbsorbed = 0;
  bossKills = 0;
  score = 0;
  /** Бонусные очки за артефакты, полученные после сбора всех 20 */
  artifactBonus = 0;
  /** Защита от глубокой рекурсии цепных взрывов «Ядовитого клыка» */
  private toxicDepth = 0;
  /** Кучи костей убитых скелетов: нужно растоптать, пока не собрались обратно */
  bonePiles: BonePile[] = [];
  private boneHintShown = false;
  waveIndex = 0;
  waveStatus: WaveStatus = { index: 0, name: '', subtitle: '', totalWaves: STORY_WAVE_COUNT };
  bossName = 'Пожиратель Сумрака';
  bossSpawned = false;
  bossLoop = 0;
  /** Активный минибосс (каждые 4 минуты) */
  miniboss: Enemy | null = null;
  minibossCount = 0;
  nextMinibossTime = MINIBOSS_INTERVAL;
  levelUpChoices: AttrId[] = [];
  /** Доступные стихии в открытом окне выбора стихийной части оружия */
  infusionOffer: ElementId[] = [];
  private pendingInfusionThreshold: number | null = null;
  /** Три артефакта, предложенные на выбор (пусто, если выбора нет) */
  artifactOffer: ArtifactId[] = [];
  /** Остаток рероллов карточек артефактов: 3 в сюжете, в бесконечном +1 каждые 2 минуты */
  rerollsLeft = 3;
  private nextEndlessRerollTime = 120;
  /** Очередь наград-артефактов, ожидающих выбора (уровень / минибосс) */
  private pendingArtifactSources: Array<'level' | 'miniboss'> = [];
  private artifactOfferSource: 'level' | 'miniboss' = 'level';
  /** Колбэк для звуковых эффектов (подключается из UI). */
  onSfx?: (name: string) => void;

  enemies: Enemy[] = [];
  boss: Enemy | null = null;
  projectiles: Projectile[] = [];
  /** Ледяные копии Вьюги, оставленные рывком */
  iceClones: IceClone[] = [];
  pickups: Pickup[] = [];
  hazards: Hazard[] = [];
  blasts: DelayedBlast[] = [];
  /** Мины Бума (Магия 6) */
  bumMines: BumMine[] = [];
  /** Машина Бума (Магия 10) */
  car: BumCar | null = null;
  /** Грозовые тучи Мольфара (Магия 6/10) */
  stormClouds: StormCloud[] = [];
  /** Метки Клыка (Магия 6/10): id врагов в порядке появления */
  klykMarks: number[] = [];
  /** Теневые копии Клыка */
  klykShadows: KlykShadow[] = [];

  // ── Внутреннее состояние ───────────────────────────────────────────────────
  protected nextId = 1;
  protected shake = 0;
  protected shakeTime = 0;
  protected screenFlashColor = '#ffffff';
  protected screenFlashAlpha = 0;
  protected dashCooldownBase = 2.2;
  protected spawnEnergy = 0;
  /** Выбранный по весам вид, под который копится энергия спавна */
  protected pendingSpawnKind: EnemyKind | null = null;
  /** Порядок минибоссов в текущем забеге (зависит от сида) */
  private minibossOrder: MiniBossKind[] = [...MINIBOSS_ROTATION];
  protected bossAddsTimer = 0;
  protected endlessBossTimer = ENDLESS_BOSS_INTERVAL;
  protected waveAnnouncementIndex = -1;
  protected victoryCountdown = -1;
  protected eventLog: string[] = [];
  protected debugMode = false;

  private dpr = 1;
  private cssW = 1280;
  private cssH = 720;
  private rafId = 0;
  private lastTime = 0;
  private accumulator = 0;
  private running = false;
  private fireflies: Firefly[] = [];
  private listeners: { [K in keyof GameEvents]?: Set<Listener<K>> } = {};
  private dustTimer = 0;
  /** Очередь последовательных выстрелов кругового залпа Искры после рывка */
  private ringShotQueues: RingShotQueue[] = [];
  /** Красные линии рывка Клыка (Ловкость 6), разрывающиеся после задержки */
  klykDashLines: KlykDashLine[] = [];

  constructor(
    readonly canvas: HTMLCanvasElement,
    input?: Input,
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D context is not available');
    this.ctx = ctx;
    this.input = input ?? new Input(window);
    this.fx = new FxSystem(this.rng);
    this.background = new BackgroundRenderer();
    this.initFireflies();
    this.resize();
    window.addEventListener('resize', this.resize);
  }

  // ── События ────────────────────────────────────────────────────────────────

  on<K extends keyof GameEvents>(event: K, listener: Listener<K>): () => void {
    if (!this.listeners[event]) {
      (this.listeners as Record<string, Set<Listener<K>>>)[event] = new Set<Listener<K>>();
    }
    (this.listeners[event] as Set<Listener<K>>).add(listener);
    return () => {
      (this.listeners[event] as Set<Listener<K>>)?.delete(listener);
    };
  }

  protected emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void {
    const set = this.listeners[event] as Set<Listener<K>> | undefined;
    if (!set) return;
    for (const listener of [...set]) listener(payload);
  }

  protected pushLog(message: string): void {
    this.eventLog.push(message);
    if (this.eventLog.length > 40) this.eventLog.shift();
  }

  protected sfx(name: string): void {
    this.onSfx?.(name);
  }

  /** Возвращает игру в режим фона меню (аттракцион). */
  enterAttract(): void {
    this.victoryCountdown = -1;
    this.levelUpChoices = [];
    this.input.reset();
    this.state = 'idle';
  }

  // ── Жизненный цикл ─────────────────────────────────────────────────────────

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  private frame = (now: number): void => {
    if (!this.running) return;
    const frameDt = Math.min(MAX_FRAME_DT, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.renderTime += frameDt;
    this.accumulator += frameDt;
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < 5) {
      this.step(FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps++;
    }
    if (steps === 5) this.accumulator = 0;
    // Разовые нажатия очищаем только после шага симуляции, иначе при 60 Гц
    // нажатие может потеряться в кадре, где accumulator ещё не набрал FIXED_DT.
    if (steps > 0) this.input.endFrame();
    this.render();
    this.rafId = requestAnimationFrame(this.frame);
  };

  protected step(dt: number): void {
    if (this.state === 'running') {
      this.updateRun(dt);
      this.fx.update(dt);
    } else if ((this.state === 'victory' || this.state === 'defeat') && !this.debugMode) {
      // На экране итогов частицы продолжают жить, но мир заморожен
      this.fx.update(dt * 0.6);
    }
  }

  resize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || window.innerWidth));
    const h = Math.max(240, Math.round(rect.height || window.innerHeight));
    this.cssW = w;
    this.cssH = h;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.camera.resize(w, h);
  };

  get viewport(): { width: number; height: number; dpr: number } {
    return { width: this.cssW, height: this.cssH, dpr: this.dpr };
  }

  // ── Запуск забега ──────────────────────────────────────────────────────────

  startRun(options: RunOptions): void {
    const hero = getHero(options.heroId);
    const attrs = { ...hero.startAttrs };
    const stats = deriveStats(hero, attrs);
    const seed = options.seed ?? ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
    this.rng.reseed(seed);
    this.minibossOrder = minibossOrderForSeed(seed);
    // Debug Mode — только для dev-сервера (`npm run dev`); в production-сборке запускается сюжет
    const mode: ModeId = options.mode === 'debug' && !DEBUG_MODE_AVAILABLE ? 'story' : options.mode;

    this.hero = hero;
    this.mode = mode;
    this.stats = stats;
    this.dashCooldownBase = hero.dashCooldown ?? 2.2;
    this.time = 0;
    this.kills = 0;
    this.damageDealt = 0;
    this.damageTaken = 0;
    this.bossKills = 0;
    this.score = 0;
    this.artifactBonus = 0;
    this.waveIndex = 0;
    this.waveStatus =
      mode === 'debug'
        ? { index: 0, name: 'Песочница', subtitle: 'Debug Mode — враги только по вызову', totalWaves: null }
        : { index: 0, name: '', subtitle: '', totalWaves: mode === 'story' ? STORY_WAVE_COUNT : null };
    this.boss = null;
    this.bossSpawned = false;
    this.bossLoop = 0;
    this.miniboss = null;
    this.minibossCount = 0;
    this.nextMinibossTime = MINIBOSS_INTERVAL;
    this.pendingSpawnKind = null;
    this.bossName = 'Пожиратель Сумрака';
    this.levelUpChoices = [];
    this.infusionOffer = [];
    this.pendingInfusionThreshold = null;
    this.artifactOffer = [];
    this.rerollsLeft = 3;
    this.nextEndlessRerollTime = 120;
    this.pendingArtifactSources = [];
    this.artifactOfferSource = 'level';
    this.enemies = [];
    this.projectiles = [];
    this.iceClones = [];
    this.pickups = [];
    this.hazards = [];
    this.blasts = [];
    this.bumMines = [];
    this.car = null;
    this.stormClouds = [];
    this.klykMarks = [];
    this.klykShadows = [];
    this.bonePiles = [];
    this.ringShotQueues = [];
    this.klykDashLines = [];
    this.boneHintShown = false;
    this.toxicDepth = 0;
    this.nextId = 1;
    this.shake = 0;
    this.shakeTime = 0;
    this.screenFlashAlpha = 0;
    this.spawnEnergy = 0;
    this.bossAddsTimer = 0;
    this.endlessBossTimer = ENDLESS_BOSS_INTERVAL;
    this.waveAnnouncementIndex = -1;
    this.victoryCountdown = -1;
    this.eventLog = [];
    this.debugMode = mode === 'debug';
    this.dustTimer = 0;

    this.player = {
      heroId: hero.id,
      x: ARENA_CX,
      y: ARENA_CY,
      radius: 20,
      hp: stats.maxHp,
      level: 1,
      xp: 0,
      xpToNext: xpRequired(1),
      pendingLevelUps: 0,
      attrs,
      facing: 0,
      aim: 0,
      attackTimer: 0.15,
      dashCharges: stats.dashCharges,
      maxDashCharges: stats.dashCharges,
      dashRecharge: 0,
      dashTime: 0,
      dashDirX: 1,
      dashDirY: 0,
      invuln: 1.6,
      hitFlash: 0,
      attackCounter: 0,
      shotsFired: 0,
      starfallTimer: 2.2,
      eclipseTimer: 4.5,
      auraTimer: 0.3,
      phoenixUsed: false,
      animTime: 0,
      moving: false,
      slowUntil: 0,
      slowFactor: 1,
      stunUntil: 0,
      poisonUntil: 0,
      poisonDps: 0,
      poisonTick: 0,
      pickupFlash: 0,
      castFlash: 0,
      artifacts: [],
      infusionChoices: {},
      secondHeartUsed: false,
      flameHeartReadyAt: 0,
      frostBeadsTimer: 3.0,
      pulseTimers: {},
      barrierHp: 0,
      barrierMax: 0,
      barrierFlash: 0,
      coldShieldHp: 0,
      hasteUntil: 0,
      hasteFactor: 1,
      bumMineTimer: 3,
      bumCarReadyAt: 0,
      blizzardTimer: 1,
      klykMarkTimer: 3,
      molfarCloudTimer: 5,
      knockVx: 0,
      knockVy: 0,
      damageSources: [],
    };

    this.fx.clear();
    this.camera.snapTo(this.player.x, this.player.y);
    this.input.reset();
    this.setState('running');
    this.onRunStarted();
  }

  /** Хук: инициализация волн/директора (переопределяется в режимах). */
  protected onRunStarted(): void {
    // В Debug Mode волны и автоспавн отключены: враги появляются только по команде игрока
    if (this.mode === 'debug') return;
    this.enterWave(0);
  }

  setState(state: GameState): void {
    if (this.state === state) return;
    this.state = state;
    this.emit('stateChanged', state);
  }

  // ── Пауза и выбор атрибута ─────────────────────────────────────────────────

  togglePause(): void {
    if (this.state === 'running') {
      this.setState('paused');
    } else if (this.state === 'paused') {
      this.setState('running');
    }
  }

  pause(): void {
    if (this.state === 'running') this.setState('paused');
  }

  resume(): void {
    if (this.state === 'paused') this.setState('running');
  }

  private openLevelUp(): void {
    this.levelUpChoices = rollLevelUpChoices(this.player.attrs, this.rng);
    if (this.levelUpChoices.length === 0) {
      this.player.pendingLevelUps = 0;
      return;
    }
    this.setState('levelup');
    this.emit('levelup', { level: this.player.level, choices: [...this.levelUpChoices] });
  }

  /** Доступные для выбора стихийные части с учётом правил героя и уже сделанных выборов. */
  private currentInfusionOffer(): ElementId[] {
    const chosen = Object.values(this.player.infusionChoices);
    if (this.hero.id === 'iskra') {
      // Искре доступны огонь, гроза и яд; каждую стихию можно выбрать максимум дважды.
      return (['fire', 'storm', 'poison'] as ElementId[]).filter(
        (el) => chosen.filter((picked) => picked === el).length < 2,
      );
    }
    return ELEMENT_IDS.filter((el) => !chosen.includes(el));
  }

  /** Применяет выбранный атрибут, открывает пороговые способности и продолжает забег. */
  chooseAttribute(attr: AttrId): void {
    if (this.state !== 'levelup') return;
    if (!this.levelUpChoices.includes(attr)) return;
    const p = this.player;
    if (p.attrs[attr] >= ATTR_MAX) return;

    const prevStats = this.stats;
    const prevAbilities = new Set(getUnlockedAbilityIds(this.hero.id, p.attrs));
    const oldValue = p.attrs[attr];
    p.attrs = { ...p.attrs, [attr]: oldValue + 1 };
    const nextStats = deriveStats(this.hero, p.attrs, p.artifacts, p.infusionChoices);
    const hpGain = nextStats.maxHp - prevStats.maxHp;
    if (hpGain > 0) p.hp += hpGain;
    p.hp = clamp(p.hp, 1, nextStats.maxHp);
    this.stats = nextStats;
    p.maxDashCharges = nextStats.dashCharges;
    if (nextStats.dashCharges > prevStats.dashCharges) p.dashCharges = p.maxDashCharges;
    p.dashCharges = Math.min(p.dashCharges, p.maxDashCharges);

    const newly = getNewlyUnlockedAbilities(this.hero.id, attr, oldValue, oldValue + 1);
    if (attr === 'arcana' && newly.length > 0) {
      if (nextStats.bumMineInterval > 0) p.bumMineTimer = nextStats.bumMineInterval;
      if (nextStats.klykMarkInterval > 0) p.klykMarkTimer = nextStats.klykMarkInterval;
      if (nextStats.molfarStormCloudInterval > 0) p.molfarCloudTimer = nextStats.molfarStormCloudInterval;
      if (nextStats.vyugaBlizzard) p.blizzardTimer = 1;
    }
    for (const ability of newly) {
      if (prevAbilities.has(ability.id)) continue;
      // Физические герои на порогах Стихии выбирают стихийную часть оружия в отдельном окне
      if (attr === 'element' && (this.hero.id === 'iskra' || this.hero.id === 'bum' || this.hero.id === 'klyk')) {
        this.pendingInfusionThreshold = ability.threshold;
        this.infusionOffer = this.currentInfusionOffer();
        const infusionLevels: Partial<Record<ElementId, number>> = {};
        for (const picked of Object.values(p.infusionChoices)) {
          if (picked) infusionLevels[picked] = (infusionLevels[picked] ?? 0) + 1;
        }
        this.setState('infusion');
        this.emit('infusionChoice', {
          threshold: ability.threshold,
          ability,
          choices: [...this.infusionOffer],
          infusionLevels,
        });
        return;
      }
      // Мгновенные эффекты при открытии порога
      if (ability.attr === 'vitality' && ability.threshold === 3) {
        if (this.hero.id !== 'vyuga') {
          p.hp = Math.min(nextStats.maxHp, p.hp + nextStats.maxHp * 0.25);
          this.fx.ring(p.x, p.y, 110, 0.55, '#8fe07a', 7);
          this.fx.burst(p.x, p.y, 22, { colors: ['#8fe07a', '#fff4d6', '#5fe3c0'], speedMin: 50, speedMax: 190, shape: 'leaf' });
          this.fx.floater(p.x, p.y - 62, '+25% HP', '#8fe07a', 23, true);
        }
      } else if (ability.attr === 'arcana' && ability.threshold === 6) {
        p.starfallTimer = 1.2;
      } else if (ability.attr === 'arcana' && ability.threshold === 10) {
        p.eclipseTimer = 2.0;
      } else if (ability.attr === 'vitality' && ability.threshold === 6) {
        p.auraTimer = 0.2;
      } else if (ability.attr === 'agility' && ability.threshold === 10) {
        this.fx.ring(p.x, p.y, 140, 0.6, this.hero.elementColor, 6);
      }
      this.pushLog(`Способность открыта: ${ability.name}`);
      this.emit('ability', { ability });
    }
    if (newly.length > 0) this.sfx('ability');
    this.completeLevelUpStep();
  }

  /** Применяет выбранную игроком стихийную часть оружия после окна выбора. */
  chooseInfusion(element: ElementId): void {
    if (this.state !== 'infusion') return;
    const threshold = this.pendingInfusionThreshold;
    if (threshold === null) return;
    if (!this.infusionOffer.includes(element)) return;
    const p = this.player;
    p.infusionChoices = { ...p.infusionChoices, [threshold]: element };
    const prevStats = this.stats;
    const nextStats = deriveStats(this.hero, p.attrs, p.artifacts, p.infusionChoices);
    const hpGain = nextStats.maxHp - prevStats.maxHp;
    if (hpGain > 0) p.hp += hpGain;
    p.hp = clamp(p.hp, 1, nextStats.maxHp);
    this.stats = nextStats;
    p.maxDashCharges = nextStats.dashCharges;
    p.dashCharges = Math.min(Math.max(p.dashCharges, 0), p.maxDashCharges);

    const ability = HERO_ABILITY_MAP[`${this.hero.id}:element:${threshold}`];
    if (ability) {
      const elementCount = Object.values(p.infusionChoices).filter((el) => el === element).length;
      const levelLabel = this.hero.id === 'iskra' && elementCount > 0 ? ` (уровень ${elementCount})` : '';
      const resolved = {
        ...ability,
        description: `${ability.description} Выбрано: ${ELEMENTS[element].name}${levelLabel}.`,
      };
      this.pushLog(`Способность открыта: ${ability.name} (${ELEMENTS[element].name}${levelLabel})`);
      this.emit('ability', { ability: resolved });
    }
    const color = ELEMENTS[element].color;
    this.fx.ring(p.x, p.y, 120, 0.55, color, 8);
    this.fx.burst(p.x, p.y, 18, {
      colors: [color, '#ffffff', '#ffe27a'],
      speedMin: 60,
      speedMax: 220,
      sizeMin: 3,
      sizeMax: 7,
      lifeMin: 0.3,
      lifeMax: 0.6,
      shape: 'star',
    });
    this.sfx('ability');
    const resolvedThreshold = threshold;
    this.pendingInfusionThreshold = null;
    this.infusionOffer = [];
    this.emit('infusionResolved', { threshold: resolvedThreshold, element });
    this.completeLevelUpStep();
  }

  /** Завершает шаг выбора атрибута: следующие уровни, очередь артефактов или возврат в бой. */
  private completeLevelUpStep(): void {
    const p = this.player;
    p.pendingLevelUps = Math.max(0, p.pendingLevelUps - 1);
    if (p.pendingLevelUps > 0) {
      this.openLevelUp();
      this.emit('levelupResolved', { level: p.level, remaining: p.pendingLevelUps });
    } else {
      this.levelUpChoices = [];
      this.emit('levelupResolved', { level: p.level, remaining: 0 });
      if (this.pendingArtifactSources.length > 0) {
        // Сначала выбираем атрибут на уровне, затем — артефакт-награду
        this.openArtifactChoice();
      } else {
        this.setState('running');
      }
    }
  }

  // ── Основной шаг симуляции ─────────────────────────────────────────────────

  protected updateRun(dt: number): void {
    this.time += dt;
    // Бесконечный режим: +1 реролл карточек артефактов каждые 2 минуты
    if (this.mode === 'endless') {
      while (this.time >= this.nextEndlessRerollTime) {
        this.nextEndlessRerollTime += 120;
        this.rerollsLeft++;
        this.emit('rerollGained', { total: this.rerollsLeft });
        this.pushLog(`Реролл +1 (доступно: ${this.rerollsLeft})`);
      }
    }
    const p = this.player;
    p.animTime += dt;
    p.invuln = Math.max(0, p.invuln - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt * 1.6);
    p.pickupFlash = Math.max(0, p.pickupFlash - dt);
    p.castFlash = Math.max(0, p.castFlash - dt);
    this.shakeTime = Math.max(0, this.shakeTime - dt);
    if (this.shakeTime === 0) this.shake = 0;
    this.screenFlashAlpha = Math.max(0, this.screenFlashAlpha - dt * 2.2);

    this.updateDirector(dt);
    this.updateBumCar(dt);
    this.updatePlayer(dt);
    this.updateDashEffects(dt);
    this.updateKlykDashLines(dt);
    this.updateBumMines(dt);
    this.updateKlykShadows(dt);
    this.updateAbilities(dt);
    this.updateStormClouds(dt);
    this.updateSupport(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateIceClones(dt);
    this.updateBlasts(dt);
    this.updateHazards(dt);
    this.updateBonePiles(dt);
    this.updatePickups(dt);

    // Регенерация
    if (p.hp > 0 && p.hp < this.stats.maxHp) {
      p.hp = Math.min(this.stats.maxHp, p.hp + this.stats.regen * dt);
    }
    // Щит «Стылой крови» Вьюги тает на 2 единицы в секунду
    if (this.hero.id === 'vyuga') this.updateColdBloodShield(dt);
    // Отравление героя (паук): периодический урон
    if (p.hp > 0 && this.time < p.poisonUntil) {
      p.poisonTick -= dt;
      if (p.poisonTick <= 0) {
        p.poisonTick = 0.5;
        if (p.poisonDps > 0) {
          this.damagePlayer(p.poisonDps * 0.5, p.x, p.y, 'poison');
        }
      }
    }

    // Убираем мёртвых врагов
    if (this.enemies.some((e) => e.hp <= 0)) {
      this.enemies = this.enemies.filter((e) => e.hp > 0);
    }
    // Инвариант: ссылки на босса/минибосса не должны переживать свою цель.
    // Иначе HUD показывает полосу с 0 HP, а планировщик навсегда блокирует следующих минибоссов.
    if (this.miniboss && (this.miniboss.hp <= 0 || !this.enemies.includes(this.miniboss))) {
      this.miniboss = null;
    }
    if (this.boss && (this.boss.hp <= 0 || !this.enemies.includes(this.boss))) {
      this.boss = null;
    }
    this.resolveSeparation();

    // Камера всегда жёстко центрирована на главном герое.
    this.camera.snapTo(p.x, p.y);
  }

  // ── Игрок ──────────────────────────────────────────────────────────────────

  private updatePlayer(dt: number): void {
    const p = this.player;
    const hero = this.hero;
    const stats = this.stats;
    const stunned = this.time < p.stunUntil;
    const axis = stunned ? { x: 0, y: 0 } : this.input.getAxis();
    const isMoving = Math.hypot(axis.x, axis.y) > 0.08;
    let inCar = !!(this.car && this.car.driverInside);
    p.moving = (isMoving || inCar) && p.dashTime <= 0 && !stunned;

    // Рывок: в машине Бума повторное нажатие высаживает героя
    if (this.input.consumePress('Space') && p.hp > 0) {
      if (inCar) {
        this.exitBumCar();
        inCar = false;
      } else if (!stunned && p.dashCharges > 0 && p.dashTime <= 0) {
        if (hero.id === 'bum' && stats.bumCarUnlocked && this.car === null && this.time >= p.bumCarReadyAt) {
          this.startBumCar(axis.x, axis.y);
          inCar = true;
        } else {
          this.startDash(axis.x, axis.y);
        }
      }
    }

    if (inCar) {
      // Машина везёт героя; обычное движение отключено
      p.dashTime = 0;
    } else if (p.dashTime > 0) {
      const dashStep = Math.min(dt, p.dashTime);
      p.dashTime = Math.max(0, p.dashTime - dt);
      const dashSpeed = this.currentDashSpeed();
      p.x = clamp(p.x + p.dashDirX * dashSpeed * dashStep, PLAY_MIN_X, PLAY_MAX_X);
      p.y = clamp(p.y + p.dashDirY * dashSpeed * dashStep, PLAY_MIN_Y, PLAY_MAX_Y);
      p.invuln = Math.max(p.invuln, 0.12);
      if (this.chanceForPlayer(0.6)) {
        this.fx.burst(p.x, p.y + 18, 1, {
          colors: [hero.colors.accent, '#ffffff'],
          speedMin: 10,
          speedMax: 40,
          sizeMin: 4,
          sizeMax: 8,
          lifeMin: 0.2,
          lifeMax: 0.35,
          shape: 'dot',
          radius: 8,
        });
      }
    } else {
      let speed = stats.moveSpeed;
      if (this.time < p.hasteUntil) speed *= p.hasteFactor;
      if (this.time < p.slowUntil) speed *= p.slowFactor;
      p.x += axis.x * speed * dt;
      p.y += axis.y * speed * dt;
      if (isMoving) {
        if (Math.abs(axis.x) > 0.15) p.facing = axis.x > 0 ? 0 : Math.PI;
        if (p.animTime > 0 && this.dustTimer <= 0) {
          this.dustTimer = 0.11;
          this.fx.burst(p.x - axis.x * 14, p.y + 28, 1, {
            colors: ['#7fb99c', '#c7d8a8'],
            speedMin: 8,
            speedMax: 28,
            sizeMin: 3,
            sizeMax: 5.5,
            lifeMin: 0.25,
            lifeMax: 0.45,
            shape: 'dot',
            radius: 4,
          });
        }
      }
    }
    this.dustTimer -= dt;
    // Отбрасывание героя (например, взрывом мины Бума)
    if (Math.hypot(p.knockVx, p.knockVy) > 1) {
      p.x += p.knockVx * dt;
      p.y += p.knockVy * dt;
      const pkd = Math.exp(-8 * dt);
      p.knockVx *= pkd;
      p.knockVy *= pkd;
      if (inCar && this.car) {
        this.car.x = clamp(p.x, PLAY_MIN_X, PLAY_MAX_X);
        this.car.y = clamp(p.y, PLAY_MIN_Y, PLAY_MAX_Y);
        p.x = this.car.x;
        p.y = this.car.y;
      }
    }
    p.x = clamp(p.x, PLAY_MIN_X, PLAY_MAX_X);
    p.y = clamp(p.y, PLAY_MIN_Y, PLAY_MAX_Y);

    // Перезарядка рывка
    if (p.dashCharges < p.maxDashCharges) {
      const rechargeTime = this.dashCooldownBase * stats.dashCooldownMult;
      if (p.dashRecharge <= 0) {
        p.dashRecharge = rechargeTime;
      }
      p.dashRecharge -= dt;
      if (p.dashRecharge <= 0) {
        p.dashCharges++;
        p.dashRecharge = p.dashCharges < p.maxDashCharges ? rechargeTime : 0;
      }
    } else {
      p.dashRecharge = 0;
    }

    // Автоприцел и атака
    const target = this.findNearestEnemy(p.x, p.y, this.getAttackSeekRange());
    if (target) {
      p.aim = Math.atan2(target.y - p.y, target.x - p.x);
    } else if (isMoving) {
      p.aim = Math.atan2(axis.y, axis.x);
    }

    p.attackTimer = Math.max(0, p.attackTimer - dt);
    if (p.attackTimer <= 0) {
      const canAttack = target !== null || this.canAttackWithoutTarget();
      if (canAttack) {
        this.performAttack(target);
      }
    }
  }

  private canAttackWithoutTarget(): boolean {
    return this.hero.attackType === 'bolt' || this.hero.attackType === 'shard' || this.hero.attackType === 'slash';
  }

  private getAttackSeekRange(): number {
    switch (this.hero.attackType) {
      case 'chain':
        return this.hero.chainRange ?? 520;
      case 'bomb':
        return 640 * this.stats.bombAttackRangeMult;
      case 'slash':
        return 420;
      default:
        return 700;
    }
  }

  /** Текущая скорость рывка с учётом Ловкости Мольфара и ускорения. */
  private currentDashSpeed(): number {
    const p = this.player;
    const stats = this.stats;
    return stats.moveSpeed * DASH_SPEED_MULT * stats.dashDistanceMult * (this.time < p.hasteUntil ? p.hasteFactor : 1);
  }

  private startDash(axisX: number, axisY: number): void {
    const p = this.player;
    const hero = this.hero;
    const stats = this.stats;
    // Бум (Магия 10): готовый рывок заменяется поездкой на машине
    if (hero.id === 'bum' && this.car && this.car.driverInside) {
      this.exitBumCar();
      return;
    }
    if (hero.id === 'bum' && stats.bumCarUnlocked && this.car === null && this.time >= p.bumCarReadyAt) {
      this.startBumCar(axisX, axisY);
      return;
    }
    let dx = axisX;
    let dy = axisY;
    if (Math.hypot(dx, dy) < 0.1) {
      dx = Math.cos(p.aim);
      dy = Math.sin(p.aim);
    }
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const dirAngle = Math.atan2(dy, dx);
    const startX = p.x;
    const startY = p.y;
    p.dashDirX = dx;
    p.dashDirY = dy;
    p.dashTime = DASH_DURATION;
    p.dashCharges--;
    if (p.dashRecharge <= 0) {
      p.dashRecharge = this.dashCooldownBase * stats.dashCooldownMult;
    }
    // Вьюга оставляет на месте рывка ледяную копию, отвлекающую врагов
    if (hero.id === 'vyuga') this.spawnIceClone(startX, startY);
    p.invuln = Math.max(p.invuln, 0.3);
    this.sfx('dash');
    this.fx.ring(startX, startY, 52, 0.28, hero.colors.accent, 5);
    this.fx.burst(startX, startY + 16, 9, {
      colors: [hero.colors.accent, '#ffffff', '#b6f5ff'],
      speedMin: 40,
      speedMax: 140,
      sizeMin: 4,
      sizeMax: 7,
      lifeMin: 0.2,
      lifeMax: 0.4,
      shape: 'dot',
      radius: 12,
      angle: Math.atan2(-dy, -dx),
      spread: 1.2,
    });
    if (stats.phantomDash) {
      p.invuln = Math.max(p.invuln, 0.95);
    }

    // Клык (Магия 6/10): рывок призывает теневые копии к отмеченным врагам
    if (hero.id === 'klyk') this.consumeKlykMarksOnDash();

    // ── Способности Ловкости ────────────────────────────────────────────────
    // Искра: 8 (на 10 — 16) последовательных болтов по кругу
    if (hero.id === 'iskra' && stats.dashRingShots > 0) {
      const total = stats.dashRingShots;
      // Все снаряды кругового залпа укладываются в интервал между двумя выстрелами Искры
      const interval = this.currentAttackInterval() / total;
      this.ringShotQueues.push({
        timer: 0,
        interval,
        fired: 0,
        total,
        startAngle: dirAngle,
      });
      this.fx.ring(startX, startY, 64, 0.32, '#ffd15c', 4);
    }

    // Бум: бомба на месте старта (на 10 — три бомбы треугольником вокруг старта)
    if (hero.id === 'bum' && stats.dashBombCount > 0) {
      if (stats.dashBombCount >= 3) {
        for (let i = 0; i < 3; i++) {
          const angle = dirAngle + (i / 3) * Math.PI * 2;
          this.spawnBumBomb(
            startX + Math.cos(angle) * BUM_DASH_TRIANGLE_RADIUS,
            startY + Math.sin(angle) * BUM_DASH_TRIANGLE_RADIUS,
            { dash: true },
          );
        }
      } else {
        this.spawnBumBomb(startX, startY, { dash: true });
      }
      this.sfx('shoot_bomb');
      this.fx.ring(startX, startY, 44, 0.25, '#ffb347', 4);
    }

    // Вьюга: морозный конус в сторону, противоположную рывку, и 5 льдинок вдоль траектории
    if (hero.id === 'vyuga' && stats.dashFrostCone) {
      const cloneRadius = 200 * Math.sqrt(stats.areaMult);
      this.performVyugaFrostCone(startX, startY, dirAngle + Math.PI, cloneRadius * VYUGA_CONE_RADIUS_MULT);
    }
    if (hero.id === 'vyuga' && stats.dashIcicleCount > 0) {
      this.scheduleVyugaIcicles(startX, startY, dx, dy);
    }

    // Клык: взмах перед рывком (на 10) и красная линия, разрывающаяся после рывка (с 6)
    if (hero.id === 'klyk' && stats.dashSlashEmpowered) {
      this.performKlykDashSlash(dirAngle);
    }
    if (hero.id === 'klyk' && stats.dashSlashThrough) {
      this.klykDashLines.push({
        id: this.nextId++,
        x1: startX,
        y1: startY,
        x2: startX,
        y2: startY,
        radius: this.klykMeleeRange(),
        phase: 'dash',
        timer: 0,
      });
    }

    // Мольфар: талисман на месте старта; через 1 с в него бьёт молния
    if (hero.id === 'molfar' && stats.dashTalisman) {
      const baseDamage = hero.attackDamage * stats.damageMult * MOLFAR_TALISMAN_DAMAGE_MULT * stats.abilityMult;
      const area = Math.sqrt(stats.areaMult);
      this.blasts.push({
        id: this.nextId++,
        source: 'talisman',
        x: startX,
        y: startY,
        radius: MOLFAR_TALISMAN_RADIUS * area,
        delay: MOLFAR_TALISMAN_DELAY,
        maxDelay: MOLFAR_TALISMAN_DELAY,
        damage: baseDamage,
        color: '#ffe27a',
        fromHero: true,
        element: 'storm',
        echoCount: stats.dashTalismanEchoes,
        echoDamage: baseDamage * MOLFAR_ECHO_DAMAGE_FRAC,
        echoRadius: MOLFAR_ECHO_RADIUS * area,
        echoSpread: MOLFAR_ECHO_SPREAD,
      });
      this.fx.ring(startX, startY, 40, 0.3, '#ffe27a', 4);
    }
  }

  /** Бонус к критическому урону от пассивки Искры (+1% за каждые 50 выстрелов). */
  private iskraCritBonusMult(): number {
    if (this.hero.id !== 'iskra' || !this.player) return 0;
    return Math.floor(this.player.shotsFired / ISKRA_CRIT_SHOTS_STEP) * ISKRA_CRIT_DAMAGE_BONUS;
  }

  /** Множитель критического урона с учётом пассивки Искры (+1% за каждые 50 выстрелов). */
  currentCritMult(): number {
    return this.stats.critMult + this.iskraCritBonusMult();
  }

  /**
   * Проверка шанса для полезного игроку эффекта.
   * При Удаче 10 Искры бросок выполняется дважды и достаточно одного успеха.
   */
  chanceForPlayer(p: number): boolean {
    if (this.hero?.id === 'iskra' && this.stats?.iskraLuckyDoubleRoll) {
      const first = this.chanceForPlayer(p);
      const second = this.chanceForPlayer(p);
      return first || second;
    }
    return this.chanceForPlayer(p);
  }

  /**
   * Проверка шанса для вредного игроку эффекта.
   * При Удаче 10 Искры бросок выполняется дважды и нужны оба успеха.
   */
  chanceForEnemy(p: number): boolean {
    if (this.hero?.id === 'iskra' && this.stats?.iskraLuckyDoubleRoll) {
      const first = this.chanceForPlayer(p);
      const second = this.chanceForPlayer(p);
      return first && second;
    }
    return this.chanceForPlayer(p);
  }

  /** Данные для HUD-счётчика бонусного критического урона Искры. */
  getIskraCritCounter(): { bonusPercent: number; shotsIntoStep: number; shotsPerStep: number; progress: number } {
    const shots = this.player?.shotsFired ?? 0;
    const steps = Math.floor(shots / ISKRA_CRIT_SHOTS_STEP);
    const into = shots % ISKRA_CRIT_SHOTS_STEP;
    return {
      bonusPercent: Math.round(steps * ISKRA_CRIT_DAMAGE_BONUS * 100),
      shotsIntoStep: into,
      shotsPerStep: ISKRA_CRIT_SHOTS_STEP,
      progress: into / ISKRA_CRIT_SHOTS_STEP,
    };
  }

  /**
   * Выпускает залп болтов Искры. Все пули одного залпа (включая пару от
   * «Двойного выстрела») получают одинаковые свойства: крит, сверхзаряд,
   * урон, скорость, пробивание и отбрасывание.
   */
  private spawnIskraBolts(angles: number[], baseDamage: number): void {
    const p = this.player;
    const hero = this.hero;
    const stats = this.stats;
    const crit = this.chanceForPlayer(stats.critChance);
    const critMult = this.currentCritMult();
    const firstShot = p.shotsFired + 1;
    const lastShot = p.shotsFired + angles.length;
    const empowered =
      stats.iskraEmpoweredShotEvery > 0 &&
      Math.floor(lastShot / stats.iskraEmpoweredShotEvery) > Math.floor((firstShot - 1) / stats.iskraEmpoweredShotEvery);
    p.shotsFired += angles.length;
    const speed = (hero.projectileSpeed ?? 640) * (empowered ? stats.iskraEmpoweredShotSpeedMult : 1);
    const damageMult = empowered ? stats.iskraEmpoweredShotDamageMult : 1;
    const damage = baseDamage * damageMult * (crit ? critMult : 1);
    const pierce = empowered ? Number.POSITIVE_INFINITY : stats.pierce;
    const color = empowered ? '#fff6c9' : crit ? '#fff1a8' : '#ffd15c';
    for (const angle of angles) {
      this.spawnPlayerProjectile({
        kind: 'bolt',
        x: p.x + Math.cos(angle) * 24,
        y: p.y + Math.sin(angle) * 24 - 4,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 8,
        damage,
        crit,
        empowered,
        pierce,
        knockback: 95 * stats.knockbackMult,
        splashOnHit: stats.splash !== null,
        color,
        life: 1.15,
        fromHero: true,
        source: 'weapon',
        element: hero.element,
        infusions: stats.weaponInfusions,
      });
    }
  }

  /** Последовательные выстрелы кругового залпа Искры. */
  private updateDashEffects(dt: number): void {
    if (this.ringShotQueues.length === 0) return;
    const p = this.player;
    const hero = this.hero;
    const stats = this.stats;
    const baseDamage = hero.attackDamage * stats.damageMult;
    for (const q of this.ringShotQueues) {
      q.timer -= dt;
      while (q.timer <= 0 && q.fired < q.total) {
        const angle = q.startAngle + (q.fired / q.total) * Math.PI * 2;
        this.spawnIskraBolts([angle], baseDamage);
        this.fx.burst(p.x + Math.cos(angle) * 26, p.y + Math.sin(angle) * 26 - 4, 3, {
          colors: ['#ffd15c', '#ffe27a', '#ffffff'],
          speedMin: 20,
          speedMax: 70,
          sizeMin: 2,
          sizeMax: 4,
          lifeMin: 0.1,
          lifeMax: 0.2,
          shape: 'spark',
          angle,
          spread: 0.6,
        });
        q.fired++;
        q.timer += q.interval;
      }
    }
    this.ringShotQueues = this.ringShotQueues.filter((q) => q.fired < q.total);
  }

  private spawnBumBomb(targetX: number, targetY: number, opts: { dash?: boolean } = {}): Projectile {
    const p = this.player;
    const hero = this.hero;
    const stats = this.stats;
    const baseDamage = hero.attackDamage * stats.damageMult;
    const baseBlastRadius = (hero.bombRadius ?? 82) * stats.areaMult * stats.bombRadiusMult * (hero.id === 'bum' ? 1.15 : 1);
    // Бомбы, оставленные рывком Бума: взрыв через 2 с и радиус ×1,5
    const blastRadius = baseBlastRadius * (opts.dash ? BUM_DASH_BOMB_RADIUS_MULT : 1);
    const dur = opts.dash ? BUM_DASH_BOMB_DURATION : (hero.bombFlightTime ?? 0.46);
    const pr: Projectile = {
      id: this.nextId++,
      team: 'player',
      kind: 'bomb',
      x: p.x,
      y: p.y - 6,
      vx: 0,
      vy: 0,
      radius: blastRadius,
      damage: baseDamage,
      life: dur + 0.05,
      maxLife: dur + 0.05,
      color: '#ff8a3d',
      pierce: 0,
      bounce: 0,
      hitIds: new Set<number>(),
      crit: false,
      fromHero: true,
      knockback: 130 * stats.knockbackMult,
      splashOnHit: false,
      seed: this.rng.angle(),
      source: 'weapon',
      // Базовый урон бомб Бума — физический; стихии подключаются только частями оружия
      element: 'physical',
      infusions: [...stats.weaponInfusions],
      lob: { sx: p.x, sy: p.y - 6, tx: targetX, ty: targetY, t: 0, dur, arc: opts.dash ? 240 : 110 },
    };
    this.projectiles.push(pr);
    return pr;
  }

  private performVyugaFrostCone(x: number, y: number, angle: number, radius: number): void {
    const hero = this.hero;
    const stats = this.stats;
    const coneArc = clampConeArc(VYUGA_CONE_ARC);
    const damage = hero.attackDamage * stats.damageMult * VYUGA_CONE_DAMAGE_MULT * stats.abilityMult;
    const slowFactor = clamp(0.7 - stats.slowPower, 0.35, 0.9);
    const slowDuration = 1.3;
    // Волна, расходящаяся от героя (вместо росчерка-сектора)
    this.fx.coneWave(x, y, angle, coneArc, radius, 0.42, '#8fe0ff');
    this.fx.burst(x + Math.cos(angle) * radius * 0.35, y + Math.sin(angle) * radius * 0.35, 14, {
      colors: ['#c9f5ff', '#8fdcff', '#ffffff'],
      speedMin: 50,
      speedMax: 200,
      sizeMin: 3,
      sizeMax: 6,
      lifeMin: 0.2,
      lifeMax: 0.45,
      shape: 'star',
      angle,
      spread: coneArc,
    });
    this.sfx('shoot_shard');
    this.addShake(3, 0.15);
    for (const enemy of [...this.enemies]) {
      if (enemy.hp <= 0 || enemy.intangible) continue;
      const d = Math.hypot(enemy.x - x, enemy.y - y);
      if (d > radius + enemy.radius) continue;
      const a = Math.atan2(enemy.y - y, enemy.x - x);
      if (Math.abs(angleDiff(angle, a)) > coneArc / 2 && d > enemy.radius) continue;
      this.damageEnemy(enemy, damage, x, y, {
        source: 'ability',
        element: 'frost',
        slowFactor,
        slowDuration,
        color: '#8fe0ff',
        knockback: 90,
        size: 21,
      });
    }
  }

  private scheduleVyugaIcicles(startX: number, startY: number, dx: number, dy: number): void {
    const stats = this.stats;
    const count = Math.max(1, stats.dashIcicleCount);
    const distance = this.currentDashSpeed() * DASH_DURATION;
    const endX = clamp(startX + dx * distance, PLAY_MIN_X, PLAY_MAX_X);
    const endY = clamp(startY + dy * distance, PLAY_MIN_Y, PLAY_MAX_Y);
    const radius = VYUGA_ICICLE_RADIUS * Math.sqrt(stats.areaMult);
    const damage = this.hero.attackDamage * stats.damageMult * VYUGA_ICICLE_DAMAGE_MULT * stats.abilityMult;
    const slowFactor = clamp(0.7 - stats.slowPower, 0.35, 0.9);
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 1 : i / (count - 1);
      const delay = VYUGA_ICICLE_FIRST_DELAY + i * VYUGA_ICICLE_STEP;
      this.blasts.push({
        id: this.nextId++,
        source: 'icicle',
        x: lerp(startX, endX, t),
        y: lerp(startY, endY, t),
        radius,
        delay,
        maxDelay: delay,
        damage,
        color: '#8fe0ff',
        fromHero: true,
        element: 'frost',
        slowFactor,
        slowDuration: 1.2,
      });
    }
  }

  /** Радиус автоатаки Клыка (он же радиус коллизии красной линии рывка). */
  private klykMeleeRange(): number {
    const hero = this.hero;
    const stats = this.stats;
    return (hero.meleeRange ?? 86) * stats.areaMult * stats.meleeRangeMult;
  }

  private performKlykDashSlash(angle: number): void {
    const p = this.player;
    const hero = this.hero;
    const stats = this.stats;
    const baseDamage = hero.attackDamage * stats.damageMult;
    const range = this.klykMeleeRange() * KLYK_DASH_SLASH_RANGE_MULT;
    const arc = clampConeArc((hero.meleeArc ?? 2.0) * stats.meleeArcMult);
    const critMult = this.currentCritMult();
    this.fx.slash(p.x, p.y - 6, angle, range, arc, hero.colors.secondary, 1, 0.28);
    this.fx.ring(p.x, p.y, range * 0.72, 0.24, '#ff8fa3', 4, false, range * 0.35);
    this.sfx('shoot_slash');
    this.addShake(2.6, 0.1);
    for (const enemy of [...this.enemies]) {
      if (enemy.hp <= 0 || enemy.intangible) continue;
      const d = Math.hypot(enemy.x - p.x, enemy.y - p.y);
      if (d > range + enemy.radius) continue;
      const a = Math.atan2(enemy.y - p.y, enemy.x - p.x);
      if (Math.abs(angleDiff(angle, a)) > arc / 2 && d > enemy.radius) continue;
      const crit = this.chanceForPlayer(stats.critChance);
      this.damageEnemy(enemy, baseDamage * KLYK_DASH_SLASH_DAMAGE_MULT * (crit ? critMult : 1), p.x, p.y, {
        source: 'weapon',
        element: hero.element,
        infusions: stats.weaponInfusions,
        crit,
        knockback: 150 * stats.knockbackMult,
        allowSplash: stats.splash !== null,
        splashOnHit: stats.splash !== null,
      });
    }
  }

  /** Ведёт красную линию рывка Клыка и через 0,3 с после окончания рывка разрывает её. */
  private updateKlykDashLines(dt: number): void {
    if (this.klykDashLines.length === 0) return;
    const p = this.player;
    const survivors: KlykDashLine[] = [];
    for (const line of this.klykDashLines) {
      if (line.phase === 'dash') {
        line.x2 = p.x;
        line.y2 = p.y;
        if (p.dashTime > 0) {
          survivors.push(line);
          continue;
        }
        line.phase = 'fuse';
        line.timer = KLYK_DASH_LINE_FUSE;
        survivors.push(line);
        continue;
      }
      line.timer -= dt;
      if (line.timer <= 0) {
        this.ruptureKlykDashLine(line);
      } else {
        survivors.push(line);
      }
    }
    this.klykDashLines = survivors;
  }

  private ruptureKlykDashLine(line: KlykDashLine): void {
    const hero = this.hero;
    const stats = this.stats;
    const baseDamage = hero.attackDamage * stats.damageMult;
    const critMult = this.currentCritMult();
    const length = Math.hypot(line.x2 - line.x1, line.y2 - line.y1);
    const segments = Math.max(2, Math.ceil(length / 70));
    for (let i = 0; i <= segments; i++) {
      const tt = i / segments;
      const x = lerp(line.x1, line.x2, tt);
      const y = lerp(line.y1, line.y2, tt);
      this.fx.ring(x, y, line.radius * 0.55, 0.3, '#ff3b5c', 4, false, 12);
      this.fx.burst(x, y, 6, {
        colors: ['#ff3b5c', '#ff8fa3', '#ffffff'],
        speedMin: 40,
        speedMax: 180,
        sizeMin: 3,
        sizeMax: 6,
        lifeMin: 0.2,
        lifeMax: 0.45,
        shape: 'spark',
      });
    }
    this.sfx('shoot_slash');
    this.addShake(3.2, 0.15);
    const originX = (line.x1 + line.x2) / 2;
    const originY = (line.y1 + line.y2) / 2;
    for (const enemy of [...this.enemies]) {
      if (enemy.hp <= 0 || enemy.intangible) continue;
      if (distanceToSegment(enemy.x, enemy.y, line.x1, line.y1, line.x2, line.y2) > line.radius + enemy.radius) continue;
      const crit = this.chanceForPlayer(stats.critChance);
      this.damageEnemy(enemy, baseDamage * (crit ? critMult : 1), originX, originY, {
        source: 'weapon',
        element: hero.element,
        infusions: stats.weaponInfusions,
        crit,
        knockback: 90 * stats.knockbackMult,
        allowSplash: stats.splash !== null,
        splashOnHit: stats.splash !== null,
        color: '#ff3b5c',
        size: 20,
      });
    }
  }

  private spawnIceClone(x: number, y: number): void {
    const stats = this.stats;
    const clone: IceClone = {
      id: this.nextId++,
      x,
      y,
      radius: 22,
      life: 2.0,
      maxLife: 2.0,
      damage: 20 * stats.damageMult,
      tauntRadius: 300,
    };
    this.iceClones.push(clone);
    this.fx.ring(x, y, 58, 0.36, '#8fe0ff', 5, false, 10);
    this.fx.burst(x, y, 12, {
      colors: ['#8fe0ff', '#c9f5ff', '#ffffff'],
      speedMin: 35,
      speedMax: 140,
      sizeMin: 3,
      sizeMax: 6,
      lifeMin: 0.2,
      lifeMax: 0.45,
      shape: 'star',
    });
  }

  private explodeIceClone(clone: IceClone): void {
    const stats = this.stats;
    const radius = 200 * Math.sqrt(stats.areaMult);
    this.fx.ring(clone.x, clone.y, radius, 0.5, '#8fe0ff', 10, false, 22);
    this.fx.ring(clone.x, clone.y, radius * 0.65, 0.35, '#ffffff', 5, false, 14);
    this.fx.burst(clone.x, clone.y, 24, {
      colors: ['#8fe0ff', '#c9f5ff', '#ffffff', '#b18cff'],
      speedMin: 80,
      speedMax: 300,
      sizeMin: 3,
      sizeMax: 8,
      lifeMin: 0.3,
      lifeMax: 0.65,
      shape: 'star',
    });
    this.sfx('shoot_shard');
    this.addShake(4, 0.2);
    this.aoeDamageEnemies(clone.x, clone.y, radius, clone.damage, {
      source: 'ability',
      element: 'frost',
      color: '#8fe0ff',
      knockback: 90,
      slowFactor: clamp(0.7 - stats.slowPower, 0.35, 0.9),
      slowDuration: 1.4,
    });
  }

  private updateIceClones(dt: number): void {
    if (this.iceClones.length === 0) return;
    const survivors: IceClone[] = [];
    for (const clone of this.iceClones) {
      clone.life -= dt;
      let damaged = false;
      // Копия притягивает внимание обычных врагов и минибоссов (босс игнорирует приманку)
      for (const enemy of this.enemies) {
        if (enemy.hp <= 0 || enemy.intangible || enemy.isBoss) continue;
        const dx = clone.x - enemy.x;
        const dy = clone.y - enemy.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist > clone.tauntRadius) continue;
        const pull = enemy.isMiniboss ? 0.4 : 1;
        enemy.x = clamp(enemy.x + (dx / dist) * enemy.speed * 1.15 * pull * dt, PLAY_MIN_X, PLAY_MAX_X);
        enemy.y = clamp(enemy.y + (dy / dist) * enemy.speed * 1.15 * pull * dt, PLAY_MIN_Y, PLAY_MAX_Y);
        if (Math.hypot(enemy.x - clone.x, enemy.y - clone.y) <= enemy.radius + clone.radius + 2) {
          damaged = true;
          break;
        }
      }
      // Вражеский снаряд тоже разбивает копию
      if (!damaged) {
        for (const pr of this.projectiles) {
          if (pr.team !== 'enemy' || pr.life <= 0) continue;
          if (Math.hypot(pr.x - clone.x, pr.y - clone.y) <= pr.radius + clone.radius) {
            pr.life = 0;
            damaged = true;
            break;
          }
        }
      }
      if (clone.life <= 0 || damaged) {
        this.explodeIceClone(clone);
      } else {
        survivors.push(clone);
      }
    }
    this.iceClones = survivors;
  }

  private attackRate(): number {
    const p = this.player;
    let rate = this.stats.attackSpeedMult;
    if (this.time < p.hasteUntil) rate *= p.hasteFactor;
    if (this.hero.id === 'klyk') {
      // Азарт: чем меньше HP, тем выше темп атак (до +35%)
      const missing = 1 - clamp(p.hp / this.stats.maxHp, 0, 1);
      rate *= 1 + 0.35 * missing;
    }
    return rate;
  }

  /** Текущий интервал между двумя выстрелами героя с учётом скорострельности. */
  private currentAttackInterval(): number {
    return Math.max(0.1, this.hero.attackInterval / Math.max(0.25, this.attackRate()));
  }

  /** Полная атака Клыка по конусу: используется обычной атакой и теневыми копиями. */
  private performKlykSlashAttack(originX: number, originY: number, angle: number, color: string, shake = 2.2): number {
    const hero = this.hero;
    const stats = this.stats;
    const baseDamage = hero.attackDamage * stats.damageMult;
    const critMult = this.currentCritMult();
    const weaponInfusions = stats.weaponInfusions;
    const arcs = 1 + stats.extraProjectiles;
    const range = this.klykMeleeRange();
    const arc = clampConeArc((hero.meleeArc ?? 2.0) * stats.meleeArcMult);
    let totalDealt = 0;
    // Все дуги идут в одном направлении, но с разным радиусом:
    // основная — полный радиус атаки, каждая следующая — на 22% меньше.
    for (let i = 0; i < arcs; i++) {
      const radius = range * Math.max(0.45, 1 - i * 0.22);
      const crit = this.chanceForPlayer(stats.critChance);
      const hitDamage = baseDamage * (crit ? critMult : 1);
      this.fx.slash(originX, originY - 6, angle, radius, arc, color, 1, 0.24);
      for (const enemy of this.enemies) {
        if (enemy.hp <= 0) continue;
        const d = Math.hypot(enemy.x - originX, enemy.y - originY);
        if (d > radius + enemy.radius) continue;
        const a = Math.atan2(enemy.y - originY, enemy.x - originX);
        if (Math.abs(angleDiff(angle, a)) > arc / 2 && d > enemy.radius) continue;
        totalDealt += this.damageEnemy(enemy, hitDamage, originX, originY, {
          source: 'weapon',
          element: hero.element,
          infusions: weaponInfusions,
          crit,
          knockback: 150 * stats.knockbackMult,
          allowSplash: stats.splash !== null,
          splashOnHit: stats.splash !== null,
        });
      }
      if (stats.slashWave) {
        const startDist = 20 + i * 14;
        this.spawnPlayerProjectile({
          kind: 'crescent',
          x: originX + Math.cos(angle) * startDist,
          y: originY + Math.sin(angle) * startDist - 4,
          vx: Math.cos(angle) * 520,
          vy: Math.sin(angle) * 520,
          radius: 15,
          damage: baseDamage * 0.45,
          pierce: 2,
          knockback: 60 * stats.knockbackMult,
          color: '#b9ef5a',
          life: 0.62,
          fromHero: true,
          source: 'bladestorm',
          element: hero.element,
          infusions: weaponInfusions,
        });
      }
    }
    if (shake > 0) this.addShake(shake, 0.1);
    return totalDealt;
  }

  private triggerStormHorseshoe(originX: number, originY: number, baseDamage: number): void {
    const targets = this.getNearestEnemies(originX, originY, 3, 560);
    let lx = originX;
    let ly = originY - 8;
    for (const enemy of targets) {
      this.fx.lightning(lx, ly, enemy.x, enemy.y - 6, '#ffe27a', 5, 0.2);
      this.damageEnemy(enemy, baseDamage * 0.55 * this.artifactPower, lx, ly, {
        source: 'ability',
        element: 'storm',
        knockback: 20,
        color: '#ffe27a',
      });
      lx = enemy.x;
      ly = enemy.y - 6;
    }
    if (targets.length > 0) this.fx.ring(originX, originY, 70, 0.28, '#ffe27a', 4);
  }

  private performAttack(target: Enemy | null): void {
    const p = this.player;
    const hero = this.hero;
    const stats = this.stats;
    const baseDamage = hero.attackDamage * stats.damageMult;
    const critMult = this.currentCritMult();
    const weaponInfusions = stats.weaponInfusions;
    const targetAngle = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.aim;
    p.aim = targetAngle;
    p.castFlash = 0.22;
    p.attackCounter++;
    this.sfx(hero.attackType === 'bolt' ? 'shoot_bolt' : hero.attackType === 'bomb' ? 'shoot_bomb' : hero.attackType === 'shard' ? 'shoot_shard' : hero.attackType === 'slash' ? 'shoot_slash' : 'shoot_chain');

    switch (hero.attackType) {
      case 'bolt': {
        let count = 1 + stats.extraProjectiles;
        if (stats.iskraDoubleShotChance > 0 && this.chanceForPlayer(stats.iskraDoubleShotChance)) count += 1;
        const angles = Array.from(
          { length: count },
          (_, i) => targetAngle + (count > 1 ? (i - (count - 1) / 2) * 0.12 : 0),
        );
        this.spawnIskraBolts(angles, baseDamage);
        this.fx.burst(p.x + Math.cos(targetAngle) * 32, p.y + Math.sin(targetAngle) * 32 - 4, 4, {
          colors: [hero.elementColor, '#ffe27a', '#ffffff'],
          speedMin: 30,
          speedMax: 110,
          sizeMin: 2.5,
          sizeMax: 5,
          lifeMin: 0.12,
          lifeMax: 0.25,
          shape: 'spark',
          angle: targetAngle,
          spread: 0.8,
        });
        break;
      }
      case 'shard': {
        const count = 3 + stats.extraProjectiles;
        const spread = 0.13;
        const slowFactor = clamp(0.7 - stats.slowPower, 0.35, 0.9);
        for (let i = 0; i < count; i++) {
          const angle = targetAngle + (i - (count - 1) / 2) * spread;
          const crit = this.chanceForPlayer(stats.critChance);
          this.spawnPlayerProjectile({
            kind: 'shard',
            x: p.x + Math.cos(angle) * 22,
            y: p.y + Math.sin(angle) * 22 - 4,
            vx: Math.cos(angle) * (hero.projectileSpeed ?? 580),
            vy: Math.sin(angle) * (hero.projectileSpeed ?? 580),
            radius: 7,
            damage: baseDamage * (crit ? critMult : 1),
            crit,
            pierce: stats.pierce,
            knockback: 40 * stats.knockbackMult,
            slowFactor,
            slowDuration: 1.3,
            splashOnHit: stats.splash !== null,
            color: '#9fe9ff',
            life: 1.08,
            fromHero: true,
            source: 'weapon',
            element: hero.element,
            infusions: weaponInfusions,
          });
        }
        this.fx.burst(p.x + Math.cos(targetAngle) * 28, p.y + Math.sin(targetAngle) * 28 - 4, 5, {
          colors: ['#c9f5ff', '#8fdcff', '#ffffff'],
          speedMin: 30,
          speedMax: 120,
          sizeMin: 2.5,
          sizeMax: 5,
          lifeMin: 0.15,
          lifeMax: 0.3,
          shape: 'star',
          angle: targetAngle,
          spread: 0.9,
        });
        break;
      }
      case 'bomb': {
        const count = 1 + stats.extraProjectiles;
        const nearest = this.getNearestEnemies(p.x, p.y, 10);
        for (let i = 0; i < count; i++) {
          const tgt = nearest[i] ?? nearest[0];
          if (!tgt && i > 0) break;
          let tx = tgt ? tgt.x : p.x + Math.cos(targetAngle) * 240 * stats.bombAttackRangeMult;
          let ty = tgt ? tgt.y : p.y + Math.sin(targetAngle) * 240 * stats.bombAttackRangeMult;
          if (i > 0 && nearest.length <= 1) {
            const off = this.rng.angle();
            tx += Math.cos(off) * 64;
            ty += Math.sin(off) * 64;
          }
          tx = clamp(tx, PLAY_MIN_X, PLAY_MAX_X);
          ty = clamp(ty, PLAY_MIN_Y, PLAY_MAX_Y);
          this.spawnBumBomb(tx, ty);
        }
        this.fx.ring(p.x, p.y, 36, 0.2, '#ffd15c', 4);
        break;
      }
      case 'slash': {
        this.performKlykSlashAttack(p.x, p.y, targetAngle, hero.colors.secondary, 2.2);
        break;
      }
      case 'chain': {
        let current = this.findNearestEnemy(p.x, p.y, hero.chainRange ?? 520);
        if (!current && !target) break;
        current = current ?? target;
        const jumps = (hero.chainJumps ?? 2) + stats.chainJumpsBonus + 1; // +1 — базовая пассивка Мольфара
        const falloff = hero.chainFalloff ?? 0.72;
        const hit = new Set<number>();
        const primary = current;
        let dmg = baseDamage;
        let fxX = p.x + Math.cos(p.aim) * 30;
        let fxY = p.y + Math.sin(p.aim) * 30 - 12;
        for (let step = 0; step <= jumps && current; step++) {
          hit.add(current.id);
          this.fx.lightning(fxX, fxY, current.x, current.y - 6, '#ffe27a', 5.5, 0.2);
          this.fx.lightning(fxX, fxY, current.x, current.y - 6, '#8fe9ff', 2.5, 0.16);
          const crit = this.chanceForPlayer(stats.critChance);
          const stun = stats.chainStunAll > 0 ? stats.chainStunAll : this.chanceForPlayer(0.25) ? 0.5 : 0;
          this.damageEnemy(current, dmg * (crit ? critMult : 1), fxX, fxY, {
            source: 'weapon',
            element: hero.element,
            infusions: weaponInfusions,
            crit,
            stunDuration: stun,
            allowSplash: false,
            splashOnHit: false,
            knockback: 25 * stats.knockbackMult,
            color: infusionsColor(weaponInfusions, '#ffe27a'),
          });
          fxX = current.x;
          fxY = current.y - 6;
          dmg *= falloff;
          current = this.findNearestEnemy(fxX, fxY, hero.chainJumpRange ?? 220, hit);
        }
        // Эхо бури: если цепь не нашла достаточно целей, неиспользованные разряды возвращаются в первую цель
        if (primary && primary.hp > 0 && hit.size < jumps + 1) {
          const echoes = jumps + 1 - hit.size;
          for (let i = 0; i < echoes; i++) {
            this.fx.lightning(p.x, p.y - 10, primary.x, primary.y - 6, '#ffe27a', 4.5, 0.17);
            this.damageEnemy(primary, baseDamage * 0.5, p.x, p.y, {
              source: 'weapon',
              element: hero.element,
              infusions: weaponInfusions,
              knockback: 10,
              color: infusionsColor(weaponInfusions, '#ffe27a'),
              allowSplash: false,
              splashOnHit: false,
            });
            if (primary.hp <= 0) break;
          }
          this.fx.ring(p.x, p.y, 64, 0.26, '#ffe27a', 4);
        }
        this.addShake(2.5, 0.12);
        break;
      }
    }

    // Артефакт «Громовая подкова»: каждая 5-я атака бьёт молнией по 3 ближайшим врагам
    if (stats.stormHorseshoe && p.attackCounter % 5 === 0) {
      this.triggerStormHorseshoe(p.x, p.y, baseDamage);
    }

    p.attackTimer = this.currentAttackInterval();
  }

  protected spawnPlayerProjectile(opts: {
    kind: ProjectileKind;
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    damage: number;
    life: number;
    color: string;
    pierce?: number;
    bounce?: number;
    crit?: boolean;
    knockback?: number;
    slowFactor?: number;
    slowDuration?: number;
    stunDuration?: number;
    splashOnHit?: boolean;
    empowered?: boolean;
    fromHero?: boolean;
    source?: Projectile['source'];
    element?: ElementId;
    infusions?: ElementId[];
  }): Projectile {
    const pr: Projectile = {
      id: this.nextId++,
      team: 'player',
      kind: opts.kind,
      x: opts.x,
      y: opts.y,
      vx: opts.vx,
      vy: opts.vy,
      radius: opts.radius,
      damage: opts.damage,
      life: opts.life,
      maxLife: opts.life,
      color: opts.color,
      pierce: opts.pierce ?? 0,
      bounce: opts.bounce ?? 0,
      hitIds: new Set<number>(),
      crit: opts.crit ?? false,
      empowered: opts.empowered,
      fromHero: opts.fromHero ?? true,
      knockback: opts.knockback ?? 0,
      slowFactor: opts.slowFactor,
      slowDuration: opts.slowDuration,
      stunDuration: opts.stunDuration,
      splashOnHit: opts.splashOnHit,
      seed: this.rng.angle(),
      source: opts.source ?? 'weapon',
      element: opts.element ?? this.hero.element,
      infusions: opts.infusions ? [...opts.infusions] : undefined,
    };
    this.projectiles.push(pr);
    return pr;
  }

  spawnEnemyProjectile(opts: {
    kind: ProjectileKind;
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius?: number;
    damage: number;
    life?: number;
    color: string;
    slowFactor?: number;
    slowDuration?: number;
    stunDuration?: number;
    homing?: number;
    wobble?: number;
    element?: ElementId;
  }): Projectile {
    const pr: Projectile = {
      id: this.nextId++,
      team: 'enemy',
      kind: opts.kind,
      x: opts.x,
      y: opts.y,
      vx: opts.vx,
      vy: opts.vy,
      radius: opts.radius ?? 8,
      damage: opts.damage,
      life: opts.life ?? 5,
      maxLife: opts.life ?? 5,
      color: opts.color,
      pierce: 0,
      bounce: 0,
      hitIds: new Set<number>(),
      crit: false,
      fromHero: false,
      knockback: 0,
      slowFactor: opts.slowFactor,
      slowDuration: opts.slowDuration,
      stunDuration: opts.stunDuration,
      homing: opts.homing,
      wobble: opts.wobble,
      seed: this.rng.angle(),
      element: opts.element ?? 'physical',
    };
    this.projectiles.push(pr);
    return pr;
  }

  // ── Способности на порогах атрибутов ───────────────────────────────────────

  // ── Новые способности Магии ─────────────────────────────────────────────

  private placeBumMine(): void {
    const p = this.player;
    const stats = this.stats;
    const mine: BumMine = {
      id: this.nextId++,
      x: p.x,
      y: p.y,
      triggerRadius: stats.bumMineTriggerRadius,
      blastRadius: stats.bumMineBlastRadius,
      damage: this.hero.attackDamage * stats.damageMult * stats.bumMineDamageMult,
    };
    this.bumMines.push(mine);
    this.fx.ring(p.x, p.y, 20, 0.22, '#ffd15c', 3, false, 8);
  }

  private updateBumMines(_dt: number): void {
    if (this.bumMines.length === 0) return;
    const p = this.player;
    const survivors: BumMine[] = [];
    for (const mine of this.bumMines) {
      const triggered = this.enemies.some(
        (enemy) => enemy.hp > 0 && !enemy.intangible && Math.hypot(enemy.x - mine.x, enemy.y - mine.y) <= mine.triggerRadius,
      );
      if (!triggered) {
        survivors.push(mine);
        continue;
      }
      this.sfx('explosion');
      this.addShake(5, 0.22);
      this.fx.ring(mine.x, mine.y, mine.blastRadius, 0.42, '#ffb347', 9);
      this.fx.ring(mine.x, mine.y, mine.blastRadius * 0.65, 0.3, '#fff4d6', 5);
      this.fx.burst(mine.x, mine.y, 22, {
        colors: ['#ffb347', '#ff6b6b', '#ffe27a', '#ffffff'],
        speedMin: 80,
        speedMax: 340,
        sizeMin: 4,
        sizeMax: 9,
        lifeMin: 0.3,
        lifeMax: 0.65,
        shape: 'star',
      });
      this.aoeDamageEnemies(mine.x, mine.y, mine.blastRadius, mine.damage, {
        source: 'ability',
        element: 'physical',
        color: '#ffd15c',
        knockback: 220,
      });
      // Расталкиваем всех в радиусе взрыва, включая героя (без урона ему)
      for (const enemy of this.enemies) {
        if (enemy.hp <= 0) continue;
        const dx = enemy.x - mine.x;
        const dy = enemy.y - mine.y;
        const dist = Math.hypot(dx, dy);
        if (dist > mine.blastRadius + enemy.radius) continue;
        const nx = dist > 0.01 ? dx / dist : 1;
        const ny = dist > 0.01 ? dy / dist : 0;
        const force = 420 * (1 - clamp(dist / mine.blastRadius, 0, 1) * 0.45);
        enemy.knockVx += nx * force;
        enemy.knockVy += ny * force;
      }
      const pdx = p.x - mine.x;
      const pdy = p.y - mine.y;
      const pdist = Math.hypot(pdx, pdy);
      if (pdist <= mine.blastRadius + p.radius) {
        const nx = pdist > 0.01 ? pdx / pdist : 1;
        const ny = pdist > 0.01 ? pdy / pdist : 0;
        p.knockVx += nx * 520;
        p.knockVy += ny * 520;
      }
    }
    this.bumMines = survivors;
  }

  private startBumCar(axisX: number, axisY: number): void {
    const p = this.player;
    let dx = axisX;
    let dy = axisY;
    if (Math.hypot(dx, dy) < 0.1) {
      dx = Math.cos(p.aim);
      dy = Math.sin(p.aim);
    }
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    this.car = {
      id: this.nextId++,
      x: p.x,
      y: p.y,
      dirX: dx,
      dirY: dy,
      life: 5,
      maxLife: 5,
      driverInside: true,
    };
    p.dashTime = 0;
    p.invuln = Math.max(p.invuln, 0.2);
    this.sfx('dash');
    this.fx.ring(p.x, p.y, 54, 0.3, '#ffb347', 6);
    this.fx.burst(p.x, p.y + 14, 10, {
      colors: ['#ffb347', '#ffe27a', '#ffffff'],
      speedMin: 40,
      speedMax: 150,
      sizeMin: 3,
      sizeMax: 6,
      lifeMin: 0.2,
      lifeMax: 0.4,
      shape: 'dot',
    });
  }

  private exitBumCar(): void {
    const car = this.car;
    if (!car || !car.driverInside) return;
    car.driverInside = false;
    const p = this.player;
    p.x = clamp(car.x, PLAY_MIN_X, PLAY_MAX_X);
    p.y = clamp(car.y, PLAY_MIN_Y, PLAY_MAX_Y);
    p.invuln = Math.max(p.invuln, 0.25);
    this.fx.ring(car.x, car.y, 38, 0.25, '#ffd15c', 4);
  }

  private updateBumCar(dt: number): void {
    const car = this.car;
    if (!car) return;
    const p = this.player;
    car.life -= dt;
    if (car.driverInside) {
      const speed = 380;
      car.x = clamp(car.x + car.dirX * speed * dt, PLAY_MIN_X, PLAY_MAX_X);
      car.y = clamp(car.y + car.dirY * speed * dt, PLAY_MIN_Y, PLAY_MAX_Y);
      p.x = car.x;
      p.y = car.y;
      p.dashTime = 0;
      p.invuln = Math.max(p.invuln, 0.15);
      p.animTime += dt;
      if (this.chanceForPlayer(0.35)) {
        this.fx.burst(p.x - car.dirX * 22, p.y + 16, 1, {
          colors: ['#7b6a5a', '#ffb347', '#ff8a3d'],
          speedMin: 20,
          speedMax: 70,
          sizeMin: 3,
          sizeMax: 6,
          lifeMin: 0.2,
          lifeMax: 0.4,
          shape: 'dot',
          radius: 4,
        });
      }
    }
    if (car.life <= 0) this.explodeBumCar();
  }

  private explodeBumCar(): void {
    const car = this.car;
    if (!car) return;
    const p = this.player;
    const stats = this.stats;
    const hadDriver = car.driverInside;
    this.car = null;
    this.sfx('explosion');
    this.addShake(14, 0.6);
    this.screenFlash('#ff8a3d', 0.38);
    this.fx.ring(car.x, car.y, 500, 0.85, '#ff8a3d', 18, false, 36);
    this.fx.ring(car.x, car.y, 350, 0.65, '#ffe27a', 10, false, 26);
    this.fx.burst(car.x, car.y, 42, {
      colors: ['#ff8a3d', '#ffe27a', '#ff6b6b', '#ffffff'],
      speedMin: 120,
      speedMax: 520,
      sizeMin: 5,
      sizeMax: 11,
      lifeMin: 0.45,
      lifeMax: 0.95,
      shape: 'star',
    });
    const damage = this.hero.attackDamage * stats.damageMult * 10;
    this.aoeDamageEnemies(car.x, car.y, 500, damage, {
      source: 'ability',
      element: 'physical',
      color: '#ff8a3d',
      knockback: 280,
    });
    if (hadDriver) {
      p.x = clamp(car.x, PLAY_MIN_X, PLAY_MAX_X);
      p.y = clamp(car.y, PLAY_MIN_Y, PLAY_MAX_Y);
      p.invuln = 0;
      this.damagePlayer(stats.maxHp * 0.9, car.x, car.y, 'physical', `bum_car:${car.id}`, {
        ignoreShield: true,
        ignoreModifiers: true,
        ignoreInvuln: true,
      });
    }
    p.bumCarReadyAt = this.time + stats.bumCarCooldown;
  }

  /** Складывающееся замедление: добавляет к текущему проценту замедления ещё delta. */
  private applyAdditiveSlowToEnemy(enemy: Enemy, delta: number, duration: number): void {
    if (enemy.hp <= 0 || enemy.intangible) return;
    const currentPct = this.time < enemy.slowUntil ? clamp(1 - enemy.slowFactor, 0, 0.95) : 0;
    const nextPct = clamp(currentPct + delta, 0, 0.95);
    this.applySlowToEnemy(enemy, 1 - nextPct, duration);
  }

  private updateVyugaFreezeState(enemy: Enemy, dt: number): void {
    if (this.hero.id !== 'vyuga' || !this.stats.vyugaFreeze) return;
    const isHeavy = enemy.isBoss || enemy.isMiniboss;
    if (this.time < enemy.frozenUntil) return;
    const isSlowed = this.time < enemy.slowUntil && enemy.slowFactor < 0.999;
    if (!isSlowed) {
      enemy.slowElapsed = 0;
      return;
    }
    enemy.slowElapsed += dt;
    if (enemy.slowElapsed < 3) return;
    enemy.slowElapsed = 0;
    if (isHeavy) {
      const heavyDamage = 200 + enemy.maxHp * 0.02;
      this.fx.ring(enemy.x, enemy.y, 90, 0.4, '#c9f5ff', 6, false, 12);
      this.fx.floater(enemy.x, enemy.y - enemy.radius - 18, 'ЛЕДЯНОЙ ПЛЕН!', '#c9f5ff', 21, true);
      this.damageEnemy(enemy, heavyDamage, this.player.x, this.player.y, {
        source: 'ability',
        element: 'frost',
        color: '#8fe0ff',
        allowSplash: false,
        fixedDamage: true,
      });
      return;
    }
    enemy.frozenUntil = this.time + 1;
    enemy.knockVx = 0;
    enemy.knockVy = 0;
    enemy.slowElapsed = 0;
    this.fx.ring(enemy.x, enemy.y, enemy.radius * 2.4, 0.35, '#8fe0ff', 6, false, 10);
    this.fx.burst(enemy.x, enemy.y, 12, {
      colors: ['#8fe0ff', '#c9f5ff', '#ffffff'],
      speedMin: 40,
      speedMax: 160,
      sizeMin: 3,
      sizeMax: 6,
      lifeMin: 0.25,
      lifeMax: 0.5,
      shape: 'star',
    });
    this.fx.floater(enemy.x, enemy.y - enemy.radius - 10, 'ЛЕДЫШКА!', '#8fe0ff', 19, true);
  }

  private placeKlykMark(): void {
    const stats = this.stats;
    const limit = stats.klykMaxMarks;
    if (limit <= 0) return;
    const alive = this.enemies.filter((enemy) => enemy.hp > 0);
    if (alive.length === 0) return;
    const unmarkedBefore = alive.filter((enemy) => !enemy.klykMarked);
    let target: Enemy | null = unmarkedBefore.length > 0 ? this.rng.pick(unmarkedBefore) : null;
    while (this.klykMarks.length >= limit) {
      const oldest = this.klykMarks.shift();
      if (oldest !== undefined) {
        const oldEnemy = this.enemies.find((enemy) => enemy.id === oldest);
        if (oldEnemy) oldEnemy.klykMarked = false;
      }
    }
    if (!target) {
      const unmarkedAfter = alive.filter((enemy) => !enemy.klykMarked);
      target = this.rng.pick(unmarkedAfter.length > 0 ? unmarkedAfter : alive);
    }
    if (!target || target.klykMarked) return;
    target.klykMarked = true;
    this.klykMarks.push(target.id);
    this.fx.ring(target.x, target.y, target.radius * 1.6, 0.25, '#ff3b5c', 3, false, 8);
  }

  private removeKlykMark(enemyId: number): void {
    this.klykMarks = this.klykMarks.filter((id) => id !== enemyId);
    const enemy = this.enemies.find((e) => e.id === enemyId);
    if (enemy) enemy.klykMarked = false;
  }

  private performKlykShadowAttack(shadow: KlykShadow): void {
    const enemy = this.enemies.find((e) => e.id === shadow.enemyId && e.hp > 0);
    if (!enemy) return;
    const p = this.player;
    const stats = this.stats;
    const baseDamage = this.hero.attackDamage * stats.damageMult;
    p.attackCounter++;
    this.fx.burst(shadow.x, shadow.y - 6, 8, {
      colors: ['#17152f', '#ff3b5c', '#ff8fa3'],
      speedMin: 40,
      speedMax: 160,
      sizeMin: 3,
      sizeMax: 6,
      lifeMin: 0.2,
      lifeMax: 0.4,
      shape: 'dot',
    });
    // Копия проводит полноценную атаку Клыка со всеми его бонусами:
    // дуги замаха, криты, стихии, артефакты и пороговые эффекты.
    this.performKlykSlashAttack(shadow.x, shadow.y, shadow.angle, '#ff3b5c', 0.8);
    if (stats.stormHorseshoe && p.attackCounter % 5 === 0) {
      this.triggerStormHorseshoe(shadow.x, shadow.y, baseDamage);
    }
  }

  private consumeKlykMarksOnDash(): void {
    const ids = [...this.klykMarks];
    for (const enemyId of ids) {
      const enemy = this.enemies.find((e) => e.id === enemyId && e.hp > 0);
      this.removeKlykMark(enemyId);
      if (!enemy) continue;
      const angle = Math.atan2(enemy.y - this.player.y, enemy.x - this.player.x);
      const shadow: KlykShadow = {
        id: this.nextId++,
        x: clamp(enemy.x - Math.cos(angle) * 42, PLAY_MIN_X, PLAY_MAX_X),
        y: clamp(enemy.y - Math.sin(angle) * 32, PLAY_MIN_Y, PLAY_MAX_Y),
        angle,
        timer: 0.32,
        maxTimer: 0.32,
        enemyId: enemy.id,
        attacked: true,
      };
      this.klykShadows.push(shadow);
      this.performKlykShadowAttack(shadow);
    }
  }

  private updateKlykShadows(dt: number): void {
    // Убираем метки с погибших/исчезнувших врагов
    if (this.klykMarks.length > 0) {
      const aliveIds = new Set(this.enemies.filter((e) => e.hp > 0).map((e) => e.id));
      for (const id of [...this.klykMarks]) {
        if (!aliveIds.has(id)) {
          const enemy = this.enemies.find((e) => e.id === id);
          if (enemy) enemy.klykMarked = false;
        }
      }
      this.klykMarks = this.klykMarks.filter((id) => aliveIds.has(id));
    }
    if (this.klykShadows.length === 0) return;
    for (const shadow of this.klykShadows) shadow.timer -= dt;
    this.klykShadows = this.klykShadows.filter((shadow) => shadow.timer > 0);
  }

  private spawnStormCloud(origin: Enemy): void {
    const stats = this.stats;
    this.stormClouds.push({
      id: this.nextId++,
      x: origin.x,
      y: origin.y,
      timer: 0,
      attacksLeft: stats.molfarStormCloudAttacks,
      follow: stats.molfarStormCloudFollow,
      radius: 110,
    });
  }

  private updateStormClouds(dt: number): void {
    if (this.stormClouds.length === 0) return;
    const survivors: StormCloud[] = [];
    for (const cloud of this.stormClouds) {
      let nearest: Enemy | null = null;
      if (cloud.follow) {
        let bestDist = Infinity;
        for (const enemy of this.enemies) {
          if (enemy.hp <= 0) continue;
          const d = Math.hypot(enemy.x - cloud.x, enemy.y - cloud.y);
          if (d < bestDist) {
            bestDist = d;
            nearest = enemy;
          }
        }
        if (nearest) {
          const dx = nearest.x - cloud.x;
          const dy = nearest.y - cloud.y;
          const d = Math.hypot(dx, dy);
          if (d > 0.5) {
            const step = Math.min(d, 320 * dt);
            cloud.x += (dx / d) * step;
            cloud.y += (dy / d) * step;
          }
        }
      }
      cloud.timer -= dt;
      if (cloud.timer <= 0) {
        cloud.timer = 3;
        const centerX = cloud.follow && nearest ? nearest.x : cloud.x;
        const centerY = cloud.follow && nearest ? nearest.y : cloud.y;
        const damage = this.periodicDamage(12);
        for (let i = 0; i < 3; i++) {
          const a = this.rng.angle();
          const r = this.rng.range(0, 65);
          const tx = clamp(centerX + Math.cos(a) * r, PLAY_MIN_X, PLAY_MAX_X);
          const ty = clamp(centerY + Math.sin(a) * r, PLAY_MIN_Y, PLAY_MAX_Y);
          this.fx.lightning(cloud.x, cloud.y - 120, tx, ty, '#ffe27a', 5, 0.22);
          this.fx.lightning(cloud.x, cloud.y - 120, tx, ty, '#8fe9ff', 2.2, 0.16);
          this.aoeDamageEnemies(tx, ty, 55, damage, {
            source: 'ability',
            element: 'storm',
            color: '#ffe27a',
            knockback: 20,
            stunDuration: 0.1,
          });
        }
        cloud.attacksLeft--;
      }
      if (cloud.attacksLeft > 0) survivors.push(cloud);
    }
    this.stormClouds = survivors;
  }

  private periodicDamage(base: number, scale = 1): number {
    const p = this.player;
    return (base + 2.2 * p.attrs.arcana + 1.2 * p.attrs.element) * this.stats.abilityMult * scale;
  }

  private updateAbilities(dt: number): void {
    const p = this.player;
    const stats = this.stats;
    const vitality = p.attrs.vitality;
    const elAttr = p.attrs.element;

    // Аура (Живучесть 6) — у каждого героя своя стихия и эффект
    if (stats.aura) {
      p.auraTimer -= dt;
      if (p.auraTimer <= 0) {
        p.auraTimer = 0.5;
        const aura = stats.aura;
        const radius = aura.radius * stats.areaMult;
        const nearby = this.enemies.filter((e) => e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius);
        if (nearby.length > 0) {
          this.fx.ring(p.x, p.y + 4, radius, 0.4, aura.color, 4, false, radius * 0.7);
          this.fx.burst(p.x, p.y, 7, {
            colors: [aura.color, '#ffffff'],
            speedMin: 60,
            speedMax: 180,
            sizeMin: 3,
            sizeMax: 6,
            lifeMin: 0.25,
            lifeMax: 0.5,
            shape: 'leaf',
            radius,
          });
          const dmg = (aura.dps * 0.5 + 1.0 * vitality + 0.8 * elAttr) * stats.abilityMult;
          for (const enemy of nearby) {
            this.damageEnemy(enemy, dmg, p.x, p.y, {
              source: 'ability',
              element: aura.element,
              allowSplash: false,
              knockback: 15,
              slowFactor: aura.slowFactor,
              slowDuration: aura.slowDuration,
              color: aura.color,
              size: 17,
            });
          }
        }
      }
    }

    // Бум (Магия 6): мина каждые 3 секунды
    if (this.hero.id === 'bum' && stats.bumMineInterval > 0) {
      p.bumMineTimer -= dt;
      if (p.bumMineTimer <= 0) {
        p.bumMineTimer = stats.bumMineInterval;
        this.placeBumMine();
      }
    }

    // Клык (Магия 6/10): метки на врагах
    if (this.hero.id === 'klyk' && stats.klykMarkInterval > 0) {
      p.klykMarkTimer -= dt;
      if (p.klykMarkTimer <= 0) {
        if (this.enemies.some((enemy) => enemy.hp > 0)) {
          p.klykMarkTimer = stats.klykMarkInterval;
          this.placeKlykMark();
        } else {
          p.klykMarkTimer = 0.25;
        }
      }
    }

    // Мольфар (Магия 6/10): грозовые тучи появляются строго раз в 5 секунд.
    // Таймер появления идёт независимо от времени жизни уже существующих туч.
    if (this.hero.id === 'molfar' && stats.molfarStormCloudInterval > 0) {
      p.molfarCloudTimer -= dt;
      while (p.molfarCloudTimer <= 0) {
        p.molfarCloudTimer += stats.molfarStormCloudInterval;
        const alive = this.enemies.filter((enemy) => enemy.hp > 0);
        if (alive.length > 0) {
          this.spawnStormCloud(this.rng.pick(alive));
          this.fx.ring(this.player.x, this.player.y, 60, 0.24, '#ffe27a', 4);
          this.sfx('shoot_chain');
        }
      }
    }

    // Вьюга (Магия 6): снежная метель вокруг героя
    if (this.hero.id === 'vyuga' && stats.vyugaBlizzard) {
      p.blizzardTimer -= dt;
      if (p.blizzardTimer <= 0) {
        p.blizzardTimer = 1;
        const radius = stats.vyugaBlizzardRadius;
        const targets = this.enemies.filter(
          (enemy) => enemy.hp > 0 && !enemy.intangible && Math.hypot(enemy.x - p.x, enemy.y - p.y) <= radius + enemy.radius,
        );
        for (const enemy of targets) {
          this.applyAdditiveSlowToEnemy(enemy, stats.vyugaBlizzardSlowBonus, 1.5);
          this.damageEnemy(enemy, stats.vyugaBlizzardDamage * stats.abilityMult, p.x, p.y, {
            source: 'ability',
            element: 'frost',
            allowSplash: false,
            color: '#8fe0ff',
            size: 18,
          });
        }
        if (targets.length > 0) this.fx.ring(p.x, p.y, radius, 0.3, '#8fe0ff', 4, false, 14);
      }
    }

    // Периодический удар по скоплению врагов (Магия 6): звёзды, миномёт, комета или метеор
    if (stats.periodicStrike) {
      p.starfallTimer -= dt;
      if (p.starfallTimer <= 0) {
        const strike = stats.periodicStrike;
        const target = this.pickMeteorTarget();
        if (target) {
          p.starfallTimer = strike.interval;
          this.sfx(strike.kind === 'mortar' ? 'shoot_bomb' : strike.kind === 'stars' ? 'shoot_bolt' : 'meteor');
          const radius = strike.radius * stats.areaMult;
          const dmg = this.periodicDamage(strike.damage);
          for (let i = 0; i < strike.count; i++) {
            const off = strike.count > 1 ? this.rng.angle() : 0;
            const offR = strike.count > 1 ? this.rng.range(28, 58) : 0;
            const tx = clamp(target.x + Math.cos(off) * offR, PLAY_MIN_X, PLAY_MAX_X);
            const ty = clamp(target.y + Math.sin(off) * offR, PLAY_MIN_Y, PLAY_MAX_Y);
            this.blasts.push({
              id: this.nextId++,
              source: 'meteor',
              x: tx,
              y: ty,
              radius,
              delay: 0.72,
              maxDelay: 0.72,
              damage: dmg,
              color: strike.color,
              fromHero: true,
              element: strike.element,
              slowFactor: strike.slowFactor,
              slowDuration: strike.slowDuration,
            });
            const a = this.rng.angle();
            const sx = tx + Math.cos(a) * 360;
            const sy = ty - 420;
            this.projectiles.push({
              id: this.nextId++,
              team: 'player',
              kind: 'meteor',
              x: sx,
              y: sy,
              vx: 0,
              vy: 0,
              radius: 14,
              damage: 0,
              life: 0.72,
              maxLife: 0.72,
              color: strike.color,
              pierce: 0,
              bounce: 0,
              hitIds: new Set<number>(),
              crit: false,
              fromHero: true,
              knockback: 0,
              seed: 0,
              element: strike.element,
              lob: { sx, sy, tx, ty, t: 0, dur: 0.72, arc: 0 },
            });
          }
        } else {
          p.starfallTimer = 0.25;
        }
      }
    }

    // Периодическая нова (Магия 10, либо геройский вой Клыка)
    if (stats.periodicNova) {
      p.eclipseTimer -= dt;
      if (p.eclipseTimer <= 0) {
        const nova = stats.periodicNova;
        const radius = nova.radius * Math.sqrt(stats.areaMult);
        const targets = this.enemies.filter((e) => e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius);
        const isHowl = nova.kind === 'howl' || nova.kind === 'blood_moon';
        if (targets.length > 0 || isHowl) {
          p.eclipseTimer = nova.interval;
          const dmg = this.periodicDamage(nova.damage);
          for (const enemy of targets) {
            this.damageEnemy(enemy, dmg, p.x, p.y, {
              source: 'ability',
              element: nova.element,
              slowFactor: nova.slowFactor,
              slowDuration: nova.slowDuration,
              stunDuration: nova.stunDuration,
              knockback: isHowl ? 140 : 80,
              color: nova.color,
              size: 23,
              allowSplash: false,
            });
          }
          if (nova.kind === 'fire' || nova.kind === 'frost' || nova.kind === 'storm') {
            this.fx.ring(p.x, p.y, radius, 0.7, nova.color, 16, false, 30);
            this.fx.ring(p.x, p.y, radius * 0.85, 0.55, '#ffffff', 5, false, 20);
            this.fx.burst(p.x, p.y, 34, {
              colors: [nova.color, '#ffffff', '#ffe27a'],
              speedMin: 160,
              speedMax: 520,
              sizeMin: 4,
              sizeMax: 9,
              lifeMin: 0.4,
              lifeMax: 0.85,
              shape: 'star',
            });
            this.screenFlash(nova.color, 0.28);
            this.addShake(8, 0.35);
            this.sfx('eclipse');
          } else if (nova.kind === 'howl') {
            this.fx.ring(p.x, p.y, radius, 0.5, nova.color, 9, false, 36);
            this.fx.ring(p.x, p.y, radius * 0.72, 0.36, '#ffffff', 4, false, 24);
            this.fx.burst(p.x, p.y, 18, {
              colors: [nova.color, '#ffd6e0', '#ffffff'],
              speedMin: 90,
              speedMax: 280,
              sizeMin: 3,
              sizeMax: 7,
              lifeMin: 0.25,
              lifeMax: 0.5,
              shape: 'spark',
            });
            this.fx.floater(p.x, p.y - 64, 'ЛУННЫЙ ВОЙ!', nova.color, 26, true);
            this.addShake(4, 0.22);
          } else {
            this.fx.ring(p.x, p.y, radius, 0.75, nova.color, 18, false, 40);
            this.fx.ring(p.x, p.y, radius * 0.8, 0.55, '#ffd15c', 6, false, 24);
            this.fx.ring(p.x, p.y, radius * 0.55, 0.4, '#ffffff', 4, false, 16);
            this.fx.burst(p.x, p.y, 34, {
              colors: [nova.color, '#ffd15c', '#b9ef5a', '#ffffff'],
              speedMin: 140,
              speedMax: 480,
              sizeMin: 4,
              sizeMax: 10,
              lifeMin: 0.4,
              lifeMax: 0.9,
              shape: 'star',
            });
            this.screenFlash(nova.color, 0.3);
            this.addShake(8, 0.35);
            this.sfx('eclipse');
          }
        } else {
          p.eclipseTimer = 0.3;
        }
      }
    }

    // Артефакт «Ледяные чётки»: периодическая морозная волна вокруг героя
    if (stats.frostBeads) {
      p.frostBeadsTimer -= dt;
      if (p.frostBeadsTimer <= 0) {
        const radius = 155 * Math.sqrt(stats.areaMult);
        const targets = this.enemies.filter((e) => e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius);
        if (targets.length > 0) {
          p.frostBeadsTimer = 6.5 * this.stats.cooldownMult;
          const dmg = (18 + 1.6 * p.attrs.arcana + 1.2 * p.attrs.element) * this.artifactPower * stats.abilityMult;
          for (const enemy of targets) {
            this.damageEnemy(enemy, dmg, p.x, p.y, {
              source: 'ability',
              element: 'frost',
              slowFactor: 0.6,
              slowDuration: 1.4,
              color: '#9fe9ff',
              size: 21,
              allowSplash: false,
            });
          }
          this.fx.ring(p.x, p.y, radius, 0.55, '#9fe9ff', 10, false, 26);
          this.fx.ring(p.x, p.y, radius * 0.72, 0.4, '#ffffff', 4, false, 18);
          this.fx.burst(p.x, p.y, 20, {
            colors: ['#9fe9ff', '#ffffff', '#c9f5ff'],
            speedMin: 100,
            speedMax: 320,
            sizeMin: 3,
            sizeMax: 7,
            lifeMin: 0.3,
            lifeMax: 0.6,
            shape: 'star',
          });
        } else {
          p.frostBeadsTimer = 0.35;
        }
      }
    }
  }

  /** Поддерживающие импульсы Стихии / Стойкости / Удачи: щиты, волны, подарки, ускорение. */
  private updateSupport(dt: number): void {
    const p = this.player;
    const stats = this.stats;
    p.barrierFlash = Math.max(0, p.barrierFlash - dt * 2.2);
    if (this.time >= p.hasteUntil) p.hasteFactor = 1;

    // Постоянная аура холода Вьюги (Стихия 10): только замедление, без урона
    if (stats.chillAura) {
      const radius = stats.chillAura.radius * stats.areaMult;
      for (const enemy of this.enemies) {
        if (enemy.hp > 0 && !enemy.intangible && Math.hypot(enemy.x - p.x, enemy.y - p.y) <= radius + enemy.radius) {
          this.applySlowToEnemy(enemy, stats.chillAura.factor, 0.2);
        }
      }
    }

    for (const pulse of stats.supportPulses) {
      if (p.pulseTimers[pulse.id] === undefined) {
        p.pulseTimers[pulse.id] = Math.min(0.6, pulse.interval);
      }
      p.pulseTimers[pulse.id] -= dt;
      if (p.pulseTimers[pulse.id] > 0) continue;
      p.pulseTimers[pulse.id] = pulse.interval;
      this.triggerSupportPulse(pulse);
    }
  }

  private triggerSupportPulse(pulse: SupportPulseSpec): void {
    const p = this.player;
    const stats = this.stats;
    const color = pulse.color;
    switch (pulse.kind) {
      case 'barrier': {
        const shield = Math.round(stats.maxHp * (pulse.amount ?? 0.15));
        const normalShield = this.getNormalShieldHp();
        p.barrierMax = Math.max(p.barrierMax, shield);
        if (normalShield < shield) {
          p.barrierHp = this.getColdShieldHp() + shield;
          this.fx.ring(p.x, p.y, 62, 0.4, color, 6, false, 12);
          this.fx.burst(p.x, p.y, 12, {
            colors: [color, '#ffffff'],
            speedMin: 40,
            speedMax: 150,
            sizeMin: 3,
            sizeMax: 6,
            lifeMin: 0.25,
            lifeMax: 0.5,
            shape: 'star',
          });
          this.fx.floater(p.x, p.y - 62, 'Щит!', color, 20, true);
          this.sfx('pickup');
        }
        break;
      }
      case 'cleanse': {
        const hadStatus = this.time < p.slowUntil || this.time < p.stunUntil;
        p.slowUntil = 0;
        p.slowFactor = 1;
        p.stunUntil = 0;
        if (hadStatus) {
          this.fx.ring(p.x, p.y, 64, 0.35, color, 5);
          this.fx.floater(p.x, p.y - 60, 'Сброс!', color, 19, true);
        }
        break;
      }
      case 'slowNova': {
        const radius = (pulse.radius ?? 160) * stats.areaMult;
        let hit = false;
        for (const enemy of this.enemies) {
          if (enemy.hp <= 0 || enemy.intangible) continue;
          if (Math.hypot(enemy.x - p.x, enemy.y - p.y) <= radius + enemy.radius) {
            this.applySlowToEnemy(enemy, pulse.factor ?? 0.55, pulse.duration ?? 2);
            hit = true;
          }
        }
        this.fx.ring(p.x, p.y, radius, 0.5, color, 7, false, 14);
        this.fx.ring(p.x, p.y, radius * 0.7, 0.35, '#ffffff', 3, false, 8);
        if (hit) {
          this.fx.burst(p.x, p.y, 16, {
            colors: [color, '#ffffff'],
            speedMin: 70,
            speedMax: 240,
            sizeMin: 3,
            sizeMax: 7,
            lifeMin: 0.3,
            lifeMax: 0.6,
            shape: 'star',
          });
        }
        break;
      }
      case 'stunNova': {
        const radius = (pulse.radius ?? 220) * stats.areaMult;
        const candidates = this.enemies
          .filter((e) => e.hp > 0 && !e.intangible && Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius)
          .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
        const limit = pulse.targets ?? candidates.length;
        let hit = 0;
        for (const enemy of candidates.slice(0, limit)) {
          const before = enemy.stunUntil;
          this.applyStunToEnemy(enemy, pulse.duration ?? 0.5);
          if (enemy.stunUntil > before) {
            hit++;
            this.fx.lightning(p.x, p.y - 10, enemy.x, enemy.y - 6, color, 4.5, 0.2);
          }
        }
        this.fx.ring(p.x, p.y, radius, 0.35, color, 4, false, 8);
        if (hit > 0) this.fx.floater(p.x, p.y - 62, pulse.label, color, 19, true);
        break;
      }
      case 'heal': {
        const amount = Math.round(stats.maxHp * (pulse.amount ?? 0.08));
        const healed = this.healPlayer(amount);
        if (healed > 0) {
          this.fx.ring(p.x, p.y, 58, 0.35, color, 5, false, 10);
          this.fx.floater(p.x, p.y - 62, `+${Math.round(healed)} HP`, color, 21, true);
        }
        break;
      }
      case 'gift': {
        const angle = this.rng.angle();
        const dist = this.rng.range(38, 66);
        const gx = clamp(p.x + Math.cos(angle) * dist, PLAY_MIN_X, PLAY_MAX_X);
        const gy = clamp(p.y + Math.sin(angle) * dist, PLAY_MIN_Y, PLAY_MAX_Y);
        const injured = this.hero.id !== 'vyuga' && p.hp < stats.maxHp * 0.7;
        if (injured) {
          this.spawnPickup(gx, gy, 0, Math.round(stats.maxHp * (pulse.amount ?? 0.08)));
        } else {
          const xpValue = Math.max(2, Math.round(2 + p.level * 0.35));
          this.spawnPickup(gx, gy, xpValue, 0);
        }
        this.fx.ring(gx, gy, 42, 0.4, color, 4, false, 6);
        this.fx.burst(gx, gy, 10, {
          colors: [color, '#fff4d6', '#ffffff'],
          speedMin: 30,
          speedMax: 120,
          sizeMin: 3,
          sizeMax: 6,
          lifeMin: 0.25,
          lifeMax: 0.5,
          shape: 'star',
        });
        this.fx.floater(p.x, p.y - 62, pulse.label, color, 18, true);
        break;
      }
      case 'haste': {
        p.hasteUntil = Math.max(p.hasteUntil, this.time + (pulse.duration ?? 4));
        p.hasteFactor = Math.max(p.hasteFactor, pulse.factor ?? 1.25);
        this.fx.ring(p.x, p.y, 64, 0.35, color, 5, false, 8);
        this.fx.burst(p.x, p.y, 12, {
          colors: [color, '#ffffff', '#ffe27a'],
          speedMin: 50,
          speedMax: 180,
          sizeMin: 3,
          sizeMax: 6,
          lifeMin: 0.25,
          lifeMax: 0.5,
          shape: 'spark',
        });
        this.fx.floater(p.x, p.y - 60, pulse.label, color, 19, true);
        break;
      }
      case 'jackpot': {
        const roll = this.rng.int(0, 2);
        const vyugaShieldInsteadOfHeal = roll === 0 && this.hero.id === 'vyuga';
        if (roll === 0 && !vyugaShieldInsteadOfHeal) {
          const amount = Math.round(stats.maxHp * (pulse.amount ?? 0.1));
          const healed = this.healPlayer(amount);
          if (healed > 0) {
            this.fx.ring(p.x, p.y, 66, 0.4, '#8fe07a', 6, false, 10);
            this.fx.floater(p.x, p.y - 62, `Лечение +${Math.round(healed)}`, '#8fe07a', 21, true);
          }
        } else if (roll === 1 || vyugaShieldInsteadOfHeal) {
          const shield = Math.round(stats.maxHp * (pulse.amount ?? 0.1) * 1.35);
          const normalShield = this.getNormalShieldHp();
          p.barrierMax = Math.max(p.barrierMax, shield);
          p.barrierHp = this.getColdShieldHp() + Math.min(p.barrierMax, Math.max(normalShield, shield));
          this.fx.ring(p.x, p.y, 66, 0.4, '#8fe9ff', 6, false, 10);
          this.fx.floater(p.x, p.y - 62, 'Щит!', '#8fe9ff', 21, true);
        } else {
          p.hasteUntil = Math.max(p.hasteUntil, this.time + (pulse.duration ?? 3.5));
          p.hasteFactor = Math.max(p.hasteFactor, pulse.factor ?? 1.3);
          this.fx.ring(p.x, p.y, 66, 0.4, '#ffe27a', 6, false, 10);
          this.fx.floater(p.x, p.y - 62, 'Ускорение!', '#ffe27a', 21, true);
        }
        this.fx.burst(p.x, p.y, 16, {
          colors: [color, '#ffd15c', '#ffffff', '#ff8fc7'],
          speedMin: 60,
          speedMax: 220,
          sizeMin: 3,
          sizeMax: 7,
          lifeMin: 0.3,
          lifeMax: 0.6,
          shape: 'star',
        });
        this.sfx('pickup');
        break;
      }
    }
  }

  private pickMeteorTarget(): Enemy | null {
    // Ищем врага, вокруг которого больше всего соседей (самое плотное скопление)
    const alive = this.enemies.filter((e) => e.hp > 0 && e.intangible !== true);
    if (alive.length === 0) return null;
    if (alive.length <= 4) return alive[Math.floor(this.rng.next() * alive.length)];
    let best = alive[0];
    let bestScore = -1;
    const samples = Math.min(alive.length, 16);
    for (let i = 0; i < samples; i++) {
      const cand = alive[Math.floor(this.rng.next() * alive.length)];
      let score = 0;
      for (const other of alive) {
        if (Math.hypot(other.x - cand.x, other.y - cand.y) < 120) score++;
      }
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }
    return best;
  }

  // ── Урон и смерть врагов ───────────────────────────────────────────────────

  private applySlowToEnemy(enemy: Enemy, factor: number, duration: number): void {
    if (enemy.hp <= 0 || enemy.intangible) return;
    const heavy = enemy.isBoss || enemy.isMiniboss;
    const resist = heavy ? 0.5 : 1;
    const effective = 1 - (1 - factor) * resist;
    if (this.time < enemy.slowUntil) {
      enemy.slowFactor = Math.min(enemy.slowFactor, effective);
    } else {
      enemy.slowFactor = effective;
    }
    enemy.slowUntil = Math.max(enemy.slowUntil, this.time + duration * (heavy ? 0.6 : 1));
  }

  private applyStunToEnemy(enemy: Enemy, duration: number): void {
    if (enemy.hp <= 0 || enemy.intangible || enemy.isBoss || enemy.isMiniboss) return;
    enemy.stunUntil = Math.max(enemy.stunUntil, this.time + duration);
  }

  /** Наносит урон врагу. Возвращает фактически нанесённый урон. */
  damageEnemy(enemy: Enemy, rawDamage: number, fromX: number, fromY: number, opts: DamageOptions = {}): number {
    if (enemy.hp <= 0 || rawDamage <= 0) return 0;
    if (enemy.intangible) return 0;
    // Некоторые враги (скелет, призрак, тыквенный рыцарь) полностью невосприимчивы к яду
    if (opts.dot && opts.element === 'poison' && enemy.poisonImmune) return 0;
    if (opts.fixedDamage) {
      const dealt = Math.min(rawDamage, enemy.hp);
      enemy.hp = Math.max(0, enemy.hp - rawDamage);
      enemy.hitFlash = Math.max(enemy.hitFlash, 0.18);
      this.damageDealt += dealt;
      if (!opts.silent) {
        const fixedColor = opts.color ?? '#8fe0ff';
        this.fx.floater(enemy.x, enemy.y - enemy.radius - 6, String(Math.round(rawDamage)), fixedColor, opts.size ?? 22, false);
      }
      if (enemy.hp <= 0) this.onEnemyKilled(enemy, opts);
      return dealt;
    }
    const targetWasFullHp = enemy.hp >= enemy.maxHp - 0.001;
    const primary = opts.element ?? 'physical';
    const infusions = opts.dot
      ? []
      : [...new Set((opts.infusions ?? []).filter((el) => el !== 'physical' && el !== primary && !(enemy.poisonImmune && el === 'poison')))];
    const portions = new Map<ElementId, number>();
    let amount = rawDamage;
    // Вьюга (Магия 3): замедление усиливает ледяной урон
    let frostSlowAmp = 1;
    if (this.hero.id === 'vyuga' && this.stats.vyugaFrostSlowAmp) {
      const slowPct =
        this.time < enemy.frozenUntil
          ? 1.5
          : this.time < enemy.slowUntil
            ? clamp(1 - enemy.slowFactor, 0, 2)
            : 0;
      frostSlowAmp += slowPct;
    }

    if (!opts.dot) {
      amount = 0;
      let primaryPart = rawDamage;
      if (primary !== 'physical' && !(enemy.poisonImmune && primary === 'poison')) {
        primaryPart *= this.stats.elementMult[primary] ?? 1;
        primaryPart *= clamp(1 - (enemy.resist?.[primary] ?? 0), 0.2, 2.0);
        if (primary === 'frost') primaryPart *= frostSlowAmp;
        portions.set(primary, primaryPart);
      } else if (enemy.poisonImmune && primary === 'poison') {
        primaryPart = 0;
      }
      amount += primaryPart;
      if (this.hero.id === 'iskra' && opts.source === 'weapon') {
        // Стихийные части Искры: огонь и яд дают +10% базового урона своей стихией;
        // гроза не добавляет урон, а накладывает шок (обрабатывается ниже).
        if (this.stats.iskraFireInfusionLevel > 0) {
          let part = rawDamage * 0.1;
          part *= this.stats.elementMult.fire ?? 1;
          part *= clamp(1 - (enemy.resist?.fire ?? 0), 0.2, 2.0);
          portions.set('fire', part);
          amount += part;
        }
        if (this.stats.iskraPoisonInfusionLevel > 0 && !enemy.poisonImmune) {
          let part = rawDamage * 0.1;
          part *= this.stats.elementMult.poison ?? 1;
          part *= clamp(1 - (enemy.resist?.poison ?? 0), 0.2, 2.0);
          portions.set('poison', part);
          amount += part;
        }
      } else {
        // Дополнительные стихии оружия остальных героев: каждая добавляет 30% базового урона своей стихией
        for (const inf of infusions) {
          let part = rawDamage * INFUSION_DAMAGE_FRACTION;
          part *= this.stats.elementMult[inf] ?? 1;
          part *= clamp(1 - (enemy.resist?.[inf] ?? 0), 0.2, 2.0);
          if (inf === 'frost') part *= frostSlowAmp;
          portions.set(inf, (portions.get(inf) ?? 0) + part);
          amount += part;
        }
      }
      if (amount <= 0) return 0;
      if (this.time < enemy.shockUntil) {
        const iskraShockBonus =
          this.hero.id === 'iskra' && this.stats.iskraStormInfusionLevel >= 2 ? this.iskraCritBonusMult() : 0;
        amount *= 1.12 + iskraShockBonus;
      }
      // Пассивка Вьюги: замедленные враги получают +18% урона
      if (opts.source === 'weapon' && this.hero.id === 'vyuga' && this.time < enemy.slowUntil) {
        amount *= 1.18;
      }
      // Костяной пёс после рывка замирает и получает +25% урона
      if (enemy.kind === 'hound' && enemy.state === 'recover') {
        amount *= 1.25;
      }
      // «Клык охотника»: процентный урон от максимального здоровья цели — полезен в долгих играх
      if (this.stats.weaponMaxHpPct > 0 && opts.source === 'weapon') {
        amount += Math.max(1, enemy.maxHp * this.stats.weaponMaxHpPct);
      }
      if (enemy.shieldUp) amount *= 0.3;
      if (this.stats.executeThreshold > 0 && enemy.hp / enemy.maxHp <= this.stats.executeThreshold) {
        amount *= 1 + this.stats.executeBonus;
      }
      amount = Math.max(1, amount);
      // Искра (Магия 10): с шансом 30% дополнительный урон по цели с полным здоровьем, на него действует крит
      if (
        this.hero.id === 'iskra' &&
        this.stats.iskraFullHpBonusChance > 0 &&
        this.stats.iskraFullHpBonusPct > 0 &&
        targetWasFullHp &&
        opts.source === 'weapon' &&
        this.chanceForPlayer(this.stats.iskraFullHpBonusChance)
      ) {
        let bonus = enemy.maxHp * this.stats.iskraFullHpBonusPct;
        if (opts.crit) bonus *= this.currentCritMult();
        amount += bonus;
      }
      // Мольфар: урон линейно растёт с расстоянием от 0 в упор до максимума на 800
      if (this.hero.id === 'molfar') {
        const dist = Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y);
        const ratio = clamp(dist / MOLFAR_DISTANCE_DAMAGE_RANGE, 0, 1);
        if (ratio <= 0) return 0;
        amount *= this.stats.molfarDistanceMaxMult * ratio;
      }
    } else {
      amount = Math.max(0.5, rawDamage);
    }

    // Планируем стихийные статусы заранее: «Солнечное пламя» добавляет весь урон горения
    // к основному удару до применения урона (чтобы смерть от него обрабатывалась один раз).
    const statusMul = 1 + this.stats.statusDurationBonus;
    let pendingBurn: { dps: number; triggerDps: number; duration: number } | null = null;
    let pendingPoison: { dps: number; duration: number } | null = null;
    let instantBurnBonus = 0;
    if (!opts.dot) {
      for (const [el, part] of portions) {
        if (part <= 0) continue;
        if (el === 'fire') {
          const duration = (3.0 + this.stats.burnDurationBonus) * statusMul;
          const dps = part * 0.1;
          const triggerDps = amount * this.stats.burnTriggerRatio;
          if (this.stats.instantBurn) {
            instantBurnBonus += (dps + triggerDps) * duration;
          } else {
            pendingBurn = { dps, triggerDps, duration };
          }
        } else if (el === 'poison') {
          pendingPoison = {
            dps: part * 0.075,
            duration: 4.0 * (1 + this.stats.poisonDurationBonus) * statusMul,
          };
        }
      }
    }
    if (instantBurnBonus > 0) amount += instantBurnBonus;

    const hpBefore = enemy.hp;
    const dealt = Math.min(amount, hpBefore);
    enemy.hp = Math.max(0, enemy.hp - amount);
    enemy.hitFlash = Math.max(enemy.hitFlash, opts.dot ? 0.06 : 0.18);
    this.damageDealt += dealt;
    // «Стылая кровь» Вьюги: ледяной урон даёт 1 щит за каждую пострадавшую цель
    if (dealt > 0 && this.hero.id === 'vyuga') {
      const frostHit = opts.dot ? primary === 'frost' : (portions.get('frost') ?? 0) > 0;
      if (frostHit) this.addColdBloodShield(1);
    }
    // Вампиризм (пассивка Клыка и артефакт «Кровавый кубок»); Вьюге лечение недоступно
    if (this.hero.id !== 'vyuga' && !opts.dot && this.stats.lifesteal > 0 && this.player.hp > 0) {
      const direct = opts.source === 'weapon' || opts.source === 'bladestorm' || opts.source === 'shatter';
      this.player.hp = Math.min(this.stats.maxHp, this.player.hp + dealt * this.stats.lifesteal * (direct ? 1 : 0.5));
    }
    // Искра (Живучесть 6): критические попадания замедляют цель на 30% на 1 с
    if (this.hero.id === 'iskra' && this.stats.iskraCritSlow && opts.crit && !opts.dot && dealt > 0) {
      this.applySlowToEnemy(enemy, 0.7, 1 * (1 + this.stats.statusDurationBonus));
    }
    // Искра (Живучесть 10): критические попадания исцеляют на 1 × критический урон
    if (this.hero.id === 'iskra' && this.stats.iskraCritHeal && opts.crit && !opts.dot && dealt > 0 && this.player.hp > 0) {
      const heal = this.currentCritMult();
      this.player.hp = Math.min(this.stats.maxHp, this.player.hp + heal);
    }

    // Отбрасывание
    const kb = opts.dot ? 0 : (opts.knockback ?? 0) * (opts.source === 'weapon' ? 1 : 0.35);
    if (kb > 0) {
      const d = Math.hypot(enemy.x - fromX, enemy.y - fromY) || 1;
      const resist = enemy.isBoss || enemy.isMiniboss || enemy.kind === 'golem' || enemy.kind === 'pumpkin' ? 0.15 : enemy.kind === 'hound' ? 0.5 : 1;
      enemy.knockVx += ((enemy.x - fromX) / d) * kb * resist;
      enemy.knockVy += ((enemy.y - fromY) / d) * kb * resist;
    }
    // Замедление от снаряда/взрыва
    if (opts.slowFactor !== undefined && opts.slowDuration) {
      this.applySlowToEnemy(enemy, opts.slowFactor, opts.slowDuration * (1 + this.stats.statusDurationBonus));
    }
    // Оглушение (боссы и минибоссы не оглушаются)
    if (opts.stunDuration) {
      this.applyStunToEnemy(enemy, opts.stunDuration);
    }

    // Стихийные эффекты от попаданий героя (основная стихия + стихийные части оружия)
    if (!opts.dot && enemy.hp > 0) {
      if (pendingBurn) {
        if (this.time >= enemy.burnUntil) {
          enemy.burnTick = 0.5;
          enemy.burnDps = 0;
          enemy.burnTriggerDps = 0;
        }
        const iskraCritBurnUpgrade =
          this.hero.id === 'iskra' &&
          opts.source === 'weapon' &&
          opts.crit &&
          this.stats.iskraFireInfusionLevel >= 2;
        if (iskraCritBurnUpgrade) {
          // Критическое попадание Искры с огненной частью 2 уровня:
          // добавляет новый урон горения к текущему и обновляет его таймер.
          enemy.burnDps += pendingBurn.dps;
          enemy.burnTriggerDps += pendingBurn.triggerDps;
        } else {
          enemy.burnDps = Math.max(enemy.burnDps, pendingBurn.dps);
          enemy.burnTriggerDps = Math.max(enemy.burnTriggerDps, pendingBurn.triggerDps);
        }
        enemy.burnUntil = Math.max(enemy.burnUntil, this.time + pendingBurn.duration);
      }
      if (pendingPoison) {
        const tickInterval = 0.5 * this.stats.poisonTickIntervalMult;
        if (this.time >= enemy.poisonUntil) {
          enemy.poisonTick = tickInterval;
          enemy.poisonDps = 0;
        }
        enemy.poisonUntil = Math.max(enemy.poisonUntil, this.time + pendingPoison.duration);
        if (this.stats.poisonStacking) enemy.poisonDps += pendingPoison.dps;
        else enemy.poisonDps = Math.max(enemy.poisonDps, pendingPoison.dps);
      }
      for (const [el, part] of portions) {
        if (part <= 0) continue;
        if (el === 'storm') {
          enemy.shockUntil = Math.max(enemy.shockUntil, this.time + 2.0 * statusMul);
        } else if (el === 'frost' && opts.slowFactor === undefined && (opts.source === 'weapon' || opts.source === 'bladestorm')) {
          this.applySlowToEnemy(enemy, clamp(0.86 - this.stats.slowPower, 0.4, 0.95), 1.2 * statusMul);
        }
      }
      // Искра, Гроза 1 уровня: пули накладывают шок без дополнительной стихийной части урона
      if (
        this.hero.id === 'iskra' &&
        this.stats.iskraStormInfusionLevel > 0 &&
        opts.source === 'weapon'
      ) {
        enemy.shockUntil = Math.max(enemy.shockUntil, this.time + 2.0 * statusMul);
      }
      // Шанс оглушения оружием (например, «Громовой оскал» Клыка)
      if (opts.source === 'weapon' && this.stats.weaponStunChance > 0 && this.chanceForPlayer(this.stats.weaponStunChance)) {
        this.applyStunToEnemy(enemy, this.stats.weaponStunDuration);
      }
    }

    const displayElement: ElementId = primary !== 'physical' ? primary : uniqueFirstElement(infusions);
    const elColor = ELEMENTS[displayElement].color;
    const color = opts.color ?? elColor;
    if (!opts.silent) {
      this.fx.floater(
        enemy.x + this.rng.range(-8, 8),
        enemy.y - enemy.radius - 6,
        `${Math.round(amount)}${opts.crit ? '!' : ''}`,
        color,
        opts.crit ? 38 : opts.size ?? 22,
        opts.crit ?? false,
      );
    }
    if (!opts.dot) {
      this.fx.burst(enemy.x, enemy.y, opts.crit ? 6 : 2, {
        colors: [color, enemy.kind === 'boss' || enemy.isMiniboss ? '#c9a3ff' : '#ffffff'],
        speedMin: 40,
        speedMax: 150,
        sizeMin: 2.5,
        sizeMax: 5,
        lifeMin: 0.15,
        lifeMax: 0.32,
        shape: 'spark',
      });
    }
    if (opts.crit) this.sfx('crit');
    else if (!opts.dot) this.sfx('hit');

    if (enemy.hp <= 0) {
      this.onEnemyKilled(enemy, opts);
    } else if (opts.source === 'weapon' && opts.splashOnHit && this.stats.splash && opts.allowSplash !== false) {
      this.shatterExplosion(enemy.x, enemy.y, dealt * this.stats.splash.frac, enemy.id, this.stats.splash.radius, primary, infusions);
    }
    return dealt;
  }

  private shatterExplosion(
    x: number,
    y: number,
    damage: number,
    excludeId: number,
    radius: number,
    element: ElementId,
    infusions: ElementId[] = [],
  ): void {
    const effectiveRadius = radius * this.stats.areaMult;
    const color = ELEMENTS[element !== 'physical' ? element : uniqueFirstElement(infusions)].color;
    this.fx.ring(x, y, effectiveRadius, 0.3, color, 5, false, 8);
    this.fx.burst(x, y, 6, {
      colors: [color, '#ffffff'],
      speedMin: 60,
      speedMax: 200,
      sizeMin: 3,
      sizeMax: 6,
      lifeMin: 0.2,
      lifeMax: 0.4,
      shape: 'dot',
      radius: 8,
    });
    const hits = [...this.enemies];
    for (const other of hits) {
      if (other.id === excludeId || other.hp <= 0 || other.intangible) continue;
      if (Math.hypot(other.x - x, other.y - y) <= effectiveRadius + other.radius) {
        this.damageEnemy(other, damage, x, y, { source: 'shatter', element, infusions, allowSplash: false, size: 18 });
      }
    }
  }

  /** Урон по области от героя (бомбы, метеоры, новы и т.п.). */
  aoeDamageEnemies(
    x: number,
    y: number,
    radius: number,
    damage: number,
    opts: {
      excludeId?: number;
      source?: DamageOptions['source'];
      color?: string;
      element?: ElementId;
      infusions?: ElementId[];
      slowFactor?: number;
      slowDuration?: number;
      knockback?: number;
      centerFalloff?: boolean;
      stunDuration?: number;
    } = {},
  ): number {
    let total = 0;
    for (const enemy of [...this.enemies]) {
      if (enemy.hp <= 0 || enemy.id === opts.excludeId) continue;
      const d = Math.hypot(enemy.x - x, enemy.y - y);
      if (d > radius + enemy.radius) continue;
      let dmg = damage;
      if (opts.centerFalloff) dmg *= 1 - 0.25 * clamp(d / radius, 0, 1);
      total += this.damageEnemy(enemy, dmg, x, y, {
        source: opts.source ?? 'blast',
        element: opts.element ?? 'physical',
        infusions: opts.infusions,
        allowSplash: false,
        color: opts.color,
        slowFactor: opts.slowFactor,
        slowDuration: opts.slowDuration,
        knockback: opts.knockback,
        stunDuration: opts.stunDuration,
        size: 23,
      });
    }
    return total;
  }

  private onEnemyKilled(enemy: Enemy, _opts: DamageOptions): void {
    const frozenDeath = this.time < enemy.frozenUntil;
    // Скелеты не умирают окончательно: рассыпаются в кучу костей, которую нужно растоптать.
    // Растаявшая ледышка не оставляет костей и посмертных эффектов.
    if (enemy.kind === 'skeleton' && !enemy.isMiniboss && !frozenDeath) {
      this.spawnBonePile(enemy, this.time < enemy.poisonUntil || _opts.element === 'poison');
      return;
    }
    this.kills++;
    if (enemy.kind !== 'skeleton') this.tryDropIskraHeart(enemy.x, enemy.y);
    const isBoss = enemy.isBoss;
    const isMini = enemy.isMiniboss;
    const wasPoisoned = !enemy.poisonImmune && (this.time < enemy.poisonUntil || _opts.element === 'poison' || !!_opts.infusions?.includes('poison'));
    if (isBoss) {
      this.onBossDefeated(enemy);
    } else if (isMini) {
      this.onMinibossDefeated(enemy);
    } else {
      this.sfx('kill');
      if (!frozenDeath) this.handleEnemyDeath(enemy);
    }

    // Искры опыта
    if (isBoss) {
      const count = 10;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        this.spawnPickup(enemy.x + Math.cos(a) * 38, enemy.y + Math.sin(a) * 30, enemy.xp / count, 1);
      }
    } else if (isMini) {
      const count = 6;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        this.spawnPickup(enemy.x + Math.cos(a) * 26, enemy.y + Math.sin(a) * 20, enemy.xp / count, 0);
      }
    } else {
      const count = clamp(Math.round(enemy.xp / 3), 1, 4);
      const value = enemy.xp / count;
      for (let i = 0; i < count; i++) {
        const a = this.rng.angle();
        this.spawnPickup(enemy.x + Math.cos(a) * 8, enemy.y + Math.sin(a) * 6, value, 0);
      }
    }

    // Взрывные частицы
    const big = isBoss || isMini || enemy.radius >= 28;
    this.fx.burst(enemy.x, enemy.y - 4, big ? 26 : 10, {
      colors: [getEnemyDef(enemy.kind).color, '#ffffff', '#ffe27a'],
      speedMin: 60,
      speedMax: big ? 380 : 230,
      sizeMin: 3,
      sizeMax: big ? 9 : 6,
      lifeMin: 0.25,
      lifeMax: big ? 0.75 : 0.5,
      shape: 'dot',
      radius: enemy.radius * 0.5,
    });
    if (big) {
      this.fx.ring(enemy.x, enemy.y, enemy.radius * 2.2, 0.4, '#ffe27a', 6);
      this.addShake(5, 0.22);
    }

    // Артефакт «Ядовитый клык»: отравленные враги взрываются облаком яда
    if (!isBoss && !isMini && this.stats.toxicTooth && wasPoisoned && this.toxicDepth < 5) {
      this.toxicDepth++;
      const radius = 86 * this.stats.areaMult;
      const dmg = (18 + 1.8 * this.player.attrs.arcana + 1.4 * this.player.attrs.element) * this.artifactPower * this.stats.abilityMult;
      this.fx.ring(enemy.x, enemy.y, radius, 0.4, '#b9ef5a', 7, false, 8);
      this.fx.burst(enemy.x, enemy.y, 14, {
        colors: ['#b9ef5a', '#e3ff9e', '#ffffff'],
        speedMin: 50,
        speedMax: 210,
        sizeMin: 3,
        sizeMax: 7,
        lifeMin: 0.25,
        lifeMax: 0.55,
        shape: 'dot',
      });
      this.aoeDamageEnemies(enemy.x, enemy.y, radius, dmg, {
        source: 'ability',
        element: 'poison',
        color: '#b9ef5a',
        knockback: 40,
      });
      this.toxicDepth--;
    }
  }

  /** Искра (Удача 3): шанс выронить сердечко, восполняющее 2 HP. */
  private tryDropIskraHeart(x: number, y: number): void {
    if (this.hero.id !== 'iskra' || this.stats.iskraHeartDropChance <= 0) return;
    if (!this.chanceForPlayer(this.stats.iskraHeartDropChance)) return;
    this.spawnPickup(x, y, 0, 2);
    this.fx.ring(x, y, 30, 0.28, '#ff8fa3', 3);
  }

  private spawnPickup(x: number, y: number, value: number, heal: number): void {
    const a = this.rng.angle();
    const speed = this.rng.range(25, 85);
    this.pickups.push({
      id: this.nextId++,
      x,
      y,
      value,
      radius: 8,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      magnet: false,
      anim: this.rng.angle(),
      seed: this.rng.angle(),
      heal,
    });
  }

  // ── Артефакты ──────────────────────────────────────────────────────────────

  /** Текущая сила артефактов (Удача + «Счастливая монетка»). */
  get artifactPower(): number {
    return artifactPotency(this.player.attrs.luck, this.player.artifacts);
  }

  /**
   * Активные перезарядки способностей и артефактов для кружков в нижней части HUD.
   * Показываем только то, что реально имеет периодическую перезарядку:
   * периодические атаки/новы, поддерживающие импульсы, «Ледяные чётки» и «Пламенное сердце».
   */
  getCooldownIndicators(): CooldownIndicator[] {
    const p = this.player;
    const stats = this.stats;
    if (!p || !stats) return [];
    const items: CooldownIndicator[] = [];
    const add = (
      id: string,
      kind: CooldownIndicator['kind'],
      name: string,
      icon: string,
      color: string,
      remainingRaw: number,
      total: number,
      readyWhenRemainingAtMost = 0,
    ): void => {
      const safeTotal = Math.max(0.1, total);
      const ready = remainingRaw <= readyWhenRemainingAtMost + 1e-4;
      items.push({
        id,
        kind,
        name,
        icon,
        color,
        remaining: ready ? 0 : clamp(remainingRaw, 0, safeTotal),
        total: safeTotal,
        ready,
      });
    };

    // Периодическая атака (Магия 6): звёздопад / бомбардировка / комета / метеор
    if (stats.periodicStrike) {
      const strike = stats.periodicStrike;
      const ability = HERO_ABILITY_MAP[`${this.hero.id}:arcana:6`];
      // Без цели таймер опрашивает поле каждые 0.25 с — это состояние «готово», а не перезарядка.
      add(
        `${this.hero.id}:arcana:6`,
        'ability',
        ability?.name ?? 'Периодическая атака',
        ability?.icon ?? '☄',
        strike.color,
        p.starfallTimer,
        strike.interval,
        0.25,
      );
    }

    // Периодическая нова (Магия 10 или геройский вой Клыка)
    if (stats.periodicNova) {
      const nova = stats.periodicNova;
      const isHowl = nova.kind === 'howl' || nova.kind === 'blood_moon';
      const abilityId = nova.kind === 'howl' ? `${this.hero.id}:arcana:6` : `${this.hero.id}:arcana:10`;
      const ability = HERO_ABILITY_MAP[abilityId];
      // Уроняющие новы без целей тоже опрашивают поле коротким таймером (0.3 с).
      add(
        abilityId,
        'ability',
        ability?.name ?? 'Периодическая нова',
        ability?.icon ?? '✺',
        nova.color,
        p.eclipseTimer,
        nova.interval,
        isHowl ? 0 : 0.3,
      );
    }

    // Поддерживающие импульсы: щиты, сброс, волны, подарки, ускорение, джекпоты
    for (const pulse of stats.supportPulses) {
      const ability = HERO_ABILITY_MAP[pulse.id];
      const initial = p.pulseTimers[pulse.id];
      const remaining = initial === undefined ? Math.min(0.6, pulse.interval) : initial;
      add(
        pulse.id,
        'ability',
        ability?.name ?? pulse.label,
        ability?.icon ?? '✦',
        pulse.color,
        remaining,
        pulse.interval,
      );
    }

    // Бум (Магия 10): перезарядка машины начинается после её взрыва
    if (stats.bumCarUnlocked) {
      const ability = HERO_ABILITY_MAP[`${this.hero.id}:arcana:10`];
      const remaining = Math.max(0, p.bumCarReadyAt - this.time);
      add(
        `${this.hero.id}:arcana:10`,
        'ability',
        ability?.name ?? 'Машина Бума',
        ability?.icon ?? '✺',
        '#ff8a3d',
        remaining,
        stats.bumCarCooldown,
      );
    }

    // Артефакт «Ледяные чётки»: периодическая волна каждые 6.5 с
    if (stats.frostBeads) {
      const art = getArtifact('frost_beads');
      // Вне боя таймер опрашивает врагов каждые 0.35 с — это готовность.
      add('artifact:frost_beads', 'artifact', art.name, art.icon, art.color, p.frostBeadsTimer, 6.5 * stats.cooldownMult, 0.35);
    }

    // Артефакт «Пламенное сердце»: перезарядка 5 с после срабатывания
    if (stats.flameHeart) {
      const art = getArtifact('flame_heart');
      const remaining = Math.max(0, p.flameHeartReadyAt - this.time);
      add('artifact:flame_heart', 'artifact', art.name, art.icon, art.color, remaining, 5 * stats.cooldownMult);
    }

    return items;
  }

  /** Выдаёт артефакт герою, пересчитывает статы, играет спецэффекты и уведомляет UI. */
  grantArtifact(id: ArtifactId, source: 'level' | 'miniboss' | 'overflow' = 'level'): boolean {
    const p = this.player;
    if (p.artifacts.includes(id)) return false;
    p.artifacts.push(id);
    const prevStats = this.stats;
    this.stats = deriveStats(this.hero, p.attrs, p.artifacts, p.infusionChoices);
    const hpDiff = this.stats.maxHp - prevStats.maxHp;
    if (hpDiff > 0) p.hp += hpDiff;
    if (id === 'giant_heart') this.healPlayer(25);
    if (id === 'frost_beads') p.frostBeadsTimer = 0.6;
    p.hp = Math.min(p.hp, this.stats.maxHp);
    p.maxDashCharges = this.stats.dashCharges;
    p.dashCharges = Math.min(p.dashCharges, p.maxDashCharges);
    const art = getArtifact(id);
    // Торжественные спецэффекты получения: кольца, вспышка, фейерверк и имя артефакта
    this.fx.ring(p.x, p.y, 168, 0.72, art.color, 10, false, 24);
    this.fx.ring(p.x, p.y, 112, 0.6, '#ffe27a', 7, false, 20);
    this.fx.ring(p.x, p.y, 70, 0.4, '#fff4d6', 4, false, 12);
    this.fx.burst(p.x, p.y, 34, {
      colors: [art.color, '#ffd15c', '#fff4d6', '#ff8fc7', '#ffffff'],
      speedMin: 80,
      speedMax: 330,
      sizeMin: 4,
      sizeMax: 9,
      lifeMin: 0.45,
      lifeMax: 0.95,
      shape: 'star',
    });
    this.fx.floater(p.x, p.y - 76, art.name, art.color, 25, true);
    this.screenFlash(art.color, 0.24);
    this.addShake(3.5, 0.2);
    this.sfx('artifact');
    this.pushLog(`Артефакт получен: ${art.name}`);
    this.emit('artifact', { artifact: art, source, count: p.artifacts.length });
    return true;
  }

  /**
   * Запрашивает награду-артефакт: игрок выбирает один из трёх вариантов.
   * Если все 20 уже собраны — сразу начисляется компенсация.
   */
  requestArtifactReward(source: 'level' | 'miniboss' = 'level'): void {
    if (this.mode === 'debug') return;
    const p = this.player;
    if (ARTIFACT_LIST.every((a) => p.artifacts.includes(a.id))) {
      this.grantOverflowReward();
      return;
    }
    this.pendingArtifactSources.push(source);
    if (this.state === 'running' && p.pendingLevelUps === 0) {
      this.openArtifactChoice();
    }
  }

  /** Открывает следующее окно выбора артефакта из очереди (или продолжает забег). */
  protected openArtifactChoice(): void {
    const p = this.player;
    while (this.pendingArtifactSources.length > 0) {
      const source = this.pendingArtifactSources.shift()!;
      const choices = artifactChoices(p.artifacts, this.rng, 3, p.attrs.luck);
      if (choices.length === 0) {
        this.grantOverflowReward();
        continue;
      }
      this.artifactOfferSource = source;
      this.artifactOffer = choices.map((a) => a.id);
      this.setState('artifact');
      this.sfx('artifactOffer');
      this.emit('artifactChoice', {
        choices: [...this.artifactOffer],
        source,
        count: p.artifacts.length,
        total: ARTIFACT_LIST.length,
        power: this.artifactPower,
        rerollsLeft: this.rerollsLeft,
        canReroll: this.canRerollArtifacts,
        rerolled: false,
      });
      return;
    }
    // Все оставшиеся награды превратились в компенсацию
    this.artifactOffer = [];
    if (p.pendingLevelUps > 0) {
      this.openLevelUp();
    } else {
      this.setState('running');
      this.emit('artifactResolved', { remaining: 0 });
    }
  }

  /** Можно ли сейчас перевыбрать предложенные карточки артефактов. */
  get canRerollArtifacts(): boolean {
    if (this.state !== 'artifact' || this.rerollsLeft <= 0) return false;
    const p = this.player;
    const remaining = ARTIFACT_LIST.filter((a) => !p.artifacts.includes(a.id)).length;
    return remaining > this.artifactOffer.length;
  }

  /** Реролл карточек артефактов: тратит одну попытку и выдаёт новые варианты. */
  rerollArtifacts(): boolean {
    if (!this.canRerollArtifacts) return false;
    const p = this.player;
    const current = [...this.artifactOffer];
    const remaining = ARTIFACT_LIST.filter((a) => !p.artifacts.includes(a.id));
    this.rerollsLeft--;
    // Если вариантов достаточно, исключаем прежние карточки из нового предложения
    const pool = remaining.length >= current.length * 2 ? remaining.filter((a) => !current.includes(a.id)) : remaining;
    const next = this.rng
      .shuffle(pool)
      .slice(0, Math.min(current.length, pool.length))
      .map((a) => a.id);
    this.artifactOffer = next;
    this.sfx('artifactReroll');
    this.addShake(1.5, 0.12);
    this.emit('artifactChoice', {
      choices: [...next],
      source: this.artifactOfferSource,
      count: p.artifacts.length,
      total: ARTIFACT_LIST.length,
      power: this.artifactPower,
      rerollsLeft: this.rerollsLeft,
      canReroll: this.rerollsLeft > 0 && remaining.length > next.length,
      rerolled: true,
    });
    return true;
  }

  /** Игрок выбрал одну из трёх карточек артефакта. */
  chooseArtifact(id: ArtifactId): void {
    if (this.state !== 'artifact') return;
    const p = this.player;
    if (!this.artifactOffer.includes(id)) return;
    const source = this.artifactOfferSource;
    this.artifactOffer = [];
    const granted = this.grantArtifact(id, source);
    if (granted) {
      this.pushLog(`Выбран артефакт: ${getArtifact(id).name}`);
    }
    if (this.pendingArtifactSources.length > 0) {
      this.openArtifactChoice();
    } else if (p.pendingLevelUps > 0) {
      this.openLevelUp();
    } else {
      this.setState('running');
      this.emit('artifactResolved', { remaining: 0 });
    }
  }

  /** Компенсация, когда все 20 артефактов уже собраны. */
  private grantOverflowReward(): void {
    const p = this.player;
    const healed = this.healPlayer(25);
    this.artifactBonus += 250;
    this.fx.ring(p.x, p.y, 130, 0.55, '#ffd15c', 8, false, 18);
    this.fx.burst(p.x, p.y, 24, {
      colors: ['#ffd15c', '#fff4d6', '#ff8fc7', '#ffffff'],
      speedMin: 70,
      speedMax: 260,
      sizeMin: 4,
      sizeMax: 8,
      lifeMin: 0.4,
      lifeMax: 0.8,
      shape: 'star',
    });
    this.fx.floater(p.x, p.y - 64, healed > 0 ? '+25 HP · +250' : '+250', healed > 0 ? '#8fe07a' : '#ffd15c', 23, true);
    this.sfx('artifact');
    this.emit('artifact', { artifact: null, source: 'overflow', count: p.artifacts.length });
  }

  /** Кладёт на землю таинственную реликвию с минибосса; при подборе откроется выбор артефакта. */
  spawnArtifactPickup(x: number, y: number): void {
    if (this.mode === 'debug') return;
    const p = this.player;
    if (ARTIFACT_LIST.every((a) => p.artifacts.includes(a.id))) {
      this.spawnPickup(x, y, 0, 25);
      this.artifactBonus += 250;
      return;
    }
    const a = this.rng.angle();
    const speed = this.rng.range(20, 50);
    this.pickups.push({
      id: this.nextId++,
      x,
      y,
      value: 0,
      radius: 17,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      magnet: false,
      anim: this.rng.angle(),
      seed: this.rng.angle(),
      heal: 0,
      artifactReward: true,
    });
  }

  // ── Скелеты и кучи костей ──────────────────────────────────────────────────

  private spawnBonePile(enemy: Enemy, wasPoisoned: boolean): void {
    const x = clamp(enemy.x, PLAY_MIN_X, PLAY_MAX_X);
    const y = clamp(enemy.y, PLAY_MIN_Y, PLAY_MAX_Y);
    const def = getEnemyDef('skeleton');
    this.bonePiles.push({
      id: this.nextId++,
      x,
      y,
      timer: 6.0,
      maxTimer: 6.0,
      xp: enemy.xp,
      hpMult: Math.max(0.5, enemy.hpScale * 0.7),
      damageMult: Math.max(0.6, enemy.baseDamage / def.damage),
      seed: this.rng.angle(),
      wasPoisoned,
    });
    this.fx.ring(x, y, 46, 0.35, '#e8e3d5', 4, false, 8);
    this.fx.burst(x, y, 12, {
      colors: ['#e8e3d5', '#d9d2c0', '#ffffff'],
      speedMin: 40,
      speedMax: 150,
      sizeMin: 3,
      sizeMax: 6,
      lifeMin: 0.25,
      lifeMax: 0.5,
      shape: 'dot',
      radius: 10,
      gravity: 80,
    });
    this.fx.floater(x, y - 34, 'Кости!', '#e8e3d5', 20, true);
    this.sfx('hit');
    if (!this.boneHintShown) {
      this.boneHintShown = true;
      this.emit('banner', {
        title: 'Кости не сдаются!',
        subtitle: 'Растопчи кучу костей, иначе через 6 секунд скелет соберётся снова!',
        tone: 'warn',
        duration: 3100,
      });
    }
  }

  /** Кучи костей: герой растаптывает их при касании, иначе скелет собирается обратно. */
  private updateBonePiles(dt: number): void {
    if (this.bonePiles.length === 0) return;
    const p = this.player;
    const keep: BonePile[] = [];
    for (const pile of this.bonePiles) {
      pile.timer -= dt;
      const d = Math.hypot(p.x - pile.x, p.y - pile.y);
      if (d <= p.radius + 20) {
        // Растоптали!
        this.kills++;
        this.tryDropIskraHeart(pile.x, pile.y);
        const count = clamp(Math.round(pile.xp / 3), 1, 4);
        const value = pile.xp / count;
        for (let i = 0; i < count; i++) {
          const a = this.rng.angle();
          this.spawnPickup(pile.x + Math.cos(a) * 10, pile.y + Math.sin(a) * 8, value, 0);
        }
        this.fx.ring(pile.x, pile.y + 6, 52, 0.32, '#ffe27a', 5, false, 8);
        this.fx.burst(pile.x, pile.y, 16, {
          colors: ['#e8e3d5', '#ffe27a', '#ffffff'],
          speedMin: 60,
          speedMax: 220,
          sizeMin: 3,
          sizeMax: 7,
          lifeMin: 0.25,
          lifeMax: 0.55,
          shape: 'dot',
          gravity: 120,
          radius: 10,
        });
        this.fx.floater(pile.x, pile.y - 36, 'ХРУСТ!', '#ffe27a', 25, true);
        if (pile.xp > 0) {
          this.fx.floater(pile.x, pile.y - 58, `+${Math.round(pile.xp)} опыта`, '#7ef0ff', 19, false);
        }
        this.sfx('kill');
        this.addShake(2.5, 0.12);
        continue;
      }
      if (pile.timer <= 0) {
        // Скелет собрался обратно (с 70% здоровья)
        const skeleton = this.spawnEnemy('skeleton', {
          x: pile.x,
          y: pile.y,
          hpMult: pile.hpMult,
          damageMult: pile.damageMult,
        });
        skeleton.timer = 0.4;
        skeleton.attackCd = 1.0;
        this.fx.ring(pile.x, pile.y, 62, 0.4, '#b18cff', 6, false, 10);
        this.fx.ring(pile.x, pile.y, 40, 0.28, '#e8e3d5', 4, false, 6);
        this.fx.burst(pile.x, pile.y, 16, {
          colors: ['#b18cff', '#e8e3d5', '#ffffff'],
          speedMin: 50,
          speedMax: 190,
          sizeMin: 3,
          sizeMax: 6,
          lifeMin: 0.25,
          lifeMax: 0.5,
          shape: 'dot',
        });
        continue;
      }
      keep.push(pile);
    }
    this.bonePiles = keep;
  }

  private drawBonePile(ctx: Ctx, pile: BonePile, t: number): void {
    const p = this.player;
    const progress = clamp(pile.timer / pile.maxTimer, 0, 1);
    const nearEnd = progress < 0.3;
    const assembling = 1 - progress;
    const jitterX = nearEnd ? Math.sin(t * 38 + pile.seed) * assembling * 2.4 : 0;
    const jitterY = nearEnd ? Math.cos(t * 31 + pile.seed) * assembling * 1.6 : 0;
    ctx.save();
    ctx.translate(pile.x + jitterX, pile.y + jitterY);
    // Тень
    ctx.save();
    ctx.globalAlpha = 0.28;
    fillEllipse(ctx, 0, 10, 28, 9, '#0a0a25');
    ctx.restore();
    // Кости на земле
    const bone = '#e8e3d5';
    const boneDark = '#bdb6a4';
    inkLine(ctx, -18, 6, 16, -4, COLORS.ink, 8);
    inkLine(ctx, -18, 6, 16, -4, bone, 3.8);
    inkLine(ctx, -15, -2, 17, 8, COLORS.ink, 8);
    inkLine(ctx, -15, -2, 17, 8, boneDark, 3.8);
    fillCircle(ctx, -20, 7, 4.6, bone, COLORS.ink, 2.6);
    fillCircle(ctx, 18, -5, 4.6, bone, COLORS.ink, 2.6);
    fillCircle(ctx, -17, -3, 4.2, boneDark, COLORS.ink, 2.4);
    fillCircle(ctx, 19, 8, 4.2, boneDark, COLORS.ink, 2.4);
    // Рёбра
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(-4 + i * 5, 2, 10 - i * 1.4, 0.25, Math.PI - 0.25);
      ctx.strokeStyle = i % 2 === 0 ? bone : boneDark;
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    // Череп
    fillCircle(ctx, 4, -10, 11, '#f0ead8', COLORS.ink, 3.6);
    fillEllipse(ctx, 0, -11, 3, 3.6, '#2b2545');
    fillEllipse(ctx, 8.5, -11, 3, 3.6, '#2b2545');
    if (nearEnd) {
      fillCircle(ctx, 0, -11, 1.3, '#b18cff');
      fillCircle(ctx, 8.5, -11, 1.3, '#b18cff');
    }
    inkLine(ctx, 2, -5, 2, -2, COLORS.ink, 1.8);
    inkLine(ctx, 6, -5, 6, -2, COLORS.ink, 1.8);
    // Кольцо-таймер
    const ringColor = nearEnd ? '#ff6b8a' : '#ffe27a';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10, 10, 32, 0.7)';
    ctx.beginPath();
    ctx.arc(0, 2, 27, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = ringColor;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 2, 27, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
    ctx.stroke();
    // Подсказка рядом с героем
    if (Math.hypot(p.x - pile.x, p.y - pile.y) < 230) {
      outlinedText(ctx, 'РАСТОПЧИ!', 0, -34, nearEnd ? '#ffd0d8' : '#fff4d6', COLORS.ink, 3.2, '900 11px Nunito, sans-serif');
    }
    ctx.restore();
  }

  protected handleEnemyDeath(enemy: Enemy): void {
    handleEnemyDeath(this, enemy);
  }

  /** Взрыв врага с задержкой (бомбер, ударная волна босса, минибоссы). */
  scheduleEnemyBlast(
    x: number,
    y: number,
    radius: number,
    delay: number,
    damage: number,
    source: DelayedBlast['source'],
    color: string,
    element: ElementId = 'physical',
    slowFactor?: number,
    slowDuration?: number,
  ): void {
    this.blasts.push({
      id: this.nextId++,
      source,
      x,
      y,
      radius,
      delay,
      maxDelay: Math.max(0.05, delay),
      damage,
      color,
      fromHero: false,
      element,
      slowFactor,
      slowDuration,
    });
  }

  /** Ядовитое облако спор гриба-топтуна. */
  spawnSporeCloud(x: number, y: number, radius: number, life: number, damagePerSec: number, color: string): void {
    this.hazards.push({
      id: this.nextId++,
      kind: 'spore',
      x,
      y,
      radius,
      life,
      maxLife: life,
      damagePerSec,
      tickTimer: 0.25,
      color,
      element: 'poison',
    });
  }

  /** Оседающее ядовитое облако от бомб с ядовитой стихией: ранит врагов, но не героя. */
  spawnPoisonCloud(x: number, y: number, radius: number, life: number, damagePerSec: number, color = '#b9ef5a'): void {
    this.hazards.push({
      id: this.nextId++,
      kind: 'poison_cloud',
      x,
      y,
      radius,
      life,
      maxLife: life,
      damagePerSec,
      tickTimer: 0.35,
      color,
      element: 'poison',
    });
  }

  /** Границы игрового поля (для ИИ и спавна). */
  get playBounds(): { minX: number; maxX: number; minY: number; maxY: number } {
    return { minX: PLAY_MIN_X, maxX: PLAY_MAX_X, minY: PLAY_MIN_Y, maxY: PLAY_MAX_Y };
  }

  // ── Урон игроку и поражение ────────────────────────────────────────────────

  /** Накладывает на героя отравление (например, после прыжка паука). */
  inflictPlayerPoison(dps: number, duration: number): void {
    const p = this.player;
    if (!p || p.hp <= 0) return;
    const resist = clamp(this.stats.statusResist, 0, 0.75);
    const effectiveDuration = duration * (1 - resist);
    if (effectiveDuration <= 0) return;
    if (this.time >= p.poisonUntil) p.poisonTick = 0.5;
    p.poisonUntil = Math.max(p.poisonUntil, this.time + effectiveDuration);
    p.poisonDps = Math.max(p.poisonDps, dps);
    this.fx.floater(p.x, p.y - 72, 'ОТРАВЛЕНИЕ!', '#b9ef5a', 22, true);
    this.fx.ring(p.x, p.y, 46, 0.35, '#b9ef5a', 4);
  }

  /** Лечит героя. Для Вьюги единственное лечение — врождённая регенерация 1 HP/с. */
  private healPlayer(amount: number): number {
    const p = this.player;
    if (!p || p.hp <= 0 || amount <= 0) return 0;
    if (this.hero.id === 'vyuga') return 0;
    const before = p.hp;
    p.hp = Math.min(this.stats.maxHp, p.hp + amount);
    return p.hp - before;
  }

  private getColdShieldHp(): number {
    const p = this.player;
    if (!p) return 0;
    return Math.max(0, Math.min(p.coldShieldHp, p.barrierHp));
  }

  private getNormalShieldHp(): number {
    const p = this.player;
    if (!p) return 0;
    return Math.max(0, p.barrierHp - this.getColdShieldHp());
  }

  /** Если щит выставлен напрямую в barrierHp сверх обычного барьера, считаем его «Стылой кровью». */
  private normalizeColdShieldOverflow(): void {
    const p = this.player;
    if (!p) return;
    const normalLimit = Math.max(0, p.barrierMax);
    if (p.coldShieldHp <= 0 && p.barrierHp > normalLimit) {
      const cap = this.stats.maxHp * 2;
      const coldPart = Math.min(p.barrierHp - normalLimit, cap);
      p.coldShieldHp = coldPart;
      p.barrierHp = normalLimit + coldPart;
    }
  }

  /** Добавляет щит «Стылой крови» Вьюги (максимум 200% максимального HP). */
  private addColdBloodShield(amount: number): void {
    if (this.hero.id !== 'vyuga') return;
    const p = this.player;
    if (!p || p.hp <= 0) return;
    this.normalizeColdShieldOverflow();
    const cap = this.stats.maxHp * 2;
    const normal = this.getNormalShieldHp();
    const currentCold = this.getColdShieldHp();
    const nextCold = Math.min(cap, currentCold + amount);
    p.coldShieldHp = nextCold;
    p.barrierHp = normal + nextCold;
  }

  /** «Стылая кровь» тает на 30% максимального HP в секунду (пороги Живучести замедляют таяние). */
  private updateColdBloodShield(dt: number): void {
    const p = this.player;
    if (!p) return;
    this.normalizeColdShieldOverflow();
    const cap = this.stats.maxHp * 2;
    const normal = this.getNormalShieldHp();
    const currentCold = this.getColdShieldHp();
    const decay = this.stats.maxHp * vyugaColdBloodDecayFraction(p.attrs.vitality) * dt;
    const nextCold = Math.max(0, Math.min(cap, currentCold - decay));
    if (nextCold !== currentCold || p.coldShieldHp !== currentCold) {
      p.coldShieldHp = nextCold;
      p.barrierHp = normal + nextCold;
    }
  }

  damagePlayer(
    rawDamage: number,
    fromX?: number,
    fromY?: number,
    element: ElementId = 'physical',
    sourceId?: string,
    opts: { ignoreShield?: boolean; ignoreModifiers?: boolean; ignoreInvuln?: boolean } = {},
  ): number {
    this.lastPlayerDamageHp = 0;
    this.lastPlayerDamageAbsorbed = 0;
    if (this.state !== 'running') return 0;
    const p = this.player;
    if (p.hp <= 0) return 0;
    // Глобальная неуязвимость остаётся только у рывка/возрождения/старта
    if (!opts.ignoreInvuln && p.invuln > 0) return 0;
    // Недавние источники урона: одна и та же сущность бьёт не чаще раза в 0.5 с
    p.damageSources = p.damageSources.filter((s) => s.until > this.time);
    if (sourceId && p.damageSources.some((s) => s.id === sourceId)) return 0;
    if (sourceId) p.damageSources.push({ id: sourceId, until: this.time + 0.5 });
    const stats = this.stats;
    let incoming = rawDamage;
    if (!opts.ignoreModifiers) {
      incoming *= stats.damageTakenMult;
      if (element !== 'physical') {
        incoming *= Math.max(0.25, 1 - stats.elementResist);
      }
      incoming = Math.max(1, incoming);
    }

    // Щит (обычные барьеры и «Стылая кровь») поглощает урон до HP
    let remaining = incoming;
    let absorbed = 0;
    if (this.hero.id === 'vyuga') this.normalizeColdShieldOverflow();
    if (!opts.ignoreShield && p.barrierHp > 0) {
      const totalShield = Math.max(0, p.barrierHp);
      const coldBefore = Math.min(Math.max(0, p.coldShieldHp), totalShield);
      const normalBefore = totalShield - coldBefore;
      let coldAfter = coldBefore;
      let normalAfter = normalBefore;
      let shieldLost = 0;

      // Сначала расходуется щит «Стылой крови»
      if (coldBefore > 0 && remaining > 0) {
        if (element === 'fire') {
          // Огонь бьёт по «Стылой крови» втрое:
          // часть X/3 сбивает щит (нанося X урона), остаток идёт дальше без утроения.
          const breakInput = coldBefore / 3;
          if (remaining > breakInput + 1e-9) {
            remaining -= breakInput;
            absorbed += breakInput;
            shieldLost += coldBefore;
            coldAfter = 0;
          } else {
            const coldDamage = remaining * 3;
            coldAfter = Math.max(0, coldBefore - coldDamage);
            shieldLost += coldBefore - coldAfter;
            absorbed += remaining;
            remaining = 0;
          }
        } else {
          const coldAbsorbed = Math.min(coldBefore, remaining);
          coldAfter = coldBefore - coldAbsorbed;
          shieldLost += coldAbsorbed;
          absorbed += coldAbsorbed;
          remaining -= coldAbsorbed;
        }
      }

      // Обычный барьер поглощает остаток без утроения
      if (remaining > 0 && normalAfter > 0) {
        const normalAbsorbed = Math.min(normalAfter, remaining);
        normalAfter -= normalAbsorbed;
        shieldLost += normalAbsorbed;
        absorbed += normalAbsorbed;
        remaining -= normalAbsorbed;
      }

      p.coldShieldHp = coldAfter;
      p.barrierHp = Math.max(0, coldAfter + normalAfter);
      this.lastPlayerDamageAbsorbed = absorbed;
      if (shieldLost > 0) {
        p.barrierFlash = 1;
        this.fx.ring(p.x, p.y, 46, 0.3, '#8fe9ff', 4);
        this.fx.floater(p.x, p.y - 84, `Щит ${Math.round(shieldLost)}`, '#8fe9ff', 20, false);
      }
      if (p.barrierHp <= 0.001) {
        p.barrierHp = 0;
        p.coldShieldHp = 0;
        this.fx.burst(p.x, p.y, 12, {
          colors: ['#bdf3ff', '#8fe9ff', '#ffffff'],
          speedMin: 50,
          speedMax: 180,
          sizeMin: 3,
          sizeMax: 6,
          lifeMin: 0.2,
          lifeMax: 0.45,
          shape: 'star',
        });
      }
      if (remaining <= 0.001) {
        p.hitFlash = Math.max(p.hitFlash, 0.12);
        return absorbed;
      }
    }

    const amount = remaining;
    this.lastPlayerDamageHp = amount;
    p.hp -= amount;
    this.damageTaken += amount;
    // Получение урона больше не даёт глобальных фреймов неуязвимости:
    // защищает только список уникальных источников за последние 0,5 с
    p.hitFlash = 0.3;
    this.sfx('hurt');
    this.addShake(7, 0.25);
    const hitColor = element === 'physical' ? '#ff6b6b' : ELEMENTS[element].color;
    this.fx.floater(p.x, p.y - 58, `-${Math.round(amount)}`, hitColor, 25, true);
    this.fx.burst(p.x, p.y - 4, 10, {
      colors: [hitColor, '#ffd15c', '#ffffff'],
      speedMin: 70,
      speedMax: 220,
      sizeMin: 3,
      sizeMax: 7,
      lifeMin: 0.25,
      lifeMax: 0.5,
      shape: 'spark',
      angle: fromX !== undefined && fromY !== undefined ? Math.atan2(p.y - fromY, p.x - fromX) : 0,
      spread: fromX !== undefined ? 1.4 : Math.PI * 2,
    });
    // Артефакт «Пламенное сердце»: огненный взрыв в ответ на полученный урон
    if (stats.flameHeart && this.time >= p.flameHeartReadyAt) {
      p.flameHeartReadyAt = this.time + 5 * this.stats.cooldownMult;
      const radius = 130 * Math.sqrt(stats.areaMult);
      const dmg = (24 + 2.5 * p.level) * this.artifactPower;
      this.fx.ring(p.x, p.y, radius, 0.45, '#ff8a3d', 9, false, 24);
      this.fx.ring(p.x, p.y, radius * 0.65, 0.32, '#ffe27a', 5, false, 14);
      this.fx.burst(p.x, p.y, 22, {
        colors: ['#ff8a3d', '#ffe27a', '#ffffff', '#ff6b6b'],
        speedMin: 90,
        speedMax: 320,
        sizeMin: 4,
        sizeMax: 8,
        lifeMin: 0.3,
        lifeMax: 0.65,
        shape: 'star',
      });
      this.addShake(4, 0.2);
      this.aoeDamageEnemies(p.x, p.y, radius, dmg, {
        source: 'ability',
        element: 'fire',
        color: '#ff8a3d',
        knockback: 140,
        slowFactor: 0.8,
        slowDuration: 1.2,
      });
    }
    if (p.hp <= 0) {
      p.hp = 0;
      const canPhoenix = stats.phoenix && !p.phoenixUsed;
      const canSecondHeart = stats.secondHeart && !p.secondHeartUsed;
      if (canPhoenix || canSecondHeart) {
        if (canPhoenix) p.phoenixUsed = true;
        else p.secondHeartUsed = true;
        p.hp = Math.round(stats.maxHp * 0.5);
        p.invuln = 2.2;
        p.stunUntil = this.time;
        const reviveColor = this.hero.elementColor;
        this.sfx('phoenix');
        this.screenFlash(reviveColor, 0.55);
        this.addShake(12, 0.5);
        this.fx.ring(p.x, p.y, 270, 0.78, reviveColor, 16, false, 20);
        this.fx.ring(p.x, p.y, 205, 0.55, '#ffffff', 7, false, 16);
        this.fx.burst(p.x, p.y, 46, {
          colors: [reviveColor, '#ffd15c', '#ffffff', '#fff4d6'],
          speedMin: 120,
          speedMax: 460,
          sizeMin: 5,
          sizeMax: 11,
          lifeMin: 0.5,
          lifeMax: 1.0,
          shape: 'star',
        });
        this.fx.floater(p.x, p.y - 72, canPhoenix ? 'ВОЗРОЖДЕНИЕ!' : 'ВТОРОЕ СЕРДЦЕ!', reviveColor, 34, true);
        this.pushLog(canPhoenix ? `Возрождение: ${this.hero.name} снова в бою!` : 'Второе сердце спасло героя!');
        this.aoeDamageEnemies(p.x, p.y, 245, 90 * stats.abilityMult, {
          color: reviveColor,
          element: this.hero.element,
          knockback: 260,
          source: 'ability',
          slowFactor: this.hero.element === 'frost' ? 0.45 : undefined,
          slowDuration: this.hero.element === 'frost' ? 1.8 : undefined,
        });
      } else {
        this.defeat();
      }
    }
    return absorbed + amount;
  }

  private applyPlayerSlow(factor: number, duration: number): void {
    const p = this.player;
    const resist = clamp(this.stats.statusResist, 0, 0.75);
    const effectiveFactor = 1 - (1 - factor) * (1 - resist);
    const effectiveDuration = duration * (1 - resist);
    if (this.time < p.slowUntil) p.slowFactor = Math.min(p.slowFactor, effectiveFactor);
    else p.slowFactor = effectiveFactor;
    p.slowUntil = Math.max(p.slowUntil, this.time + effectiveDuration);
  }

  addShake(amp: number, time = 0.18): void {
    this.shake = Math.max(this.shake, amp);
    this.shakeTime = Math.max(this.shakeTime, time);
  }

  protected screenFlash(color: string, alpha: number): void {
    this.screenFlashColor = color;
    this.screenFlashAlpha = Math.max(this.screenFlashAlpha, alpha);
  }

  // ── Волны, босс и режимы (директор) ────────────────────────────────────────

  /** Переход к волне и анонс новых врагов. */
  protected enterWave(index: number): void {
    if (this.mode === 'debug') return;
    this.waveIndex = index;
    this.waveAnnouncementIndex = index;
    const wave = getWaveDef(this.mode, index);
    const fresh = newKindsOnWave(this.mode, index);
    const freshText = fresh.map((k) => ENEMY_DEFS[k].name).join(', ');
    // Новый вид волны появляется первым (гарантированно знакомим игрока с новинкой)
    if (fresh.length === 1) this.pendingSpawnKind = fresh[0];
    else if (fresh.length === 0) this.pendingSpawnKind = null;
    if (this.mode === 'story') {
      this.waveStatus = { index, name: wave.name, subtitle: wave.subtitle, totalWaves: STORY_WAVE_COUNT };
      this.emit('banner', {
        title: `Волна ${index + 1}/${STORY_WAVE_COUNT} · ${wave.name}`,
        subtitle: fresh.length > 0 ? `Новые враги: ${freshText}` : wave.subtitle,
        tone: fresh.length > 0 ? 'warn' : 'info',
        duration: fresh.length > 0 ? 3200 : 2500,
      });
    } else {
      this.waveStatus = { index, name: wave.name, subtitle: wave.subtitle, totalWaves: null };
      this.emit('banner', {
        title: `Волна ${index + 1} · ${wave.name}`,
        subtitle: fresh.length > 0 ? `Новые враги: ${freshText}` : wave.subtitle,
        tone: fresh.length > 0 ? 'warn' : 'info',
        duration: fresh.length > 0 ? 3000 : 2300,
      });
    }
  }

  protected updateDirector(dt: number): void {
    // Debug Mode: никаких волн, боссов и минибоссов — только призванные игроком враги
    if (this.mode === 'debug') return;
    // Небольшая пауза после победы над боссом, чтобы отыграли взрывы и салют
    if (this.victoryCountdown >= 0) {
      this.victoryCountdown -= dt;
      if (this.victoryCountdown <= 0) {
        this.victoryCountdown = -1;
        this.victory();
      }
      return;
    }

    if (this.mode === 'story') {
      if (this.time >= STORY_BOSS_TIME) {
        if (!this.bossSpawned && !this.boss && this.bossKills === 0) {
          this.spawnStoryBoss();
        }
        return;
      }
      const idx = Math.min(STORY_WAVE_COUNT - 1, Math.floor(this.time / WAVE_DURATION));
      if (idx !== this.waveIndex || this.waveStatus.name === '') {
        this.enterWave(idx);
      }
      if (this.bossSpawned || this.boss) return;
      // Каждые 4 минуты в сюжете появляется минибосс (на 4:00, до финального босса)
      if (this.time >= this.nextMinibossTime && !this.miniboss) {
        this.spawnMiniboss();
      }
      this.spawnFromWave(getWaveDef('story', idx), dt, this.miniboss ? 0.65 : 1, idx);
      return;
    }

    // Бесконечный режим
    const idx = Math.floor(this.time / WAVE_DURATION);
    if (idx !== this.waveIndex || this.waveStatus.name === '') {
      this.enterWave(idx);
    }
    if (this.time >= this.endlessBossTimer && !this.boss && !this.bossSpawned) {
      this.spawnEndlessBoss();
    }
    // Минибосс не появляется одновременно с основным боссом — ждёт его поражения
    if (this.time >= this.nextMinibossTime && !this.miniboss && !this.boss && !this.bossSpawned) {
      this.spawnMiniboss();
    }
    this.spawnFromWave(getWaveDef('endless', idx), dt, this.boss ? 0.35 : this.miniboss ? 0.7 : 1, idx);
  }

  /** Появление минибосса: каждые 4 минуты, тип чередуется, с него падает артефакт. */
  protected spawnMiniboss(): void {
    const order = this.minibossOrder.length > 0 ? this.minibossOrder : MINIBOSS_ROTATION;
    const kind = order[this.minibossCount % order.length];
    this.minibossCount++;
    const def = MINIBOSS_DEFS[kind];
    const waveIdx = Math.max(0, this.time > 0 ? Math.floor(this.time / WAVE_DURATION) : this.waveStatus.index);
    const count = this.minibossCount;
    const scaling = minibossScaling(this.mode, waveIdx, count);
    const hpMult = scaling.hpMult;
    const damageMult = scaling.damageMult;
    const pos = this.bossSpawnPoint(245);
    const mini = this.spawnEnemy(kind, { x: pos.x, y: pos.y, hpMult, damageMult });
    mini.state = 'intro';
    mini.timer = 1.4;
    mini.attackCd = 2.0;
    if (mini.miniState) {
      mini.miniState.mode = 'intro';
      mini.miniState.timer = 1.4;
    }
    // Следующий минибосс — через 4 минуты от текущего слота
    this.nextMinibossTime = (Math.floor(this.time / MINIBOSS_INTERVAL) + 1) * MINIBOSS_INTERVAL;
    const color = def.color;
    this.fx.ring(mini.x, mini.y, 210, 0.75, color, 12, false, 30);
    this.fx.ring(mini.x, mini.y, 130, 0.5, '#fff4d6', 6, false, 18);
    this.fx.burst(mini.x, mini.y, 24, {
      colors: [color, '#ffd15c', '#ffffff'],
      speedMin: 80,
      speedMax: 300,
      sizeMin: 4,
      sizeMax: 8,
      lifeMin: 0.35,
      lifeMax: 0.7,
      shape: 'star',
    });
    this.addShake(7, 0.4);
    this.sfx('bossRoar');
    this.pushLog(`Минибосс: ${def.name}!`);
    this.emit('banner', {
      title: `МИНИБОСС · ${def.name}`,
      subtitle: `${def.feature}`,
      tone: 'boss',
      duration: 3200,
    });
  }

  /** Тратит накопленную «энергию волны» на спавн врагов из пула. */
  protected spawnFromWave(wave: ReturnType<typeof getWaveDef>, dt: number, rateMult: number, waveIdx: number): void {
    const capacity = wave.maxAlive - this.enemies.length;
    if (capacity <= 0) {
      this.spawnEnergy = Math.min(this.spawnEnergy, 4);
      return;
    }
    const budget: WaveSpawnBudget = { energy: this.spawnEnergy, pending: this.pendingSpawnKind };
    const pool = scaleEarlySpiderWeights(wave.pool, this.time);
    const spawnWave = pool === wave.pool ? wave : { ...wave, pool };
    const kinds = stepWaveSpawnBudget(budget, spawnWave, dt, rateMult, this.rng, Math.min(12, capacity));
    this.spawnEnergy = budget.energy;
    this.pendingSpawnKind = budget.pending;
    if (kinds.length === 0) return;
    const scaling = enemyScaling(this.mode, waveIdx);
    for (const kind of kinds) {
      const enemy = this.spawnEnemy(kind, { hpMult: scaling.hpMult, damageMult: scaling.damageMult });
      enemy.speed *= scaling.speedMult;
    }
  }

  private bossSpawnPoint(distance = 285): Vec {
    const bx = clamp(this.player.x, PLAY_MIN_X + 130, PLAY_MAX_X - 130);
    let by = this.player.y - distance;
    if (by < PLAY_MIN_Y + 140) by = this.player.y + distance;
    by = clamp(by, PLAY_MIN_Y + 140, PLAY_MAX_Y - 140);
    return { x: bx, y: by };
  }

  protected spawnStoryBoss(): void {
    this.bossSpawned = true;
    this.bossLoop = 1;
    this.bossName = BOSS_DEF.name;
    // Финальный босс не делит арену с минибоссом: если тот ещё жив, тьма поглощает его
    if (this.miniboss) {
      const devoured = this.miniboss;
      devoured.hp = 0;
      this.enemies = this.enemies.filter((e) => e !== devoured);
      this.miniboss = null;
    }
    const pos = this.bossSpawnPoint();
    const boss = this.spawnEnemy('boss', { x: pos.x, y: pos.y, hpMult: 1, damageMult: 1 });
    if (boss.boss) {
      boss.boss.loop = 1;
      boss.boss.mode = 'intro';
      boss.boss.modeTimer = 1.7;
    }
    boss.state = 'intro';
    boss.timer = 1.7;
    boss.attackCd = 2.4;
    this.waveIndex = STORY_WAVE_COUNT;
    this.waveStatus = { index: STORY_WAVE_COUNT, name: BOSS_DEF.name, subtitle: 'Финальная битва', totalWaves: STORY_WAVE_COUNT };
    this.fx.ring(pos.x, pos.y, 280, 0.9, '#b18cff', 14, false, 30);
    this.fx.ring(pos.x, pos.y, 180, 0.6, '#ff8fc7', 7, false, 20);
    this.addShake(11, 0.6);
    this.screenFlash('#b18cff', 0.36);
    this.sfx('bossRoar');
    this.pushLog('Полночь. Пожиратель Сумрака пробудился!');
    this.emit('banner', { title: 'ПОЛНОЧЬ', subtitle: 'Пожиратель Сумрака пробуждается!', tone: 'boss', duration: 3400 });
    this.emit('bossSpawn', { name: BOSS_DEF.name, subtitle: BOSS_DEF.title, isLoop: false, loop: 1 });
  }

  protected spawnEndlessBoss(): void {
    this.bossLoop++;
    const bossNumber = this.bossLoop;
    const scaling = endlessBossScaling(bossNumber, this.waveIndex);
    this.bossSpawned = true;
    this.bossName = BOSS_DEF.name;
    const pos = this.bossSpawnPoint();
    const boss = this.spawnEnemy('boss', { x: pos.x, y: pos.y, hpMult: scaling.hpMult, damageMult: scaling.damageMult });
    if (boss.boss) {
      boss.boss.loop = bossNumber;
      boss.boss.mode = 'intro';
      boss.boss.modeTimer = 1.5;
    }
    boss.state = 'intro';
    boss.timer = 1.5;
    boss.attackCd = 2.2;
    this.endlessBossTimer += ENDLESS_BOSS_INTERVAL;
    this.fx.ring(pos.x, pos.y, 250, 0.8, bossNumber > 1 ? '#ff8fc7' : '#b18cff', 12, false, 30);
    this.addShake(10, 0.55);
    this.screenFlash('#b18cff', 0.32);
    this.sfx('bossRoar');
    this.pushLog(`Босс №${bossNumber} вышел на охоту!`);
    this.emit('banner', {
      title: bossNumber === 1 ? 'ПОЛНОЧНЫЙ ГОСТЬ' : `КРУГ ${bossNumber}: ТЕНЬ ВЕРНУЛАСЬ`,
      subtitle: bossNumber === 1 ? 'Пожиратель Сумрака вышел на охоту!' : 'Пожиратель Сумрака стал ещё сильнее!',
      tone: 'boss',
      duration: 2900,
    });
    this.emit('bossSpawn', {
      name: BOSS_DEF.name,
      subtitle: bossNumber === 1 ? BOSS_DEF.title : `Круг ${bossNumber} · ${BOSS_DEF.title}`,
      isLoop: true,
      loop: bossNumber,
    });
  }

  /** Вызывается ИИ босса при переходе во вторую фазу. */
  triggerBossEnrage(boss: Enemy): void {
    this.sfx('bossRoar');
    this.screenFlash('#ff5d73', 0.48);
    this.addShake(10, 0.5);
    this.fx.ring(boss.x, boss.y, 280, 0.75, '#ff5d73', 16, false, 40);
    this.fx.ring(boss.x, boss.y, 190, 0.55, '#ffe27a', 7, false, 24);
    this.fx.burst(boss.x, boss.y, 30, {
      colors: ['#ff5d73', '#b18cff', '#ffe27a', '#ffffff'],
      speedMin: 100,
      speedMax: 380,
      sizeMin: 4,
      sizeMax: 9,
      lifeMin: 0.4,
      lifeMax: 0.8,
      shape: 'star',
    });
    this.pushLog('Босс впал в ярость!');
    this.emit('banner', { title: 'ЯРОСТЬ СУМРАКА', subtitle: 'Пожиратель Сумрака впадает в бешенство!', tone: 'boss', duration: 2300 });
  }

  /** Спавн врага заданного вида рядом с игроком (или в указанной точке). */
  spawnEnemy(kind: AnyEnemyKind, opts: { x?: number; y?: number; mini?: boolean; summoned?: boolean; hpMult?: number; damageMult?: number; fromSummon?: boolean } = {}): Enemy {
    const def = getEnemyDef(kind);
    let x = opts.x;
    let y = opts.y;
    if (x === undefined || y === undefined) {
      const pos = this.pickSpawnPosition();
      x = pos.x;
      y = pos.y;
    }
    const enemy = createEnemy(this, def, this.nextId++, x, y, opts);
    this.enemies.push(enemy);
    if (enemy.isBoss) {
      this.boss = enemy;
    } else if (enemy.isMiniboss) {
      this.miniboss = enemy;
    }
    return enemy;
  }

  protected pickSpawnPosition(): Vec {
    const spawnRadius = this.camera.viewRadius + this.rng.range(50, 130);
    for (let attempt = 0; attempt < 12; attempt++) {
      const angle = this.rng.angle();
      const x = this.player.x + Math.cos(angle) * spawnRadius;
      const y = this.player.y + Math.sin(angle) * spawnRadius;
      if (x > PLAY_MIN_X + 30 && x < PLAY_MAX_X - 30 && y > PLAY_MIN_Y + 30 && y < PLAY_MAX_Y - 30) {
        return { x, y };
      }
    }
    // Если игрок у края — спавним с противоположной стороны
    const angle = Math.atan2(ARENA_CY - this.player.y, ARENA_CX - this.player.x) + this.rng.range(-0.8, 0.8);
    return {
      x: clamp(this.player.x + Math.cos(angle) * spawnRadius, PLAY_MIN_X + 40, PLAY_MAX_X - 40),
      y: clamp(this.player.y + Math.sin(angle) * spawnRadius, PLAY_MIN_Y + 40, PLAY_MAX_Y - 40),
    };
  }

  protected onMinibossDefeated(enemy: Enemy): void {
    const def = getEnemyDef(enemy.kind);
    if (this.miniboss === enemy) {
      // В Debug Mode минибоссов может быть несколько — показываем следующего живого
      this.miniboss = this.enemies.find((e) => e !== enemy && e.isMiniboss && e.hp > 0) ?? null;
    }
    this.sfx('bossDefeat');
    this.addShake(9, 0.45);
    this.screenFlash(def.color, 0.26);
    this.fx.ring(enemy.x, enemy.y, 250, 0.7, def.color, 13, false, 30);
    this.fx.ring(enemy.x, enemy.y, 165, 0.5, '#ffe27a', 7, false, 20);
    this.fx.burst(enemy.x, enemy.y, 36, {
      colors: [def.color, '#ffe27a', '#fff4d6', '#ffffff'],
      speedMin: 110,
      speedMax: 420,
      sizeMin: 5,
      sizeMax: 10,
      lifeMin: 0.45,
      lifeMax: 0.9,
      shape: 'star',
    });
    if (this.mode === 'debug') {
      this.pushLog(`Минибосс повержен: ${def.name}!`);
      this.emit('banner', { title: 'МИНИБОСС ПОВЕРЖЕН!', subtitle: `${def.name} пал в песочнице.`, tone: 'good', duration: 2200 });
      return;
    }
    // Главная награда минибосса — артефакт (или компенсация, если все 20 уже собраны)
    this.spawnArtifactPickup(enemy.x, enemy.y);
    this.pushLog(`Минибосс повержен: ${def.name}!`);
    this.emit('banner', {
      title: 'МИНИБОСС ПОВЕРЖЕН!',
      subtitle: `${def.name} роняет артефакт — подбери его!`,
      tone: 'good',
      duration: 2900,
    });
  }

  protected onBossDefeated(enemy: Enemy): void {
    const loop = enemy.boss?.loop ?? 1;
    this.bossKills++;
    this.boss = null;
    this.bossSpawned = false;
    this.pushLog(`Босс повержен (круг ${loop})!`);
    this.sfx('bossDefeat');

    // Салют в честь победы
    this.screenFlash('#ffe27a', 0.55);
    this.addShake(14, 0.65);
    this.fx.ring(enemy.x, enemy.y, 340, 0.95, '#ffe27a', 18, false, 40);
    this.fx.ring(enemy.x, enemy.y, 240, 0.7, '#ff8fc7', 10, false, 26);
    this.fx.burst(enemy.x, enemy.y, 44, {
      colors: ['#ffe27a', '#ff8fc7', '#8fe9ff', '#fff4d6', '#b9ef5a'],
      speedMin: 120,
      speedMax: 480,
      sizeMin: 5,
      sizeMax: 11,
      lifeMin: 0.5,
      lifeMax: 1.1,
      shape: 'star',
    });
    this.fx.burst(enemy.x, enemy.y, 28, {
      colors: ['#b18cff', '#3a2470', '#ffd15c'],
      speedMin: 70,
      speedMax: 320,
      sizeMin: 5,
      sizeMax: 11,
      lifeMin: 0.4,
      lifeMax: 0.85,
      shape: 'dot',
    });

    // Целебные искры
    this.spawnPickup(enemy.x + 34, enemy.y + 24, 0, 20);
    this.spawnPickup(enemy.x - 34, enemy.y + 16, 0, 20);

    this.emit('bossDefeated', { loop });

    if (this.mode === 'story') {
      // Победа: короткая пауза на салют, затем экран рассвета
      this.victoryCountdown = 1.6;
      this.miniboss = null;
      this.player.invuln = 99;
      this.player.hp = Math.max(this.player.hp, Math.min(this.stats.maxHp, this.player.hp));
      for (const e of this.enemies) {
        if (e !== enemy) e.hp = 0;
      }
      this.enemies = [];
      this.projectiles = [];
      this.blasts = [];
      this.hazards = [];
      this.ringShotQueues = [];
      this.klykDashLines = [];
      this.emit('banner', { title: 'СУМРАК ПАЛ!', subtitle: 'Рассвет возвращается на поляну...', tone: 'good', duration: 1800 });
    } else if (this.mode === 'endless') {
      // В бесконечном режиме следующий босс придёт не раньше чем через 35 секунд
      this.endlessBossTimer = Math.max(this.endlessBossTimer, this.time + 35);
      this.healPlayer(15);
      // Убийство Пожирателя Сумрака не убивает остальных мобов и минибоссов на карте:
      // они продолжают бой. Живой минибосс остаётся в bossbar и должен быть добит отдельно;
      // инвариант в updateRun очистит ссылку, когда он действительно погибнет.
      this.projectiles = this.projectiles.filter((pr) => pr.team === 'player');
      this.blasts = [];
      this.hazards = [];
      this.ringShotQueues = [];
      this.klykDashLines = [];
    } else {
      // Debug Mode: босс просто умирает, забег продолжается, таймеры не запускаются
      this.projectiles = this.projectiles.filter((pr) => pr.team === 'player');
      this.blasts = [];
      this.hazards = [];
      this.ringShotQueues = [];
      this.klykDashLines = [];
    }
  }

  /** Оставшееся время до финального босса в сюжетном режиме. */
  get storyTimeLeft(): number {
    return storyTimeLeft(this.time);
  }

  /** Текущий счёт без победного бонуса (для HUD). */
  get liveScore(): number {
    return Math.round(this.time * 2.5 + this.kills * 12 + (this.player?.level ?? 1) * 65 + this.bossKills * 500 + this.artifactBonus);
  }

  /** Сколько секунд осталось до следующего босса в бесконечном режиме. */
  get nextBossIn(): number {
    return Math.max(0, this.endlessBossTimer - this.time);
  }

  // ── Обновление врагов, снарядов, взрывов, подборов ─────────────────────────

  private updateEnemies(dt: number): void {
    const p = this.player;
    for (const enemy of [...this.enemies]) {
      if (enemy.hp <= 0) continue;
      enemy.animTime += dt;
      enemy.hitFlash = Math.max(0, enemy.hitFlash - dt * 1.5);
      enemy.telegraph = Math.max(0, enemy.telegraph - dt);
      if (this.time >= enemy.slowUntil) {
        enemy.slowFactor = 1;
      }

      // Периодический урон от горения и яда
      if (this.time < enemy.burnUntil) {
        enemy.burnTick -= dt;
        if (enemy.burnTick <= 0) {
          enemy.burnTick = 0.5;
          const burnDamage = (enemy.burnDps + enemy.burnTriggerDps) * 0.5;
          this.damageEnemy(enemy, burnDamage, enemy.x, enemy.y, {
            source: 'ability',
            element: 'fire',
            dot: true,
            color: '#ff8a4d',
            size: 17,
            allowSplash: false,
          });
          if (enemy.hp <= 0) continue;
        }
      }
      if (!enemy.poisonImmune && this.time < enemy.poisonUntil) {
        enemy.poisonTick -= dt;
        if (enemy.poisonTick <= 0) {
          enemy.poisonTick = 0.5 * this.stats.poisonTickIntervalMult;
          let poisonDamage = enemy.poisonDps * 0.5 + enemy.maxHp * this.stats.poisonMaxHpTickPct;
          let poisonCrit = false;
          // Искра, Яд 2 уровня: тики яда могут наносить критический урон
          if (
            this.hero.id === 'iskra' &&
            this.stats.iskraPoisonInfusionLevel >= 2 &&
            this.chanceForPlayer(this.stats.critChance)
          ) {
            poisonCrit = true;
            poisonDamage *= this.currentCritMult();
          }
          this.damageEnemy(enemy, poisonDamage, enemy.x, enemy.y, {
            source: 'ability',
            element: 'poison',
            dot: true,
            crit: poisonCrit,
            color: '#c8f57a',
            size: 16,
            allowSplash: false,
          });
          if (enemy.hp <= 0) continue;
        }
      }

      // Вьюга (Магия 10): замедленный 3 секунды враг замораживается в ледышку
      this.updateVyugaFreezeState(enemy, dt);
      if (enemy.hp <= 0) continue;
      if (this.time < enemy.frozenUntil) {
        enemy.knockVx = 0;
        enemy.knockVy = 0;
        continue;
      }

      updateEnemyAI(this, enemy, dt);

      // Отбрасывание
      enemy.x += enemy.knockVx * dt;
      enemy.y += enemy.knockVy * dt;
      const kd = Math.exp(-9 * dt);
      enemy.knockVx *= kd;
      enemy.knockVy *= kd;
      enemy.x = clamp(enemy.x, PLAY_MIN_X, PLAY_MAX_X);
      enemy.y = clamp(enemy.y, PLAY_MIN_Y, PLAY_MAX_Y);

      // Урон при касании (у большинства врагов)
      if (enemy.hp > 0 && !enemy.intangible && enemy.state !== 'fuse') {
        const d = Math.hypot(enemy.x - p.x, enemy.y - p.y);
        if (d < enemy.radius + p.radius - 4 && enemy.attackCd <= 0) {
          const isBossCharge = enemy.isBoss && enemy.boss?.mode === 'charge';
          const dmg = enemy.damage * (isBossCharge ? 1.35 : 1);
          const dealt = this.damagePlayer(dmg, enemy.x, enemy.y, enemy.element, `enemy:${enemy.id}`);
          if (dealt > 0) {
            enemy.attackCd = enemy.isBoss ? 0.8 : enemy.isMiniboss ? 0.9 : 0.85;
            if (this.lastPlayerDamageHp > 0 && this.stats.contactThorns > 0) {
              this.damageEnemy(enemy, this.stats.contactThorns, p.x, p.y, {
                source: 'ability',
                element: 'physical',
                allowSplash: false,
                color: '#e6ddc7',
                size: 17,
              });
            }
          }
          if (this.chanceForPlayer(0.35) && !enemy.isBoss && !enemy.isMiniboss) enemy.knockVx -= ((p.x - enemy.x) / (d || 1)) * 90;
        }
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;
    for (const pr of this.projectiles) {
      if (pr.life <= 0) continue;
      if (pr.lob) {
        const lob = pr.lob;
        lob.t += dt / lob.dur;
        pr.life = Math.max(0, lob.dur - lob.t * lob.dur);
        if (lob.t >= 1) {
          pr.life = 0;
          if (pr.kind === 'bomb') {
            this.explodePlayerBomb(pr);
          }
          continue;
        }
        pr.x = lerp(lob.sx, lob.tx, lob.t);
        pr.y = lerp(lob.sy, lob.ty, lob.t);
        continue;
      }

      // Самонаведение (вражеские огоньки)
      if (pr.team === 'enemy' && pr.homing) {
        const cur = Math.atan2(pr.vy, pr.vx);
        const want = Math.atan2(p.y - pr.y, p.x - pr.x);
        const diff = angleDiff(cur, want);
        const turn = pr.homing * dt;
        const na = cur + clamp(diff, -turn, turn);
        const speed = Math.hypot(pr.vx, pr.vy);
        pr.vx = Math.cos(na) * speed;
        pr.vy = Math.sin(na) * speed;
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;

      if (pr.x < PLAY_MIN_X - 40 || pr.x > PLAY_MAX_X + 40 || pr.y < PLAY_MIN_Y - 40 || pr.y > PLAY_MAX_Y + 40) {
        pr.life = 0;
        continue;
      }

      if (pr.team === 'player') {
        if (pr.kind === 'meteor') continue;
        for (const enemy of this.enemies) {
          if (enemy.hp <= 0 || enemy.intangible) continue;
          if (pr.hitIds.has(enemy.id)) continue;
          const hitDist = pr.radius + enemy.radius;
          if (Math.hypot(enemy.x - pr.x, enemy.y - pr.y) > hitDist) continue;
          pr.hitIds.add(enemy.id);
          // На последней цели (пробивания закончились) отбрасывание полное;
          // если пуля проходит врага насквозь, импульс ослабляется до 60%.
          const knockbackScale = pr.pierce > 0 ? 0.6 : 1;
          this.damageEnemy(enemy, pr.damage, pr.x - pr.vx * 0.02, pr.y - pr.vy * 0.02, {
            source: pr.source,
            element: pr.element,
            infusions: pr.infusions,
            crit: pr.crit,
            knockback: pr.knockback * knockbackScale,
            slowFactor: pr.slowFactor,
            slowDuration: pr.slowDuration,
            stunDuration: pr.stunDuration,
            allowSplash: pr.splashOnHit,
            splashOnHit: pr.splashOnHit,
          });
          if (pr.pierce > 0) {
            pr.pierce--;
          } else {
            pr.life = 0;
            break;
          }
        }
      } else {
        // Вражеский снаряд → игрок
        if (Math.hypot(p.x - pr.x, p.y - pr.y) <= pr.radius + p.radius - 2) {
          let hit = false;
          if (p.invuln <= 0) {
            const dealt = this.damagePlayer(pr.damage, pr.x - pr.vx * 0.05, pr.y - pr.vy * 0.05, pr.element, `projectile:${pr.id}`);
            hit = dealt > 0;
            if (hit) {
              // Статусы от снаряда срабатывают только если часть урона дошла до HP
              if (this.lastPlayerDamageHp > 0) {
                if (pr.slowFactor !== undefined && pr.slowDuration) {
                  this.applyPlayerSlow(pr.slowFactor, pr.slowDuration);
                }
                if (pr.stunDuration && pr.stunDuration > 0) {
                  const stunDur = pr.stunDuration * (1 - clamp(this.stats.statusResist, 0, 0.75));
                  if (stunDur > 0) {
                    p.stunUntil = Math.max(p.stunUntil, this.time + stunDur);
                    p.dashTime = 0;
                    this.fx.floater(p.x, p.y - 74, 'ОЦЕПЕНЕНИЕ!', '#eaf6ff', 25, true);
                    this.fx.ring(p.x, p.y, 56, 0.35, '#eaf6ff', 4);
                  }
                }
              }
              this.fx.burst(pr.x, pr.y, 8, {
                colors: [pr.color, '#ffffff'],
                speedMin: 50,
                speedMax: 180,
                sizeMin: 3,
                sizeMax: 6,
                lifeMin: 0.2,
                lifeMax: 0.4,
                shape: 'dot',
              });
            }
          } else if (pr.slowFactor !== undefined && pr.slowDuration) {
            // Замедление проходит даже при неуязвимости (например, во время рывка)
            this.applyPlayerSlow(pr.slowFactor, pr.slowDuration);
            hit = true;
          }
          if (hit) pr.life = 0;
        }
      }
    }
    this.projectiles = this.projectiles.filter((pr) => pr.life > 0);
  }

  private explodePlayerBomb(pr: Projectile): void {
    const x = pr.x;
    const y = pr.y;
    const radius = pr.radius;
    const element = pr.element ?? 'physical';
    const infusions = pr.infusions ?? [];
    const color = infusionsColor(infusions, '#ffb347');
    const stunDuration = this.stats.bombStunDuration > 0 ? this.stats.bombStunDuration : undefined;
    this.sfx('explosion');
    this.addShake(5, 0.2);
    this.fx.ring(x, y, radius, 0.42, color, 8);
    this.fx.ring(x, y, radius * 0.7, 0.3, '#fff4d6', 5);
    this.fx.burst(x, y, 22, {
      colors: [color, '#ff6b6b', '#ffe27a', '#fff4d6'],
      speedMin: 70,
      speedMax: 300,
      sizeMin: 4,
      sizeMax: 9,
      lifeMin: 0.3,
      lifeMax: 0.65,
      shape: 'dot',
    });
    this.fx.burst(x, y, 8, {
      colors: ['#3a3a6a', '#5b5b8a'],
      speedMin: 40,
      speedMax: 160,
      sizeMin: 5,
      sizeMax: 9,
      lifeMin: 0.35,
      lifeMax: 0.6,
      shape: 'dot',
      gravity: 120,
    });
    this.aoeDamageEnemies(x, y, radius, pr.damage, {
      source: 'weapon',
      element,
      infusions,
      knockback: pr.knockback,
      centerFalloff: true,
      slowFactor: pr.slowFactor,
      slowDuration: pr.slowDuration,
      stunDuration,
    });
    // Ядовитая часть оружия: взрывы бомб оставляют оседающие облака
    if (infusions.includes('poison')) {
      const cloudRadius = radius * 0.92;
      const cloudDps = pr.damage * 0.45 * this.stats.abilityMult;
      this.spawnPoisonCloud(x, y, cloudRadius, 3.5, cloudDps);
    }
    if (this.stats.bombDoubleBlast) {
      this.blasts.push({
        id: this.nextId++,
        source: 'bomb',
        x,
        y,
        radius: radius * 0.75,
        delay: 0.25,
        maxDelay: 0.25,
        damage: pr.damage * 0.6,
        color,
        fromHero: true,
        element,
        infusions: [...infusions],
        slowFactor: pr.slowFactor,
        slowDuration: pr.slowDuration,
        stunDuration,
      });
    }
  }

  private updateBlasts(dt: number): void {
    const p = this.player;
    const extraBlasts: DelayedBlast[] = [];
    for (const b of this.blasts) {
      b.delay -= dt;
      if (b.delay > 0) continue;
      // Взрыв!
      if (b.fromHero) {
        const color = b.color;
        const element = b.element ?? (b.source === 'bomb' ? 'physical' : 'fire');
        if (b.source === 'meteor') {
          this.fx.ring(b.x, b.y, b.radius, 0.45, color, 9);
          this.fx.ring(b.x, b.y, b.radius * 0.65, 0.3, '#fff4d6', 6);
          this.fx.burst(b.x, b.y, 24, {
            colors: [color, '#ffffff', ELEMENTS[element].color, '#ffe27a'],
            speedMin: 80,
            speedMax: 330,
            sizeMin: 4,
            sizeMax: 9,
            lifeMin: 0.35,
            lifeMax: 0.75,
            shape: 'star',
          });
          this.addShake(6, 0.25);
          this.aoeDamageEnemies(b.x, b.y, b.radius, b.damage, {
            source: 'ability',
            element,
            color,
            knockback: 150,
            centerFalloff: true,
            slowFactor: b.slowFactor,
            slowDuration: b.slowDuration,
          });
        } else if (b.source === 'phantom') {
          this.fx.ring(b.x, b.y, b.radius, 0.35, color, 7);
          this.fx.burst(b.x, b.y, 12, {
            colors: [color, '#ffffff', ELEMENTS[element].color],
            speedMin: 60,
            speedMax: 220,
            sizeMin: 3,
            sizeMax: 6,
            lifeMin: 0.2,
            lifeMax: 0.45,
            shape: 'spark',
          });
          this.aoeDamageEnemies(b.x, b.y, b.radius, b.damage, {
            source: 'phantom',
            element,
            color,
            knockback: 90,
            slowFactor: b.slowFactor,
            slowDuration: b.slowDuration,
            stunDuration: b.stunDuration,
          });
        } else if (b.source === 'bomb') {
          this.fx.ring(b.x, b.y, b.radius, 0.36, color, 7);
          this.fx.ring(b.x, b.y, b.radius * 0.6, 0.26, '#fff4d6', 4);
          this.fx.burst(b.x, b.y, 14, {
            colors: [color, '#ffd15c', '#ffffff'],
            speedMin: 60,
            speedMax: 240,
            sizeMin: 3,
            sizeMax: 7,
            lifeMin: 0.25,
            lifeMax: 0.5,
            shape: 'dot',
          });
          this.addShake(3, 0.15);
          this.aoeDamageEnemies(b.x, b.y, b.radius, b.damage, {
            source: 'blast',
            element,
            infusions: b.infusions,
            knockback: 110,
            centerFalloff: true,
            slowFactor: b.slowFactor,
            slowDuration: b.slowDuration,
            stunDuration: b.stunDuration,
          });
        } else if (b.source === 'icicle') {
          // Вьюга (Ловкость 10): льдинка падает на траектории рывка
          this.fx.ring(b.x, b.y, b.radius, 0.34, color, 6);
          this.fx.ring(b.x, b.y, b.radius * 0.6, 0.24, '#ffffff', 4);
          this.fx.burst(b.x, b.y, 12, {
            colors: ['#c9f5ff', '#8fdcff', '#ffffff'],
            speedMin: 50,
            speedMax: 190,
            sizeMin: 3,
            sizeMax: 6,
            lifeMin: 0.2,
            lifeMax: 0.42,
            shape: 'star',
          });
          this.sfx('shoot_shard');
          this.addShake(2, 0.1);
          this.aoeDamageEnemies(b.x, b.y, b.radius, b.damage, {
            source: 'ability',
            element: 'frost',
            color,
            knockback: 60,
            slowFactor: b.slowFactor,
            slowDuration: b.slowDuration,
          });
        } else if (b.source === 'talisman') {
          // Мольфар (Ловкость 6): через 1 с в талисман бьёт молния
          this.fx.lightning(b.x, b.y - 380, b.x, b.y - 6, '#ffe27a', 7, 0.24);
          this.fx.lightning(b.x, b.y - 380, b.x, b.y - 6, '#8fe9ff', 3, 0.2);
          this.fx.ring(b.x, b.y, b.radius, 0.4, color, 7);
          this.fx.ring(b.x, b.y, b.radius * 0.65, 0.3, '#ffffff', 4);
          this.fx.burst(b.x, b.y, 20, {
            colors: ['#ffe27a', '#8fe9ff', '#ffffff'],
            speedMin: 70,
            speedMax: 260,
            sizeMin: 3,
            sizeMax: 7,
            lifeMin: 0.25,
            lifeMax: 0.5,
            shape: 'spark',
          });
          this.sfx('shoot_chain');
          this.addShake(4, 0.18);
          this.aoeDamageEnemies(b.x, b.y, b.radius, b.damage, {
            source: 'ability',
            element: 'storm',
            color,
            knockback: 80,
          });
          // Ловкость 10: 9 дополнительных молний вокруг талисмана с интервалом 0.05 с
          const echoCount = b.echoCount ?? 0;
          if (echoCount > 0) {
            const spread = b.echoSpread ?? MOLFAR_ECHO_SPREAD;
            const echoRadius = b.echoRadius ?? MOLFAR_ECHO_RADIUS;
            const echoDamage = b.echoDamage ?? b.damage * MOLFAR_ECHO_DAMAGE_FRAC;
            for (let i = 0; i < echoCount; i++) {
              const ang = this.rng.angle();
              const r = this.rng.range(spread * 0.25, spread);
              const delay = (i + 1) * MOLFAR_ECHO_INTERVAL;
              extraBlasts.push({
                id: this.nextId++,
                source: 'talisman_extra',
                x: clamp(b.x + Math.cos(ang) * r, PLAY_MIN_X, PLAY_MAX_X),
                y: clamp(b.y + Math.sin(ang) * r, PLAY_MIN_Y, PLAY_MAX_Y),
                radius: echoRadius,
                delay,
                maxDelay: delay,
                damage: echoDamage,
                color: '#ffe27a',
                fromHero: true,
                element: 'storm',
              });
            }
          }
        } else if (b.source === 'talisman_extra') {
          this.fx.lightning(b.x, b.y - 300, b.x, b.y - 4, '#ffe27a', 5, 0.18);
          this.fx.lightning(b.x, b.y - 300, b.x, b.y - 4, '#ffffff', 2.2, 0.14);
          this.fx.ring(b.x, b.y, b.radius, 0.28, color, 5);
          this.fx.burst(b.x, b.y, 8, {
            colors: ['#ffe27a', '#8fe9ff', '#ffffff'],
            speedMin: 50,
            speedMax: 180,
            sizeMin: 2.5,
            sizeMax: 5,
            lifeMin: 0.18,
            lifeMax: 0.35,
            shape: 'spark',
          });
          this.sfx('shoot_chain');
          this.aoeDamageEnemies(b.x, b.y, b.radius, b.damage, {
            source: 'ability',
            element: 'storm',
            color,
            knockback: 40,
          });
        }
      } else {
        // Вражеский взрыв (бомбер, ударная волна босса, минибоссы)
        this.sfx('explosion');
        const element = b.element ?? 'physical';
        const blastColor = element === 'physical' ? b.color : ELEMENTS[element].color;
        this.fx.ring(b.x, b.y, b.radius, 0.42, blastColor, 9);
        this.fx.ring(b.x, b.y, b.radius * 0.65, 0.3, '#fff4d6', 5);
        this.fx.burst(b.x, b.y, b.source === 'bomber' ? 20 : 28, {
          colors: [blastColor, '#ff6b6b', '#ffe27a', '#ffffff'],
          speedMin: 70,
          speedMax: b.source === 'bomber' ? 260 : 380,
          sizeMin: 4,
          sizeMax: 9,
          lifeMin: 0.3,
          lifeMax: 0.65,
          shape: 'dot',
        });
        this.addShake(b.source === 'shockwave' ? 8 : 4, 0.25);
        if (Math.hypot(p.x - b.x, p.y - b.y) <= b.radius + p.radius * 0.5) {
          const dealt = this.damagePlayer(b.damage, b.x, b.y, element, `blast:${b.id}`);
          if (dealt > 0 && this.lastPlayerDamageHp > 0 && b.slowFactor !== undefined && b.slowDuration) {
            this.applyPlayerSlow(b.slowFactor, b.slowDuration);
          }
        }
      }
      b.delay = 999;
    }
    if (extraBlasts.length > 0) this.blasts.push(...extraBlasts);
    this.blasts = this.blasts.filter((b) => b.delay < 900);
  }

  /** Облака спор и прочие длящиеся опасные зоны. */
  private updateHazards(dt: number): void {
    const p = this.player;
    for (const h of this.hazards) {
      h.life -= dt;
      h.tickTimer -= dt;
      if (h.tickTimer <= 0) {
        h.tickTimer = 0.55;
        if (h.kind === 'poison_cloud') {
          // Облако героя: периодически травит врагов внутри радиуса
          for (const enemy of [...this.enemies]) {
            if (enemy.hp <= 0 || enemy.intangible) continue;
            if (Math.hypot(enemy.x - h.x, enemy.y - h.y) <= h.radius + enemy.radius * 0.5) {
              this.damageEnemy(enemy, h.damagePerSec * 0.55, h.x, h.y, {
                source: 'ability',
                element: 'poison',
                allowSplash: false,
                color: '#b9ef5a',
                size: 16,
              });
            }
          }
        } else if (Math.hypot(p.x - h.x, p.y - h.y) <= h.radius + p.radius * 0.35) {
          this.damagePlayer(h.damagePerSec * 0.55, h.x, h.y, h.element ?? 'poison', `hazard:${h.id}`);
        }
      }
    }
    this.hazards = this.hazards.filter((h) => h.life > 0 && h.kind !== 'telegraph');
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    const stats = this.stats;
    const keep: Pickup[] = [];
    for (const pk of this.pickups) {
      pk.anim += dt;
      // Свободный разлёт после выпадения
      if (!pk.magnet) {
        pk.x += pk.vx * dt;
        pk.y += pk.vy * dt;
        const d = Math.exp(-5 * dt);
        pk.vx *= d;
        pk.vy *= d;
        pk.x = clamp(pk.x, PLAY_MIN_X, PLAY_MAX_X);
        pk.y = clamp(pk.y, PLAY_MIN_Y, PLAY_MAX_Y);
      }
      const dx = p.x - pk.x;
      const dy = p.y - pk.y;
      const d = Math.hypot(dx, dy);
      const magnetRadius = pk.artifactReward ? stats.pickupRadius * 1.35 : stats.pickupRadius;
      if (d <= magnetRadius) pk.magnet = true;
      if (pk.magnet) {
        const speed = 420 + Math.max(0, 280 - d) * 1.8 + this.time * 0.2;
        const step = Math.min(d, speed * dt);
        if (d > 0.01) {
          pk.x += (dx / d) * step;
          pk.y += (dy / d) * step;
        }
      }
      const collectDist = pk.artifactReward ? 38 : 24;
      if (Math.hypot(p.x - pk.x, p.y - pk.y) <= collectDist) {
        if (pk.artifactReward) {
          // Реликвия минибосса открывает выбор из трёх артефактов
          this.requestArtifactReward('miniboss');
          p.pickupFlash = 0.3;
          continue;
        }
        this.sfx('pickup');
        this.gainXp(pk.value * stats.xpMult);
        if (pk.heal > 0) this.healPlayer(pk.heal);
        if (stats.pickupHeal > 0) this.healPlayer(stats.pickupHeal);
        p.pickupFlash = 0.22;
        this.fx.burst(p.x, p.y, 3, {
          colors: [pk.heal > 0 ? '#8fe07a' : stats.pickupHeal > 0 ? '#8fe07a' : '#7ef0ff', '#ffffff'],
          speedMin: 30,
          speedMax: 90,
          sizeMin: 2.5,
          sizeMax: 4.5,
          lifeMin: 0.15,
          lifeMax: 0.3,
          shape: 'star',
          radius: 8,
        });
        continue;
      }
      keep.push(pk);
    }
    this.pickups = keep;
  }

  /** Начисляет опыт (с учётом множителя магии) и открывает окно выбора атрибута. */
  gainXp(rawAmount: number): void {
    // В Debug Mode прокачка и артефакты редактируются вручную в редакторе
    if (this.mode === 'debug') return;
    const p = this.player;
    if (p.level >= LEVEL_CAP || allAttrsMaxed(p.attrs)) return;
    p.xp += rawAmount;
    let leveled = false;
    const milestoneLevels: number[] = [];
    while (p.xp >= p.xpToNext && p.level < LEVEL_CAP) {
      p.xp -= p.xpToNext;
      p.level++;
      p.pendingLevelUps++;
      if (p.level % 10 === 0) milestoneLevels.push(p.level);
      p.xpToNext = xpRequired(p.level);
      leveled = true;
      if (p.level >= LEVEL_CAP) {
        p.xp = 0;
        break;
      }
    }
    if (leveled) {
      this.sfx('levelup');
      this.fx.ring(p.x, p.y, 120, 0.55, '#7ef0ff', 7);
      this.fx.burst(p.x, p.y, 20, {
        colors: ['#7ef0ff', '#ffe27a', '#ffffff'],
        speedMin: 60,
        speedMax: 240,
        sizeMin: 4,
        sizeMax: 8,
        lifeMin: 0.4,
        lifeMax: 0.75,
        shape: 'star',
      });
      this.fx.floater(p.x, p.y - 70, `УРОВЕНЬ ${p.level}!`, '#7ef0ff', 28, true);
      this.pushLog(`Уровень ${p.level}`);
    }
    // Каждые 10 уровней герой получает выбор артефакта
    for (const _milestone of milestoneLevels) {
      this.requestArtifactReward('level');
    }
    if (p.pendingLevelUps > 0 && this.state === 'running') {
      this.openLevelUp();
    }
  }

  /** Расталкивание врагов, чтобы они не сливались в одну точку. */
  protected resolveSeparation(): void {
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.hp <= 0 || a.intangible || a.isBoss) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.hp <= 0 || b.intangible || b.isBoss) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = (a.radius + b.radius) * 0.82;
        const d2 = dx * dx + dy * dy;
        if (d2 < minDist * minDist && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          const push = ((minDist - d) / d) * 0.42;
          const wa = a.state === 'fuse' ? 0.1 : 1;
          const wb = b.state === 'fuse' ? 0.1 : 1;
          a.x -= dx * push * wa;
          a.y -= dy * push * wa;
          b.x += dx * push * wb;
          b.y += dy * push * wb;
        }
      }
    }
  }

  // ── Утилиты поиска ─────────────────────────────────────────────────────────

  findNearestEnemy(x: number, y: number, maxRange: number, exclude?: Set<number>): Enemy | null {
    let best: Enemy | null = null;
    let bestDist = maxRange;
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0 || enemy.intangible) continue;
      if (exclude?.has(enemy.id)) continue;
      const d = Math.hypot(enemy.x - x, enemy.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = enemy;
      }
    }
    return best;
  }

  getNearestEnemies(x: number, y: number, limit: number, maxRange = 800): Enemy[] {
    const candidates = this.enemies
      .filter((e) => e.hp > 0 && !e.intangible)
      .map((e) => ({ e, d: Math.hypot(e.x - x, e.y - y) }))
      .filter((o) => o.d <= maxRange)
      .sort((a, b) => a.d - b.d)
      .slice(0, limit);
    return candidates.map((o) => o.e);
  }

  /** Вспомогательное для спавна: список живых врагов. */
  get aliveEnemies(): Enemy[] {
    return this.enemies.filter((e) => e.hp > 0);
  }

  // ── Победа и поражение ─────────────────────────────────────────────────────

  getScore(victory: boolean): number {
    const base = this.time * 2.5 + this.kills * 12 + this.player.level * 65 + this.bossKills * 500 + this.artifactBonus;
    return Math.round(base + (victory ? 2500 : 0));
  }

  buildStats(victory: boolean): RunStats {
    return {
      heroId: this.player.heroId,
      mode: this.mode,
      victory,
      time: this.time,
      kills: this.kills,
      level: this.player.level,
      wave: Math.min(this.waveStatus.totalWaves ?? Number.MAX_SAFE_INTEGER, this.waveStatus.index + 1),
      bossKills: this.bossKills,
      damageDealt: Math.round(this.damageDealt),
      damageTaken: Math.round(this.damageTaken),
      score: this.getScore(victory),
      abilities: getUnlockedAbilityIds(this.hero.id, this.player.attrs),
      attrs: { ...this.player.attrs },
      artifacts: [...this.player.artifacts],
    };
  }

  protected defeat(): void {
    if (this.state === 'defeat' || this.state === 'victory') return;
    this.score = this.getScore(false);
    this.sfx('defeat');
    this.setState('defeat');
    this.input.reset();
    this.emit('defeat', this.buildStats(false));
  }

  protected victory(): void {
    if (this.state === 'victory' || this.state === 'defeat') return;
    this.score = this.getScore(true);
    this.sfx('victory');
    this.screenFlash('#ffe27a', 0.7);
    this.setState('victory');
    this.input.reset();
    this.emit('victory', this.buildStats(true));
  }

  // ── Отрисовка ──────────────────────────────────────────────────────────────

  protected render(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);
    if (this.state === 'idle' || !this.player) {
      this.renderAttract(ctx);
    } else {
      this.renderRun(ctx);
    }
  }

  private renderRun(ctx: Ctx): void {
    const w = this.cssW;
    const h = this.cssH;
    const cam = this.camera;
    const t = this.renderTime;
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTime > 0 && this.shake > 0) {
      shakeX = (Math.random() - 0.5) * this.shake * (this.shakeTime > 0.05 ? 1 : this.shakeTime / 0.05);
      shakeY = (Math.random() - 0.5) * this.shake * (this.shakeTime > 0.05 ? 1 : this.shakeTime / 0.05);
    }

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x + shakeX, -cam.y + shakeY);

    this.background.draw(ctx, cam, t);

    // Телеграфы взрывов и опасные зоны (под сущностями)
    this.drawGroundTelegraphs(ctx, t);
    this.drawBumMines(ctx, t);

    // Искры опыта (под персонажами)
    for (const pk of this.pickups) this.drawPickup(ctx, pk, t);

    this.fx.drawBehind(ctx);

    // Аура холода (Стихия Вьюги 10): только замедляет, не наносит урона
    if (this.stats.chillAura && this.player.hp > 0) {
      const chill = this.stats.chillAura;
      const chillRadius = chill.radius * this.stats.areaMult;
      ctx.save();
      ctx.globalAlpha = 0.08;
      fillCircle(ctx, this.player.x, this.player.y, chillRadius, chill.color);
      ctx.globalAlpha = 0.42;
      ctx.strokeStyle = chill.color;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 12]);
      ctx.lineDashOffset = -t * 16;
      ctx.beginPath();
      ctx.arc(this.player.x, this.player.y, chillRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let i = 0; i < 5; i++) {
        const a = t * 0.5 + (i / 5) * Math.PI * 2;
        drawStar(ctx, this.player.x + Math.cos(a) * chillRadius, this.player.y + Math.sin(a) * chillRadius * 0.8, 5, '#d7f7ff', COLORS.ink, 1.6, a);
      }
      ctx.restore();
    }

    // Аура (Живучесть 6) — цвет и радиус зависят от героя
    if (this.stats.aura && this.player.hp > 0) {
      const aura = this.stats.aura;
      const auraRadius = aura.radius * this.stats.areaMult;
      const pulse = 0.5 + Math.sin(t * 3) * 0.5;
      ctx.save();
      ctx.globalAlpha = 0.09 + pulse * 0.05;
      fillCircle(ctx, this.player.x, this.player.y, auraRadius, aura.color);
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = aura.color;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 12]);
      ctx.beginPath();
      ctx.arc(this.player.x, this.player.y, auraRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Метель Вьюги (Магия 6): радиус 250
    if (this.stats.vyugaBlizzard && this.player.hp > 0) {
      const p = this.player;
      ctx.save();
      ctx.globalAlpha = 0.07;
      fillCircle(ctx, p.x, p.y, this.stats.vyugaBlizzardRadius, '#8fe0ff');
      ctx.globalAlpha = 0.34;
      ctx.strokeStyle = '#8fe0ff';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 14]);
      ctx.lineDashOffset = -t * 24;
      ctx.beginPath();
      ctx.arc(p.x, p.y, this.stats.vyugaBlizzardRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Мольфар: пунктирная окружность максимального бонуса урона (800)
    if (this.hero.id === 'molfar' && this.player.hp > 0) {
      const p = this.player;
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = '#ffe27a';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([14, 16]);
      ctx.lineDashOffset = -t * 18;
      ctx.beginPath();
      ctx.arc(p.x, p.y, MOLFAR_DISTANCE_DAMAGE_RANGE, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    this.drawStormClouds(ctx, t);

    // Красные линии рывка Клыка (Ловкость 6)
    this.drawKlykDashLines(ctx, t);

    // Сортировка по y
    type Drawable = { y: number; draw: () => void };
    const drawables: Drawable[] = [];
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      if (this.isVisible(enemy.x, enemy.y, 130)) {
        drawables.push({ y: enemy.y + (enemy.isBoss ? 10 : 0), draw: () => this.drawEnemy(ctx, enemy, t) });
      }
    }
    for (const pile of this.bonePiles) {
      if (this.isVisible(pile.x, pile.y, 80)) {
        drawables.push({ y: pile.y, draw: () => this.drawBonePile(ctx, pile, t) });
      }
    }
    for (const clone of this.iceClones) {
      if (this.isVisible(clone.x, clone.y, 130)) {
        drawables.push({
          y: clone.y,
          draw: () => {
            const remaining = Math.max(0, clone.life / clone.maxLife);
            const pulse = 0.5 + Math.sin(t * 7) * 0.5;
            ctx.save();
            // Притягивающее кольцо-приманка
            ctx.globalAlpha = 0.13 + pulse * 0.08;
            fillCircle(ctx, clone.x, clone.y, clone.tauntRadius, '#8fe0ff');
            ctx.globalAlpha = 0.55;
            ctx.strokeStyle = '#c9f5ff';
            ctx.lineWidth = 2.5;
            ctx.setLineDash([7, 10]);
            ctx.lineDashOffset = -t * 18;
            ctx.beginPath();
            ctx.arc(clone.x, clone.y, clone.tauntRadius * (0.55 + 0.45 * remaining), 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            // Сама ледяная копия
            ctx.globalAlpha = 0.35 + remaining * 0.25;
            fillCircle(ctx, clone.x, clone.y - 4, 28 + pulse * 2, '#8fe0ff', '#d7f7ff', 2.5);
            ctx.globalAlpha = 0.78;
            ctx.translate(clone.x, clone.y - 6);
            drawHeroArt(ctx, 'vyuga', {
              time: t * 0.7,
              moving: false,
              flip: 1,
              attackFlash: 0,
              hurtFlash: 0,
              ghost: 0.45,
            });
            ctx.restore();
            for (let i = 0; i < 3; i++) {
              const a = t * 1.8 + (i / 3) * Math.PI * 2;
              drawStar(ctx, clone.x + Math.cos(a) * 34, clone.y + Math.sin(a) * 22 - 4, 6, '#d7f7ff', COLORS.ink, 1.5, a);
            }
          },
        });
      }
    }
    for (const shadow of this.klykShadows) {
      const fade = clamp(shadow.timer / shadow.maxTimer, 0, 1);
      drawables.push({
        y: shadow.y,
        draw: () => {
          ctx.save();
          ctx.globalAlpha = 0.72 * fade;
          ctx.translate(shadow.x, shadow.y - 6);
          drawHeroArt(ctx, 'klyk', {
            time: t,
            moving: false,
            flip: Math.cos(shadow.angle) >= 0 ? 1 : -1,
            attackFlash: 1 - fade,
            hurtFlash: 0,
            ghost: 0.65,
          });
          ctx.restore();
        },
      });
    }
    const p = this.player;
    drawables.push({
      y: p.y,
      draw: () => {
        // Индикатор рывка и неуязвимости
        if (p.hp > 0) {
          const hideHeroInCar = this.hero.id === 'bum' && this.car !== null && this.car.driverInside;
          if (!hideHeroInCar) {
            const blink = p.invuln > 0 && p.dashTime <= 0 && Math.floor(t * 18) % 2 === 0;
            const ghost = p.invuln > 0.7 ? 0.65 : blink ? 0.55 : 1;
            ctx.save();
            ctx.translate(p.x, p.y - 6);
            drawHeroArt(ctx, p.heroId, {
              time: p.animTime,
              moving: p.moving,
              flip: Math.cos(p.aim) >= 0 ? 1 : -1,
              attackFlash: p.castFlash / 0.22,
              hurtFlash: p.hitFlash,
              ghost,
            });
            ctx.restore();
          }
          // Щит (способности Стойкости и «Стылая кровь» Вьюги)
          const totalShield = Math.max(0, p.barrierHp);
          if (totalShield > 0) {
            const shieldPulse = 0.5 + Math.sin(t * 6) * 0.5;
            ctx.save();
            ctx.globalAlpha = 0.18 + p.barrierFlash * 0.35 + shieldPulse * 0.06;
            fillCircle(ctx, p.x, p.y - 4, 34, '#8fe9ff');
            ctx.globalAlpha = 0.75 + p.barrierFlash * 0.25;
            ctx.strokeStyle = p.barrierFlash > 0.2 ? '#ffffff' : '#8fe9ff';
            ctx.lineWidth = 3.5 + p.barrierFlash * 2;
            ctx.setLineDash([10, 6]);
            ctx.lineDashOffset = -t * 20;
            ctx.beginPath();
            ctx.arc(p.x, p.y - 4, 36 + p.barrierFlash * 3, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
            // Щит превысил максимальное HP — вокруг героя появляется насыщенный синий круг.
            // Выше 200% максимального HP визуал не усиливается.
            if (totalShield > this.stats.maxHp) {
              ctx.save();
              ctx.globalAlpha = 0.82 + p.barrierFlash * 0.18;
              ctx.strokeStyle = p.barrierFlash > 0.2 ? '#e6f7ff' : '#2f9bff';
              ctx.lineWidth = 4.5 + p.barrierFlash * 1.5;
              ctx.shadowColor = '#2f9bff';
              ctx.shadowBlur = 14;
              ctx.beginPath();
              ctx.arc(p.x, p.y - 4, 43 + p.barrierFlash * 2, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          }
          // Ускорение от способностей Удачи
          if (this.time < p.hasteUntil) {
            ctx.save();
            ctx.globalAlpha = 0.55;
            ctx.strokeStyle = '#ffe27a';
            ctx.lineWidth = 3;
            ctx.lineCap = 'round';
            for (let i = 0; i < 4; i++) {
              const a = t * 5 + (i / 4) * Math.PI * 2;
              const r = 30 + Math.sin(t * 8 + i) * 4;
              ctx.beginPath();
              ctx.arc(p.x, p.y - 4, r, a, a + 0.55);
              ctx.stroke();
            }
            ctx.restore();
          }
          // Маленький индикатор замедления
          if (this.time < p.slowUntil) {
            ctx.save();
            ctx.globalAlpha = 0.6;
            ctx.strokeStyle = '#9fe9ff';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(p.x, p.y + 34, 28, 9, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
          // Паутина оцепенения
          if (this.time < p.stunUntil) {
            const remaining = clamp((p.stunUntil - this.time) / 0.8, 0, 1);
            ctx.save();
            ctx.translate(p.x, p.y - 6);
            ctx.strokeStyle = 'rgba(234, 246, 255, 0.9)';
            ctx.lineWidth = 2.4;
            ctx.lineCap = 'round';
            const spokes = 8;
            for (let i = 0; i < spokes; i++) {
              const a = (i / spokes) * Math.PI * 2 + t * 0.4;
              ctx.beginPath();
              ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
              ctx.lineTo(Math.cos(a) * 40, Math.sin(a) * 44);
              ctx.stroke();
            }
            for (const rr of [18, 28, 38]) {
              ctx.beginPath();
              for (let i = 0; i <= spokes; i++) {
                const a = (i / spokes) * Math.PI * 2 + t * 0.4;
                const px = Math.cos(a) * rr;
                const py = Math.sin(a) * rr * 1.12;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              }
              ctx.closePath();
              ctx.stroke();
            }
            ctx.fillStyle = 'rgba(234, 246, 255, 0.16)';
            ctx.beginPath();
            ctx.ellipse(0, 0, 42, 46, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            // Полоска оставшегося оцепенения над героем
            ctx.save();
            fillRoundRect(ctx, p.x - 24, p.y - 67, 48, 7, 3.5, 'rgba(12, 14, 38, 0.85)', COLORS.ink, 2);
            fillRoundRect(ctx, p.x - 22, p.y - 65, 44 * remaining, 3, 1.5, '#eaf6ff');
            ctx.restore();
          }
        }
      },
    });
    // Машина Бума рисуется поверх модельки героя (в том числе когда он внутри)
    if (this.car) {
      const car = this.car;
      drawables.push({
        y: car.driverInside ? p.y + 0.01 : car.y,
        draw: () => this.drawBumCar(ctx, car, t),
      });
    }
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();

    // Снаряды
    for (const pr of this.projectiles) {
      if (pr.lob?.t !== undefined && pr.kind === 'meteor') continue;
      this.drawProjectile(ctx, pr, t);
    }
    // Метеоры рисуем поверх
    for (const pr of this.projectiles) {
      if (pr.lob && pr.kind === 'meteor') this.drawProjectile(ctx, pr, t);
    }

    this.fx.drawFront(ctx);
    ctx.restore();

    // Экранные эффекты
    const nightAlpha = this.getNightAlpha();
    this.drawScreenMood(ctx, nightAlpha);

    // Лёгкие ночные искры-пылинки в экранных координатах (атмосфера, не мешают игре)
    if (this.state !== 'victory' && this.state !== 'defeat') {
      ctx.save();
      for (let i = 0; i < 9; i++) {
        const px = ((Math.sin(t * (0.11 + i * 0.017) + i * 1.9) * 0.5 + 0.5) * w + i * 97) % w;
        const py = ((Math.cos(t * (0.09 + i * 0.013) + i * 2.7) * 0.5 + 0.5) * h + i * 53) % h;
        const pulse = 0.3 + 0.3 * (Math.sin(t * 1.7 + i * 2.1) * 0.5 + 0.5);
        ctx.globalAlpha = pulse;
        glow(ctx, px, py, 22, i % 3 === 0 ? '#8fe9ff' : '#ffe27a', 0.55);
        fillCircle(ctx, px, py, 1.7, i % 3 === 0 ? '#d7f7ff' : '#fff6c9');
      }
      ctx.restore();
    }

    if (this.player.hp > 0 && this.player.hp / this.stats.maxHp < 0.3) {
      const pulse = 0.22 + Math.sin(t * 6) * 0.1;
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.hypot(w, h) * 0.58);
      g.addColorStop(0, 'rgba(255, 60, 80, 0)');
      g.addColorStop(1, `rgba(255, 50, 80, ${pulse})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    if (this.screenFlashAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = this.screenFlashAlpha;
      ctx.fillStyle = this.screenFlashColor;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  protected getNightAlpha(): number {
    if (this.state === 'victory') return 0.22;
    if (this.mode === 'story') {
      const progress = clamp(this.time / STORY_BOSS_TIME, 0, 1);
      // Ночь медленно светлеет к рассвету, но перед боссом снова сгущается
      const preBoss = this.bossSpawned || this.boss ? 1 : 1 - progress * 0.35;
      return clamp(preBoss, 0.62, 1);
    }
    return 1;
  }

  private isVisible(x: number, y: number, pad = 80): boolean {
    const b = this.camera.getViewBounds(pad);
    return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
  }

  private drawKlykDashLines(ctx: Ctx, t: number): void {
    if (this.klykDashLines.length === 0) return;
    for (const line of this.klykDashLines) {
      const fuseProgress = line.phase === 'fuse' ? 1 - clamp(line.timer / KLYK_DASH_LINE_FUSE, 0, 1) : 1;
      const flicker = line.phase === 'fuse' ? 0.65 + 0.35 * Math.sin(t * 42 + line.id * 1.7) : 1;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.shadowColor = '#ff3b5c';
      ctx.shadowBlur = 14;
      // Тёмная подложка-разрез
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = '#5e1020';
      ctx.lineWidth = 15;
      ctx.beginPath();
      ctx.moveTo(line.x1, line.y1);
      ctx.lineTo(line.x2, line.y2);
      ctx.stroke();
      // Алая линия
      ctx.globalAlpha = (0.72 + 0.25 * fuseProgress) * flicker;
      ctx.strokeStyle = '#ff3b5c';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(line.x1, line.y1);
      ctx.lineTo(line.x2, line.y2);
      ctx.stroke();
      // Светлая сердцевина
      ctx.globalAlpha = 0.9 * flicker;
      ctx.strokeStyle = '#ffd6e0';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(line.x1, line.y1);
      ctx.lineTo(line.x2, line.y2);
      ctx.stroke();
      // Всполохи на концах линии
      for (const [px, py] of [
        [line.x1, line.y1],
        [line.x2, line.y2],
      ]) {
        ctx.globalAlpha = 0.75 * flicker;
        fillCircle(ctx, px, py, 6 + 2 * flicker, '#ff3b5c');
        fillCircle(ctx, px, py, 2.6, '#fff4d6');
      }
      ctx.restore();
    }
  }

  private drawPickup(ctx: Ctx, pk: Pickup, t: number): void {
    if (pk.artifactReward) {
      // Таинственная реликвия минибосса: луч, вращающиеся лучи и золотая звезда
      const floatY = Math.sin(t * 3.2 + pk.seed) * 4;
      const pulse = 0.75 + Math.sin(t * 5 + pk.seed) * 0.25;
      ctx.save();
      ctx.save();
      ctx.globalAlpha = 0.22 + pulse * 0.12;
      fillEllipse(ctx, pk.x, pk.y + 8, 22, 8, '#ffd15c');
      ctx.globalAlpha = 0.18 + pulse * 0.1;
      ctx.fillStyle = '#ffd15c';
      ctx.beginPath();
      ctx.moveTo(pk.x - 16, pk.y + 4);
      ctx.lineTo(pk.x - 6, pk.y - 96);
      ctx.lineTo(pk.x + 6, pk.y - 96);
      ctx.lineTo(pk.x + 16, pk.y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.translate(pk.x, pk.y - 10 + floatY);
      glow(ctx, 0, 0, 58 + pulse * 12, '#ffd15c', 0.72);
      // Два слоя вращающихся лучей
      ctx.save();
      ctx.rotate(t * 0.8 + pk.seed);
      ctx.strokeStyle = '#ffe9a6';
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(0, -29);
        ctx.lineTo(0, -41 - pulse * 5);
        ctx.stroke();
      }
      ctx.restore();
      ctx.save();
      ctx.rotate(-t * 0.5 + pk.seed);
      ctx.strokeStyle = '#ff9ccb';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -22);
        ctx.lineTo(0, -31);
        ctx.stroke();
      }
      ctx.restore();
      // Медальон-реликвия
      fillCircle(ctx, 0, 0, 26, '#fff4d6', COLORS.ink, 4.6);
      fillCircle(ctx, 0, 0, 21, '#ffd15c', COLORS.ink, 3);
      fillCircle(ctx, 0, 0, 16.5, '#3a2a66');
      drawStar(ctx, 0, 0, 12, '#ffe27a', COLORS.ink, 2.8, t * 1.3);
      fillCircle(ctx, 0, 0, 4, '#ffffff');
      // Орбитальные искры
      for (let i = 0; i < 3; i++) {
        const a = t * 1.8 + (i * Math.PI * 2) / 3 + pk.seed;
        drawStar(ctx, Math.cos(a) * 34, Math.sin(a) * 20 - 4, 4.5, i % 2 === 0 ? '#fff4d6' : '#ff9ccb', COLORS.ink, 1.8, t);
      }
      outlinedText(ctx, 'РЕЛИКВИЯ', 0, -52, '#fff4d6', COLORS.ink, 3.2, '900 11px Nunito, sans-serif');
      ctx.restore();
      return;
    }
    const bob = Math.sin(t * 4 + pk.seed) * 3;
    const pulse = 0.75 + Math.sin(t * 6 + pk.seed) * 0.25;
    const color = pk.heal > 0 ? '#8fe07a' : pk.value > 8 ? '#ffd15c' : '#7ef0ff';
    ctx.save();
    ctx.translate(pk.x, pk.y - 6 + bob);
    ctx.rotate(t * (pk.heal > 0 ? 0.6 : 1.6) + pk.seed);
    glow(ctx, 0, 0, 22 + pulse * 6, color, 0.5);
    if (pk.heal > 0) {
      // Зелёное сердечко-искра
      ctx.rotate(-t * 0.6);
      drawHeart(ctx, 0, 0, 9, color, COLORS.ink, 2.4);
      highlight(ctx, -3, -3, 1.8, 1.2, -0.4, 0.65);
    } else {
      drawStar(ctx, 0, 0, pk.value > 8 ? 10 : 7.5, color, COLORS.ink, 2.2, 0);
      fillCircle(ctx, 0, 0, pk.value > 8 ? 3.5 : 2.6, '#ffffff');
    }
    ctx.restore();
  }

  private drawGroundTelegraphs(ctx: Ctx, t: number): void {
    // Облака спор грибов
    for (const h of this.hazards) {
      const fade = Math.min(1, h.life / 0.6) * Math.min(1, (h.maxLife - h.life) / 0.25 + 0.15);
      ctx.save();
      ctx.globalAlpha = 0.24 * fade;
      fillCircle(ctx, h.x, h.y, h.radius, h.color);
      ctx.globalAlpha = 0.42 * fade;
      ctx.fillStyle = '#d7f08c';
      for (let i = 0; i < 7; i++) {
        const a = i * 2.1 + h.id;
        const r = ((t * 14 + i * 19) % (h.radius * 1.5)) * 0.65;
        const px = h.x + Math.cos(a) * r;
        const py = h.y + Math.sin(a) * r * 0.8 - 4;
        ctx.beginPath();
        ctx.arc(px, py, 3 + (i % 3) * 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.55 * fade;
      ctx.strokeStyle = h.color;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 10]);
      ctx.lineDashOffset = t * 12;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Телеграфы атак врагов
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      if (e.kind === 'hound' && (e.state === 'windup' || e.state === 'dash')) {
        const la = e.lockedAngle ?? e.facing;
        ctx.save();
        const isWindup = e.state === 'windup';
        ctx.globalAlpha = isWindup ? 0.28 + 0.35 * (1 - clamp(e.timer / 0.62, 0, 1)) : 0.42;
        ctx.strokeStyle = '#ff5d73';
        ctx.lineWidth = isWindup ? 5 : 9;
        ctx.setLineDash(isWindup ? [18, 12] : []);
        ctx.lineDashOffset = -t * 60;
        ctx.beginPath();
        ctx.moveTo(e.x + Math.cos(la) * 22, e.y + Math.sin(la) * 22);
        ctx.lineTo(e.x + Math.cos(la) * 470, e.y + Math.sin(la) * 470);
        ctx.stroke();
        ctx.setLineDash([]);
        if (isWindup) {
          ctx.fillStyle = '#ff5d73';
          const hx = e.x + Math.cos(la) * 470;
          const hy = e.y + Math.sin(la) * 470;
          ctx.beginPath();
          ctx.moveTo(hx + Math.cos(la) * 18, hy + Math.sin(la) * 18);
          ctx.lineTo(hx + Math.cos(la + 2.5) * 18, hy + Math.sin(la + 2.5) * 18);
          ctx.lineTo(hx + Math.cos(la - 2.5) * 18, hy + Math.sin(la - 2.5) * 18);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
      if (e.kind === 'leech' && e.state === 'emerge') {
        const progress = 1 - clamp(e.timer / 0.78, 0, 1);
        ctx.save();
        ctx.globalAlpha = 0.35 + 0.35 * (1 - progress);
        ctx.fillStyle = '#7b5bc9';
        ctx.beginPath();
        ctx.ellipse(e.x, e.y + 16, 46 * (0.5 + progress * 0.5), 18 * (0.5 + progress * 0.5), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.8;
        ctx.strokeStyle = '#d7b6ff';
        ctx.lineWidth = 4;
        ctx.setLineDash([8, 7]);
        ctx.beginPath();
        ctx.ellipse(e.x, e.y + 16, 52, 22, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (e.kind === 'golem' && e.state === 'slam') {
        const progress = 1 - clamp(e.timer / 0.72, 0, 1);
        ctx.save();
        ctx.globalAlpha = 0.14 + progress * 0.18;
        fillCircle(ctx, e.x, e.y, 92, '#ffd15c');
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = '#ffd15c';
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 9]);
        ctx.lineDashOffset = -t * 40;
        ctx.beginPath();
        ctx.arc(e.x, e.y, 92, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(e.x, e.y, Math.max(4, 92 * (1 - progress)), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (e.kind === 'bomber' && e.state === 'fuse') {
        const progress = 1 - clamp(e.timer / 0.58, 0, 1);
        ctx.save();
        ctx.globalAlpha = 0.15 + progress * 0.25;
        fillCircle(ctx, e.x, e.y, 100, '#ff8a3d');
        ctx.globalAlpha = 0.8;
        ctx.strokeStyle = '#ff8a3d';
        ctx.lineWidth = 5;
        ctx.setLineDash([10, 8]);
        ctx.lineDashOffset = -t * 50;
        ctx.beginPath();
        ctx.arc(e.x, e.y, 100, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (e.kind === 'crow' && e.state === 'summon') {
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = '#b18cff';
        ctx.lineWidth = 4;
        ctx.setLineDash([10, 8]);
        ctx.lineDashOffset = t * 30;
        ctx.beginPath();
        ctx.arc(e.x, e.y, 72 + Math.sin(t * 8) * 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Телеграфы босса
      if (e.isBoss && e.boss) {
        const b = e.boss;
        const phaseColor = b.phase === 2 ? '#ff5d73' : '#b18cff';
        if (b.mode === 'windup' && b.pending === 'charge') {
          const a = Math.atan2(b.chargeY, b.chargeX);
          const target = bossChargeTarget(this, e, 560);
          ctx.save();
          ctx.globalAlpha = 0.3 + 0.35 * (1 - clamp(b.modeTimer / 0.82, 0, 1));
          ctx.strokeStyle = '#ff5d73';
          ctx.lineWidth = 26;
          ctx.lineCap = 'round';
          ctx.globalAlpha *= 0.45;
          ctx.beginPath();
          ctx.moveTo(e.x + Math.cos(a) * 30, e.y + Math.sin(a) * 30);
          ctx.lineTo(target.x, target.y);
          ctx.stroke();
          ctx.globalAlpha = 0.9;
          ctx.lineWidth = 5;
          ctx.setLineDash([20, 14]);
          ctx.lineDashOffset = -t * 80;
          ctx.beginPath();
          ctx.moveTo(e.x + Math.cos(a) * 30, e.y + Math.sin(a) * 30);
          ctx.lineTo(target.x, target.y);
          ctx.stroke();
          ctx.setLineDash([]);
          // Круг в точке удара
          ctx.fillStyle = '#ff5d73';
          ctx.globalAlpha = 0.22;
          ctx.beginPath();
          ctx.arc(target.x, target.y, 150, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.8;
          ctx.strokeStyle = '#ff5d73';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(target.x, target.y, 150, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (b.mode === 'windup' && (b.pending === 'burst' || b.pending === 'spiral')) {
          const progress = 1 - clamp(b.modeTimer / (b.pending === 'burst' ? 0.62 : 0.55), 0, 1);
          ctx.save();
          ctx.globalAlpha = 0.25 + progress * 0.3 + Math.sin(t * 26) * 0.06;
          fillCircle(ctx, e.x, e.y, 118, phaseColor);
          ctx.globalAlpha = 0.85;
          ctx.strokeStyle = phaseColor;
          ctx.lineWidth = 5;
          ctx.setLineDash([14, 10]);
          ctx.lineDashOffset = -t * 50;
          ctx.beginPath();
          ctx.arc(e.x, e.y, 118, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 0.65;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(e.x, e.y, Math.max(6, 118 * (1 - progress)), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (b.mode === 'spiral') {
          ctx.save();
          ctx.globalAlpha = 0.35 + Math.sin(t * 20) * 0.12;
          ctx.strokeStyle = phaseColor;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(e.x, e.y, 86, t * 3, t * 3 + Math.PI * 1.3);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(e.x, e.y, 86, t * 3 + Math.PI, t * 3 + Math.PI * 2.3);
          ctx.stroke();
          ctx.restore();
        } else if (b.mode === 'charge') {
          ctx.save();
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = phaseColor;
          ctx.beginPath();
          ctx.ellipse(e.x, e.y + 40, 70, 22, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Телеграфы минибоссов
      if (e.isMiniboss && e.miniState) {
        const ms = e.miniState;
        const defColor = getEnemyDef(e.kind).color;
        if (ms.mode === 'intro') {
          ctx.save();
          ctx.globalAlpha = 0.35 + Math.sin(t * 10) * 0.12;
          ctx.strokeStyle = defColor;
          ctx.lineWidth = 5;
          ctx.setLineDash([14, 10]);
          ctx.lineDashOffset = -t * 50;
          ctx.beginPath();
          ctx.arc(e.x, e.y, 100 + Math.sin(t * 6) * 8, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (ms.mode === 'windup') {
          if (e.kind === 'slime_king' && ms.pending === 'slam') {
            const pr = 1 - clamp(ms.timer / 0.72, 0, 1);
            ctx.save();
            ctx.globalAlpha = 0.18 + pr * 0.22;
            fillCircle(ctx, ms.targetX, ms.targetY, 128, '#b9ef5a');
            ctx.globalAlpha = 0.85;
            ctx.strokeStyle = '#b9ef5a';
            ctx.lineWidth = 5;
            ctx.setLineDash([12, 9]);
            ctx.lineDashOffset = -t * 45;
            ctx.beginPath();
            ctx.arc(ms.targetX, ms.targetY, 128, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.globalAlpha = 0.65;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(ms.targetX, ms.targetY, Math.max(6, 128 * (1 - pr)), 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          } else if (e.kind === 'bone_baron' && ms.pending === 'charge') {
            const la = e.lockedAngle ?? Math.atan2(ms.targetY - e.y, ms.targetX - e.x);
            ctx.save();
            ctx.globalAlpha = 0.45;
            ctx.strokeStyle = '#ff5d73';
            ctx.lineWidth = 20;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(e.x + Math.cos(la) * 26, e.y + Math.sin(la) * 26);
            ctx.lineTo(ms.targetX, ms.targetY);
            ctx.stroke();
            ctx.globalAlpha = 0.9;
            ctx.lineWidth = 5;
            ctx.setLineDash([18, 12]);
            ctx.lineDashOffset = -t * 80;
            ctx.beginPath();
            ctx.moveTo(e.x + Math.cos(la) * 26, e.y + Math.sin(la) * 26);
            ctx.lineTo(ms.targetX, ms.targetY);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.globalAlpha = 0.22;
            fillCircle(ctx, ms.targetX, ms.targetY, 100, '#ff5d73');
            ctx.globalAlpha = 0.85;
            ctx.strokeStyle = '#ff5d73';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(ms.targetX, ms.targetY, 100, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          } else if (e.kind === 'bone_baron' && ms.pending === 'volley') {
            const pr = 1 - clamp(ms.timer / 0.55, 0, 1);
            ctx.save();
            for (let i = -2; i <= 2; i++) {
              const a = e.facing + i * 0.2;
              ctx.globalAlpha = 0.2 + pr * 0.35;
              ctx.strokeStyle = '#ffd15c';
              ctx.lineWidth = 4;
              ctx.setLineDash([14, 12]);
              ctx.lineDashOffset = -t * 70;
              ctx.beginPath();
              ctx.moveTo(e.x + Math.cos(a) * 30, e.y + Math.sin(a) * 30);
              ctx.lineTo(e.x + Math.cos(a) * 190, e.y + Math.sin(a) * 190);
              ctx.stroke();
            }
            ctx.restore();
          } else if (e.kind === 'bone_baron' && ms.pending === 'summon') {
            ctx.save();
            ctx.globalAlpha = 0.5 + Math.sin(t * 12) * 0.15;
            ctx.strokeStyle = '#b18cff';
            ctx.lineWidth = 4;
            ctx.setLineDash([10, 8]);
            ctx.lineDashOffset = t * 35;
            ctx.beginPath();
            ctx.arc(e.x, e.y, 88, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          } else if (e.kind === 'frost_queen') {
            const isNova = ms.pending === 'nova';
            const dur = isNova ? 0.6 : 0.45;
            const pr = 1 - clamp(ms.timer / dur, 0, 1);
            const rad = isNova ? 118 : 86;
            ctx.save();
            ctx.globalAlpha = 0.14 + pr * 0.2;
            fillCircle(ctx, e.x, e.y, rad, '#8fe0ff');
            ctx.globalAlpha = 0.85;
            ctx.strokeStyle = '#8fe0ff';
            ctx.lineWidth = 4;
            ctx.setLineDash(isNova ? [12, 9] : [8, 7]);
            ctx.lineDashOffset = -t * 45;
            ctx.beginPath();
            ctx.arc(e.x, e.y, rad, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.globalAlpha = 0.6;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(e.x, e.y, Math.max(5, rad * (1 - pr)), 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        } else if (ms.mode === 'dash') {
          ctx.save();
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = '#ffd15c';
          ctx.beginPath();
          ctx.ellipse(e.x, e.y + 32, 58, 18, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // Взрывы с задержкой (бомбер, метеор, ударная волна, призрачный шаг)
    for (const b of this.blasts) {
      if (b.delay >= 900) continue;
      const progress = 1 - clamp(b.delay / b.maxDelay, 0, 1);
      ctx.save();
      if (b.fromHero) {
        if (b.source === 'talisman') {
          // Талисман Мольфара: светящийся тотем и круг будущего удара
          const pulse = 0.5 + Math.sin(t * 8) * 0.5;
          ctx.globalAlpha = 0.16 + progress * 0.16 + pulse * 0.06;
          fillCircle(ctx, b.x, b.y, b.radius, '#ffe27a');
          ctx.globalAlpha = 0.55 + progress * 0.25;
          ctx.strokeStyle = b.color;
          ctx.lineWidth = 3.5;
          ctx.setLineDash([9, 8]);
          ctx.lineDashOffset = -t * 30;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.save();
          ctx.translate(b.x, b.y);
          fillEllipse(ctx, 0, 7, 23, 8, 'rgba(255, 226, 122, 0.28)');
          ctx.translate(0, -2 + Math.sin(t * 4) * 2);
          fillRoundRect(ctx, -7, -24, 14, 32, 5, '#3a2a55', '#ffe27a', 2.5);
          drawStar(ctx, 0, -20, 8, '#ffe27a', COLORS.ink, 2, t * 1.6);
          fillCircle(ctx, 0, 0, 4.5, '#8fe9ff', COLORS.ink, 2);
          ctx.restore();
        } else if (b.source === 'talisman_extra') {
          // Дополнительные молнии вокруг талисмана
          const pulse = 0.5 + Math.sin(t * 22 + b.id) * 0.5;
          ctx.globalAlpha = 0.35 + progress * 0.35;
          ctx.strokeStyle = b.color;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius * (0.55 + 0.45 * (1 - progress)), 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 0.22 + progress * 0.25;
          fillCircle(ctx, b.x, b.y, b.radius * progress, b.color);
          ctx.globalAlpha = 0.85;
          fillCircle(ctx, b.x, b.y - 2, 4 + pulse * 2, '#fff6c9');
        } else if (b.source === 'icicle') {
          // Падающая льдинка Вьюги: круг поражения и летящий сверху осколок
          ctx.globalAlpha = 0.32 + progress * 0.3;
          ctx.strokeStyle = b.color;
          ctx.lineWidth = 3.5;
          ctx.setLineDash([9, 8]);
          ctx.lineDashOffset = -t * 40;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 0.13 + progress * 0.16;
          fillCircle(ctx, b.x, b.y, b.radius * progress, b.color);
          const fallY = b.y - (1 - progress) * 235 - 12;
          ctx.globalAlpha = 0.95;
          ctx.save();
          ctx.translate(b.x, fallY);
          ctx.rotate(0.35);
          ctx.fillStyle = '#c9f5ff';
          ctx.strokeStyle = COLORS.ink;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(0, -19);
          ctx.lineTo(8, 0);
          ctx.lineTo(0, 19);
          ctx.lineTo(-8, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else {
          // Круг-мишень для метеора / взрыва
          ctx.globalAlpha = 0.32 + progress * 0.3;
          ctx.strokeStyle = b.color;
          ctx.lineWidth = 4;
          ctx.setLineDash([12, 10]);
          ctx.lineDashOffset = -t * 40;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 0.14 + progress * 0.12;
          fillCircle(ctx, b.x, b.y, b.radius * progress, b.color);
          // Внутренний круг, сжимающийся к моменту взрыва
          ctx.globalAlpha = 0.5;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(b.x, b.y, Math.max(4, b.radius * (1 - progress)), 0, Math.PI * 2);
          ctx.stroke();
        }
      } else {
        // Красная зона взрыва врага
        ctx.globalAlpha = 0.2 + progress * 0.25 + Math.sin(t * 30) * 0.05;
        fillCircle(ctx, b.x, b.y, b.radius, b.color);
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 4;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius * (1 - progress), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  protected drawProjectile(ctx: Ctx, pr: Projectile, t: number): void {
    ctx.save();
    if (pr.lob && pr.kind === 'bomb') {
      const lob = pr.lob;
      const height = Math.sin(Math.PI * clamp(lob.t, 0, 1)) * lob.arc;
      // тень на земле
      ctx.save();
      ctx.globalAlpha = 0.28;
      fillEllipse(ctx, pr.x, pr.y + 6, 12 - lob.t * 3, 5 - lob.t * 1.5, '#0a0a25');
      ctx.restore();
      ctx.translate(pr.x, pr.y - height - 6);
      ctx.rotate(t * 9);
      fillCircle(ctx, 0, 0, 13, '#34345e', COLORS.ink, 3.5);
      highlight(ctx, -4, -4, 4, 2.5, -0.5, 0.4);
      fillRoundRect(ctx, -3.5, -18, 7, 8, 2, '#8a8fb0', COLORS.ink, 2.5);
      ctx.rotate(-t * 9);
      const spark = 4 + Math.sin(t * 24) * 1.8;
      drawStar(ctx, 2, -21, spark + 2, '#ffe27a', '#ff8a3d', 2, t * 5);
      glow(ctx, 2, -21, 16, '#ffb347', 0.8);
      ctx.restore();
      return;
    }
    if (pr.lob && pr.kind === 'meteor') {
      const lob = pr.lob;
      const x = pr.x;
      const y = pr.y - 160 * (1 - lob.t);
      ctx.translate(x, y);
      glow(ctx, 0, 0, 70, pr.color, 0.65);
      ctx.rotate(t * 7);
      // хвост
      ctx.save();
      ctx.rotate(-0.9);
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = 0.5 - i * 0.13;
        fillEllipse(ctx, 14 + i * 18, -14 - i * 14, 32 - i * 6, 10 - i * 2, pr.color, undefined, 0, -0.75);
      }
      ctx.restore();
      drawStar(ctx, 0, 0, 25, pr.color, COLORS.ink, 4, 0);
      drawStar(ctx, 0, 0, 15, '#fff6c9', undefined, 0, 0.4);
      ctx.restore();
      return;
    }

    switch (pr.kind) {
      case 'bolt': {
        const angle = Math.atan2(pr.vy, pr.vx);
        ctx.translate(pr.x, pr.y);
        ctx.rotate(angle);
        if (pr.empowered) {
          // Тонкий длинный след за усиленной пулей
          const trailLen = 160;
          const trail = ctx.createLinearGradient(-trailLen, 0, 4, 0);
          trail.addColorStop(0, 'rgba(255, 246, 201, 0)');
          trail.addColorStop(0.55, 'rgba(255, 226, 122, 0.45)');
          trail.addColorStop(1, 'rgba(255, 255, 255, 0.95)');
          ctx.save();
          ctx.lineCap = 'round';
          ctx.globalAlpha = 0.28;
          ctx.strokeStyle = '#ffe27a';
          ctx.lineWidth = 5.5;
          ctx.beginPath();
          ctx.moveTo(-trailLen, 0);
          ctx.lineTo(2, 0);
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = trail;
          ctx.lineWidth = 2.1;
          ctx.beginPath();
          ctx.moveTo(-trailLen, 0);
          ctx.lineTo(4, 0);
          ctx.stroke();
          ctx.restore();
        }
        glow(ctx, 0, 0, pr.empowered ? 42 : pr.crit ? 34 : 26, pr.color, pr.empowered ? 0.85 : 0.65);
        // хвост
        fillEllipse(ctx, -14, 0, pr.empowered ? 22 : 14, pr.empowered ? 4.2 : 5, pr.color);
        fillCircle(ctx, 0, 0, pr.empowered ? 10.5 : pr.crit ? 9 : 7.5, pr.empowered ? '#ffffff' : pr.crit ? '#fff6c9' : '#ffd15c', COLORS.ink, 2.6);
        drawStar(ctx, 0, 0, pr.empowered ? 7.5 : pr.crit ? 6.5 : 5, pr.empowered ? '#fff6c9' : pr.crit ? '#ffffff' : '#fff4d6', undefined, 0, t * 8);
        break;
      }
      case 'shard': {
        const angle = Math.atan2(pr.vy, pr.vx);
        ctx.translate(pr.x, pr.y);
        ctx.rotate(angle);
        glow(ctx, 0, 0, 20, pr.color, 0.45);
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-2, -6.5);
        ctx.lineTo(-9, 0);
        ctx.lineTo(-2, 6.5);
        ctx.closePath();
        ctx.fillStyle = '#c9f5ff';
        ctx.fill();
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 2.6;
        ctx.lineJoin = 'round';
        ctx.stroke();
        inkLine(ctx, 12, 0, -4, 0, '#ffffff', 2.2);
        break;
      }
      case 'crescent': {
        const angle = Math.atan2(pr.vy, pr.vx);
        ctx.translate(pr.x, pr.y);
        ctx.rotate(angle);
        glow(ctx, 0, 0, 28, pr.color, 0.45);
        ctx.beginPath();
        ctx.arc(0, 0, 18, -1.15, 1.15);
        ctx.arc(-8, 0, 15, 1.1, -1.1, true);
        ctx.closePath();
        ctx.fillStyle = pr.color;
        ctx.fill();
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-2, 0, 11, -0.7, 0.7);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        break;
      }
      case 'blade': {
        const angle = Math.atan2(pr.vy, pr.vx);
        ctx.translate(pr.x, pr.y);
        ctx.rotate(angle);
        ctx.save();
        ctx.rotate(t * 16);
        glow(ctx, 0, 0, 24, pr.color, 0.45);
        drawStar(ctx, 0, 0, 12, pr.color, COLORS.ink, 2.8, 0);
        drawStar(ctx, 0, 0, 6, '#ffffff', undefined, 0, 0.5);
        ctx.restore();
        break;
      }
      case 'arrow': {
        const angle = Math.atan2(pr.vy, pr.vx);
        ctx.translate(pr.x, pr.y);
        ctx.rotate(angle);
        inkLine(ctx, -16, 0, 12, 0, COLORS.ink, 5.5);
        inkLine(ctx, -16, 0, 12, 0, '#d9b382', 3);
        ctx.beginPath();
        ctx.moveTo(18, 0);
        ctx.lineTo(8, -6);
        ctx.lineTo(8, 6);
        ctx.closePath();
        ctx.fillStyle = '#f2f0ff';
        ctx.fill();
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 2.4;
        ctx.lineJoin = 'round';
        ctx.stroke();
        inkLine(ctx, -16, 0, -21, -5, '#9fe9ff', 2.5);
        inkLine(ctx, -16, 0, -21, 5, '#9fe9ff', 2.5);
        break;
      }
      case 'web': {
        ctx.translate(pr.x, pr.y);
        ctx.rotate(t * 4);
        glow(ctx, 0, 0, 22, '#e8f6ff', 0.5);
        fillCircle(ctx, 0, 0, 9, '#eaf6ff', COLORS.ink, 2.6);
        ctx.strokeStyle = '#8aa7c2';
        ctx.lineWidth = 1.8;
        inkLine(ctx, -7, 0, 7, 0, '#8aa7c2', 1.8);
        inkLine(ctx, 0, -7, 0, 7, '#8aa7c2', 1.8);
        inkLine(ctx, -5, -5, 5, 5, '#8aa7c2', 1.8);
        inkLine(ctx, 5, -5, -5, 5, '#8aa7c2', 1.8);
        break;
      }
      case 'fireball': {
        const angle = Math.atan2(pr.vy, pr.vx);
        ctx.translate(pr.x, pr.y);
        glow(ctx, 0, 0, 34, '#ff8a3d', 0.7);
        ctx.rotate(angle);
        fillEllipse(ctx, -13, 0, 16, 7, '#ff6b3d');
        fillCircle(ctx, 0, 0, 10, '#ff8a3d', COLORS.ink, 2.8);
        fillCircle(ctx, 1, 0, 5.5, '#ffe27a');
        break;
      }
      case 'rock': {
        ctx.translate(pr.x, pr.y);
        ctx.rotate(t * 4 + pr.seed);
        fillCircle(ctx, 0, 0, 11, '#8b8f9c', COLORS.ink, 3.5);
        ctx.beginPath();
        ctx.moveTo(-4, -5);
        ctx.lineTo(3, -6);
        ctx.lineTo(5, 0);
        ctx.lineTo(-1, 2);
        ctx.closePath();
        ctx.fillStyle = '#6b7080';
        ctx.fill();
        highlight(ctx, -3, -4, 3, 2, -0.4, 0.4);
        break;
      }
      case 'iceshard': {
        const angle = Math.atan2(pr.vy, pr.vx);
        ctx.translate(pr.x, pr.y);
        ctx.rotate(angle);
        glow(ctx, 0, 0, 22, '#9fe9ff', 0.5);
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.lineTo(0, -7);
        ctx.lineTo(-11, 0);
        ctx.lineTo(0, 7);
        ctx.closePath();
        ctx.fillStyle = '#8fe0ff';
        ctx.fill();
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 2.8;
        ctx.lineJoin = 'round';
        ctx.stroke();
        fillEllipse(ctx, 2, 0, 7, 2.5, '#ffffff');
        break;
      }
      case 'hex': {
        const angle = Math.atan2(pr.vy, pr.vx);
        ctx.translate(pr.x, pr.y);
        glow(ctx, 0, 0, 32, '#ff8fc7', 0.65);
        ctx.rotate(angle);
        // волнистый хвост
        ctx.beginPath();
        ctx.moveTo(-6, 0);
        ctx.quadraticCurveTo(-18, -7 + Math.sin(t * 14 + pr.seed) * 6, -30, Math.sin(t * 12 + pr.seed) * 5);
        ctx.strokeStyle = '#ff8fc7';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.stroke();
        fillCircle(ctx, 0, 0, 10, '#ff8fc7', COLORS.ink, 2.8);
        fillCircle(ctx, 1.5, -1, 5, '#ffe27a');
        fillCircle(ctx, 0, 0, 2, COLORS.ink);
        break;
      }
      case 'orb':
      case 'boss_orb': {
        ctx.translate(pr.x, pr.y);
        glow(ctx, 0, 0, 28, pr.color, 0.6);
        fillCircle(ctx, 0, 0, pr.radius, pr.color, COLORS.ink, 3);
        fillCircle(ctx, -pr.radius * 0.25, -pr.radius * 0.25, pr.radius * 0.4, 'rgba(255,255,255,0.75)');
        break;
      }
      default:
        fillCircle(ctx, pr.x, pr.y, pr.radius, pr.color, COLORS.ink, 2.5);
    }
    ctx.restore();
  }

  /** Отрисовка врага: фирменный спрайт из enemyArt.ts. */
  protected drawEnemy(ctx: Ctx, enemy: Enemy, t: number): void {
    drawEnemyArt(ctx, enemy, t, this.time);
    this.drawEnemyStatusFx(ctx, enemy, t);
    this.drawEnemyHealthBar(ctx, enemy);
  }

  /** Анимации стихийных статусов на врагах: горение, отравление, шок и замедление. */
  protected drawEnemyStatusFx(ctx: Ctx, enemy: Enemy, t: number): void {
    if (enemy.hp <= 0 || enemy.intangible) return;
    const now = this.time;
    if (now < enemy.frozenUntil) this.drawFrozenCrystalFx(ctx, enemy, t);
    if (now < enemy.slowUntil && enemy.kind !== 'frost') this.drawFrostStatusFx(ctx, enemy, t);
    if (now < enemy.burnUntil) this.drawBurningStatusFx(ctx, enemy, t);
    if (now < enemy.poisonUntil) this.drawPoisonStatusFx(ctx, enemy, t);
    if (now < enemy.shockUntil) this.drawShockStatusFx(ctx, enemy, t);
    if (enemy.klykMarked) this.drawKlykMarkFx(ctx, enemy, t);
  }

  private drawFrozenCrystalFx(ctx: Ctx, enemy: Enemy, t: number): void {
    const r = enemy.radius;
    const pulse = 0.75 + Math.sin(t * 8 + enemy.seed) * 0.25;
    ctx.save();
    ctx.translate(enemy.x, enemy.y - r * 0.15);
    ctx.globalAlpha = 0.42;
    fillCircle(ctx, 0, 0, r * 1.15, '#8fe0ff', '#d7f7ff', 3.5);
    ctx.globalAlpha = 0.65 + pulse * 0.2;
    ctx.strokeStyle = '#eaf9ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const px = Math.cos(a) * r * 1.25;
      const py = Math.sin(a) * r * 1.25;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.globalAlpha = 0.8;
    for (let i = 0; i < 3; i++) {
      const a = t * 1.4 + (i / 3) * Math.PI * 2;
      drawStar(ctx, Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.55, 5, '#d7f7ff', COLORS.ink, 1.4, a);
    }
    ctx.restore();
  }

  private drawKlykMarkFx(ctx: Ctx, enemy: Enemy, t: number): void {
    const r = enemy.radius;
    const bob = Math.sin(t * 5 + enemy.seed) * 2.5;
    const red = '#ff1f36';
    const redDark = '#a80017';
    const redLight = '#ff6270';
    const stroke = '#5a0010';
    ctx.save();
    ctx.translate(enemy.x, enemy.y - r - 37 + bob);
    ctx.globalAlpha = 0.97;
    ctx.shadowColor = '#ff1f36';
    ctx.shadowBlur = 9;

    // Верхний ряд: два длинных клыка по краям и четыре резца
    const topFang = (mirror: boolean): void => {
      ctx.save();
      if (mirror) ctx.scale(-1, 1);
      ctx.beginPath();
      ctx.moveTo(-19, -27);
      ctx.bezierCurveTo(-27, -25, -31, -14, -32, -2);
      ctx.quadraticCurveTo(-32, 6, -26, 11);
      ctx.quadraticCurveTo(-24, 3, -22, -7);
      ctx.quadraticCurveTo(-20, -18, -16, -27);
      ctx.closePath();
      ctx.fillStyle = red;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Блик по внутреннему краю
      ctx.beginPath();
      ctx.moveTo(-20, -24);
      ctx.quadraticCurveTo(-25, -15, -27, -1);
      ctx.strokeStyle = redLight;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    };
    topFang(false);
    topFang(true);
    // Верхние малые резцы
    fillRoundRect(ctx, -19, -26, 7.5, 19, 3.4, red, stroke, 1.4);
    fillRoundRect(ctx, 11.5, -26, 7.5, 19, 3.4, red, stroke, 1.4);
    // Верхние центральные резцы
    fillRoundRect(ctx, -11, -27, 10.5, 25, 4.4, red, stroke, 1.5);
    fillRoundRect(ctx, 0.5, -27, 10.5, 25, 4.4, red, stroke, 1.5);
    // Тонкие блики на верхних резцах
    fillRoundRect(ctx, -9.2, -24.5, 2.2, 16, 1.1, redLight);
    fillRoundRect(ctx, 2.3, -24.5, 2.2, 16, 1.1, redLight);
    fillRoundRect(ctx, -17.3, -23.5, 1.7, 11, 0.8, redLight);
    fillRoundRect(ctx, 13.2, -23.5, 1.7, 11, 0.8, redLight);

    // Нижний ряд: клыки смотрят вверх, резцы короче верхних
    const bottomFang = (mirror: boolean): void => {
      ctx.save();
      if (mirror) ctx.scale(-1, 1);
      ctx.beginPath();
      ctx.moveTo(-25, 27);
      ctx.bezierCurveTo(-27, 20, -26, 12, -22, 5);
      ctx.quadraticCurveTo(-20, 2, -19, 1);
      ctx.quadraticCurveTo(-17, 8, -17, 14);
      ctx.quadraticCurveTo(-17, 21, -15, 27);
      ctx.closePath();
      ctx.fillStyle = red;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-22, 24);
      ctx.quadraticCurveTo(-23.5, 15, -21, 6);
      ctx.strokeStyle = redLight;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();
    };
    bottomFang(false);
    bottomFang(true);
    // Нижние малые резцы
    fillRoundRect(ctx, -14.5, 8, 6, 17, 2.8, red, stroke, 1.4);
    fillRoundRect(ctx, 8.5, 8, 6, 17, 2.8, red, stroke, 1.4);
    // Нижние центральные резцы
    fillRoundRect(ctx, -8, 6.5, 8, 20.5, 3.6, red, stroke, 1.5);
    fillRoundRect(ctx, 0, 6.5, 8, 20.5, 3.6, red, stroke, 1.5);
    fillRoundRect(ctx, -6.5, 9, 1.8, 13, 0.9, redLight);
    fillRoundRect(ctx, 1.5, 9, 1.8, 13, 0.9, redLight);

    // Небольшая тёмно-красная тень у основания клыков
    ctx.shadowBlur = 0;
    ctx.strokeStyle = redDark;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(-24, 10);
    ctx.lineTo(-20, 3);
    ctx.moveTo(24, 10);
    ctx.lineTo(20, 3);
    ctx.stroke();
    ctx.restore();
  }

  private drawBumMines(ctx: Ctx, t: number): void {
    for (const mine of this.bumMines) {
      ctx.save();
      ctx.globalAlpha = 0.24 + Math.sin(t * 5 + mine.id) * 0.06;
      fillCircle(ctx, mine.x, mine.y, mine.blastRadius, '#ffb347');
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -t * 16;
      ctx.beginPath();
      ctx.arc(mine.x, mine.y, mine.blastRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([4, 6]);
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.arc(mine.x, mine.y, mine.triggerRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      fillCircle(ctx, mine.x, mine.y, 11, '#4b3a5a', COLORS.ink, 3);
      fillCircle(ctx, mine.x, mine.y - 2, 4, '#ffd15c');
      ctx.restore();
    }
  }

  private drawStormClouds(ctx: Ctx, t: number): void {
    for (const cloud of this.stormClouds) {
      const cx = cloud.x;
      const cy = cloud.y - 125;
      const pulse = 0.7 + Math.sin(t * 5 + cloud.id) * 0.3;
      ctx.save();
      ctx.globalAlpha = 0.35 + pulse * 0.15;
      fillCircle(ctx, cx, cy, 48, '#4b4b78');
      ctx.globalAlpha = 0.88;
      fillCircle(ctx, cx - 28, cy + 4, 26, '#7777a8', COLORS.ink, 2.5);
      fillCircle(ctx, cx, cy - 6, 32, '#8a8ac0', COLORS.ink, 2.5);
      fillCircle(ctx, cx + 30, cy + 4, 25, '#7777a8', COLORS.ink, 2.5);
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#ffe27a';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 8]);
      ctx.lineDashOffset = t * 20;
      ctx.beginPath();
      ctx.arc(cx, cloud.y, cloud.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBumCar(ctx: Ctx, car: BumCar, t: number): void {
    const angle = Math.atan2(car.dirY, car.dirX);
    const burnProgress = clamp(1 - car.life / Math.max(0.01, car.maxLife), 0, 1);
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(angle);
    // Вся модель машины увеличена вдвое
    ctx.scale(2, 2);
    // Вид сверху: машина всегда развёрнута по направлению движения
    ctx.globalAlpha = 0.32;
    fillEllipse(ctx, 0, 7, 51, 26, '#0a0a25');
    ctx.globalAlpha = 1;
    // Тёплое зарево пожара под машиной
    ctx.save();
    glow(ctx, 0, 0, 58 + burnProgress * 18, '#ff8a3d', 0.28 + burnProgress * 0.22);
    ctx.restore();
    // Длинный чёрный кузов
    fillRoundRect(ctx, -48, -22, 96, 44, 14, '#111119', COLORS.ink, 3.6);
    fillRoundRect(ctx, -42, -16, 84, 32, 10, '#1b1b27');
    // Колёса по бокам
    for (const wx of [-30, 29]) {
      for (const wy of [-27, 18]) {
        fillRoundRect(ctx, wx - 9, wy, 18, 9, 4, '#080810', COLORS.ink, 2.8);
        fillRoundRect(ctx, wx - 5, wy + 2.5, 10, 4, 2, '#3a3a4c');
      }
    }
    // Стёкла и крыша
    fillRoundRect(ctx, -25, -17, 16, 34, 6, '#5b6d92', COLORS.ink, 2.4);
    fillRoundRect(ctx, 17, -17, 13, 34, 6, '#5b6d92', COLORS.ink, 2.4);
    fillRoundRect(ctx, -8, -15, 24, 30, 7, '#20202e', COLORS.ink, 2.4);
    // Фары и задние фонари
    fillCircle(ctx, 44, -12, 4.2, '#ffe27a', COLORS.ink, 2);
    fillCircle(ctx, 44, 12, 4.2, '#ffe27a', COLORS.ink, 2);
    fillCircle(ctx, -45, -12, 3.4, '#ff5d73', COLORS.ink, 2);
    fillCircle(ctx, -45, 12, 3.4, '#ff5d73', COLORS.ink, 2);

    // Машина горит всё время: и с медведем внутри, и после его высадки
    this.drawBumCarFire(ctx, t, car.id, burnProgress);

    if (car.driverInside) {
      // Каска медведя видна из машины, пока Бум внутри; фонарь смотрит по ходу движения
      const helmetX = -2;
      const helmetY = 0;
      fillCircle(ctx, helmetX - 3, helmetY - 10, 5.5, '#b9774a', COLORS.ink, 2.4);
      fillCircle(ctx, helmetX - 3, helmetY + 10, 5.5, '#b9774a', COLORS.ink, 2.4);
      fillCircle(ctx, helmetX, helmetY, 12.5, '#c98a5a', COLORS.ink, 2.8);
      fillCircle(ctx, helmetX - 2, helmetY, 8.2, '#e0a574');
      // Фонарь на каске направлен вперёд (+X в локальных координатах машины)
      const lampX = helmetX + 11;
      const lampY = helmetY;
      ctx.save();
      ctx.globalAlpha = 0.22 + Math.sin(t * 12) * 0.04;
      ctx.fillStyle = '#ffe27a';
      ctx.beginPath();
      ctx.moveTo(lampX, lampY - 4);
      ctx.lineTo(lampX + 38, lampY - 15);
      ctx.lineTo(lampX + 38, lampY + 15);
      ctx.lineTo(lampX, lampY + 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      glow(ctx, lampX, lampY, 15, '#ffe27a', 0.85);
      fillCircle(ctx, lampX, lampY, 4.2, '#fff6c9', COLORS.ink, 2);
    }
    ctx.restore();
  }

  private drawBumCarFire(ctx: Ctx, t: number, seed: number, progress: number): void {
    const intensity = 0.8 + progress * 0.45;
    const flame = (x: number, y: number, h: number, w: number, phase: number, color: string): void => {
      const sway = Math.sin(t * 13 + phase + seed) * w * 0.55;
      const tall = h * (0.82 + Math.sin(t * 17 + phase * 1.7 + seed) * 0.18) * intensity;
      ctx.beginPath();
      ctx.moveTo(x - w, y);
      ctx.quadraticCurveTo(x - w * 1.2 + sway * 0.4, y - tall * 0.5, x + sway, y - tall);
      ctx.quadraticCurveTo(x + w * 1.15 + sway * 0.5, y - tall * 0.42, x + w, y);
      ctx.quadraticCurveTo(x, y + w * 0.35, x - w, y);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(40, 14, 18, 0.55)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    };
    ctx.save();
    // Языки пламени по кузову и сзади
    flame(-43, 8, 26, 12, 0.2, '#ff6b3d');
    flame(-43, -8, 22, 10, 2.1, '#ff8a3d');
    flame(-28, 0, 24, 13, 4.3, '#ff7a3d');
    flame(-8, 5, 20, 11, 1.4, '#ff9a45');
    flame(14, -4, 18, 10, 3.7, '#ffb347');
    flame(-2, 0, 15, 8, 5.6, '#ffe27a');
    // Внутренние яркие сердцевины
    flame(-43, 3, 15, 6, 0.9, '#ffd15c');
    flame(-28, -3, 13, 6, 3.1, '#fff0a8');
    flame(-8, 0, 11, 5, 5.1, '#fff4c2');
    // Дым, поднимающийся вверх-назад
    for (let i = 0; i < 4; i++) {
      const phase = (t * 0.9 + i * 0.27 + seed * 0.13) % 1;
      const sx = -24 - i * 9 - phase * 26;
      const sy = -18 - i * 5 - phase * 20;
      ctx.globalAlpha = (1 - phase) * (0.28 + progress * 0.16);
      fillCircle(ctx, sx, sy, 7 + phase * 10, i % 2 === 0 ? '#6b6470' : '#4a4558');
    }
    // Искры и угли
    for (let i = 0; i < 8; i++) {
      const cycle = ((t * (1.1 + (i % 3) * 0.3) + i * 0.17 + seed) % 1 + 1) % 1;
      const ex = -38 + Math.sin(t * 4 + i * 2.3 + seed) * (16 + i * 4) - cycle * 22;
      const ey = Math.sin(t * 5.3 + i * 1.9 + seed) * 18 - cycle * 26;
      ctx.globalAlpha = (1 - cycle) * (0.65 + progress * 0.3);
      fillCircle(ctx, ex, ey, 1.6 + (i % 2) * 1.1, i % 2 === 0 ? '#ffe27a' : '#ffb347');
    }
    ctx.restore();
  }

  /** Горящий враг: языки пламени, тлеющая земля и взлетающие искры. */
  private drawBurningStatusFx(ctx: Ctx, enemy: Enemy, t: number): void {
    const r = enemy.radius;
    const seed = enemy.seed;
    const pulse = 0.7 + Math.sin(t * 11 + seed) * 0.3;
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    // Тлеющая земля под врагом
    ctx.globalAlpha = 0.16 + pulse * 0.1;
    fillEllipse(ctx, 0, r * 0.55, r * 1.15, r * 0.42, '#ff7a3d');
    ctx.globalAlpha = 0.55 + pulse * 0.25;
    glow(ctx, 0, 0, r * 1.7, '#ff8a3d', 0.35 + pulse * 0.18);
    // Языки пламени вокруг тела
    const flames = 5;
    for (let i = 0; i < flames; i++) {
      const ph = t * 9 + seed + i * 1.73;
      const fx = (i - (flames - 1) / 2) * r * 0.38 + Math.sin(t * 5.2 + i * 1.4 + seed) * r * 0.1;
      const baseY = r * 0.28 + Math.abs(i - 2) * r * 0.06;
      const height = r * (0.88 + Math.sin(ph) * 0.26) * (i === 2 ? 1.2 : 0.86);
      const width = r * 0.25;
      const sway = Math.sin(ph * 1.25) * width * 0.45;
      // Внешнее пламя
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.moveTo(fx - width, baseY);
      ctx.quadraticCurveTo(fx - width * 1.25, baseY - height * 0.5, fx + sway, baseY - height);
      ctx.quadraticCurveTo(fx + width * 1.15, baseY - height * 0.45, fx + width, baseY);
      ctx.quadraticCurveTo(fx, baseY + width * 0.35, fx - width, baseY);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? '#ff7a3d' : '#ff9442';
      ctx.fill();
      ctx.strokeStyle = 'rgba(120, 32, 24, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // Внутреннее жёлтое пламя
      ctx.beginPath();
      ctx.moveTo(fx - width * 0.5, baseY);
      ctx.quadraticCurveTo(fx - width * 0.62, baseY - height * 0.42, fx + sway * 0.7, baseY - height * 0.68);
      ctx.quadraticCurveTo(fx + width * 0.6, baseY - height * 0.34, fx + width * 0.5, baseY);
      ctx.closePath();
      ctx.fillStyle = '#ffd15c';
      ctx.fill();
      // Яркое ядро
      ctx.beginPath();
      ctx.moveTo(fx - width * 0.22, baseY);
      ctx.quadraticCurveTo(fx - width * 0.22, baseY - height * 0.25, fx + sway * 0.4, baseY - height * 0.38);
      ctx.quadraticCurveTo(fx + width * 0.26, baseY - height * 0.2, fx + width * 0.22, baseY);
      ctx.closePath();
      ctx.fillStyle = '#fff4d6';
      ctx.fill();
    }
    // Взлетающие искры
    for (let i = 0; i < 4; i++) {
      const cycle = ((t * 1.35 + i * 0.27 + seed) % 1 + 1) % 1;
      const ex = Math.sin(t * 3 + i * 2.1 + seed) * r * 0.85;
      const ey = r * 0.2 - cycle * r * 2.1;
      ctx.globalAlpha = (1 - cycle) * 0.9;
      fillCircle(ctx, ex, ey, 2.2 + (i % 2) * 1.1, i % 2 === 0 ? '#ffe27a' : '#ffb347');
    }
    ctx.restore();
  }

  /** Отравленный враг: токсичная лужа, поднимающиеся пузыри и зелёная дымка. */
  private drawPoisonStatusFx(ctx: Ctx, enemy: Enemy, t: number): void {
    const r = enemy.radius;
    const seed = enemy.seed;
    const pulse = 0.7 + Math.sin(t * 6 + seed) * 0.3;
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    // Токсичная лужа под ногами
    ctx.globalAlpha = 0.18 + pulse * 0.1;
    fillEllipse(ctx, 0, r * 0.58, r * 1.08, r * 0.38, '#7ed957');
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#b9ef5a';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = -t * 14;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.58, r * 1.05, r * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Зелёная дымка
    ctx.globalAlpha = 0.18 + pulse * 0.09;
    fillCircle(ctx, 0, -r * 0.1, r * 1.16, '#9be564');
    // Извивающиеся струйки токсичного тумана
    ctx.globalAlpha = 0.38;
    ctx.strokeStyle = '#a7e86a';
    ctx.lineWidth = Math.max(2, r * 0.11);
    ctx.lineCap = 'round';
    for (let side = 0; side < 2; side++) {
      ctx.beginPath();
      for (let j = 0; j <= 4; j++) {
        const px = (side === 0 ? -1 : 1) * r * 0.58 + Math.sin(t * 3 + j * 0.9 + side * 2.2 + seed) * r * 0.19;
        const py = r * 0.28 - j * r * 0.4;
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    // Пузыри, поднимающиеся вверх
    for (let i = 0; i < 5; i++) {
      const cycle = ((t * 0.8 + i * 0.19 + seed) % 1 + 1) % 1;
      const bx = Math.sin(t * 2.2 + i * 1.9 + seed) * r * 0.78 + (i - 2) * r * 0.12;
      const by = r * 0.34 - cycle * r * 2.15;
      const br = r * (0.17 + (i % 3) * 0.04) * (0.7 + cycle * 0.55);
      ctx.globalAlpha = (1 - cycle * 0.7) * 0.86;
      fillCircle(ctx, bx, by, br, 'rgba(160, 232, 102, 0.55)', '#6fae2f', 2);
      ctx.globalAlpha = (1 - cycle) * 0.9;
      fillCircle(ctx, bx - br * 0.3, by - br * 0.3, Math.max(1.4, br * 0.28), '#f3ffd0');
    }
    // Мелкие капли яда
    for (let i = 0; i < 3; i++) {
      const drip = ((t * 1.15 + i * 0.33 + seed) % 1 + 1) % 1;
      const dx = (i - 1) * r * 0.55 + Math.sin(t * 4 + i + seed) * r * 0.08;
      const dy = -r * 0.55 - (1 - drip) * r * 0.45;
      ctx.globalAlpha = 0.55 * drip;
      fillCircle(ctx, dx, dy, Math.max(1.4, r * 0.075), '#d7ff8a');
    }
    ctx.restore();
  }

  /** Замедленный враг: морозные искры и холодное кольцо у ног. */
  private drawFrostStatusFx(ctx: Ctx, enemy: Enemy, t: number): void {
    const r = enemy.radius;
    const seed = enemy.seed;
    const pulse = 0.65 + Math.sin(t * 5 + seed) * 0.35;
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.globalAlpha = 0.18 + pulse * 0.1;
    fillEllipse(ctx, 0, r * 0.56, r * 0.98, r * 0.32, '#8fe0ff');
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#9fe9ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.56, r * 0.94, r * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const a = t * 1.3 + (i / 3) * Math.PI * 2 + seed;
      const sx = Math.cos(a) * r * 0.95;
      const sy = -r * 0.1 + Math.sin(a) * r * 0.55;
      ctx.globalAlpha = 0.55 + Math.sin(t * 6 + i) * 0.25;
      drawStar(ctx, sx, sy, Math.max(3, r * 0.16), '#d7f7ff', COLORS.ink, 1.4, a);
    }
    ctx.restore();
  }

  /** Шокированный враг: мерцающие электрические дуги вокруг тела. */
  private drawShockStatusFx(ctx: Ctx, enemy: Enemy, t: number): void {
    const r = enemy.radius;
    const seed = enemy.seed;
    const flicker = Math.sin(t * 28 + seed * 3) * 0.5 + 0.5;
    if (flicker < 0.22) return;
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.globalAlpha = 0.45 + flicker * 0.45;
    ctx.strokeStyle = '#ffe27a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let arc = 0; arc < 2; arc++) {
      const dir = arc === 0 ? 1 : -1;
      const points = 4;
      ctx.beginPath();
      for (let i = 0; i <= points; i++) {
        const a = -0.9 + (i / points) * 1.8;
        const jitter = Math.sin(t * 42 + i * 2.7 + arc * 3.1 + seed) * r * 0.12;
        const px = dir * (Math.cos(a) * r * 1.02 + jitter);
        const py = Math.sin(a) * r * 1.1 - r * 0.08;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.strokeStyle = '#ffe27a';
      ctx.lineWidth = 2.4;
    }
    // Искры вокруг
    for (let i = 0; i < 3; i++) {
      const a = t * 5 + i * 2.1 + seed;
      const sx = Math.cos(a) * r * (0.85 + (i % 2) * 0.25);
      const sy = Math.sin(a) * r * 0.65 - r * 0.25;
      drawStar(ctx, sx, sy, Math.max(3, r * 0.14), i === 0 ? '#fff4d6' : '#ffe27a', COLORS.ink, 1.4, a * 2);
    }
    ctx.restore();
  }

  protected drawEnemyHealthBar(ctx: Ctx, enemy: Enemy): void {
    if (enemy.isBoss || enemy.hp >= enemy.maxHp) return;
    const heights: Record<string, number> = {
      slime: 2.1,
      bat: 1.9,
      mushroom: 2.5,
      skeleton: 2.9,
      ghost: 2.2,
      spider: 1.9,
      bomber: 2.6,
      hound: 1.9,
      golem: 2.75,
      imp: 2.5,
      pumpkin: 2.5,
      crow: 2.6,
      frost: 2.35,
      leech: 1.8,
      wisp: 2.1,
    };
    const factor = heights[enemy.kind] ?? 2.2;
    const w = Math.max(30, enemy.radius * 2.2);
    const y = enemy.y - enemy.radius * factor - 10;
    ctx.save();
    fillRoundRect(ctx, enemy.x - w / 2, y, w, 7, 3.5, 'rgba(20, 18, 45, 0.8)', COLORS.ink, 2.2);
    const ratio = clamp(enemy.hp / enemy.maxHp, 0, 1);
    if (ratio > 0) {
      fillRoundRect(ctx, enemy.x - w / 2 + 1.5, y + 1.5, Math.max(2, (w - 3) * ratio), 4, 2, ratio > 0.5 ? '#ff6b6b' : '#ffb347');
    }
    ctx.restore();
  }

  // ── Аттракцион (фон меню) ──────────────────────────────────────────────────

  private initFireflies(): void {
    const rng = new RNG(0xf1ef11e5);
    const colors = ['#ffe27a', '#b6f5ff', '#ffb3e2', '#c9f28a'];
    for (let i = 0; i < 46; i++) {
      const x = ARENA_CX + rng.range(-760, 760);
      const y = ARENA_CY + rng.range(-520, 520);
      this.fireflies.push({
        baseX: x,
        baseY: y,
        x,
        y,
        phase: rng.angle(),
        speed: rng.range(0.4, 1.1),
        radius: rng.range(2.2, 5),
        color: rng.pick(colors),
        driftX: rng.range(14, 42),
        driftY: rng.range(8, 26),
      });
    }
  }

  protected renderAttract(ctx: Ctx): void {
    const t = this.renderTime;
    this.camera.snapTo(ARENA_CX, ARENA_CY + 25);
    ctx.save();
    this.camera.applyTransform(ctx);
    this.background.draw(ctx, this.camera, t);

    // Светлячки
    for (const f of this.fireflies) {
      f.x = f.baseX + Math.sin(t * f.speed + f.phase) * f.driftX;
      f.y = f.baseY + Math.cos(t * f.speed * 0.7 + f.phase * 1.7) * f.driftY;
      const pulse = 0.55 + Math.sin(t * (1.8 + f.speed) + f.phase) * 0.35;
      ctx.save();
      ctx.globalAlpha = Math.max(0.12, pulse);
      glow(ctx, f.x, f.y, f.radius * 7.5, f.color, 0.6);
      fillCircle(ctx, f.x, f.y, f.radius * 0.7, f.color, COLORS.ink, 1.5);
      fillCircle(ctx, f.x - f.radius * 0.22, f.y - f.radius * 0.22, f.radius * 0.3, '#fffbe6');
      ctx.restore();
    }
    ctx.restore();

    this.drawScreenMood(ctx, 0.86);
  }

  /** Виньетка и ночное настроение в экранных координатах. */
  protected drawScreenMood(ctx: Ctx, nightsAlpha: number): void {
    const w = this.cssW;
    const h = this.cssH;
    const radius = Math.hypot(w, h) * 0.62;
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, radius * 0.28, w * 0.5, h * 0.5, radius);
    g.addColorStop(0, 'rgba(10, 9, 34, 0)');
    g.addColorStop(0.62, `rgba(12, 10, 38, ${0.3 * nightsAlpha})`);
    g.addColorStop(1, `rgba(7, 7, 28, ${0.82 * nightsAlpha})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const top = ctx.createLinearGradient(0, 0, 0, h * 0.35);
    top.addColorStop(0, `rgba(28, 30, 78, ${0.32 * nightsAlpha})`);
    top.addColorStop(1, 'rgba(28, 30, 78, 0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, w, h * 0.35);
  }

  // ── Отладочный режим (только npm run dev) ─────────────────────────────────

  /** Вручную задаёт уровень атрибута в Debug Mode и пересчитывает статы. */
  debugSetAttribute(attr: AttrId, value: number): boolean {
    if (!DEBUG_MODE_AVAILABLE) return false;
    const p = this.player;
    if (!p || (this.state !== 'running' && this.state !== 'paused')) return false;
    const nextValue = clampDebugAttr(value);
    const oldValue = p.attrs[attr];
    if (nextValue === oldValue) return false;

    const prevStats = this.stats;
    const prevAbilities = new Set(getUnlockedAbilityIds(this.hero.id, p.attrs));

    // Физические герои на порогах Стихии получают стихийную часть оружия:
    // в отладке выбираем первую свободную стихию автоматически, без модального окна.
    if (attr === 'element' && (this.hero.id === 'iskra' || this.hero.id === 'bum' || this.hero.id === 'klyk')) {
      for (const threshold of [3, 6, 10]) {
        if (nextValue < threshold || oldValue >= threshold) continue;
        if (p.infusionChoices[threshold]) continue;
        const used = Object.values(p.infusionChoices);
        const pick =
          this.hero.id === 'iskra'
            ? (['fire', 'storm', 'poison'] as ElementId[]).find(
                (el) => used.filter((picked) => picked === el).length < 2,
              ) ?? 'fire'
            : ELEMENT_IDS.find((el) => !used.includes(el)) ?? ELEMENT_IDS[0];
        p.infusionChoices = { ...p.infusionChoices, [threshold]: pick };
      }
    }

    p.attrs = { ...p.attrs, [attr]: nextValue };
    const nextStats = deriveStats(this.hero, p.attrs, p.artifacts, p.infusionChoices);
    const hpDiff = nextStats.maxHp - prevStats.maxHp;
    if (hpDiff > 0) p.hp += hpDiff;
    p.hp = clamp(p.hp, 1, nextStats.maxHp);
    this.stats = nextStats;
    p.maxDashCharges = nextStats.dashCharges;
    if (nextStats.dashCharges > prevStats.dashCharges) p.dashCharges = p.maxDashCharges;
    p.dashCharges = Math.min(p.dashCharges, p.maxDashCharges);

    if (nextValue > oldValue) {
      const newly = getNewlyUnlockedAbilities(this.hero.id, attr, oldValue, nextValue);
      if (attr === 'arcana' && newly.length > 0) {
        if (nextStats.bumMineInterval > 0) p.bumMineTimer = nextStats.bumMineInterval;
        if (nextStats.klykMarkInterval > 0) p.klykMarkTimer = nextStats.klykMarkInterval;
        if (nextStats.molfarStormCloudInterval > 0) p.molfarCloudTimer = nextStats.molfarStormCloudInterval;
        if (nextStats.vyugaBlizzard) p.blizzardTimer = 1;
      }
      for (const ability of newly) {
        if (prevAbilities.has(ability.id)) continue;
        if (ability.attr === 'vitality' && ability.threshold === 3) {
          if (this.hero.id !== 'vyuga') {
            p.hp = Math.min(nextStats.maxHp, p.hp + nextStats.maxHp * 0.25);
          }
        } else if (ability.attr === 'arcana' && ability.threshold === 6) {
          p.starfallTimer = 1.2;
        } else if (ability.attr === 'arcana' && ability.threshold === 10) {
          p.eclipseTimer = 2.0;
        } else if (ability.attr === 'vitality' && ability.threshold === 6) {
          p.auraTimer = 0.2;
        }
        const chosen = ability.attr === 'element' ? p.infusionChoices[ability.threshold] : undefined;
        const resolved = chosen
          ? { ...ability, description: `${ability.description} Выбрано: ${ELEMENTS[chosen].name}.` }
          : ability;
        this.pushLog(`Способность открыта: ${ability.name}`);
        this.emit('ability', { ability: resolved });
      }
      if (newly.length > 0) this.sfx('ability');
    }
    return true;
  }

  /** Призывает указанных врагов кольцом рядом с героем (Debug Mode). */
  debugSummonEnemies(kinds: readonly AnyEnemyKind[]): Enemy[] {
    if (!DEBUG_MODE_AVAILABLE || !this.player || (this.state !== 'running' && this.state !== 'paused')) return [];
    const valid = kinds.filter(isValidEnemyKind).slice(0, DEBUG_GROUP_TOTAL_LIMIT);
    if (valid.length === 0) return [];

    const spawned: Enemy[] = [];
    const total = valid.length;
    const startAngle = -Math.PI / 2;
    for (let i = 0; i < total; i++) {
      const kind = valid[i];
      if (kind === 'boss' && this.boss && this.boss.hp > 0) continue;
      const angle = startAngle + (i / total) * Math.PI * 2;
      const ring = Math.floor(i / 8);
      const radius = 210 + ring * 65;
      const x = clamp(this.player.x + Math.cos(angle) * radius, PLAY_MIN_X + 30, PLAY_MAX_X - 30);
      const y = clamp(this.player.y + Math.sin(angle) * radius, PLAY_MIN_Y + 30, PLAY_MAX_Y - 30);

      if (kind === 'boss') {
        const def = getEnemyDef('boss');
        const boss = this.spawnEnemy('boss', { x, y, hpMult: 1, damageMult: 1 });
        const loop = Math.max(1, this.bossLoop);
        if (boss.boss) {
          boss.boss.loop = loop;
          boss.boss.mode = 'intro';
          boss.boss.modeTimer = 1.6;
        }
        boss.state = 'intro';
        boss.timer = 1.6;
        this.bossName = def.name;
        this.bossSpawned = true;
        this.pushLog(`Отладка: призван ${def.name}`);
        this.emit('bossSpawn', {
          name: def.name,
          subtitle: def.title,
          isLoop: loop > 1,
          loop,
        });
        spawned.push(boss);
        continue;
      }

      const enemy = this.spawnEnemy(kind, { x, y });
      if (kind === 'slime_king' || kind === 'bone_baron' || kind === 'frost_queen') {
        enemy.state = 'intro';
        enemy.timer = 1.3;
        enemy.attackCd = 1.8;
        if (enemy.miniState) {
          enemy.miniState.mode = 'intro';
          enemy.miniState.timer = 1.3;
        }
      }
      spawned.push(enemy);
    }
    return spawned;
  }

  /** Живые противники на поле в виде списка видов. */
  debugLivingEnemyKinds(): AnyEnemyKind[] {
    return this.enemies.filter((enemy) => enemy.hp > 0).map((enemy) => enemy.kind);
  }

  /** Добавляет или убирает артефакт в Debug Mode, пересчитывая характеристики героя. */
  debugSetArtifact(id: ArtifactId, owned: boolean): boolean {
    if (!DEBUG_MODE_AVAILABLE) return false;
    const p = this.player;
    if (!p || (this.state !== 'running' && this.state !== 'paused')) return false;
    if (!ARTIFACT_LIST.some((art) => art.id === id)) return false;
    const has = p.artifacts.includes(id);
    if (has === owned) return false;
    const prevStats = this.stats;
    if (owned) {
      p.artifacts = [...p.artifacts, id];
      if (id === 'second_heart') p.secondHeartUsed = false;
      if (id === 'frost_beads') p.frostBeadsTimer = 0.6;
    } else {
      p.artifacts = p.artifacts.filter((art) => art !== id);
    }
    const nextStats = deriveStats(this.hero, p.attrs, p.artifacts, p.infusionChoices);
    const hpDiff = nextStats.maxHp - prevStats.maxHp;
    if (hpDiff > 0) p.hp += hpDiff;
    if (id === 'giant_heart' && owned) this.healPlayer(25);
    this.stats = nextStats;
    p.hp = clamp(p.hp, 1, nextStats.maxHp);
    p.maxDashCharges = nextStats.dashCharges;
    p.dashCharges = Math.min(p.dashCharges, p.maxDashCharges);
    return true;
  }

  /** Убирает всех призванных врагов и их снаряды с поля (Debug Mode). */
  debugClearEnemies(): void {
    if (!DEBUG_MODE_AVAILABLE) return;
    this.enemies = [];
    this.boss = null;
    this.bossSpawned = false;
    this.miniboss = null;
    this.projectiles = [];
    this.blasts = [];
    this.hazards = [];
    this.bonePiles = [];
    this.pickups = [];
    this.ringShotQueues = [];
    this.klykDashLines = [];
    this.bumMines = [];
    this.stormClouds = [];
    this.klykMarks = [];
    this.klykShadows = [];
  }

  // ── Отладочные хуки для тестов и балансировки ──────────────────────────────

  debugSpawnTarget(dx = 220, dy = 0, hp = 60, kind: AnyEnemyKind = 'slime'): Enemy {
    const enemy = this.spawnEnemy(kind, { x: clamp(this.player.x + dx, PLAY_MIN_X, PLAY_MAX_X), y: clamp(this.player.y + dy, PLAY_MIN_Y, PLAY_MAX_Y) });
    enemy.maxHp = hp;
    enemy.hp = hp;
    enemy.speed = 0;
    enemy.damage = 0;
    enemy.state = 'target';
    return enemy;
  }

  debugGainXp(amount: number): void {
    this.gainXp(amount);
  }

  /** Только для тестов/симуляций: мгновенно задать атрибуты и пересчитать статы. */
  debugApplyBuild(partial: Partial<Record<AttrId, number>>, infusionChoices?: Partial<Record<number, ElementId>>): void {
    const p = this.player;
    p.attrs = { ...p.attrs, ...partial };
    if (infusionChoices) p.infusionChoices = { ...infusionChoices };
    this.stats = deriveStats(this.hero, p.attrs, p.artifacts, p.infusionChoices);
    p.hp = this.stats.maxHp;
    p.maxDashCharges = this.stats.dashCharges;
    p.dashCharges = p.maxDashCharges;
    p.starfallTimer = 1.0;
    p.eclipseTimer = 2.0;
    p.auraTimer = 0.2;
    p.pulseTimers = {};
    p.barrierHp = 0;
    p.barrierMax = 0;
    p.coldShieldHp = 0;
    p.hasteUntil = 0;
    p.hasteFactor = 1;
    p.bumMineTimer = this.stats.bumMineInterval > 0 ? this.stats.bumMineInterval : 0;
    p.bumCarReadyAt = 0;
    p.blizzardTimer = 1;
    p.klykMarkTimer = this.stats.klykMarkInterval > 0 ? this.stats.klykMarkInterval : 0;
    p.molfarCloudTimer = this.stats.molfarStormCloudInterval > 0 ? this.stats.molfarStormCloudInterval : 0;
    p.knockVx = 0;
    p.knockVy = 0;
    p.damageSources = [];
    p.poisonUntil = 0;
    p.poisonDps = 0;
    p.poisonTick = 0;
    this.bumMines = [];
    this.car = null;
    this.stormClouds = [];
    this.klykMarks = [];
    this.klykShadows = [];
    for (const enemy of this.enemies) {
      enemy.klykMarked = false;
      enemy.slowElapsed = 0;
      enemy.frozenUntil = 0;
    }
  }

  debugSetTime(seconds: number): void {
    this.time = Math.max(0, seconds);
  }

  debugSpawnBoss(): void {
    if (this.boss || this.bossSpawned) return;
    if (this.mode === 'story') this.spawnStoryBoss();
    else this.spawnEndlessBoss();
  }

  debugKillBoss(): void {
    if (this.boss) {
      this.damageEnemy(this.boss, 999999, this.player.x, this.player.y, { source: 'ability' });
    }
  }
}
