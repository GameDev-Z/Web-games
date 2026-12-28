import { ARENA_H, ARENA_W } from './constants';
import { clamp } from './rng';

/** Дополнительное отдаление камеры: даёт тот же FOV, что и 60% масштаб браузера. */
const CAMERA_FOV_SCALE = 0.6;

export class Camera {
  x = ARENA_W / 2;
  y = ARENA_H / 2;
  zoom = 1;
  viewW = 1280;
  viewH = 720;
  /** Размер канваса в CSS-пикселях */
  screenW = 1280;
  screenH = 720;

  resize(w: number, h: number): void {
    this.screenW = Math.max(1, w);
    this.screenH = Math.max(1, h);
    this.zoom = clamp(Math.min(w / 1180, h / 680), 0.7, 1.28) * CAMERA_FOV_SCALE;
    this.viewW = w / this.zoom;
    this.viewH = h / this.zoom;
    this.clampPosition();
  }

  snapTo(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.clampPosition();
  }

  follow(targetX: number, targetY: number, dt: number, strength = 7): void {
    const t = 1 - Math.exp(-strength * dt);
    this.x += (targetX - this.x) * t;
    this.y += (targetY - this.y) * t;
    this.clampPosition();
  }

  clampPosition(): void {
    const halfW = this.viewW / 2;
    const halfH = this.viewH / 2;
    this.x = ARENA_W <= this.viewW * 2 ? ARENA_W / 2 : clamp(this.x, halfW + 40, ARENA_W - halfW - 40);
    this.y = ARENA_H <= this.viewH * 2 ? ARENA_H / 2 : clamp(this.y, halfH + 40, ARENA_H - halfH - 40);
  }

  /** Мировой прямоугольник, попавший в кадр (с запасом). */
  getViewBounds(pad = 80): { left: number; top: number; right: number; bottom: number } {
    const halfW = this.viewW / 2 + pad;
    const halfH = this.viewH / 2 + pad;
    return {
      left: this.x - halfW,
      top: this.y - halfH,
      right: this.x + halfW,
      bottom: this.y + halfH,
    };
  }

  /** Половина диагонали видимой области — используется для спавна за экраном. */
  get viewRadius(): number {
    return Math.hypot(this.viewW, this.viewH) / 2;
  }

  worldToScreen(wx: number, wy: number): { x: number; y: number } {
    return {
      x: (wx - this.x) * this.zoom + this.screenW / 2,
      y: (wy - this.y) * this.zoom + this.screenH / 2,
    };
  }

  /** Применяет мировую трансформацию к контексту (после setTransform(dpr)). */
  applyTransform(ctx: CanvasRenderingContext2D): void {
    ctx.translate(this.screenW / 2, this.screenH / 2);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x, -this.y);
  }
}
