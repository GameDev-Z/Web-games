import { COLORS } from '../constants';

export type Ctx = CanvasRenderingContext2D;

export function roundRectPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function fillRoundRect(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  lineWidth = 3,
): void {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

export function circlePath(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
  ctx.closePath();
}

export function fillCircle(ctx: Ctx, x: number, y: number, r: number, fill: string, stroke?: string, lineWidth = 3): void {
  circlePath(ctx, x, y, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

export function ellipsePath(ctx: Ctx, x: number, y: number, rx: number, ry: number, rotation = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rotation, 0, Math.PI * 2);
  ctx.closePath();
}

export function fillEllipse(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string,
  stroke?: string,
  lineWidth = 3,
  rotation = 0,
): void {
  ellipsePath(ctx, x, y, rx, ry, rotation);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

/** Толстая «мультяшная» линия с круглыми концами. */
export function inkLine(
  ctx: Ctx,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string = COLORS.ink,
  width = 3,
): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
}

export function inkPath(ctx: Ctx, draw: () => void, color: string = COLORS.ink, width = 3, fill?: string): void {
  ctx.beginPath();
  draw();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** Мягкая тень-эллипс под персонажем. */
export function groundShadow(ctx: Ctx, x: number, y: number, rx: number, ry = rx * 0.42, alpha = 0.28): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = '#0a0a25';
  ellipsePath(ctx, x, y, rx, ry);
  ctx.fill();
  ctx.restore();
}

/** Свечение radial-gradient (без shadowBlur — быстрее). */
export function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha = 0.45): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Глаз с бликом: смотрит в направлении lookX/lookY (-1..1). */
export function drawEye(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  lookX = 0,
  lookY = 0,
  angry = false,
  ink: string = COLORS.ink,
): void {
  fillEllipse(ctx, x, y, rx, ry, '#ffffff', ink, Math.max(2, rx * 0.34));
  const pr = Math.min(rx, ry) * 0.52;
  fillCircle(ctx, x + lookX * rx * 0.34, y + lookY * ry * 0.3, pr, ink);
  fillCircle(ctx, x + lookX * rx * 0.34 - pr * 0.3, y + lookY * ry * 0.3 - pr * 0.35, pr * 0.32, '#ffffff');
  if (angry) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(2.4, rx * 0.42);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - rx * 1.05, y - ry * 0.95);
    ctx.lineTo(x + rx * 0.75, y - ry * 0.3);
    ctx.stroke();
  }
}

/** Пятиконечная звезда. */
export function starPath(ctx: Ctx, x: number, y: number, outer: number, inner: number, points = 5, rotation = -Math.PI / 2): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rotation + (i * Math.PI) / points;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function drawStar(ctx: Ctx, x: number, y: number, outer: number, fill: string, stroke?: string, lineWidth = 2.5, rotation = -Math.PI / 2): void {
  starPath(ctx, x, y, outer, outer * 0.46, 5, rotation);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

/** Сердечко. */
export function heartPath(ctx: Ctx, x: number, y: number, size: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.85);
  ctx.bezierCurveTo(x - size * 1.4, y - size * 0.1, x - size * 0.75, y - size * 1.05, x, y - size * 0.35);
  ctx.bezierCurveTo(x + size * 0.75, y - size * 1.05, x + size * 1.4, y - size * 0.1, x, y + size * 0.85);
  ctx.closePath();
}

export function drawHeart(ctx: Ctx, x: number, y: number, size: number, fill: string, stroke: string = COLORS.ink, lw = 2.5): void {
  heartPath(ctx, x, y, size);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Изогнутая линия-дуга (для ртов, бровей). */
export function drawArcStroke(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  start: number,
  end: number,
  color: string = COLORS.ink,
  width = 2.5,
  anticlockwise = false,
): void {
  ctx.beginPath();
  ctx.arc(x, y, r, start, end, anticlockwise);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** Блик на округлом объекте. */
export function highlight(ctx: Ctx, x: number, y: number, rx: number, ry: number, rotation: number, alpha = 0.35): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  fillEllipse(ctx, x, y, rx, ry, '#ffffff', undefined, 0, rotation);
  ctx.restore();
}

/** Текст с толстой обводкой (для всплывающих цифр и подписей). */
export function outlinedText(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  fill: string,
  stroke: string = COLORS.ink,
  lineWidth = 4,
  font = '900 24px Nunito, sans-serif',
  align: CanvasTextAlign = 'center',
): void {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  if (lineWidth > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** Прямоугольник с «мультяшной» обводкой и бликом сверху. */
export function toonPanel(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke: string = COLORS.ink,
  lw = 4,
): void {
  fillRoundRect(ctx, x, y, w, h, r, fill, stroke, lw);
  ctx.save();
  roundRectPath(ctx, x + lw, y + lw, w - lw * 2, Math.max(2, h * 0.32), Math.max(1, r - lw));
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fill();
  ctx.restore();
}

/** Дуга-полоса (радуга, след). */
export function strokeArc(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  a0: number,
  a1: number,
  color: string,
  width: number,
): void {
  ctx.beginPath();
  // Если a1 < a0, рисуем короткую дугу против часовой стрелки, а не почти полную окружность
  ctx.arc(x, y, r, a0, a1, a1 < a0);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
}
