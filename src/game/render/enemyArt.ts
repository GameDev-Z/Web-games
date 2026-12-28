import { COLORS } from '../constants';
import type { AnyEnemyKind, Enemy } from '../types';
import { getEnemyDef } from '../enemies';
import { clamp } from '../rng';
import {
  Ctx,
  drawArcStroke,
  drawEye,
  drawStar,
  ellipsePath,
  fillCircle,
  fillEllipse,
  fillRoundRect,
  glow,
  highlight,
  inkLine,
  roundRectPath,
  starPath,
} from './primitives';

const INK = COLORS.ink;

/**
 * Отрисовка любого врага. Начало координат — центр тела; тень рисуется
 * на y ≈ +36 (в базовом масштабе), как и у героев.
 */
export function drawEnemyArt(ctx: Ctx, enemy: Enemy, t: number, runTime = 0): void {
  ctx.save();
  if (enemy.intangible) ctx.globalAlpha *= 0.34;
  if (enemy.state === 'submerge') ctx.globalAlpha *= 0.18;

  ctx.translate(enemy.x, enemy.y);
  // Тень на земле
  ctx.save();
  ctx.globalAlpha *= enemy.isBoss ? 0.36 : 0.27;
  fillEllipse(ctx, 0, enemy.radius * 1.72, enemy.radius * 1.12, enemy.radius * 0.36, '#0a0a25');
  ctx.restore();

  if (enemy.isBoss) {
    drawBoss(ctx, enemy, t, runTime);
  } else if (enemy.isMiniboss) {
    const s = enemy.radius / 20;
    const flip = Math.cos(enemy.facing) >= 0 ? 1 : -1;
    ctx.save();
    ctx.scale(flip * s, s);
    if (enemy.kind === 'slime_king') drawSlimeKing(ctx, enemy, t);
    else if (enemy.kind === 'bone_baron') drawBoneBaron(ctx, enemy, t);
    else if (enemy.kind === 'frost_queen') drawFrostQueen(ctx, enemy, t);
    if (enemy.hitFlash > 0) {
      ctx.globalAlpha = Math.min(0.5, enemy.hitFlash * 2.4);
      fillCircle(ctx, 0, 0, 44, '#ffffff');
    }
    if (runTime < enemy.slowUntil) {
      ctx.globalAlpha = 0.5;
      fillEllipse(ctx, 0, 34, 34, 10, '#9fe9ff');
    }
    ctx.restore();
  } else {
    const s = enemy.radius / 20;
    const flip = Math.cos(enemy.facing) >= 0 ? 1 : -1;
    ctx.save();
    ctx.scale(flip * s, s);
    switch (enemy.kind) {
      case 'slime':
        drawSlime(ctx, enemy, t);
        break;
      case 'bat':
        drawBat(ctx, enemy, t);
        break;
      case 'mushroom':
        drawMushroom(ctx, enemy, t);
        break;
      case 'skeleton':
        drawSkeleton(ctx, enemy, t);
        break;
      case 'ghost':
        drawGhost(ctx, enemy, t);
        break;
      case 'spider':
        drawSpider(ctx, enemy, t);
        break;
      case 'bomber':
        drawBomber(ctx, enemy, t);
        break;
      case 'hound':
        drawHound(ctx, enemy, t);
        break;
      case 'golem':
        drawGolem(ctx, enemy, t);
        break;
      case 'imp':
        drawImp(ctx, enemy, t);
        break;
      case 'pumpkin':
        drawPumpkin(ctx, enemy, t);
        break;
      case 'crow':
        drawCrow(ctx, enemy, t);
        break;
      case 'frost':
        drawFrost(ctx, enemy, t);
        break;
      case 'leech':
        drawLeech(ctx, enemy, t);
        break;
      case 'wisp':
        drawWisp(ctx, enemy, t);
        break;
    }
    // Вспышка при попадании
    if (enemy.hitFlash > 0) {
      ctx.globalAlpha = Math.min(0.55, enemy.hitFlash * 2.6);
      fillCircle(ctx, 0, -8, 35, '#ffffff');
    }
    // Заморозка (Вьюга/стужа)
    if (runTime < enemy.slowUntil) {
      ctx.globalAlpha = 0.55;
      fillEllipse(ctx, 0, 34, 24, 7, '#9fe9ff');
      ctx.globalAlpha = 0.75;
      drawStar(ctx, -18, -38, 5, '#d7f7ff', INK, 2, 0.3);
      drawStar(ctx, 20, -26, 4, '#d7f7ff', INK, 2, -0.2);
    }
    ctx.restore();
  }

  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  Слизень
// ─────────────────────────────────────────────────────────────────────────────

function drawSlime(ctx: Ctx, enemy: Enemy, _t: number): void {
  const a = enemy.animTime;
  const squash = Math.sin(a * 6.2 + enemy.seed) * 0.06;
  const air = Math.abs(Math.sin(a * 5.2 + enemy.seed)) * 5;
  ctx.save();
  ctx.translate(0, 2 - air * 0.5);
  ctx.scale(1 - squash * 0.5, 1 + squash * 0.5);

  // Капли-отростки
  fillEllipse(ctx, -25, 22, 8, 6, '#7ad45d', INK, 3.5, -0.4);
  fillEllipse(ctx, 24, 21, 7, 5.5, '#7ad45d', INK, 3.5, 0.4);

  // Тело-капля
  ctx.beginPath();
  ctx.moveTo(-24, 19);
  ctx.bezierCurveTo(-30, 2, -24, -22, 0, -25);
  ctx.bezierCurveTo(24, -22, 30, 2, 24, 19);
  ctx.bezierCurveTo(18, 32, -18, 32, -24, 19);
  ctx.closePath();
  ctx.fillStyle = '#8fe06b';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.8;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Светлое брюшко
  fillEllipse(ctx, 0, 15, 15, 9, '#c6f58c');
  highlight(ctx, -11, -10, 7, 4, -0.5, 0.45);
  highlight(ctx, 11, 2, 4, 2.2, 0.3, 0.3);

  // Глаза
  drawEye(ctx, -9, -4, 6.2, 7.2, 0.45, 0.15, true);
  drawEye(ctx, 9, -4, 6.2, 7.2, 0.45, 0.15, true);

  // Зубастая улыбка
  ctx.beginPath();
  ctx.moveTo(-12, 8);
  ctx.quadraticCurveTo(0, 20, 12, 8);
  ctx.quadraticCurveTo(0, 13, -12, 8);
  ctx.closePath();
  ctx.fillStyle = '#2b2545';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.stroke();
  // Зубы
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-12, 8);
  ctx.quadraticCurveTo(0, 20, 12, 8);
  ctx.quadraticCurveTo(0, 13, -12, 8);
  ctx.closePath();
  ctx.clip();
  fillEllipse(ctx, -6, 10, 3, 4, '#fff4d6', INK, 1.8);
  fillEllipse(ctx, 6, 10, 3, 4, '#fff4d6', INK, 1.8);
  fillEllipse(ctx, 0, 19, 2.6, 3, '#fff4d6', INK, 1.8);
  ctx.restore();
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  Летучая мышь
// ─────────────────────────────────────────────────────────────────────────────

function drawBat(ctx: Ctx, enemy: Enemy, _t: number): void {
  const a = enemy.animTime;
  const flap = Math.sin(a * 13 + enemy.seed);
  const hover = Math.sin(a * 4 + enemy.seed) * 3;
  ctx.save();
  ctx.translate(0, hover);

  // Крылья (зеркально)
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.translate(8, -4);
    ctx.rotate(-0.12 + flap * 0.42);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(14, -22, 38, -16);
    ctx.quadraticCurveTo(31, -6, 36, 5);
    ctx.quadraticCurveTo(25, 0, 22, 11);
    ctx.quadraticCurveTo(15, 3, 11, 13);
    ctx.quadraticCurveTo(7, 6, 0, 5);
    ctx.closePath();
    ctx.fillStyle = '#7b5bd1';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';
    ctx.stroke();
    // Прожилки
    inkLine(ctx, 6, 0, 32, -12, '#4f359f', 2.6);
    inkLine(ctx, 6, 1, 26, 0, '#4f359f', 2.6);
    ctx.restore();
  }

  // Ушки
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(side * 13, -10);
    ctx.lineTo(side * 16, -32);
    ctx.lineTo(side * 2, -18);
    ctx.closePath();
    ctx.fillStyle = '#a586ff';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 12.5, -14);
    ctx.lineTo(side * 14, -25);
    ctx.lineTo(side * 7, -18);
    ctx.closePath();
    ctx.fillStyle = '#ff8fc7';
    ctx.fill();
  }

  // Тело
  fillEllipse(ctx, 0, 5, 15, 18, '#a586ff', INK, 4.5);
  fillEllipse(ctx, 0, 9, 8, 10, '#cbb9ff');
  highlight(ctx, -7, -5, 4, 6, -0.3, 0.3);

  // Лапки
  inkLine(ctx, -6, 21, -8, 28, INK, 3.5);
  inkLine(ctx, 6, 21, 8, 28, INK, 3.5);
  fillCircle(ctx, -8, 28, 3, '#ff8fc7', INK, 2);
  fillCircle(ctx, 8, 28, 3, '#ff8fc7', INK, 2);

  // Глаза и клыки
  drawEye(ctx, -6.5, -2, 4.8, 5.4, 0.4, 0.1, true);
  drawEye(ctx, 6.5, -2, 4.8, 5.4, 0.4, 0.1, true);
  ctx.beginPath();
  ctx.moveTo(-6, 8);
  ctx.quadraticCurveTo(0, 13, 6, 8);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.stroke();
  for (const sx of [-3.5, 3.5] as const) {
    ctx.beginPath();
    ctx.moveTo(sx - 2.2, 10);
    ctx.lineTo(sx, 16);
    ctx.lineTo(sx + 2.2, 10);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  Гриб-топтун
// ─────────────────────────────────────────────────────────────────────────────

function drawMushroom(ctx: Ctx, enemy: Enemy, _t: number): void {
  const a = enemy.animTime;
  const step = Math.sin(a * 4.2 + enemy.seed);
  const bob = -Math.abs(step) * 2.5;
  ctx.save();
  ctx.translate(0, bob);

  // Ножки
  fillEllipse(ctx, -11, 33 + Math.max(0, step) * 2, 8, 5, '#e6cfae', INK, 3.8);
  fillEllipse(ctx, 11, 33 + Math.max(0, -step) * 2, 8, 5, '#e6cfae', INK, 3.8);
  // Ручки
  fillEllipse(ctx, -21, 12, 5.5, 9, '#f2e4c4', INK, 3.6, 0.5);
  fillEllipse(ctx, 21, 12, 5.5, 9, '#f2e4c4', INK, 3.6, -0.5);

  // Ножка-туловище
  roundRectPath(ctx, -14, -6, 28, 34, 13);
  ctx.fillStyle = '#f2e4c4';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.5;
  ctx.stroke();
  fillEllipse(ctx, 0, 18, 10, 7, '#dcc39e');

  // Глаза и рот
  drawEye(ctx, -7, 6, 4.6, 5.2, 0.35, 0.15, true);
  drawEye(ctx, 7, 6, 4.6, 5.2, 0.35, 0.15, true);
  drawArcStroke(ctx, 0, 17, 5.5, Math.PI + 0.25, Math.PI * 2 - 0.25, INK, 2.8);

  // Шляпка
  ctx.beginPath();
  ctx.moveTo(-35, 0);
  ctx.quadraticCurveTo(-38, -26, -14, -35);
  ctx.quadraticCurveTo(0, -41, 14, -35);
  ctx.quadraticCurveTo(38, -26, 35, 0);
  ctx.quadraticCurveTo(20, 9, 0, 9);
  ctx.quadraticCurveTo(-20, 9, -35, 0);
  ctx.closePath();
  ctx.fillStyle = '#ff6b7a';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Пятна
  fillEllipse(ctx, -19, -17, 7, 5.5, '#fff4d6', INK, 2.6, -0.3);
  fillEllipse(ctx, 4, -27, 7.5, 5.5, '#fff4d6', INK, 2.6, 0.1);
  fillEllipse(ctx, 21, -12, 6, 4.5, '#fff4d6', INK, 2.6, 0.3);
  fillEllipse(ctx, 8, -8, 4, 3, '#fff4d6', INK, 2.2, 0.2);
  fillEllipse(ctx, -5, -8, 3, 2.2, '#fff4d6', INK, 2, 0);
  // Блик
  ctx.beginPath();
  ctx.arc(0, -16, 24, Math.PI * 1.12, Math.PI * 1.45);
  ctx.strokeStyle = 'rgba(255,255,255,0.38)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.stroke();
  // Тень под шляпкой
  drawArcStroke(ctx, 0, 6, 26, 0.25, Math.PI - 0.25, INK, 3.2);
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  Скелет-лучник
// ─────────────────────────────────────────────────────────────────────────────

function drawSkeleton(ctx: Ctx, enemy: Enemy, _t: number): void {
  const a = enemy.animTime;
  const step = Math.sin(a * 6 + enemy.seed);
  const aiming = enemy.state === 'aim';
  const bob = Math.sin(a * 3 + enemy.seed) * 1.5;
  ctx.save();
  ctx.translate(0, bob);

  // Ноги-кости
  for (const [hx, fx, ph] of [
    [-7, -11, 1],
    [7, 11, -1],
  ] as const) {
    const fy = 34 + Math.max(0, step * ph) * 2.5;
    inkLine(ctx, hx, 15, fx, fy, INK, 9);
    inkLine(ctx, hx, 15, fx, fy, '#e8e3d5', 4.5);
    fillEllipse(ctx, fx + 2, fy + 1, 8, 4.5, '#d8d2c0', INK, 3);
  }

  // Таз
  fillRoundRect(ctx, -11, 10, 22, 11, 5, '#e8e3d5', INK, 4);
  inkLine(ctx, 0, 14, 0, 19, INK, 2.4);

  // Позвоночник и рёбра
  fillEllipse(ctx, 0, -1, 15, 18, '#e8e3d5', INK, 4.5);
  ctx.strokeStyle = '#8f8879';
  ctx.lineWidth = 2.4;
  for (const ry of [-8, -2, 4]) {
    ctx.beginPath();
    ctx.arc(0, ry, 11, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
  inkLine(ctx, 0, -14, 0, 14, '#8f8879', 2.4);

  // Левая рука (сзади)
  inkLine(ctx, -13, -8, -22, 4, INK, 8.5);
  inkLine(ctx, -13, -8, -22, 4, '#e8e3d5', 4);
  inkLine(ctx, -22, 4, -19, 16, INK, 8.5);
  inkLine(ctx, -22, 4, -19, 16, '#e8e3d5', 4);

  // Лук (в правой руке, перед скелетом)
  ctx.save();
  ctx.translate(20, -8);
  ctx.rotate(aiming ? 0 : 0.22);
  const draw = aiming ? 1 : 0;
  // Тетива
  ctx.beginPath();
  ctx.moveTo(16, -31);
  ctx.lineTo(7 - draw * 9, 0);
  ctx.lineTo(16, 31);
  ctx.strokeStyle = '#d9d4c9';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.stroke();
  // Дуга
  ctx.beginPath();
  ctx.arc(0, 0, 34, -1.05, 1.05);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#a8734a';
  ctx.lineWidth = 4.6;
  ctx.stroke();
  // Стрела
  if (aiming) {
    inkLine(ctx, 7 - draw * 9, 0, 30, 0, INK, 5.5);
    inkLine(ctx, 7 - draw * 9, 0, 30, 0, '#d9b382', 3);
    drawStar(ctx, 39, 0, 8, '#ffe27a', INK, 2.2, 0);
    inkLine(ctx, 3, 0, -1, -4, '#9fe9ff', 2.4);
    inkLine(ctx, 3, 0, -1, 4, '#9fe9ff', 2.4);
    glow(ctx, 30, 0, 22, '#ffe27a', 0.4);
  }
  ctx.restore();
  // Правая рука
  inkLine(ctx, 13, -8, 25, 1, INK, 8.5);
  inkLine(ctx, 13, -8, 25, 1, '#e8e3d5', 4);
  fillCircle(ctx, 26, 2, 4.5, '#e8e3d5', INK, 2.8);

  // Череп
  fillCircle(ctx, 0, -27, 18.5, '#f0ead8', INK, 4.8);
  // Челюсть
  fillRoundRect(ctx, -10, -15, 20, 10, 4, '#f0ead8', INK, 3.6);
  inkLine(ctx, -4, -10, -4, -5, INK, 2);
  inkLine(ctx, 0, -10, 0, -5, INK, 2);
  inkLine(ctx, 4, -10, 4, -5, INK, 2);
  // Глазницы
  fillEllipse(ctx, -7.5, -29, 5.8, 6.8, '#2b2545');
  fillEllipse(ctx, 7.5, -29, 5.8, 6.8, '#2b2545');
  fillCircle(ctx, -6.5, -29, 2.2, aiming ? '#ffe27a' : '#ff6b6b');
  fillCircle(ctx, 8.5, -29, 2.2, aiming ? '#ffe27a' : '#ff6b6b');
  fillCircle(ctx, -7.2, -30, 0.9, '#ffffff');
  fillCircle(ctx, 7.8, -30, 0.9, '#ffffff');
  // Нос
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(-3, -18);
  ctx.lineTo(3, -18);
  ctx.closePath();
  ctx.fillStyle = '#2b2545';
  ctx.fill();
  // Трещина на черепе
  inkLine(ctx, 11, -40, 8, -36, '#a8a08d', 2);
  inkLine(ctx, 8, -36, 11, -34, '#a8a08d', 2);
  // Капюшон-лохмотья за спиной
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  Призрак
// ─────────────────────────────────────────────────────────────────────────────

function drawGhost(ctx: Ctx, enemy: Enemy, t: number): void {
  const a = enemy.animTime;
  const hidden = enemy.state === 'hidden';
  const bob = Math.sin(a * 3.4 + enemy.seed) * 4;
  const wave = Math.sin(a * 6 + enemy.seed) * 4;
  ctx.save();
  ctx.translate(0, bob);

  // Аура
  ctx.save();
  ctx.globalAlpha *= 0.4;
  fillEllipse(ctx, 0, 2, 33, 36, '#8fe9ff');
  ctx.restore();

  // Простыня с волнистым низом
  ctx.beginPath();
  ctx.moveTo(-25, -8);
  ctx.bezierCurveTo(-29, -42, 29, -42, 25, -8);
  ctx.lineTo(25, 16);
  ctx.quadraticCurveTo(21, 27, 14, 22 + wave * 0.4);
  ctx.quadraticCurveTo(8, 35, 0, 24 - wave * 0.4);
  ctx.quadraticCurveTo(-8, 36, -14, 22 + wave * 0.4);
  ctx.quadraticCurveTo(-20, 28, -25, 16);
  ctx.closePath();
  ctx.fillStyle = hidden ? '#d9f8ff' : '#bfefff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.8;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Внутренний свет
  fillEllipse(ctx, 0, 2, 15, 19, 'rgba(255,255,255,0.4)');
  highlight(ctx, -12, -22, 8, 4, -0.5, 0.55);

  // Ручки-пузырьки
  fillEllipse(ctx, -27, 2, 6, 8, '#bfefff', INK, 3.8, 0.5);
  fillEllipse(ctx, 27, 2, 6, 8, '#bfefff', INK, 3.8, -0.5);

  if (hidden) {
    // В тумане — только светящиеся глаза и завихрения
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const [ox, oy, r] of [
      [-14, 10, 9],
      [15, 14, 7],
      [0, 20, 6],
    ] as const) {
      ctx.beginPath();
      ctx.arc(ox, oy, r, t * 3 + ox, t * 3 + ox + Math.PI * 1.2);
      ctx.stroke();
    }
  }

  // Глаза
  fillEllipse(ctx, -9, -12, 5.5, 7.5, '#2b2545', undefined, 0, -0.1);
  fillEllipse(ctx, 9, -12, 5.5, 7.5, '#2b2545', undefined, 0, 0.1);
  fillCircle(ctx, -8, -14, 1.8, '#ffffff');
  fillCircle(ctx, 10, -14, 1.8, '#ffffff');
  // Рот
  fillEllipse(ctx, 0, 2, 4.5, 5.5, '#2b2545');
  ctx.globalAlpha *= 0.55;
  fillEllipse(ctx, -16, -1, 5, 3.2, '#ff9ccb');
  fillEllipse(ctx, 16, -1, 5, 3.2, '#ff9ccb');
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  Паук-ткач
// ─────────────────────────────────────────────────────────────────────────────

function drawSpider(ctx: Ctx, enemy: Enemy, t: number): void {
  const a = enemy.animTime;
  const casting = enemy.state === 'cast';
  const bob = Math.sin(a * 4 + enemy.seed) * 1.5;
  ctx.save();
  ctx.translate(0, bob);

  // Лапы
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 4; i++) {
      const phase = a * 9 + i * 1.6 + (side > 0 ? Math.PI : 0);
      const lift = Math.sin(phase) * 4;
      const hipX = side * 11;
      const hipY = -2 + i * 4.5;
      const kneeX = side * (27 + i * 2.5);
      const kneeY = -18 + i * 9 + lift;
      const footX = side * (38 + i * 2.5);
      const footY = 2 + i * 9.5 + Math.sin(phase + 0.8) * 2;
      const trace = (): void => {
        ctx.beginPath();
        ctx.moveTo(hipX, hipY);
        ctx.lineTo(kneeX, kneeY);
        ctx.lineTo(footX, footY);
      };
      trace();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 8.5;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
      trace();
      ctx.strokeStyle = '#5a3f9e';
      ctx.lineWidth = 4.2;
      ctx.stroke();
    }
  }

  // Брюшко
  fillEllipse(ctx, 0, 11, 20, 22, '#5a3f9e', INK, 4.8);
  // Узор «песочные часы»
  ctx.beginPath();
  ctx.moveTo(0, -1);
  ctx.lineTo(7, 7);
  ctx.lineTo(0, 14);
  ctx.lineTo(-7, 7);
  ctx.closePath();
  ctx.fillStyle = '#ff7ac8';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 14);
  ctx.lineTo(7, 21);
  ctx.lineTo(0, 28);
  ctx.lineTo(-7, 21);
  ctx.closePath();
  ctx.fillStyle = '#ff7ac8';
  ctx.fill();
  highlight(ctx, -9, 4, 4, 8, 0.4, 0.24);

  // Голова
  fillCircle(ctx, 0, -12, 14.5, '#7b5bc9', INK, 4.5);
  // Глаза (4)
  fillCircle(ctx, -6, -16, 4.5, '#ff5d73', INK, 2.2);
  fillCircle(ctx, 6, -16, 4.5, '#ff5d73', INK, 2.2);
  fillCircle(ctx, -7, -17, 1.4, '#ffffff');
  fillCircle(ctx, 5, -17, 1.4, '#ffffff');
  fillCircle(ctx, -11.5, -10.5, 2.4, '#ffb347', INK, 1.6);
  fillCircle(ctx, 11.5, -10.5, 2.4, '#ffb347', INK, 1.6);
  // Хелицеры
  ctx.beginPath();
  ctx.moveTo(-5, -2);
  ctx.lineTo(-7, 8);
  ctx.lineTo(-2, 0);
  ctx.closePath();
  ctx.fillStyle = '#fff4d6';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(5, -2);
  ctx.lineTo(7, 8);
  ctx.lineTo(2, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (casting) {
    const pulse = 0.7 + Math.sin(t * 22) * 0.3;
    glow(ctx, 0, 6, 26, '#eaf6ff', 0.55 * pulse);
    fillCircle(ctx, 0, 8, 7, '#eaf6ff', INK, 2.8);
    inkLine(ctx, -5, 8, 5, 8, '#8aa7c2', 1.8);
    inkLine(ctx, 0, 3, 0, 13, '#8aa7c2', 1.8);
  }
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  Бомбер-поганка
// ─────────────────────────────────────────────────────────────────────────────

function drawBomber(ctx: Ctx, enemy: Enemy, t: number): void {
  const a = enemy.animTime;
  const fuse = enemy.state === 'fuse';
  const flash = fuse && Math.sin(t * 34) > 0;
  const swell = fuse ? 1 + Math.sin(t * 22) * 0.07 : 1;
  const bob = Math.abs(Math.sin(a * 6 + enemy.seed)) * 3;
  ctx.save();
  ctx.translate(0, -bob * 0.5);

  // Ножки и ручки
  fillEllipse(ctx, -11, 34, 9, 5.5, '#7a8c3a', INK, 3.8);
  fillEllipse(ctx, 11, 34, 9, 5.5, '#7a8c3a', INK, 3.8);
  fillEllipse(ctx, -25, 8, 5.5, 9, '#a9c447', INK, 3.6, 0.5);
  fillEllipse(ctx, 25, 8, 5.5, 9, '#a9c447', INK, 3.6, -0.5);

  ctx.save();
  ctx.scale(swell, swell);

  // Тело-поганка
  fillCircle(ctx, 0, 4, 25, flash ? '#fff4d6' : '#b9d94c', INK, 5);
  fillEllipse(ctx, 0, 15, 15, 10, flash ? '#ffe9a6' : '#d7ee7f');
  highlight(ctx, -11, -9, 7, 4, -0.5, 0.35);

  // Ядовитые красные пятна
  fillEllipse(ctx, -13, -5, 6, 5, '#ff5a5a', INK, 2.4, -0.3);
  fillEllipse(ctx, 13, -7, 5, 4, '#ff5a5a', INK, 2.4, 0.3);
  fillEllipse(ctx, 15, 11, 4, 3.2, '#ff5a5a', INK, 2.2, 0.2);
  fillEllipse(ctx, -9, 15, 3.4, 2.8, '#ff5a5a', INK, 2.2);

  // Глаза
  drawEye(ctx, -8, 2, 5.8, 6.6, 0.4, 0.15, !fuse);
  drawEye(ctx, 8, 2, 5.8, 6.6, 0.4, 0.15, !fuse);

  // Рот
  if (fuse) {
    fillEllipse(ctx, 0, 15, 7, 6, '#2b2545', INK, 2.6);
    drawArcStroke(ctx, 0, 18, 4, Math.PI + 0.3, Math.PI * 2 - 0.3, '#ff6b6b', 2.6);
  } else {
    ctx.beginPath();
    ctx.moveTo(-7, 13);
    ctx.quadraticCurveTo(0, 20, 7, 13);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();

  // Фитиль и искра
  const topY = -21 * swell;
  ctx.beginPath();
  ctx.moveTo(0, topY);
  ctx.quadraticCurveTo(4, topY - 14, 12, topY - 15);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#b89a6a';
  ctx.lineWidth = 4;
  ctx.stroke();
  const sparkSize = 6 + Math.sin(t * 26) * 2.2 + (fuse ? 3 : 0);
  glow(ctx, 13, topY - 16, 28, '#ffb347', 0.7);
  drawStar(ctx, 13, topY - 16, sparkSize + 3, '#ffe27a', '#ff8a3d', 2.2, t * 7);
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  Костяной пёс
// ─────────────────────────────────────────────────────────────────────────────

function drawHound(ctx: Ctx, enemy: Enemy, t: number): void {
  const a = enemy.animTime;
  const dashing = enemy.state === 'dash';
  const winding = enemy.state === 'windup';
  const bob = dashing ? 0 : Math.sin(a * 9 + enemy.seed) * 1.6;
  ctx.save();
  if (winding) {
    ctx.translate(0, 6);
    ctx.scale(1.06, 0.86);
  } else if (dashing) {
    ctx.scale(1.16, 0.88);
    ctx.translate(4, 4);
  }
  ctx.translate(0, bob - 2);

  // Хвост
  ctx.beginPath();
  ctx.moveTo(-23, 4);
  ctx.quadraticCurveTo(-38, 4 + Math.sin(a * 9) * 5, -44, -16);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#e6ddc7';
  ctx.lineWidth = 4.6;
  ctx.stroke();
  // Шипы на хвосте
  for (const [sx, sy] of [
    [-36, -8],
    [-42, -16],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(sx - 5, sy + 2);
    ctx.lineTo(sx - 2, sy - 9);
    ctx.lineTo(sx + 3, sy + 1);
    ctx.closePath();
    ctx.fillStyle = '#d7cfba';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  // Задние лапы
  for (const [hx, ph] of [
    [-17, 0],
    [-9, Math.PI],
  ] as const) {
    const swing = Math.sin(a * 13 + ph) * (dashing ? 9 : 5);
    inkLine(ctx, hx, 14, hx - 4 + swing, 31, INK, 9);
    inkLine(ctx, hx, 14, hx - 4 + swing, 31, '#e6ddc7', 4.5);
    fillEllipse(ctx, hx - 2 + swing, 33, 7, 4.5, '#d7cfba', INK, 3.2);
  }
  // Передние лапы
  for (const [hx, ph] of [
    [14, Math.PI],
    [22, 0],
  ] as const) {
    const swing = Math.sin(a * 13 + ph) * (dashing ? 11 : 6);
    inkLine(ctx, hx, 14, hx + 3 + swing, 31, INK, 9);
    inkLine(ctx, hx, 14, hx + 3 + swing, 31, '#e6ddc7', 4.5);
    fillEllipse(ctx, hx + 5 + swing, 33, 7, 4.5, '#d7cfba', INK, 3.2);
  }

  // Туловище
  fillEllipse(ctx, 0, 7, 26, 16, '#e6ddc7', INK, 4.8, -0.04);
  // Рёбра
  ctx.strokeStyle = '#9a917f';
  ctx.lineWidth = 2.6;
  for (const rx of [-12, -4, 5, 13]) {
    ctx.beginPath();
    ctx.arc(rx, 6, 10, 0.25, Math.PI - 0.25);
    ctx.stroke();
  }
  highlight(ctx, -8, -2, 10, 3.5, -0.15, 0.35);
  // Шипы на спине
  for (const [sx, sy, len] of [
    [-14, -6, 10],
    [-4, -8, 12],
    [7, -8, 11],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(sx - 5, sy + 1);
    ctx.lineTo(sx, sy - len);
    ctx.lineTo(sx + 5, sy + 1);
    ctx.closePath();
    ctx.fillStyle = '#f4eede';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  // Шея и голова
  ctx.save();
  ctx.translate(22, -6);
  ctx.rotate(dashing ? -0.08 : 0.02);
  // Череп
  fillCircle(ctx, 2, 0, 15.5, '#f0ead8', INK, 4.8);
  // Морда
  fillRoundRect(ctx, 10, -4, 27, 14, 7, '#f0ead8', INK, 4.5);
  fillEllipse(ctx, 35, -1, 5, 3.6, '#2b2545');
  // Зубы
  for (let i = 0; i < 5; i++) {
    const tx = 15 + i * 5;
    ctx.beginPath();
    ctx.moveTo(tx, 9);
    ctx.lineTo(tx + 2, 15);
    ctx.lineTo(tx + 4, 9);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
  // Глазница
  fillEllipse(ctx, 2, -4, 5.5, 6, '#2b2545');
  fillCircle(ctx, 4, -4, dashing ? 2.8 : 2.1, '#ff5d73');
  fillCircle(ctx, 3.2, -5, 0.9, '#ffffff');
  // Ухо-рог
  ctx.beginPath();
  ctx.moveTo(-8, -11);
  ctx.lineTo(-15, -28);
  ctx.lineTo(-1, -15);
  ctx.closePath();
  ctx.fillStyle = '#e6ddc7';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.stroke();
  inkLine(ctx, -17, -17, -11, -14, '#ff5d73', 2.6);
  ctx.restore();

  if (winding) {
    glow(ctx, 26, -10, 18, '#ff5d73', 0.6);
    drawStar(ctx, 26, -25 - Math.abs(Math.sin(t * 20)) * 3, 7, '#ffe27a', INK, 2.2, 0);
  }
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  Каменный голем
// ─────────────────────────────────────────────────────────────────────────────

function drawGolem(ctx: Ctx, enemy: Enemy, t: number): void {
  const a = enemy.animTime;
  const slamming = enemy.state === 'slam';
  const progress = slamming ? 1 - clamp(enemy.timer / 0.72, 0, 1) : 0;
  const stomp = 0.5 + Math.abs(Math.sin(a * 3.2 + enemy.seed)) * 0.5;
  const armLift = slamming ? -24 - progress * 8 + Math.sin(t * 30) * 1.5 : Math.sin(a * 3.2 + enemy.seed) * 3;
  ctx.save();

  // Ноги-блоки
  fillRoundRect(ctx, -23, 22 + Math.max(0, Math.sin(a * 3.2 + enemy.seed)) * 2, 19, 20, 6, '#6f7c8a', INK, 5);
  fillRoundRect(ctx, 4, 22 + Math.max(0, -Math.sin(a * 3.2 + enemy.seed)) * 2, 19, 20, 6, '#6f7c8a', INK, 5);
  highlight(ctx, -18, 25, 4, 3, 0, 0.25);
  highlight(ctx, 9, 25, 4, 3, 0, 0.25);

  // Задняя рука
  fillCircle(ctx, -32, -4, 13, '#7d8a98', INK, 5);
  fillRoundRect(ctx, -47, 8 + armLift * 0.6, 26, 26, 11, '#7d8a98', INK, 5);
  // Торс-валун
  ctx.beginPath();
  ctx.moveTo(-26, -22);
  ctx.quadraticCurveTo(-38, 2, -29, 26);
  ctx.quadraticCurveTo(0, 34, 29, 26);
  ctx.quadraticCurveTo(38, 2, 26, -22);
  ctx.quadraticCurveTo(0, -30, -26, -22);
  ctx.closePath();
  ctx.fillStyle = '#8f9ba8';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Светлая грань и трещины
  fillEllipse(ctx, -10, 4, 14, 19, '#a3afbb');
  highlight(ctx, -12, -8, 8, 4, -0.4, 0.35);
  ctx.strokeStyle = '#5d6a78';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(12, -14);
  ctx.lineTo(8, -4);
  ctx.lineTo(16, 2);
  ctx.lineTo(11, 14);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-20, 14);
  ctx.lineTo(-14, 20);
  ctx.stroke();
  // Мох
  fillEllipse(ctx, 20, -16, 11, 6, '#6bb58a', INK, 3, 0.3);
  fillEllipse(ctx, -24, 24, 9, 5, '#6bb58a', INK, 3, -0.2);
  fillCircle(ctx, 14, -13, 2.4, '#b9ef5a');

  // Голова
  fillRoundRect(ctx, -20, -62, 40, 34, 13, '#9ba8b6', INK, 5.5);
  // Надбровье
  inkLine(ctx, -15, -50, -4, -45, INK, 5.5);
  inkLine(ctx, 15, -50, 4, -45, INK, 5.5);
  // Глаза
  glow(ctx, -7, -44, 14, '#ffd15c', slamming ? 0.9 : 0.45);
  glow(ctx, 7, -44, 14, '#ffd15c', slamming ? 0.9 : 0.45);
  fillCircle(ctx, -7, -44, 4.4, '#ffe27a', INK, 2.4);
  fillCircle(ctx, 7, -44, 4.4, '#ffe27a', INK, 2.4);
  fillCircle(ctx, -6, -44, 1.8, '#ff8a3d');
  fillCircle(ctx, 8, -44, 1.8, '#ff8a3d');
  if (slamming) {
    fillCircle(ctx, -7, -44, 4.4, '#ff8a3d');
    fillCircle(ctx, 7, -44, 4.4, '#ff8a3d');
  }
  // Рот-щель
  inkLine(ctx, -8, -36, 8, -36, INK, 3.6);
  fillRoundRect(ctx, -3, -36, 6, 5, 2, '#5d6a78', INK, 2);
  // Трещинка на лбу
  inkLine(ctx, 3, -60, 0, -54, '#5d6a78', 2.6);
  inkLine(ctx, 0, -54, 5, -52, '#5d6a78', 2.6);

  // Передняя рука с кулаком
  fillCircle(ctx, 32, -4, 13, '#8f9ba8', INK, 5);
  fillRoundRect(ctx, 21, 8 + armLift, 27, 27, 11, '#8f9ba8', INK, 5);
  highlight(ctx, 26, 12 + armLift, 5, 3, 0, 0.25);
  inkLine(ctx, 29, 19 + armLift, 36, 17 + armLift, '#5d6a78', 2.6);
  inkLine(ctx, 34, 25 + armLift, 42, 24 + armLift, '#5d6a78', 2.6);
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  Огненный бес
// ─────────────────────────────────────────────────────────────────────────────

function drawImp(ctx: Ctx, enemy: Enemy, t: number): void {
  const a = enemy.animTime;
  const casting = enemy.state === 'cast';
  const hover = Math.sin(a * 5 + enemy.seed) * 2.5;
  ctx.save();
  ctx.translate(0, hover);

  // Хвост с пламенем
  ctx.beginPath();
  ctx.moveTo(-8, 14);
  ctx.quadraticCurveTo(-34, 18, -36 + Math.sin(a * 5) * 3, -8);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#ff6b4a';
  ctx.lineWidth = 4.6;
  ctx.stroke();
  glow(ctx, -36, -14, 22, '#ffb347', 0.6);
  ctx.beginPath();
  ctx.moveTo(-36, -10);
  ctx.quadraticCurveTo(-46, -22, -34, -30);
  ctx.quadraticCurveTo(-36, -20, -28, -16);
  ctx.closePath();
  ctx.fillStyle = '#ffd15c';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Крылышки
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.quadraticCurveTo(28, -26, 36, -8);
    ctx.quadraticCurveTo(28, -8, 27, 4);
    ctx.quadraticCurveTo(20, 0, 14, 10);
    ctx.closePath();
    ctx.fillStyle = '#c9473f';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  // Ноги
  for (const [sx, lift] of [
    [-10, Math.max(0, Math.sin(a * 7))],
    [10, Math.max(0, -Math.sin(a * 7))],
  ] as const) {
    fillRoundRect(ctx, sx - 5, 26 - lift * 3, 10, 14, 4, '#d94f3d', INK, 3.8);
    fillEllipse(ctx, sx + 1, 37 - lift * 3, 7, 4, '#3a2a4a', INK, 3);
  }

  // Тело
  fillEllipse(ctx, 0, 8, 17, 20, '#ff6b4a', INK, 4.8);
  fillEllipse(ctx, 0, 13, 10, 12, '#ffb07a', INK, 2.6);
  inkLine(ctx, -4, 8, 4, 8, '#e0503d', 2.4);
  inkLine(ctx, -4, 14, 4, 14, '#e0503d', 2.4);
  highlight(ctx, -8, 0, 4, 6, 0.3, 0.25);

  // Руки
  inkLine(ctx, -15, 4, -25, 14, INK, 9);
  inkLine(ctx, -15, 4, -25, 14, '#ff6b4a', 4.6);
  fillCircle(ctx, -26, 15, 5, '#ff8a5c', INK, 3);
  // Правая рука с огоньком
  inkLine(ctx, 15, 3, 25, -4, INK, 9);
  inkLine(ctx, 15, 3, 25, -4, '#ff6b4a', 4.6);
  fillCircle(ctx, 27, -5, 5.5, '#ff8a5c', INK, 3);

  // Голова
  fillCircle(ctx, 0, -20, 18.5, '#ff7a52', INK, 4.8);
  // Рога
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(side * 11, -32);
    ctx.quadraticCurveTo(side * 22, -42, side * 16, -51);
    ctx.quadraticCurveTo(side * 10, -42, side * 4, -36);
    ctx.closePath();
    ctx.fillStyle = '#ffe7b0';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  // Уши
  ctx.beginPath();
  ctx.moveTo(-17, -22);
  ctx.lineTo(-31, -28);
  ctx.lineTo(-19, -13);
  ctx.closePath();
  ctx.fillStyle = '#ff7a52';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(17, -22);
  ctx.lineTo(31, -28);
  ctx.lineTo(19, -13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Глаза (жёлтые, хитрые)
  for (const side of [-1, 1] as const) {
    fillEllipse(ctx, side * 8, -22, 5.2, 5.8, '#ffe27a', INK, 3);
    fillEllipse(ctx, side * 8 + 1.2, -22, 2, 4.4, '#2b2545');
    ctx.beginPath();
    ctx.moveTo(side * 2, -29);
    ctx.lineTo(side * 14, -27);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  // Ухмылка с клыком
  ctx.beginPath();
  ctx.moveTo(-9, -12);
  ctx.quadraticCurveTo(2, -4, 11, -13);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(6, -9);
  ctx.lineTo(8, -3);
  ctx.lineTo(10, -11);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Огонёк в руке при касте
  if (casting) {
    const pulse = 0.7 + Math.sin(t * 24) * 0.3;
    glow(ctx, 30, -10, 30, '#ffb347', 0.8);
    fillCircle(ctx, 30, -10, 8 * pulse + 3, '#ff8a3d', INK, 2.8);
    fillCircle(ctx, 31, -11, 4.5 * pulse + 1.5, '#ffe27a');
  }
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  Тыквенный рыцарь
// ─────────────────────────────────────────────────────────────────────────────

function drawPumpkin(ctx: Ctx, enemy: Enemy, t: number): void {
  const a = enemy.animTime;
  const step = Math.sin(a * 4.5 + enemy.seed);
  const bob = -Math.abs(step) * 2.5;
  const shieldUp = enemy.shieldUp;
  ctx.save();
  ctx.translate(0, bob);

  // Ноги
  for (const [sx, lift] of [
    [-11, Math.max(0, step)],
    [11, Math.max(0, -step)],
  ] as const) {
    fillRoundRect(ctx, sx - 7, 29 - lift * 3, 14, 11, 4, '#5b6880', INK, 4);
    highlight(ctx, sx - 3, 31 - lift * 3, 3, 2, 0, 0.3);
  }
  // Туловище-кольчуга
  fillRoundRect(ctx, -16, 13, 32, 22, 9, '#6b7890', INK, 4.5);
  inkLine(ctx, -13, 22, 13, 22, INK, 2.6);
  fillCircle(ctx, 0, 22, 4.5, '#ffd15c', INK, 2.4);
  fillRoundRect(ctx, -20, 12, 12, 8, 4, '#5b6880', INK, 3.4);
  fillRoundRect(ctx, 8, 12, 12, 8, 4, '#5b6880', INK, 3.4);

  // Меч за спиной (слева)
  ctx.save();
  ctx.translate(-25, 10);
  ctx.rotate(-0.45 + step * 0.05);
  fillRoundRect(ctx, -4, -30, 8, 38, 3, '#dfe6f5', INK, 3.6);
  fillRoundRect(ctx, -8, 4, 16, 6, 3, '#ffd15c', INK, 3);
  fillRoundRect(ctx, -3, 10, 6, 12, 3, '#7a4d38', INK, 3.2);
  ctx.restore();

  // Тыквенная голова
  fillCircle(ctx, 0, -17, 30, '#ff9f2e', INK, 5.2);
  // Дольки
  ctx.strokeStyle = '#c96f16';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, -45);
  ctx.quadraticCurveTo(-17, -17, -10, 11);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(10, -45);
  ctx.quadraticCurveTo(17, -17, 10, 11);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -47);
  ctx.lineTo(0, 12);
  ctx.stroke();
  highlight(ctx, -16, -34, 6, 4, -0.5, 0.4);
  // Хвостик
  ctx.beginPath();
  ctx.moveTo(-4, -45);
  ctx.quadraticCurveTo(-2, -56, 7, -55);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.strokeStyle = '#6bb558';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Шлем-кастрюлька на макушке
  ctx.beginPath();
  ctx.arc(0, -42, 25, Math.PI, Math.PI * 2);
  ctx.lineTo(25, -38);
  ctx.lineTo(-25, -38);
  ctx.closePath();
  ctx.fillStyle = '#7c8aa0';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  fillRoundRect(ctx, -4, -68, 8, 16, 4, '#ff6b6b', INK, 3.2);
  ctx.beginPath();
  ctx.moveTo(-28, -41);
  ctx.quadraticCurveTo(0, -34, 28, -41);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = '#cfe0f2';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Глаза-прорези (светятся)
  const eyeGlow = shieldUp ? 1 : 0.35;
  glow(ctx, -10, -20, 18, '#ffe27a', eyeGlow * 0.7);
  glow(ctx, 10, -20, 18, '#ffe27a', eyeGlow * 0.7);
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(side * 17, -25);
    ctx.lineTo(side * 5, -20);
    ctx.lineTo(side * 15, -13);
    ctx.closePath();
    ctx.fillStyle = '#ffe27a';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  // Зубастая ухмылка
  ctx.beginPath();
  ctx.moveTo(-16, -4);
  ctx.lineTo(-11, 2);
  ctx.lineTo(-6, -4);
  ctx.lineTo(0, 3);
  ctx.lineTo(6, -4);
  ctx.lineTo(11, 2);
  ctx.lineTo(16, -4);
  ctx.quadraticCurveTo(0, 0, -16, -4);
  ctx.closePath();
  ctx.fillStyle = '#3a2130';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Щит
  ctx.save();
  if (shieldUp) {
    const pulse = 0.75 + Math.sin(t * 5 + enemy.seed) * 0.25;
    ctx.translate(27, 2);
    glow(ctx, 0, 0, 46, '#8fe6ff', 0.55 * pulse);
    fillCircle(ctx, 0, 0, 25, '#5fa9e6', INK, 5);
    fillCircle(ctx, 0, 0, 18, '#7ec2f2', '#cfe6ff', 3.5);
    drawStar(ctx, 0, 0, 12, '#ffe27a', INK, 2.8, 0);
    // Блик
    ctx.beginPath();
    ctx.arc(0, 0, 21, Math.PI * 1.1, Math.PI * 1.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.stroke();
  } else {
    ctx.translate(28, 20);
    ctx.rotate(0.5);
    fillRoundRect(ctx, -13, -17, 26, 34, 13, '#496a8e', INK, 4.5);
    ctx.strokeStyle = '#7f9abb';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-8, -15);
    ctx.lineTo(-8, 15);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  Ворон-некромант
// ─────────────────────────────────────────────────────────────────────────────

function drawCrow(ctx: Ctx, enemy: Enemy, t: number): void {
  const a = enemy.animTime;
  const casting = enemy.state === 'summon';
  const bob = Math.sin(a * 3.5 + enemy.seed) * 3;
  ctx.save();
  ctx.translate(0, bob);

  // Посох с черепом-фонарём
  inkLine(ctx, 25, 34, 27, -50, INK, 9);
  inkLine(ctx, 25, 34, 27, -50, '#6e4b3c', 4.6);
  ctx.save();
  ctx.translate(27, -55);
  glow(ctx, 0, 0, 30 + (casting ? 16 : 0), '#b18cff', casting ? 0.9 : 0.4);
  fillCircle(ctx, 0, 0, 10, '#3a2a6a', INK, 3.8);
  fillCircle(ctx, 0, 0, 6, casting ? '#ffd15c' : '#b18cff');
  fillCircle(ctx, -2, -1, 2.2, '#ffffff');
  // Рожки-держатели
  ctx.beginPath();
  ctx.moveTo(-12, -4);
  ctx.quadraticCurveTo(-18, 4, -10, 10);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(12, -4);
  ctx.quadraticCurveTo(18, 4, 10, 10);
  ctx.stroke();
  ctx.restore();

  // Лапы
  for (const sx of [-8, 8] as const) {
    inkLine(ctx, sx, 28, sx, 36, '#f2a33c', 5);
    inkLine(ctx, sx - 4, 36, sx - 7, 40, '#f2a33c', 3);
    inkLine(ctx, sx + 4, 36, sx + 7, 40, '#f2a33c', 3);
  }

  // Тело
  fillEllipse(ctx, 0, 7, 22, 27, '#4f528c', INK, 4.8);
  fillEllipse(ctx, 2, 12, 13, 18, '#676cae');
  ctx.strokeStyle = '#3d4075';
  ctx.lineWidth = 2.6;
  for (const fy of [4, 12, 20]) {
    ctx.beginPath();
    ctx.arc(2, fy, 8, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
  // Сложенное крыло
  fillEllipse(ctx, -12, 8, 9, 20, '#3d4075', INK, 4, 0.25);
  ctx.strokeStyle = '#676cae';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-15, -4);
  ctx.quadraticCurveTo(-8, 6, -15, 20);
  ctx.stroke();

  // Голова
  fillCircle(ctx, 0, -24, 18.5, '#5d61a3', INK, 4.8);
  // Клюв
  ctx.beginPath();
  ctx.moveTo(13, -28);
  ctx.quadraticCurveTo(30, -26, 40, -19);
  ctx.quadraticCurveTo(26, -17, 13, -17);
  ctx.closePath();
  ctx.fillStyle = '#ffb347';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Глаз
  fillCircle(ctx, 8, -30, 6.2, '#fff4d6', INK, 3);
  fillCircle(ctx, 9.5, -30, 3, '#ff5d73');
  fillCircle(ctx, 10.5, -30, 1.5, INK);
  fillCircle(ctx, 8.5, -32, 1.2, '#ffffff');
  ctx.beginPath();
  ctx.moveTo(1, -37);
  ctx.lineTo(15, -35);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Ведьмовская шляпа
  fillEllipse(ctx, 0, -42, 27, 8, '#4b2e8f', INK, 4.6, -0.05);
  ctx.beginPath();
  ctx.moveTo(-17, -44);
  ctx.quadraticCurveTo(-12, -64, -2, -78);
  ctx.quadraticCurveTo(8, -86, 22, -76);
  ctx.quadraticCurveTo(12, -72, 11, -64);
  ctx.quadraticCurveTo(16, -52, 18, -44);
  ctx.closePath();
  ctx.fillStyle = '#6f45c7';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.6;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Лента и звёзды
  ctx.beginPath();
  ctx.moveTo(-17, -48);
  ctx.quadraticCurveTo(0, -42, 18, -48);
  ctx.lineTo(17, -54);
  ctx.quadraticCurveTo(0, -48, -16, -54);
  ctx.closePath();
  ctx.fillStyle = '#ff8fc7';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  drawStar(ctx, 2, -64, 6.5, '#ffe27a', INK, 2.2, 0.2);
  drawStar(ctx, -8, -56, 3.5, '#8fe9ff', INK, 1.6, -0.2);
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  Ледяной дух
// ─────────────────────────────────────────────────────────────────────────────

function drawFrost(ctx: Ctx, enemy: Enemy, t: number): void {
  const a = enemy.animTime;
  const casting = enemy.state === 'cast';
  const float = Math.sin(a * 2.6 + enemy.seed) * 4;
  ctx.save();
  ctx.translate(0, -2 + float);

  // Орбита осколков
  for (let i = 0; i < 4; i++) {
    const ang = a * 1.7 + i * (Math.PI / 2) + enemy.seed;
    const ox = Math.cos(ang) * 37;
    const oy = Math.sin(ang) * 19 - 6;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(ang + 0.6);
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 0);
    ctx.lineTo(0, 7);
    ctx.lineTo(-5, 0);
    ctx.closePath();
    ctx.fillStyle = '#c9f5ff';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  // Ледяная корона
  for (const [bx, tipX, tipY, w] of [
    [-12, -17, -42, 5],
    [0, 0, -50, 6],
    [12, 17, -42, 5],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(bx - w, -27);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(bx + w, -27);
    ctx.closePath();
    ctx.fillStyle = '#d7f7ff';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  // Кристаллическое тело
  ctx.beginPath();
  ctx.moveTo(0, -31);
  ctx.lineTo(22, -9);
  ctx.lineTo(15, 20);
  ctx.lineTo(0, 33);
  ctx.lineTo(-15, 20);
  ctx.lineTo(-22, -9);
  ctx.closePath();
  ctx.fillStyle = '#8fe0ff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.8;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Грани
  ctx.beginPath();
  ctx.moveTo(0, -31);
  ctx.lineTo(0, 33);
  ctx.moveTo(-22, -9);
  ctx.lineTo(0, 2);
  ctx.lineTo(22, -9);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-15, 20);
  ctx.lineTo(0, 2);
  ctx.lineTo(15, 20);
  ctx.stroke();
  highlight(ctx, -10, -12, 5, 3, -0.5, 0.6);
  // Нижние льдинки
  for (const [ix, iy, r] of [
    [-8, 34, -0.3],
    [7, 36, 0.3],
  ] as const) {
    ctx.save();
    ctx.translate(ix, iy);
    ctx.rotate(r);
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4, 0);
    ctx.lineTo(0, 8);
    ctx.lineTo(-4, 0);
    ctx.closePath();
    ctx.fillStyle = '#bdf1ff';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();
  }

  // Глаза и улыбка
  fillEllipse(ctx, -7, -4, 3.4, 5.4, '#22305a');
  fillEllipse(ctx, 7, -4, 3.4, 5.4, '#22305a');
  fillCircle(ctx, -6, -6, 1.3, '#ffffff');
  fillCircle(ctx, 8, -6, 1.3, '#ffffff');
  drawArcStroke(ctx, 0, 7, 4.5, 0.2, Math.PI - 0.2, '#22305a', 2.8);

  if (casting) {
    const pulse = 0.65 + Math.sin(t * 22) * 0.35;
    glow(ctx, 0, -46, 30, '#bdf1ff', 0.8 * pulse);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + t * 3;
      inkLine(ctx, Math.cos(ang) * 6, -46 + Math.sin(ang) * 6, Math.cos(ang) * 15, -46 + Math.sin(ang) * 15, '#e9fbff', 3);
    }
    fillCircle(ctx, 0, -46, 6, '#ffffff');
  }
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  Пиявка-тень
// ─────────────────────────────────────────────────────────────────────────────

function drawLeech(ctx: Ctx, enemy: Enemy, t: number): void {
  const a = enemy.animTime;
  const emerging = enemy.state === 'emerge';
  const rise = emerging ? clamp(1 - enemy.timer / 0.78, 0, 1) : 1;
  const bob = Math.sin(a * 6 + enemy.seed) * 2;
  ctx.save();
  if (emerging) {
    ctx.translate(0, 24);
    ctx.scale(0.85 + rise * 0.15, 0.4 + rise * 0.6);
    ctx.translate(0, -24 + bob);
  } else {
    ctx.translate(0, bob);
  }

  // Щупальца
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(side * 16, 14);
    ctx.quadraticCurveTo(side * (34 + Math.sin(t * 5 + side) * 4), 20, side * 30, 2);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#5c3aa0';
    ctx.lineWidth = 4.5;
    ctx.stroke();
  }

  // Тело-капля
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.bezierCurveTo(22, -26, 31, 0, 22, 18);
  ctx.quadraticCurveTo(12, 30, 0, 25);
  ctx.quadraticCurveTo(-12, 30, -22, 18);
  ctx.bezierCurveTo(-31, 0, -22, -26, 0, -30);
  ctx.closePath();
  ctx.fillStyle = '#4b2f85';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.8;
  ctx.lineJoin = 'round';
  ctx.stroke();
  highlight(ctx, -12, -10, 6, 4, -0.6, 0.3);

  // Глаза (три, светятся)
  const eyePos: Array<[number, number, number]> = [
    [-10, -6, 4.6],
    [4, -11, 4],
    [13, 1, 3.6],
  ];
  for (const [ex, ey, er] of eyePos) {
    glow(ctx, ex, ey, er * 3.4, '#ff8fc7', 0.6);
    fillEllipse(ctx, ex, ey, er, er * 1.15, '#ff8fc7', INK, 2.2);
    fillEllipse(ctx, ex + 0.8, ey, er * 0.35, er * 0.9, '#2b1545');
    fillCircle(ctx, ex - 1, ey - 1.5, er * 0.28, '#ffffff');
  }

  // Пасть с зубами
  ctx.beginPath();
  ctx.moveTo(-14, 10);
  ctx.quadraticCurveTo(0, 22, 14, 10);
  ctx.quadraticCurveTo(0, 15, -14, 10);
  ctx.closePath();
  ctx.fillStyle = '#241238';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  for (const tx of [-9, -4, 1, 6, 11] as const) {
    ctx.beginPath();
    ctx.moveTo(tx - 2.2, 11);
    ctx.lineTo(tx, 17);
    ctx.lineTo(tx + 2.2, 11.5);
    ctx.closePath();
    ctx.fillStyle = '#fff4d6';
    ctx.fill();
  }
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  Ведьмин огонёк
// ─────────────────────────────────────────────────────────────────────────────

function drawWisp(ctx: Ctx, enemy: Enemy, t: number): void {
  const a = enemy.animTime;
  const casting = enemy.state === 'cast';
  const flick = Math.sin(t * 9 + enemy.seed) * 2.5;
  const float = Math.sin(a * 3.2 + enemy.seed) * 4;
  ctx.save();
  ctx.translate(0, -2 + float);
  glow(ctx, 0, 0, 36, '#ff8fc7', casting ? 0.7 : 0.35);

  // Внешнее пламя
  ctx.beginPath();
  ctx.moveTo(0, -38 - flick);
  ctx.bezierCurveTo(18, -30, 29, -10, 23, 8);
  ctx.bezierCurveTo(20, 22, 8, 29, 0, 27);
  ctx.bezierCurveTo(-10, 29, -24, 20, -24, 4);
  ctx.bezierCurveTo(-24, -12, -12, -28, 0, -38 - flick);
  ctx.closePath();
  ctx.fillStyle = '#ff7ac8';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.8;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Внутреннее пламя
  ctx.beginPath();
  ctx.moveTo(0, -20 - flick * 0.4);
  ctx.bezierCurveTo(12, -14, 16, 2, 12, 14);
  ctx.bezierCurveTo(8, 22, -8, 22, -12, 14);
  ctx.bezierCurveTo(-16, 2, -10, -12, 0, -20 - flick * 0.4);
  ctx.closePath();
  ctx.fillStyle = '#ffd15c';
  ctx.fill();
  // Хвостик-завиток
  ctx.beginPath();
  ctx.moveTo(-15, 22);
  ctx.quadraticCurveTo(-30, 32, -34, 20);
  ctx.quadraticCurveTo(-34, 14, -28, 16);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#ff7ac8';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Единственный глаз
  fillCircle(ctx, 0, -2, 14, '#fff9ed', INK, 4.2);
  fillCircle(ctx, 2, -2, 7.5, '#8fe9ff', INK, 2.4);
  fillEllipse(ctx, 3.4, -2, 3.2, 5.6, INK);
  fillCircle(ctx, 1.6, -5, 2.2, '#ffffff');
  // Реснички
  inkLine(ctx, -10, -14, -13, -19, INK, 2.6);
  inkLine(ctx, 0, -16, 0, -22, INK, 2.6);
  inkLine(ctx, 10, -14, 13, -19, INK, 2.6);

  // Искорки на орбите
  for (let i = 0; i < 3; i++) {
    const ang = a * 2.6 + i * 2.1 + enemy.seed;
    const sx = Math.cos(ang) * 30;
    const sy = Math.sin(ang) * 24 - 6;
    drawStar(ctx, sx, sy, 4.5, i === 1 ? '#8fe9ff' : '#ffe27a', INK, 1.8, ang);
  }
  if (casting) {
    const pulse = 0.65 + Math.sin(t * 24) * 0.35;
    drawStar(ctx, 0, -39, 11 * pulse + 4, '#ffd15c', INK, 2.8, t * 5);
  }
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  БОСС — Пожиратель Сумрака
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
//  МИНИБОССЫ — Король слизней, Костяной барон, Ледяная королева
// ─────────────────────────────────────────────────────────────────────────────

function drawSlimeKing(ctx: Ctx, enemy: Enemy, _t: number): void {
  const a = enemy.animTime;
  const squash = Math.sin(a * 4.2 + enemy.seed) * 0.045;
  const air = Math.abs(Math.sin(a * 4.2 + enemy.seed)) * 5;
  ctx.save();
  ctx.translate(0, 3 - air * 0.6);
  ctx.scale(1 - squash * 0.4, 1 + squash * 0.4);

  // Капли слизи
  fillEllipse(ctx, -32, 22, 9, 7, '#4fc75f', INK, 4, -0.4);
  fillEllipse(ctx, 31, 21, 8, 6, '#4fc75f', INK, 4, 0.4);

  // Тело
  ctx.beginPath();
  ctx.moveTo(-30, 18);
  ctx.bezierCurveTo(-37, 0, -28, -25, 0, -29);
  ctx.bezierCurveTo(28, -25, 37, 0, 30, 18);
  ctx.bezierCurveTo(22, 34, -22, 34, -30, 18);
  ctx.closePath();
  ctx.fillStyle = '#5fd46b';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5.2;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Брюхо и блики
  fillEllipse(ctx, 0, 17, 21, 11, '#c6f58c');
  highlight(ctx, -15, -9, 8, 4.5, -0.5, 0.42);
  highlight(ctx, 17, 2, 4.5, 2.5, 0.3, 0.32);
  // Королевские пятна
  fillCircle(ctx, -23, 9, 5.2, '#7c5bd6', INK, 2.6);
  fillCircle(ctx, 24, 10, 4.5, '#7c5bd6', INK, 2.6);
  fillCircle(ctx, 19, -13, 3, '#c49bff');

  // Глаза (сердитые, большие)
  drawEye(ctx, -11, -5, 7.2, 8.3, 0.4, 0.15, true);
  drawEye(ctx, 11, -5, 7.2, 8.3, 0.4, 0.15, true);

  // Огромная зубастая улыбка
  ctx.beginPath();
  ctx.moveTo(-18, 9);
  ctx.quadraticCurveTo(0, 26, 18, 9);
  ctx.quadraticCurveTo(0, 14, -18, 9);
  ctx.closePath();
  ctx.fillStyle = '#2b2545';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-18, 9);
  ctx.quadraticCurveTo(0, 26, 18, 9);
  ctx.quadraticCurveTo(0, 14, -18, 9);
  ctx.closePath();
  ctx.clip();
  fillEllipse(ctx, -9, 12, 4, 5, '#fff4d6', INK, 2);
  fillEllipse(ctx, 9, 12, 4, 5, '#fff4d6', INK, 2);
  fillEllipse(ctx, 0, 23, 4, 4, '#ff8f9f', INK, 2);
  ctx.restore();

  // Корона
  ctx.save();
  ctx.translate(0, -29 + Math.sin(a * 2.2) * 1.2);
  ctx.rotate(Math.sin(a * 1.7) * 0.05);
  ctx.beginPath();
  ctx.moveTo(-19, 5);
  ctx.lineTo(-24, -16);
  ctx.lineTo(-10, -6);
  ctx.lineTo(0, -24);
  ctx.lineTo(10, -6);
  ctx.lineTo(24, -16);
  ctx.lineTo(19, 5);
  ctx.closePath();
  ctx.fillStyle = '#ffd15c';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.8;
  ctx.lineJoin = 'round';
  ctx.stroke();
  fillRoundRect(ctx, -20, -1, 40, 9, 4, '#f59e3b', INK, 3.8);
  fillCircle(ctx, 0, 3, 3.6, '#ff5d73', INK, 2);
  fillCircle(ctx, -12, 3, 2.6, '#8fe9ff', INK, 2);
  fillCircle(ctx, 12, 3, 2.6, '#8fe9ff', INK, 2);
  ctx.restore();
  ctx.restore();
}

function drawBoneBaron(ctx: Ctx, enemy: Enemy, _t: number): void {
  const a = enemy.animTime;
  const bob = Math.sin(a * 2.4 + enemy.seed) * 2;
  ctx.save();
  ctx.translate(0, bob);

  // Рваный плащ за спиной
  ctx.beginPath();
  ctx.moveTo(-18, -14);
  ctx.quadraticCurveTo(-42, 0, -36, 36);
  ctx.lineTo(-26, 28);
  ctx.lineTo(-22, 38);
  ctx.lineTo(-10, 30);
  ctx.lineTo(0, 36);
  ctx.lineTo(12, 29);
  ctx.lineTo(24, 36);
  ctx.lineTo(34, 28);
  ctx.quadraticCurveTo(42, 2, 18, -14);
  ctx.closePath();
  ctx.fillStyle = '#5b2b5f';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#7b3f7f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-24, -2);
  ctx.quadraticCurveTo(-30, 14, -27, 27);
  ctx.moveTo(24, -2);
  ctx.quadraticCurveTo(30, 14, 26, 27);
  ctx.stroke();

  // Ноги-кости
  for (const [hx, fx] of [
    [-9, -12],
    [9, 12],
  ] as const) {
    inkLine(ctx, hx, 15, fx, 35, INK, 9.5);
    inkLine(ctx, hx, 15, fx, 35, '#e8e3d5', 4.8);
    fillEllipse(ctx, fx + 1, 37, 8, 4.5, '#d8d2c0', INK, 3.2);
  }
  // Таз
  fillRoundRect(ctx, -12, 10, 24, 11, 5, '#e8e3d5', INK, 4.2);

  // Рёбра
  fillEllipse(ctx, 0, 0, 18, 22, '#e8e3d5', INK, 5);
  ctx.strokeStyle = '#8f8879';
  ctx.lineWidth = 2.8;
  for (const ry of [-10, -2, 6]) {
    ctx.beginPath();
    ctx.arc(0, ry, 13, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
  inkLine(ctx, 0, -16, 0, 17, '#8f8879', 2.8);
  // Медальон на груди
  fillCircle(ctx, 0, 4, 6.5, '#ffd15c', INK, 2.8);
  fillCircle(ctx, 0, 4, 2.6, '#ff5d73');

  // Наплечники
  for (const side of [-1, 1] as const) {
    fillRoundRect(ctx, side * 25 - 10, -15, 20, 17, 7, '#6b4bd1', INK, 4.2);
    fillCircle(ctx, side * 25, -8, 3.4, '#ffd15c', INK, 2);
    // Шип на плече
    ctx.beginPath();
    ctx.moveTo(side * 25 - 5, -14);
    ctx.lineTo(side * 29, -25);
    ctx.lineTo(side * 25 + 5, -14);
    ctx.closePath();
    ctx.fillStyle = '#e8e3d5';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  // Левая рука (за спиной)
  inkLine(ctx, -22, -2, -31, 12, INK, 9);
  inkLine(ctx, -22, -2, -31, 12, '#e8e3d5', 4.5);

  // Череп
  fillCircle(ctx, 0, -31, 22, '#f0ead8', INK, 5);
  // Челюсть
  fillRoundRect(ctx, -12, -18, 24, 12, 5, '#f0ead8', INK, 3.8);
  inkLine(ctx, -5, -12, -5, -6, INK, 2.2);
  inkLine(ctx, 0, -12, 0, -6, INK, 2.2);
  inkLine(ctx, 5, -12, 5, -6, INK, 2.2);
  // Глазницы с огнём
  for (const sx of [-1, 1] as const) {
    fillEllipse(ctx, sx * 8.5, -33, 6.8, 7.8, '#2b2545');
    fillCircle(ctx, sx * 8.5 + 1, -33, 3, '#ffb347');
    fillCircle(ctx, sx * 8.5 + 1.6, -33, 1.5, '#ff5d73');
    fillCircle(ctx, sx * 8.5 - 0.2, -35, 1.1, '#ffffff');
  }
  // Нос
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(-3.5, -21);
  ctx.lineTo(3.5, -21);
  ctx.closePath();
  ctx.fillStyle = '#2b2545';
  ctx.fill();
  // Трещины
  inkLine(ctx, 13, -45, 9, -40, '#a8a08d', 2.2);
  inkLine(ctx, 9, -40, 13, -37, '#a8a08d', 2.2);

  // Корона барона
  ctx.save();
  ctx.translate(0, -51);
  ctx.rotate(Math.sin(a * 1.6) * 0.03);
  ctx.beginPath();
  ctx.moveTo(-18, 8);
  ctx.lineTo(-21, -10);
  ctx.lineTo(-8, -2);
  ctx.lineTo(0, -18);
  ctx.lineTo(8, -2);
  ctx.lineTo(21, -10);
  ctx.lineTo(18, 8);
  ctx.closePath();
  ctx.fillStyle = '#ffd15c';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.4;
  ctx.lineJoin = 'round';
  ctx.stroke();
  fillRoundRect(ctx, -18, 4, 36, 8, 4, '#f59e3b', INK, 3.4);
  fillCircle(ctx, 0, 8, 3.2, '#ff5d73', INK, 2);
  fillCircle(ctx, -10, 8, 2.2, '#8fe9ff', INK, 1.8);
  fillCircle(ctx, 10, 8, 2.2, '#8fe9ff', INK, 1.8);
  ctx.restore();

  // Лук в правой руке
  ctx.save();
  ctx.translate(25, -8);
  ctx.rotate(0.05);
  const aiming = enemy.miniState?.mode === 'windup' && enemy.miniState?.pending === 'volley';
  const pull = aiming ? 3 : 0;
  ctx.beginPath();
  ctx.moveTo(19, -37);
  ctx.lineTo(12 - pull, 0);
  ctx.lineTo(19, 37);
  ctx.strokeStyle = '#d9d4c9';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 41, -1.05, 1.05);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 11;
  ctx.stroke();
  ctx.strokeStyle = '#c9a36b';
  ctx.lineWidth = 5.6;
  ctx.stroke();
  // Золотые наконечники лука
  fillCircle(ctx, 21, -35, 4.5, '#ffd15c', INK, 2.4);
  fillCircle(ctx, 21, 35, 4.5, '#ffd15c', INK, 2.4);
  // Стрела
  inkLine(ctx, 10 - pull, 0, 38, 0, INK, 6);
  inkLine(ctx, 10 - pull, 0, 38, 0, '#e8e3d5', 3.2);
  drawStar(ctx, 47, 0, 9, '#fff4d6', INK, 2.4, 0);
  if (aiming) glow(ctx, 42, 0, 26, '#ffd15c', 0.45);
  ctx.restore();
  // Правая рука к луку
  inkLine(ctx, 22, -2, 25, 4, INK, 9);
  inkLine(ctx, 22, -2, 25, 4, '#e8e3d5', 4.5);
  fillCircle(ctx, 25, 4, 5, '#e8e3d5', INK, 3);
  ctx.restore();
}

function drawFrostQueen(ctx: Ctx, enemy: Enemy, t: number): void {
  const a = enemy.animTime;
  const float = Math.sin(a * 2.5 + enemy.seed) * 4;
  ctx.save();
  ctx.translate(0, float - 2);

  // Снежинки-спутницы на орбите
  for (let i = 0; i < 4; i++) {
    const ang = a * 0.9 + i * (Math.PI / 2) + enemy.seed;
    const sx = Math.cos(ang) * 44;
    const sy = -18 + Math.sin(ang) * 34;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(a * 1.4 + i);
    ctx.globalAlpha *= 0.85;
    for (let k = 0; k < 3; k++) {
      ctx.rotate(Math.PI / 3);
      inkLine(ctx, -5, 0, 5, 0, INK, 3.6);
      inkLine(ctx, -5, 0, 5, 0, '#bdf3ff', 1.8);
    }
    ctx.restore();
  }

  // Ледяная вуаль-плащ за спиной
  ctx.beginPath();
  ctx.moveTo(-14, -16);
  ctx.quadraticCurveTo(-40, -6, -36, 22);
  ctx.lineTo(-30, 16);
  ctx.lineTo(-28, 30);
  ctx.quadraticCurveTo(-16, 12, -8, 4);
  ctx.lineTo(8, 4);
  ctx.quadraticCurveTo(16, 12, 28, 30);
  ctx.lineTo(30, 16);
  ctx.lineTo(36, 22);
  ctx.quadraticCurveTo(40, -6, 14, -16);
  ctx.closePath();
  ctx.fillStyle = '#7fd3f5';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.8;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-22, -4);
  ctx.quadraticCurveTo(-28, 8, -26, 20);
  ctx.moveTo(22, -4);
  ctx.quadraticCurveTo(28, 8, 26, 20);
  ctx.strokeStyle = '#c9f5ff';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Платье-айсберг с зубчатым подолом
  ctx.beginPath();
  ctx.moveTo(-13, -12);
  ctx.quadraticCurveTo(-28, 4, -30, 20);
  ctx.lineTo(-25, 26);
  ctx.lineTo(-22, 38);
  ctx.lineTo(-12, 29);
  ctx.lineTo(-4, 40);
  ctx.lineTo(4, 29);
  ctx.lineTo(12, 40);
  ctx.lineTo(18, 27);
  ctx.lineTo(25, 35);
  ctx.lineTo(30, 20);
  ctx.quadraticCurveTo(28, 4, 13, -12);
  ctx.closePath();
  ctx.fillStyle = '#8fe0ff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Светлая центральная панель платья
  ctx.beginPath();
  ctx.moveTo(-7, -10);
  ctx.quadraticCurveTo(-16, 8, -12, 26);
  ctx.lineTo(-4, 34);
  ctx.lineTo(4, 26);
  ctx.lineTo(12, 26);
  ctx.quadraticCurveTo(16, 8, 7, -10);
  ctx.closePath();
  ctx.fillStyle = '#d7f7ff';
  ctx.fill();
  ctx.strokeStyle = '#4fb8e0';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // Узор-снежинка на подоле
  ctx.save();
  ctx.translate(0, 18);
  ctx.strokeStyle = '#4fb8e0';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 3; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(8, 0);
    ctx.stroke();
  }
  ctx.restore();
  // Пояс
  fillRoundRect(ctx, -14, -3, 28, 7, 3.5, '#e9f9ff', INK, 3.2);
  fillCircle(ctx, 0, 0.5, 4.2, '#5fe3c0', INK, 2.2);

  // Руки: левая с кристаллом, правая раскрыта
  inkLine(ctx, -13, -5, -24, 2, INK, 8);
  inkLine(ctx, -13, -5, -24, 2, '#bfefff', 4);
  inkLine(ctx, 13, -5, 22, -2, INK, 8);
  inkLine(ctx, 13, -5, 22, -2, '#bfefff', 4);
  fillCircle(ctx, 22, -2, 5, '#eefaff', INK, 3);
  // Кристалл в левой руке
  ctx.save();
  ctx.translate(-27, -2);
  const cast = enemy.miniState?.mode === 'windup';
  glow(ctx, 0, 0, cast ? 28 : 18, '#9fe9ff', cast ? 0.85 : 0.5);
  ctx.rotate(t * 1.5);
  for (let i = 0; i < 3; i++) {
    ctx.rotate(Math.PI / 3);
    inkLine(ctx, -9, 0, 9, 0, INK, 4.4);
    inkLine(ctx, -9, 0, 9, 0, '#d7f7ff', 2.2);
  }
  fillCircle(ctx, 0, 0, 4, '#ffffff', INK, 2.4);
  ctx.restore();
  fillCircle(ctx, -25, 2, 4.8, '#eefaff', INK, 3);

  // Голова и ледяные локоны
  fillEllipse(ctx, -18, -26, 8, 21, '#8fe0ff', INK, 4.2, 0.28);
  fillEllipse(ctx, 18, -26, 8, 21, '#8fe0ff', INK, 4.2, -0.28);
  fillCircle(ctx, 0, -29, 19.5, '#eefaff', INK, 4.8);
  highlight(ctx, -8, -40, 6, 3, -0.4, 0.6);

  // Глаза (голубые, с поволокой)
  for (const sx of [-1, 1] as const) {
    fillEllipse(ctx, sx * 7.4, -30, 5.2, 6.2, '#ffffff', INK, 3.2);
    fillEllipse(ctx, sx * 7.4 + 0.9, -30, 3.1, 4.4, '#3fc9ee');
    fillEllipse(ctx, sx * 7.4 + 1.1, -30, 1.4, 3.8, '#152745');
    fillCircle(ctx, sx * 7.4 - 0.3, -32.4, 1.3, '#ffffff');
    // Стрелки
    inkLine(ctx, sx * 11.6, -34.6, sx * 15.4, -37.2, INK, 2.6);
    inkLine(ctx, sx * 4.2, -36.8, sx * 6.4, -38.8, INK, 2.2);
  }
  inkLine(ctx, -12, -38, -5, -39.5, '#2f5d82', 2.4);
  inkLine(ctx, 12, -38, 5, -39.5, '#2f5d82', 2.4);
  // Губы-льдинки
  ctx.beginPath();
  ctx.moveTo(-4.5, -20);
  ctx.quadraticCurveTo(0, -22.4, 4.5, -20);
  ctx.quadraticCurveTo(0, -15.8, -4.5, -20);
  ctx.closePath();
  ctx.fillStyle = '#5fa9e6';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  // Румянец-иней
  ctx.globalAlpha *= 0.45;
  fillEllipse(ctx, -13, -23, 3.6, 2.2, '#9fe9ff');
  fillEllipse(ctx, 13, -23, 3.6, 2.2, '#9fe9ff');

  // Ледяная тиара
  ctx.save();
  ctx.translate(0, -40);
  ctx.rotate(Math.sin(a * 1.5) * 0.025);
  ctx.beginPath();
  ctx.moveTo(-16, 1);
  ctx.lineTo(-20, -20);
  ctx.lineTo(-9, -8);
  ctx.lineTo(0, -26);
  ctx.lineTo(9, -8);
  ctx.lineTo(20, -20);
  ctx.lineTo(16, 1);
  ctx.closePath();
  ctx.fillStyle = '#d7f7ff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.4;
  ctx.lineJoin = 'round';
  ctx.stroke();
  fillRoundRect(ctx, -16, -2, 32, 7, 3.5, '#8fe0ff', INK, 3.2);
  fillCircle(ctx, 0, 1, 3.6, '#ffd15c', INK, 2.2);
  fillCircle(ctx, -9, 1, 2.4, '#ffffff', INK, 1.8);
  fillCircle(ctx, 9, 1, 2.4, '#ffffff', INK, 1.8);
  drawStar(ctx, 0, -16, 4.5, '#ffe27a', INK, 1.8, 0);
  ctx.restore();
  ctx.restore();
}

function drawBoss(ctx: Ctx, enemy: Enemy, t: number, runTime: number): void {
  const a = enemy.animTime;
  const phase2 = enemy.boss?.phase === 2;
  const mode = enemy.boss?.mode ?? 'idle';
  const intro = mode === 'intro';
  const eyeColor = phase2 ? '#ff5d73' : '#ffd15c';
  const glowColor = phase2 ? '#ff5d73' : '#b18cff';
  const float = Math.sin(a * 2.2) * 6;
  const r = enemy.radius / 62;
  ctx.save();
  ctx.scale(r, r);

  // Аура тьмы
  ctx.save();
  ctx.globalAlpha *= intro ? 0.4 : 0.75;
  const pulse = 0.75 + Math.sin(t * 2.6) * 0.25;
  glow(ctx, 0, 10, 150 * pulse, phase2 ? '#ff5d73' : '#7b4bd1', 0.35);
  ctx.restore();

  ctx.translate(0, float - 4);

  // Плащ-тень с рваными краями
  ctx.beginPath();
  ctx.moveTo(0, -88);
  ctx.bezierCurveTo(52, -86, 88, -42, 78, 12);
  ctx.quadraticCurveTo(92, 52, 70, 96);
  ctx.quadraticCurveTo(54, 78, 42, 102);
  ctx.quadraticCurveTo(24, 84, 10, 108);
  ctx.quadraticCurveTo(-8, 86, -24, 104);
  ctx.quadraticCurveTo(-42, 80, -58, 100);
  ctx.quadraticCurveTo(-86, 68, -74, 22);
  ctx.bezierCurveTo(-92, -38, -52, -86, 0, -88);
  ctx.closePath();
  ctx.fillStyle = '#2c1b56';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Внутренний свет плаща
  ctx.beginPath();
  ctx.moveTo(0, -72);
  ctx.bezierCurveTo(38, -70, 64, -34, 58, 12);
  ctx.quadraticCurveTo(52, 58, 0, 84);
  ctx.quadraticCurveTo(-52, 58, -58, 12);
  ctx.bezierCurveTo(-64, -34, -38, -70, 0, -72);
  ctx.closePath();
  ctx.fillStyle = phase2 ? '#4b1a5c' : '#3a2674';
  ctx.fill();

  // Звёзды на плаще
  for (const [sx, sy, sr, col] of [
    [-48, 44, 5, '#b18cff'],
    [46, 30, 4.5, '#8fe9ff'],
    [-34, 76, 3.8, '#ffd15c'],
    [36, 74, 4.4, '#ff8fc7'],
    [60, 58, 3.2, '#ffe27a'],
    [-62, 18, 3.2, '#8fe9ff'],
  ] as const) {
    drawStar(ctx, sx, sy, sr, col, undefined, 0, t * 0.6 + sx);
  }

  // Галактика-сердце
  ctx.save();
  ctx.translate(0, 40);
  ctx.rotate(t * 0.5);
  fillEllipse(ctx, 0, 0, 38, 26, '#150f32', INK, 5);
  ctx.strokeStyle = glowColor;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.rotate((Math.PI * 2) / 3);
    ctx.beginPath();
    ctx.arc(8, 0, 21, 0.4, 2.6);
    ctx.stroke();
  }
  fillCircle(ctx, 0, 0, 9, phase2 ? '#ff8fa3' : '#ffe27a');
  fillCircle(ctx, 0, 0, 4.5, '#ffffff');
  ctx.restore();

  // Когтистые руки
  const leftLift = mode === 'windup' || mode === 'burst' || mode === 'spiral' ? -18 - Math.sin(t * 8) * 4 : Math.sin(a * 2.1) * 5;
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.translate(72, 16 + leftLift);
    ctx.rotate(-0.5);
    // плечо-рукав
    fillEllipse(ctx, -8, -6, 24, 16, '#2c1b56', INK, 6, 0.3);
    // когти
    for (const [fx, fy, fr] of [
      [10, -8, -0.5],
      [14, 2, 0],
      [10, 12, 0.5],
    ] as const) {
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(fr);
      ctx.beginPath();
      ctx.moveTo(-4, -6);
      ctx.quadraticCurveTo(18, -4, 26, 2);
      ctx.quadraticCurveTo(14, 5, -4, 6);
      ctx.closePath();
      ctx.fillStyle = phase2 ? '#6b2a7c' : '#4a3390';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // Боковые рога
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(side * 30, -60);
    ctx.quadraticCurveTo(side * 62, -88, side * 64, -126);
    ctx.quadraticCurveTo(side * 40, -100, side * 16, -78);
    ctx.closePath();
    ctx.fillStyle = '#6b4aa8';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 26, -66);
    ctx.quadraticCurveTo(side * 48, -86, side * 54, -108);
    ctx.strokeStyle = '#9b7bdc';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Голова
  fillCircle(ctx, 0, -30, 47, '#3a2470', INK, 7);
  // Лицо-маска
  ctx.beginPath();
  ctx.moveTo(-34, -44);
  ctx.quadraticCurveTo(0, -68, 34, -44);
  ctx.quadraticCurveTo(38, -8, 0, 6);
  ctx.quadraticCurveTo(-38, -8, -34, -44);
  ctx.closePath();
  ctx.fillStyle = '#221443';
  ctx.fill();
  ctx.strokeStyle = '#150e2c';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Третий глаз (на лбу)
  ctx.save();
  ctx.translate(0, -52);
  drawEye(ctx, 0, 0, 6.5, 9.5, 0, 0, false, '#150e2c');
  fillEllipse(ctx, 0, 0, 3, 6.5, eyeColor);
  fillEllipse(ctx, 0, 0, 1.2, 5.2, INK);
  ctx.restore();

  // Два больших глаза
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.translate(side * 19, -30);
    ctx.rotate(side * 0.16);
    ctx.beginPath();
    ctx.moveTo(side * -13, -3);
    ctx.quadraticCurveTo(0, -13, side * 13, -1);
    ctx.quadraticCurveTo(0, 10, side * -13, -3);
    ctx.closePath();
    ctx.fillStyle = '#fff4d6';
    ctx.fill();
    ctx.strokeStyle = '#150e2c';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    fillEllipse(ctx, side * 2, -1, 4.2, 7, eyeColor);
    fillEllipse(ctx, side * 2, -1, 1.7, 6, INK);
    fillCircle(ctx, side * 0.5, -4, 1.7, '#ffffff');
    ctx.restore();
  }
  // Сердитые брови
  inkLine(ctx, -34, -46, -9, -38, '#150e2c', 5.5);
  inkLine(ctx, 34, -46, 9, -38, '#150e2c', 5.5);

  // Пасть с зубами
  ctx.beginPath();
  ctx.moveTo(-25, -10);
  ctx.quadraticCurveTo(0, 4, 25, -10);
  ctx.quadraticCurveTo(14, 12, 0, 14);
  ctx.quadraticCurveTo(-14, 12, -25, -10);
  ctx.closePath();
  ctx.fillStyle = '#120c26';
  ctx.fill();
  ctx.strokeStyle = '#150e2c';
  ctx.lineWidth = 4;
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const tx = -19 + i * 7.5;
    const ty = -5 + Math.sin((i / 5) * Math.PI) * 5;
    ctx.beginPath();
    ctx.moveTo(tx - 3, ty);
    ctx.lineTo(tx, ty + 7);
    ctx.lineTo(tx + 3, ty + 0.5);
    ctx.closePath();
    ctx.fillStyle = '#fff4d6';
    ctx.fill();
    ctx.strokeStyle = '#150e2c';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Парящая корона
  const crownY = -104 + Math.sin(t * 2.4) * 3;
  ctx.save();
  ctx.translate(0, crownY);
  ctx.rotate(Math.sin(t * 1.3) * 0.04);
  glow(ctx, 0, 0, 46, '#ffd15c', phase2 ? 0.55 : 0.3);
  ctx.beginPath();
  ctx.moveTo(-32, 16);
  ctx.lineTo(-38, -10);
  ctx.lineTo(-20, 2);
  ctx.lineTo(-16, -20);
  ctx.lineTo(0, -2);
  ctx.lineTo(16, -20);
  ctx.lineTo(20, 2);
  ctx.lineTo(38, -10);
  ctx.lineTo(32, 16);
  ctx.closePath();
  ctx.fillStyle = '#ffd15c';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  fillRoundRect(ctx, -33, 10, 66, 10, 5, '#f2a33c', INK, 4);
  fillCircle(ctx, 0, 15, 4, '#ff5d73', INK, 2);
  fillCircle(ctx, -19, 15, 3.2, '#8fe9ff', INK, 2);
  fillCircle(ctx, 19, 15, 3.2, '#8fe9ff', INK, 2);
  drawStar(ctx, 0, -20, 7, phase2 ? '#ff8fa3' : '#fff4d6', INK, 2.4, 0);
  ctx.restore();

  // Глаза-искры при ярости/касте
  if (phase2 || mode === 'windup' || mode === 'burst' || mode === 'spiral') {
    ctx.save();
    ctx.globalAlpha *= 0.55 + Math.sin(t * 10) * 0.25;
    fillCircle(ctx, -19, -31, 9, eyeColor);
    fillCircle(ctx, 19, -31, 9, eyeColor);
    fillCircle(ctx, 0, -52, 7, eyeColor);
    ctx.restore();
  }

  // Вспышка урона
  if (enemy.hitFlash > 0) {
    ctx.globalAlpha = Math.min(0.4, enemy.hitFlash * 2);
    fillCircle(ctx, 0, -8, 92, '#ffffff');
  }
  // Заморозка
  if (runTime < enemy.slowUntil) {
    ctx.globalAlpha = 0.5;
    fillEllipse(ctx, 0, 100, 76, 20, '#9fe9ff');
  }
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  Портреты для бестиария
// ─────────────────────────────────────────────────────────────────────────────

export function drawEnemyPortrait(
  canvas: HTMLCanvasElement,
  kind: AnyEnemyKind,
  time: number,
  dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1),
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.clientWidth || 180;
  const h = canvas.clientHeight || 180;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const def = getEnemyDef(kind);
  const dummy: Enemy = {
    id: -1,
    kind,
    x: 0,
    y: 0,
    radius: def.radius,
    hp: 1,
    maxHp: 1,
    speed: def.speed,
    damage: def.damage,
    baseDamage: def.damage,
    xp: def.xp,
    facing: 0,
    animTime: time,
    state: kind === 'crow' ? 'summon' : kind === 'bomber' ? 'fuse' : kind === 'pumpkin' ? 'chase' : 'chase',
    timer: 1,
    attackCd: 0,
    hitFlash: 0,
    slowUntil: 0,
    slowFactor: 1,
    stunUntil: 0,
    knockVx: 0,
    knockVy: 0,
    mini: false,
    summoned: false,
    intangible: false,
    shieldUp: kind === 'pumpkin',
    telegraph: 0,
    seed: 1.3,
    isBoss: kind === 'boss',
    isMiniboss: kind === 'slime_king' || kind === 'bone_baron' || kind === 'frost_queen',
    hpScale: 1,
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
  if (kind === 'boss') {
    dummy.boss = {
      phase: 2,
      mode: 'idle',
      modeTimer: 0,
      attackIndex: 0,
      chargeX: 0,
      chargeY: 0,
      burstLeft: 0,
      burstAngle: 0,
      spiralLeft: 0,
      spiralAngle: 0,
      summonCooldown: 0,
      loop: 1,
      enragedShown: false,
      pending: null,
    };
  }
  const isMiniArt = kind === 'slime_king' || kind === 'bone_baron' || kind === 'frost_queen';
  const artScale = isMiniArt ? def.radius / 20 : 1;
  const baseSize = kind === 'boss' ? 232 : isMiniArt ? 134 * artScale : 126;
  const offsetBase = kind === 'boss' ? 6 : isMiniArt ? 18 * artScale : 18;
  const fill = Math.min((w - 8) / baseSize, (h - 8) / (baseSize * 0.92));
  ctx.save();
  ctx.translate(w / 2, h / 2 + offsetBase * fill);
  ctx.scale(fill, fill);
  // Мягкий подиум-тень
  ctx.save();
  ctx.globalAlpha = 0.25;
  fillEllipse(ctx, 0, kind === 'boss' ? 110 : 36, kind === 'boss' ? 78 : 30, kind === 'boss' ? 22 : 10, '#0a0a25');
  ctx.restore();
  drawEnemyArt(ctx, dummy, time, time % 100);
  ctx.restore();
}
