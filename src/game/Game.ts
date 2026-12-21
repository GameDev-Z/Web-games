import { ARENA_CX, ARENA_CY, COLORS, FIXED_DT, MAX_FRAME_DT } from './constants';
import { Camera } from './camera';
import { Input } from './input';
import { FxSystem } from './render/fx';
import { BackgroundRenderer } from './render/background';
import { Ctx, fillCircle, glow } from './render/primitives';
import { RNG } from './rng';
import type { GameEvents, GameState } from './types';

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

type Listener<K extends keyof GameEvents> = (payload: GameEvents[K]) => void;

/**
 * Ядро игры: канвас, игровой цикл с фиксированным шагом, камера, ввод,
 * рендер фона и эффектов. Игровые системы подключаются в следующих ветках.
 */
export class Game {
  readonly ctx: Ctx;
  readonly camera = new Camera();
  readonly fx: FxSystem;
  readonly background: BackgroundRenderer;
  readonly rng = new RNG(20260214);

  state: GameState = 'idle';
  input: Input;
  renderTime = 0;

  private dpr = 1;
  private cssW = 1280;
  private cssH = 720;
  private rafId = 0;
  private lastTime = 0;
  private accumulator = 0;
  private running = false;
  private fireflies: Firefly[] = [];
  private listeners: { [K in keyof GameEvents]?: Set<Listener<K>> } = {};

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
    for (const listener of set) listener(payload);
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
    this.input.endFrame();
    this.render();
    this.rafId = requestAnimationFrame(this.frame);
  };

  /** Один шаг симуляции. В базовой ветке обновляются только эффекты. */
  protected step(dt: number): void {
    this.fx.update(dt);
  }

  /** Отрисовка кадра. */
  protected render(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);
    if (this.state === 'idle') {
      this.renderAttract(ctx);
    } else {
      this.renderAttract(ctx);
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
    // Лёгкий холодный градиент сверху
    const top = ctx.createLinearGradient(0, 0, 0, h * 0.35);
    top.addColorStop(0, `rgba(28, 30, 78, ${0.32 * nightsAlpha})`);
    top.addColorStop(1, 'rgba(28, 30, 78, 0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, w, h * 0.35);
  }

  get viewport(): { width: number; height: number; dpr: number } {
    return { width: this.cssW, height: this.cssH, dpr: this.dpr };
  }

  get inkColor(): string {
    return COLORS.ink;
  }
}
