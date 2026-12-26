import { COLORS, clampConeArc } from '../constants';
import { RNG } from '../rng';
import type { ConeWaveFx, FloatingText, LightningFx, Particle, RingFx, SlashFx, Vec } from '../types';
import { Ctx, fillCircle, fillEllipse, outlinedText, starPath, strokeArc } from './primitives';

export interface BurstOptions {
  colors: string[];
  count?: number;
  speedMin?: number;
  speedMax?: number;
  sizeMin?: number;
  sizeMax?: number;
  lifeMin?: number;
  lifeMax?: number;
  shape?: Particle['shape'];
  gravity?: number;
  drag?: number;
  behind?: boolean;
  angle?: number;
  spread?: number;
  radius?: number;
}

const MAX_PARTICLES = 900;

/** Визуальные эффекты: частицы, кольца, молнии, взмахи, всплывающий текст. */
export class FxSystem {
  particles: Particle[] = [];
  floaters: FloatingText[] = [];
  rings: RingFx[] = [];
  waves: ConeWaveFx[] = [];
  lightnings: LightningFx[] = [];
  slashes: SlashFx[] = [];

  constructor(private readonly rng: RNG) {}

  burst(x: number, y: number, optsOrCount: BurstOptions | number, maybeOpts?: BurstOptions): void {
    const opts: BurstOptions = typeof optsOrCount === 'number' ? { ...(maybeOpts ?? { colors: ['#ffffff'] }), count: optsOrCount } : optsOrCount;
    const count = opts.count ?? 8;
    const colors = opts.colors.length ? opts.colors : ['#ffffff'];
    const shape = opts.shape ?? 'dot';
    const baseAngle = opts.angle ?? 0;
    const spread = opts.spread ?? Math.PI * 2;
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const angle = spread >= Math.PI * 2 ? this.rng.angle() : baseAngle + this.rng.range(-spread / 2, spread / 2);
      const speed = this.rng.range(opts.speedMin ?? 40, opts.speedMax ?? 160);
      const life = this.rng.range(opts.lifeMin ?? 0.25, opts.lifeMax ?? 0.6);
      const size = this.rng.range(opts.sizeMin ?? 2.5, opts.sizeMax ?? 6);
      const rad = this.rng.range(0, opts.radius ?? 4);
      this.particles.push({
        x: x + Math.cos(angle) * rad,
        y: y + Math.sin(angle) * rad,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        maxLife: life,
        size,
        color: this.rng.pick(colors),
        shape,
        gravity: opts.gravity ?? 0,
        drag: opts.drag ?? 2.5,
        rotation: this.rng.angle(),
        vr: this.rng.range(-8, 8),
        behind: opts.behind ?? false,
      });
    }
  }

  ring(x: number, y: number, endRadius: number, life: number, color: string, width = 5, fill = false, startRadius = 6): void {
    this.rings.push({ x, y, startRadius, endRadius, life, maxLife: life, color, width, fill });
  }

  lightning(x1: number, y1: number, x2: number, y2: number, color = '#8fe9ff', width = 5, life = 0.18): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const points: Vec[] = [{ x: x1, y: y1 }];
    const steps = Math.max(3, Math.min(10, Math.round(len / 42)));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const jitter = (this.rng.next() - 0.5) * Math.min(28, len * 0.18);
      points.push({ x: x1 + dx * t + nx * jitter, y: y1 + dy * t + ny * jitter });
    }
    points.push({ x: x2, y: y2 });
    this.lightnings.push({ points, life, maxLife: life, color, width });
  }

  slash(x: number, y: number, angle: number, range: number, arc: number, color: string, dir: 1 | -1 = 1, life = 0.22): void {
    this.slashes.push({ x, y, angle, range, arc: clampConeArc(arc), life, maxLife: life, color, dir });
  }

  /** Расходящаяся от героя волна-конус (угол ограничен полуокружностью). */
  coneWave(x: number, y: number, angle: number, arc: number, endRadius: number, life: number, color: string): void {
    this.waves.push({ x, y, angle, arc: clampConeArc(arc), endRadius, life, maxLife: life, color });
  }

  floater(x: number, y: number, text: string, color = '#ffffff', size = 21, crit = false): void {
    if (this.floaters.length > 60) this.floaters.shift();
    const life = crit ? 0.8 : 0.62;
    this.floaters.push({
      x: x + this.rng.range(-8, 8),
      y,
      vx: this.rng.range(-18, 18),
      vy: crit ? -95 : -70,
      life,
      maxLife: life,
      text,
      color,
      size,
      crit,
    });
  }

  update(dt: number): void {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vy *= d;
      p.rotation += p.vr * dt;
    }
    if (this.particles.some((p) => p.life <= 0)) {
      this.particles = this.particles.filter((p) => p.life > 0);
    }

    for (const f of this.floaters) {
      f.life -= dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 130 * dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);

    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);

    for (const w of this.waves) w.life -= dt;
    this.waves = this.waves.filter((w) => w.life > 0);

    for (const l of this.lightnings) l.life -= dt;
    this.lightnings = this.lightnings.filter((l) => l.life > 0);

    for (const s of this.slashes) s.life -= dt;
    this.slashes = this.slashes.filter((s) => s.life > 0);
  }

  drawBehind(ctx: Ctx): void {
    for (const p of this.particles) if (p.behind) this.drawParticle(ctx, p);
    for (const r of this.rings) this.drawRing(ctx, r);
    for (const w of this.waves) this.drawConeWave(ctx, w);
  }

  drawFront(ctx: Ctx): void {
    for (const p of this.particles) if (!p.behind) this.drawParticle(ctx, p);
    for (const s of this.slashes) this.drawSlash(ctx, s);
    for (const l of this.lightnings) this.drawLightning(ctx, l);
    for (const f of this.floaters) this.drawFloater(ctx, f);
  }

  private drawParticle(ctx: Ctx, p: Particle): void {
    const t = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 1.6);
    if (p.shape === 'spark') {
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      fillEllipse(ctx, 0, 0, p.size * 2.4 * t + 2, p.size * 0.55, p.color);
    } else if (p.shape === 'star') {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      starPath(ctx, 0, 0, p.size * (0.6 + t * 0.6), p.size * 0.45 * (0.6 + t * 0.6));
      ctx.fillStyle = p.color;
      ctx.fill();
    } else if (p.shape === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(1.5, p.size * 0.45);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size + (1 - t) * 18, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.shape === 'leaf') {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      fillEllipse(ctx, 0, 0, p.size * 1.5, p.size * 0.7, p.color);
    } else {
      fillCircle(ctx, p.x, p.y, p.size * (0.45 + t * 0.55), p.color);
    }
    ctx.restore();
  }

  private drawRing(ctx: Ctx, r: RingFx): void {
    const t = 1 - Math.max(0, r.life / r.maxLife);
    const eased = 1 - Math.pow(1 - t, 2);
    const radius = r.startRadius + (r.endRadius - r.startRadius) * eased;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1 - t) * 1.5);
    ctx.beginPath();
    ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
    if (r.fill) {
      ctx.fillStyle = r.color;
      ctx.fill();
    }
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.width * (1 - t * 0.6);
    ctx.stroke();
    ctx.restore();
  }

  private drawConeWave(ctx: Ctx, w: ConeWaveFx): void {
    const t = Math.max(0, Math.min(1, 1 - Math.max(0, w.life / w.maxLife)));
    const eased = 1 - Math.pow(1 - t, 2.2);
    const radius = 16 + (w.endRadius - 16) * eased;
    const fade = 1 - t;
    const half = w.arc / 2;
    ctx.save();
    ctx.translate(w.x, w.y);
    // Лёгкая заливка сектора — волна «расходится» от героя
    ctx.globalAlpha = 0.2 * fade;
    ctx.fillStyle = w.color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, w.angle - half, w.angle + half);
    ctx.closePath();
    ctx.fill();
    // Передний фронт волны и затухающие дуги позади него
    const fronts: Array<{ r: number; alpha: number; width: number; color: string }> = [
      { r: radius, alpha: 0.85, width: Math.max(5, 16 * (1 - t * 0.4)), color: w.color },
      { r: radius * 0.94, alpha: 0.55, width: Math.max(2, 5 * (1 - t * 0.3)), color: '#ffffff' },
      { r: radius * 0.74, alpha: 0.28, width: Math.max(2, 8 * (1 - t * 0.4)), color: w.color },
      { r: radius * 0.52, alpha: 0.16, width: Math.max(2, 6 * (1 - t * 0.4)), color: w.color },
    ];
    for (const f of fronts) {
      if (f.r <= 18) continue;
      ctx.globalAlpha = f.alpha * fade;
      strokeArc(ctx, 0, 0, f.r, w.angle - half, w.angle + half, f.color, f.width);
    }
    ctx.restore();
  }

  private drawSlash(ctx: Ctx, s: SlashFx): void {
    const t = 1 - Math.max(0, s.life / s.maxLife);
    const half = s.arc / 2;
    const sweep = s.arc * Math.min(1, t * 1.5);
    const a0 = s.angle - half * s.dir;
    const a1 = a0 + sweep * s.dir;
    const alpha = 1 - t * t;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.lineCap = 'round';
    // Внешний цветной серп
    strokeArc(ctx, s.x, s.y, s.range * 0.86, a0, a1, s.color, Math.max(10, s.range * 0.19));
    // Светлая сердцевина
    ctx.globalAlpha *= 0.85;
    strokeArc(ctx, s.x, s.y, s.range * 0.88, a0 + 0.05 * s.dir, a1, '#ffffff', Math.max(4, s.range * 0.065));
    // Тонкий след у основания
    ctx.globalAlpha *= 0.5;
    strokeArc(ctx, s.x, s.y, s.range * 0.62, a0, a1, s.color, 3);
    ctx.restore();
  }

  private drawLightning(ctx: Ctx, l: LightningFx): void {
    const t = Math.max(0, l.life / l.maxLife);
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 1.8);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const trace = (): void => {
      ctx.beginPath();
      l.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    };
    trace();
    ctx.strokeStyle = l.color;
    ctx.lineWidth = l.width * 1.9;
    ctx.stroke();
    trace();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, l.width * 0.65);
    ctx.stroke();
    ctx.restore();
  }

  private drawFloater(ctx: Ctx, f: FloatingText): void {
    const t = Math.max(0, f.life / f.maxLife);
    const scale = f.crit ? 1.15 + (1 - t) * 0.25 : 1;
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 2.2);
    ctx.translate(f.x, f.y);
    ctx.scale(scale, scale);
    outlinedText(
      ctx,
      f.text,
      0,
      0,
      f.color,
      COLORS.ink,
      f.crit ? 4.5 : 3.2,
      `900 ${f.size}px Nunito, sans-serif`,
    );
    ctx.restore();
  }

  clear(): void {
    this.particles.length = 0;
    this.floaters.length = 0;
    this.rings.length = 0;
    this.waves.length = 0;
    this.lightnings.length = 0;
    this.slashes.length = 0;
  }
}
