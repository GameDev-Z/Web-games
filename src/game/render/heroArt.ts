import { COLORS } from '../constants';
import type { HeroId } from '../types';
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
} from './primitives';

export interface HeroArtOptions {
  /** Время анимации в секундах */
  time: number;
  /** Двигается ли герой (для бега/подпрыгивания) */
  moving?: boolean;
  /** Направление взгляда/разворота: 1 — вправо, -1 — влево */
  flip?: number;
  /** 0..1 — вспышка атаки (подсветка оружия) */
  attackFlash?: number;
  /** 0..1 — вспышка получения урона */
  hurtFlash?: number;
  /** Вспомогательная прозрачность (неуязвимость, рывок) */
  ghost?: number;
}

const INK = COLORS.ink;

/**
 * Рисует мультяшного героя в локальных координатах (центр туловища ≈ 0,0;
 * ноги на y ≈ +38). Все герои — оригинальные векторные персонажи.
 */
export function drawHeroArt(ctx: Ctx, heroId: HeroId, opts: HeroArtOptions): void {
  const moving = opts.moving ?? false;
  const flip = opts.flip ?? 1;
  const t = opts.time;
  const flash = opts.attackFlash ?? 0;
  const bob = moving ? -Math.abs(Math.sin(t * 11)) * 5 : Math.sin(t * 2.4) * 1.5;
  const tilt = moving ? Math.sin(t * 11) * 0.04 : Math.sin(t * 2.1) * 0.015;
  const shadowScale = 1 - Math.max(0, -bob) * 0.035;

  ctx.save();
  if (opts.ghost !== undefined) ctx.globalAlpha *= opts.ghost;

  // Тень на земле
  ctx.save();
  ctx.globalAlpha *= 0.3;
  fillEllipse(ctx, 0, 42, 31 * shadowScale, 10 * shadowScale, '#0a0a25');
  ctx.restore();

  ctx.translate(0, bob);
  ctx.rotate(tilt);
  ctx.scale(flip, 1);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (heroId) {
    case 'iskra':
      drawIskra(ctx, t, moving, flash);
      break;
    case 'bum':
      drawBum(ctx, t, moving, flash);
      break;
    case 'vyuga':
      drawVyuga(ctx, t, moving, flash);
      break;
    case 'klyk':
      drawKlyk(ctx, t, moving, flash);
      break;
    case 'molfar':
      drawMolfar(ctx, t, moving, flash);
      break;
  }

  // Вспышка урона
  if ((opts.hurtFlash ?? 0) > 0) {
    ctx.globalAlpha *= Math.min(0.55, (opts.hurtFlash ?? 0) * 1.6);
    fillEllipse(ctx, 0, -8, 34, 52, '#ffffff');
  }
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
//  ИСКРА — девочка-стрелок с пламенными волосами, бирюзовым шарфом и звездолётом
// ─────────────────────────────────────────────────────────────────────────────

function drawIskra(ctx: Ctx, t: number, moving: boolean, flash: number): void {
  const sway = Math.sin(t * (moving ? 10 : 2.5)) * 5;

  // Хвост-косичка сзади
  ctx.save();
  ctx.translate(-23, -30);
  ctx.rotate(-0.35 + Math.sin(t * (moving ? 9 : 2.2)) * 0.08);
  fillEllipse(ctx, -15, 2, 17, 12, '#ff8a3d', INK, 5, -0.5);
  fillEllipse(ctx, -30, 8, 12, 9, '#ffb347', INK, 5, -0.2);
  highlight(ctx, -16, -1, 8, 4, -0.6, 0.45);
  ctx.restore();

  // Ноги-сапожки
  const step = moving ? Math.sin(t * 11) * 5 : 0;
  fillRoundRect(ctx, -15, 26 + Math.max(0, step) * 0.3, 13, 17, 6, '#3a3a6a', INK, 4);
  fillRoundRect(ctx, 3, 26 + Math.max(0, -step) * 0.3, 13, 17, 6, '#3a3a6a', INK, 4);
  fillRoundRect(ctx, -16, 37, 16, 8, 4, '#ff6b6b', INK, 3.5);
  fillRoundRect(ctx, 3, 37, 16, 8, 4, '#ff6b6b', INK, 3.5);

  // Плащ-накидка за спиной (бирюзовая, развевается)
  ctx.beginPath();
  ctx.moveTo(-17, -6);
  ctx.quadraticCurveTo(-42 - sway * 0.4, 6, -43 - sway, 30);
  ctx.quadraticCurveTo(-28, 25, -24, 30);
  ctx.quadraticCurveTo(-12, 22, 14, 28);
  ctx.lineTo(17, -6);
  ctx.closePath();
  ctx.fillStyle = '#35b8a6';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.5;
  ctx.stroke();
  // Полоска на плаще
  ctx.beginPath();
  ctx.moveTo(-14, 2);
  ctx.quadraticCurveTo(-28, 8, -34 - sway * 0.7, 22);
  ctx.strokeStyle = '#8ff4dd';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Туловище: жёлтая курточка
  fillRoundRect(ctx, -19, -11, 38, 42, 15, '#ffd15c', INK, 4.5);
  // Пояс
  fillRoundRect(ctx, -19, 15, 38, 9, 4, '#8a5a3c', INK, 3.5);
  fillRoundRect(ctx, -12, 16, 10, 7, 2, '#ffe9a6', INK, 2.5);
  // Пуговицы
  fillCircle(ctx, 3, 0, 2.7, '#8a5a3c');
  fillCircle(ctx, 3, 8, 2.7, '#8a5a3c');
  highlight(ctx, -8, -3, 6, 11, -0.15, 0.25);

  // Шарф
  ctx.beginPath();
  ctx.moveTo(-20, -14);
  ctx.quadraticCurveTo(0, -6, 20, -14);
  ctx.lineTo(20, -4);
  ctx.quadraticCurveTo(0, 4, -20, -4);
  ctx.closePath();
  ctx.fillStyle = '#5fe3c0';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();
  // Хвостик шарфа
  ctx.beginPath();
  ctx.moveTo(-14, -8);
  ctx.quadraticCurveTo(-34, -2 + sway * 0.5, -39 - sway, 16);
  ctx.lineTo(-29 - sway, 20);
  ctx.quadraticCurveTo(-22, 7, -8, -1);
  ctx.closePath();
  ctx.fillStyle = '#4fd4b8';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Голова
  fillCircle(ctx, 0, -32, 25, '#ffe1c2', INK, 4.8);
  // Румянец
  ctx.save();
  ctx.globalAlpha *= 0.55;
  fillEllipse(ctx, -14, -25, 6, 4, '#ff8f8f');
  fillEllipse(ctx, 15, -25, 6, 4, '#ff8f8f');
  ctx.restore();

  // Волосы: огненная чёлка и объём
  ctx.beginPath();
  ctx.moveTo(-26, -32);
  ctx.quadraticCurveTo(-30, -62, 2, -61);
  ctx.quadraticCurveTo(30, -62, 29, -33);
  ctx.quadraticCurveTo(24, -44, 16, -46);
  ctx.quadraticCurveTo(12, -36, 5, -42);
  ctx.quadraticCurveTo(-2, -33, -8, -43);
  ctx.quadraticCurveTo(-16, -36, -19, -43);
  ctx.quadraticCurveTo(-22, -38, -26, -32);
  ctx.closePath();
  ctx.fillStyle = '#ff8a3d';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.5;
  ctx.stroke();
  // Пряди-блики
  ctx.beginPath();
  ctx.moveTo(-17, -50);
  ctx.quadraticCurveTo(-8, -58, 3, -57);
  ctx.strokeStyle = '#ffc15e';
  ctx.lineWidth = 5;
  ctx.stroke();
  // Звёздочка-заколка
  drawStar(ctx, 18, -50, 8.5, '#ffe27a', INK, 2.5, 0.2);

  // Глаза
  drawEye(ctx, -9, -31, 6.3, 7.6, 0.55, 0.15, false, INK);
  drawEye(ctx, 10, -31, 6.3, 7.6, 0.55, 0.15, false, INK);
  // Бровки
  inkLine(ctx, -14, -41, -5, -42, '#8a4a2b', 2.6);
  inkLine(ctx, 6, -42, 15, -41, '#8a4a2b', 2.6);
  // Улыбка
  drawArcStroke(ctx, 1, -24, 6.5, 0.15, Math.PI - 0.15, INK, 2.8);
  // Веснушки
  fillCircle(ctx, -14, -22, 1.3, '#d9824f');
  fillCircle(ctx, -10, -20, 1.2, '#d9824f');
  fillCircle(ctx, 14, -22, 1.3, '#d9824f');

  // Звездолёт (правая рука)
  ctx.save();
  ctx.translate(22, 0);
  ctx.rotate(-0.12 - flash * 0.2);
  // рука
  fillCircle(ctx, 0, 2, 8.5, '#ffe1c2', INK, 4);
  // корпус
  fillRoundRect(ctx, 2, -6, 37, 15, 7, '#49cdb4', INK, 4);
  fillRoundRect(ctx, 9, -2, 16, 6, 3, '#a5f7e6');
  // дуло-звезда
  fillCircle(ctx, 41, 1.5, 11, '#ffd15c', INK, 4);
  drawStar(ctx, 41, 1.5, 6.5, '#ff8a3d', INK, 2, 0.25);
  // рукоять
  fillRoundRect(ctx, 9, 8, 10, 12, 4, '#3a3a6a', INK, 3.5);
  ctx.restore();
  if (flash > 0) {
    glow(ctx, 67, -2, 36, '#ffe27a', 0.8 * flash);
    drawStar(ctx, 67, -2, 14 * flash + 5, '#fff6c9', '#ffb347', 3, t * 8);
  }
  // Левая рука
  fillCircle(ctx, -21, 5, 8, '#ffe1c2', INK, 4);
}

// ─────────────────────────────────────────────────────────────────────────────
//  БУМ — круглый медведь-подрывник в жёлтой каске с лампой и бомбой
// ─────────────────────────────────────────────────────────────────────────────

function drawBum(ctx: Ctx, t: number, moving: boolean, flash: number): void {
  const step = moving ? Math.sin(t * 8) * 4 : 0;

  // Ноги
  fillEllipse(ctx, -17, 37 + Math.max(0, step) * 0.4, 13, 9, '#8a563b', INK, 4.5);
  fillEllipse(ctx, 17, 37 + Math.max(0, -step) * 0.4, 13, 9, '#8a563b', INK, 4.5);
  // Ступни-подушечки
  fillEllipse(ctx, -17, 39, 6, 3.5, '#d9a47b');
  fillEllipse(ctx, 17, 39, 6, 3.5, '#d9a47b');

  // Уши
  fillCircle(ctx, -23, -54, 12, '#a8673f', INK, 4.5);
  fillCircle(ctx, -23, -54, 6, '#e0a279');
  fillCircle(ctx, 23, -54, 12, '#a8673f', INK, 4.5);
  fillCircle(ctx, 23, -54, 6, '#e0a279');

  // Тело — груша
  ctx.beginPath();
  ctx.moveTo(-22, -18);
  ctx.quadraticCurveTo(-42, 4, -34, 28);
  ctx.quadraticCurveTo(-26, 42, 0, 41);
  ctx.quadraticCurveTo(26, 42, 34, 28);
  ctx.quadraticCurveTo(42, 4, 22, -18);
  ctx.closePath();
  ctx.fillStyle = '#a8673f';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.stroke();
  // Живот
  fillEllipse(ctx, 0, 16, 21, 21, '#e0b089', INK, 3.5);
  highlight(ctx, -22, 5, 6, 14, 0.3, 0.18);

  // Ремень с динамитом через плечо
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-20, -12);
  ctx.quadraticCurveTo(2, 8, 26, 28);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 13;
  ctx.stroke();
  ctx.strokeStyle = '#ff6b6b';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.restore();
  // Динамитные шашки на ремне
  for (const [dx, dy, a] of [
    [-4, 1, 0.7],
    [10, 14, 0.7],
  ] as const) {
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(a);
    fillRoundRect(ctx, -5, -11, 10, 21, 3, '#e84a5f', INK, 3);
    inkLine(ctx, -5, -5, 5, -5, '#ffe27a', 2.5);
    inkLine(ctx, 0, -11, 4, -18, INK, 2.5);
    ctx.restore();
  }

  // Голова
  fillCircle(ctx, 0, -34, 28, '#a8673f', INK, 5);
  // Морда
  fillEllipse(ctx, 0, -24, 16, 12, '#f0c7a2', INK, 3.8);
  fillEllipse(ctx, 0, -29, 7, 5, '#2e2233', INK, 2.5);
  highlight(ctx, -2, -31, 2.5, 1.5, 0, 0.7);
  drawArcStroke(ctx, 0, -23, 7, 0.15, Math.PI - 0.15, INK, 2.8);
  // Глаза
  drawEye(ctx, -11, -38, 4.6, 5.6, 0.45, 0.1, false, INK);
  drawEye(ctx, 11, -38, 4.6, 5.6, 0.45, 0.1, false, INK);
  // Брови-щепки
  inkLine(ctx, -17, -45, -7, -47, '#5b3927', 3);
  inkLine(ctx, 7, -47, 17, -45, '#5b3927', 3);

  // Каска
  ctx.beginPath();
  ctx.arc(0, -45, 27, Math.PI, Math.PI * 2);
  ctx.quadraticCurveTo(27, -42, 31, -40);
  ctx.quadraticCurveTo(30, -36, 22, -38);
  ctx.lineTo(-22, -38);
  ctx.quadraticCurveTo(-30, -36, -31, -40);
  ctx.quadraticCurveTo(-27, -42, -27, -45);
  ctx.closePath();
  ctx.fillStyle = '#ffd15c';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.stroke();
  // Блик каски
  ctx.beginPath();
  ctx.arc(0, -46, 18, Math.PI * 1.1, Math.PI * 1.48);
  ctx.strokeStyle = '#fff2b0';
  ctx.lineWidth = 5;
  ctx.stroke();
  // Лампа на каске
  fillRoundRect(ctx, -9, -58, 18, 13, 5, '#fff4d6', INK, 3.5);
  fillRoundRect(ctx, -5, -55, 10, 7, 2.5, '#ffe27a');
  glow(ctx, 0, -52, 42 + flash * 18, '#fff0a0', 0.5 + flash * 0.4);

  // Бомба в левой руке (справа на экране)
  ctx.save();
  ctx.translate(38, 8);
  ctx.rotate(Math.sin(t * 2) * 0.06 + flash * 0.15);
  fillCircle(ctx, 0, 0, 16, '#34345e', INK, 4.5);
  highlight(ctx, -5, -6, 5, 3.5, -0.5, 0.4);
  // фитиль
  ctx.beginPath();
  ctx.moveTo(4, -14);
  ctx.quadraticCurveTo(10, -24, 15, -21);
  ctx.strokeStyle = '#c9a36b';
  ctx.lineWidth = 4;
  ctx.stroke();
  const spark = 0.7 + Math.sin(t * 16) * 0.3;
  glow(ctx, 16, -22, 16, '#ffb347', 0.9);
  drawStar(ctx, 16, -22, 5 + spark * 3 + flash * 4, '#ffe27a', '#ff8a3d', 2, t * 6);
  ctx.restore();
  // Рука-лапа поверх бомбы
  fillCircle(ctx, 31, 3, 8.5, '#a8673f', INK, 4);
  // Вторая лапа
  fillCircle(ctx, -31, 6, 8.5, '#a8673f', INK, 4);

  if (flash > 0) {
    glow(ctx, 12, -20, 45, '#ffd15c', 0.35 * flash);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  ВЬЮГА — лиса-морозница в сиреневой шубке с ледяным посохом
// ─────────────────────────────────────────────────────────────────────────────

function drawVyuga(ctx: Ctx, t: number, moving: boolean, flash: number): void {
  const sway = Math.sin(t * (moving ? 9 : 2.2)) * 6;

  // Пушистый хвост
  ctx.save();
  ctx.translate(-22, 10);
  ctx.rotate(0.25 + Math.sin(t * (moving ? 8 : 2)) * 0.1);
  ctx.beginPath();
  ctx.moveTo(4, 6);
  ctx.quadraticCurveTo(-30, 22, -46, -8);
  ctx.quadraticCurveTo(-54, -28, -36, -32);
  ctx.quadraticCurveTo(-30, -15, -18, -8);
  ctx.quadraticCurveTo(-8, -10, 4, 6);
  ctx.closePath();
  ctx.fillStyle = '#e9f7ff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.stroke();
  // Сиреневый кончик
  ctx.beginPath();
  ctx.moveTo(-45, -8);
  ctx.quadraticCurveTo(-54, -28, -36, -32);
  ctx.quadraticCurveTo(-33, -22, -30, -16);
  ctx.quadraticCurveTo(-37, -11, -45, -8);
  ctx.closePath();
  ctx.fillStyle = '#a79bff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.5;
  ctx.stroke();
  highlight(ctx, -28, 4, 12, 5, -0.5, 0.5);
  ctx.restore();

  // Лапки-сапожки
  const step = moving ? Math.sin(t * 11) * 4 : 0;
  fillRoundRect(ctx, -14, 27 + Math.max(0, step) * 0.3, 12, 16, 6, '#6f6bd6', INK, 4);
  fillRoundRect(ctx, 3, 27 + Math.max(0, -step) * 0.3, 12, 16, 6, '#6f6bd6', INK, 4);
  fillRoundRect(ctx, -15, 37, 15, 7, 3.5, '#a79bff', INK, 3.2);
  fillRoundRect(ctx, 3, 37, 15, 7, 3.5, '#a79bff', INK, 3.2);

  // Шубка
  ctx.beginPath();
  ctx.moveTo(-18, -10);
  ctx.quadraticCurveTo(-26, 8, -20, 30);
  ctx.quadraticCurveTo(0, 36, 20, 30);
  ctx.quadraticCurveTo(26, 8, 18, -10);
  ctx.closePath();
  ctx.fillStyle = '#8d8bff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.8;
  ctx.stroke();
  // Меховая опушка
  ctx.beginPath();
  ctx.moveTo(-19, 22);
  ctx.quadraticCurveTo(0, 29, 19, 22);
  ctx.lineTo(20, 31);
  ctx.quadraticCurveTo(0, 38, -20, 31);
  ctx.closePath();
  ctx.fillStyle = '#f4fbff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  ctx.stroke();
  // Снежинка на груди
  ctx.save();
  ctx.translate(0, 8);
  ctx.strokeStyle = '#5fe3c0';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(7, 0);
    ctx.stroke();
  }
  ctx.restore();
  fillRoundRect(ctx, -3, 3, 6, 10, 2, '#ffd15c', INK, 2.5);

  // Голова
  fillCircle(ctx, 0, -29, 24, '#eef9ff', INK, 4.8);

  // Уши
  ctx.beginPath();
  ctx.moveTo(-21, -42);
  ctx.lineTo(-23, -68);
  ctx.quadraticCurveTo(-8, -58, -5, -49);
  ctx.closePath();
  ctx.fillStyle = '#eef9ff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-18, -45);
  ctx.lineTo(-19, -60);
  ctx.lineTo(-10, -52);
  ctx.closePath();
  ctx.fillStyle = '#b9a9ff';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(21, -42);
  ctx.lineTo(23, -68);
  ctx.quadraticCurveTo(8, -58, 5, -49);
  ctx.closePath();
  ctx.fillStyle = '#eef9ff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(18, -45);
  ctx.lineTo(19, -60);
  ctx.lineTo(10, -52);
  ctx.closePath();
  ctx.fillStyle = '#b9a9ff';
  ctx.fill();

  // Щёчки-пушинки
  ctx.beginPath();
  ctx.moveTo(-23, -27);
  ctx.lineTo(-33, -21);
  ctx.lineTo(-24, -17);
  ctx.closePath();
  ctx.fillStyle = '#eef9ff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(23, -27);
  ctx.lineTo(33, -21);
  ctx.lineTo(24, -17);
  ctx.closePath();
  ctx.fillStyle = '#eef9ff';
  ctx.fill();
  ctx.stroke();

  // Мордочка
  fillEllipse(ctx, 0, -21, 12, 9, '#ffffff', INK, 3);
  fillEllipse(ctx, 0, -24, 4.5, 3.5, '#2b2545', INK, 2);
  drawArcStroke(ctx, 0, -21, 4.5, 0.2, Math.PI - 0.2, INK, 2.4);
  // Глаза (бирюзовые)
  for (const sx of [-1, 1] as const) {
    fillEllipse(ctx, sx * 10, -31, 5.6, 6.8, '#ffffff', INK, 3.4);
    fillEllipse(ctx, sx * 10 + 1.6, -31, 3.4, 4.8, '#35c9d8');
    fillCircle(ctx, sx * 10 + 1.6, -31, 1.8, INK);
    fillCircle(ctx, sx * 10 + 0.6, -33, 1.4, '#ffffff');
  }
  inkLine(ctx, -15, -40, -6, -41, INK, 2.6);
  inkLine(ctx, 6, -41, 15, -40, INK, 2.6);
  // Ледяной узор на лбу
  ctx.strokeStyle = '#7fd7ff';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, -50);
  ctx.lineTo(0, -43);
  ctx.moveTo(-4, -47);
  ctx.lineTo(4, -45);
  ctx.moveTo(4, -47);
  ctx.lineTo(-4, -45);
  ctx.stroke();

  // Сиреневый шарф
  ctx.beginPath();
  ctx.moveTo(-18, -13);
  ctx.quadraticCurveTo(0, -4, 18, -13);
  ctx.lineTo(17, -3);
  ctx.quadraticCurveTo(0, 5, -17, -3);
  ctx.closePath();
  ctx.fillStyle = '#a79bff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Посох со снежинкой
  ctx.save();
  ctx.translate(26, 2);
  ctx.rotate(0.14 + flash * 0.16);
  fillRoundRect(ctx, -4, -58, 8, 90, 4, '#6b5ac9', INK, 4);
  fillRoundRect(ctx, -5.5, -14, 11, 9, 3, '#ffd15c', INK, 3);
  fillRoundRect(ctx, -5.5, 10, 11, 9, 3, '#ffd15c', INK, 3);
  // снежинка-навершие
  const gy = -64;
  glow(ctx, 0, gy, 34 + flash * 20, '#9fe9ff', 0.55 + flash * 0.4);
  ctx.save();
  ctx.translate(0, gy);
  ctx.rotate(t * 1.2);
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    inkLine(ctx, 0, 0, 0, -15, INK, 7);
    inkLine(ctx, 0, 0, 0, -15, '#bdf3ff', 3.5);
    inkLine(ctx, 0, -9, -5, -13, INK, 4.5);
    inkLine(ctx, 0, -9, 5, -13, INK, 4.5);
    inkLine(ctx, 0, -9, -5, -13, '#bdf3ff', 2);
    inkLine(ctx, 0, -9, 5, -13, '#bdf3ff', 2);
  }
  fillCircle(ctx, 0, 0, 7, '#e9fbff', INK, 3);
  ctx.restore();
  ctx.restore();
  // Лапка, держащая посох
  fillCircle(ctx, 24, 4, 8, '#eef9ff', INK, 4);
  // Вторая лапка
  fillCircle(ctx, -21, 6, 7.5, '#eef9ff', INK, 4);

  if (flash > 0) {
    glow(ctx, 48, -50, 38, '#8fe9ff', 0.45 * flash);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  КЛЫК — волчонок-берсерк с красной банданой и огромным серпом
// ─────────────────────────────────────────────────────────────────────────────

function drawKlyk(ctx: Ctx, t: number, moving: boolean, flash: number): void {
  const sway = Math.sin(t * (moving ? 10 : 2.2)) * 5;
  const step = moving ? Math.sin(t * 11) * 5 : 0;

  // Хвост
  ctx.save();
  ctx.translate(-20, 18);
  ctx.rotate(0.5 + Math.sin(t * (moving ? 9 : 2.2)) * 0.14);
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.quadraticCurveTo(-26, 16, -40, -8);
  ctx.quadraticCurveTo(-47, -24, -34, -26);
  ctx.quadraticCurveTo(-28, -10, -14, -6);
  ctx.quadraticCurveTo(-6, -6, 0, 4);
  ctx.closePath();
  ctx.fillStyle = '#8794b8';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-40, -8);
  ctx.quadraticCurveTo(-47, -24, -34, -26);
  ctx.quadraticCurveTo(-32, -18, -29, -13);
  ctx.quadraticCurveTo(-35, -10, -40, -8);
  ctx.closePath();
  ctx.fillStyle = '#e8e4f2';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // Ноги
  fillRoundRect(ctx, -15, 26 + Math.max(0, step) * 0.35, 13, 17, 6, '#565d86', INK, 4);
  fillRoundRect(ctx, 3, 26 + Math.max(0, -step) * 0.35, 13, 17, 6, '#565d86', INK, 4);
  // Когтистые лапы
  fillRoundRect(ctx, -17, 37, 17, 8, 4, '#3f4469', INK, 3.5);
  fillRoundRect(ctx, 2, 37, 17, 8, 4, '#3f4469', INK, 3.5);
  inkLine(ctx, -8, 42, -10, 45, '#fff4d6', 2.2);
  inkLine(ctx, 0, 42, 2, 45, '#fff4d6', 2.2);
  inkLine(ctx, 10, 42, 12, 45, '#fff4d6', 2.2);

  // Туловище: красная бандитская жилетка поверх серой шерсти
  ctx.beginPath();
  ctx.moveTo(-19, -10);
  ctx.quadraticCurveTo(-26, 10, -21, 31);
  ctx.quadraticCurveTo(0, 37, 21, 31);
  ctx.quadraticCurveTo(26, 10, 19, -10);
  ctx.closePath();
  ctx.fillStyle = '#ff6b6b';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.8;
  ctx.stroke();
  // Светлая грудка
  ctx.beginPath();
  ctx.moveTo(-9, -12);
  ctx.quadraticCurveTo(0, 2, 9, -12);
  ctx.quadraticCurveTo(11, 6, 0, 14);
  ctx.quadraticCurveTo(-11, 6, -9, -12);
  ctx.closePath();
  ctx.fillStyle = '#e8e4f2';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  // Пояс с шипами
  fillRoundRect(ctx, -22, 17, 44, 9, 4, '#3a3a5e', INK, 3.5);
  fillCircle(ctx, -13, 21.5, 3, '#ffe27a', INK, 2);
  fillCircle(ctx, 0, 21.5, 4.5, '#ffe27a', INK, 2);
  fillCircle(ctx, 13, 21.5, 3, '#ffe27a', INK, 2);

  // Голова
  fillCircle(ctx, 0, -28, 25, '#8794b8', INK, 4.8);
  // Уши (острые)
  for (const sx of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(sx * 22, -42);
    ctx.lineTo(sx * 23, -70);
    ctx.quadraticCurveTo(sx * 8, -58, sx * 5, -49);
    ctx.closePath();
    ctx.fillStyle = '#8794b8';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx * 19, -46);
    ctx.lineTo(sx * 19.5, -61);
    ctx.lineTo(sx * 10, -52);
    ctx.closePath();
    ctx.fillStyle = '#ff9bb0';
    ctx.fill();
  }
  // Хохолок
  ctx.beginPath();
  ctx.moveTo(-8, -51);
  ctx.quadraticCurveTo(-3, -64, 4, -52);
  ctx.quadraticCurveTo(8, -62, 12, -50);
  ctx.closePath();
  ctx.fillStyle = '#a9b5d8';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Светлая мордочка
  fillEllipse(ctx, 0, -17, 16, 12, '#e8e4f2', INK, 3.2);
  fillEllipse(ctx, 0, -22, 6, 4.5, '#2a2545', INK, 2.2);
  highlight(ctx, -2, -23.5, 2, 1.2, 0, 0.6);
  // Оскал
  ctx.beginPath();
  ctx.moveTo(-9, -17);
  ctx.quadraticCurveTo(0, -10, 9, -17);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.stroke();
  // Клычки
  ctx.beginPath();
  ctx.moveTo(-6, -15);
  ctx.lineTo(-5, -9);
  ctx.lineTo(-2, -13.5);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(6, -15);
  ctx.lineTo(5, -9);
  ctx.lineTo(2, -13.5);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.stroke();

  // Глаза (жёлтые, решительные)
  for (const sx of [-1, 1] as const) {
    fillEllipse(ctx, sx * 10, -32, 6, 6.8, '#fff4d6', INK, 3.4);
    fillEllipse(ctx, sx * 10 + 2, -32, 3.5, 4.8, '#ffc93d');
    fillCircle(ctx, sx * 10 + 2.4, -32, 1.9, INK);
    fillCircle(ctx, sx * 10 + 1.4, -34, 1.4, '#ffffff');
    // нахмуренная бровь
    ctx.beginPath();
    ctx.moveTo(sx * 4, -40);
    ctx.lineTo(sx * 17, -37);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.6;
    ctx.stroke();
  }
  // Шрам на щеке
  inkLine(ctx, -19, -24, -15, -19, '#5b6388', 2.4);
  inkLine(ctx, -17, -24, -19, -19, '#5b6388', 2.4);

  // Бандана
  ctx.beginPath();
  ctx.moveTo(-20, -13);
  ctx.quadraticCurveTo(0, -4, 20, -13);
  ctx.lineTo(17, -3);
  ctx.quadraticCurveTo(0, 5, -17, -3);
  ctx.closePath();
  ctx.fillStyle = '#ff6b6b';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();
  // Узел и хвостики банданы
  ctx.beginPath();
  ctx.moveTo(17, -7);
  ctx.quadraticCurveTo(33, -16 + sway * 0.4, 40, -7 + sway * 0.5);
  ctx.lineTo(32, 0 + sway * 0.4);
  ctx.closePath();
  ctx.fillStyle = '#ff5a5a';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.6;
  ctx.stroke();
  fillCircle(ctx, 17, -7, 5, '#ff6b6b', INK, 3);
  // Белые точки на бандане
  fillCircle(ctx, -8, -8, 2.2, '#fff4d6');
  fillCircle(ctx, 4, -6, 2.2, '#fff4d6');

  // Серп в правой руке (слева на экране — за спиной не рисуем, держит по центру справа)
  ctx.save();
  ctx.translate(23, 0);
  ctx.rotate(-0.25 + flash * 0.3 + Math.sin(t * (moving ? 8 : 2.4)) * 0.04);
  // рукоять
  fillRoundRect(ctx, -4, -46, 8, 86, 4, '#7a4d38', INK, 4);
  fillRoundRect(ctx, -5, -2, 10, 7, 3, '#ffd15c', INK, 2.8);
  fillRoundRect(ctx, -5, -32, 10, 7, 3, '#ffd15c', INK, 2.8);
  // лезвие-полумесяц
  glow(ctx, 0, -52, 32 + flash * 20, '#ffe27a', 0.25 + flash * 0.4);
  ctx.beginPath();
  ctx.arc(0, -48, 42, Math.PI * 0.92, Math.PI * 2.08);
  ctx.arc(7, -50, 34, Math.PI * 2.02, Math.PI * 0.98, true);
  ctx.closePath();
  ctx.fillStyle = '#e6edf9';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // блик на лезвии
  ctx.beginPath();
  ctx.arc(2, -49, 36, Math.PI * 1.18, Math.PI * 1.55);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.restore();
  // Лапа, держащая серп
  fillCircle(ctx, 23, 4, 8.5, '#8794b8', INK, 4);
  // Вторая лапа — кулак
  fillCircle(ctx, -22, 6, 9, '#8794b8', INK, 4);
  inkLine(ctx, -25, 3, -19, 3, INK, 2.2);
  inkLine(ctx, -25, 7, -19, 7, INK, 2.2);
  if (flash > 0) {
    glow(ctx, 35, -50, 40, '#ffe27a', 0.4 * flash);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  МОЛЬФАР — фиолетовая сова в ведьмовской шляпе с громовым посохом
// ─────────────────────────────────────────────────────────────────────────────

function drawMolfar(ctx: Ctx, t: number, moving: boolean, flash: number): void {
  const sway = Math.sin(t * (moving ? 8 : 2)) * 5;

  // Лапки
  const step = moving ? Math.sin(t * 10) * 3.5 : 0;
  for (const sx of [-1, 1] as const) {
    const off = sx < 0 ? Math.max(0, step) : Math.max(0, -step);
    fillRoundRect(ctx, sx * 11 - 3.5, 32 + off * 0.3, 7, 12, 3, '#f2a33c', INK, 3.8);
    inkLine(ctx, sx * 11 - 5, 43 + off * 0.3, sx * 11 - 8, 46 + off * 0.3, INK, 3.5);
    inkLine(ctx, sx * 11 - 2, 43 + off * 0.3, sx * 11 - 2, 47 + off * 0.3, INK, 3.5);
    inkLine(ctx, sx * 11 + 2, 43 + off * 0.3, sx * 11 + 5, 46 + off * 0.3, INK, 3.5);
  }

  // Крылья за спиной
  fillEllipse(ctx, -27, 4 + sway * 0.25, 12, 27, '#5b3fa8', INK, 4.5, 0.25);
  fillEllipse(ctx, -29, 2 + sway * 0.25, 6, 17, '#7a5fca', undefined, 0, 0.25);

  // Тело-яйцо
  ctx.beginPath();
  ctx.moveTo(-18, -14);
  ctx.quadraticCurveTo(-30, 8, -22, 30);
  ctx.quadraticCurveTo(0, 38, 22, 30);
  ctx.quadraticCurveTo(30, 8, 18, -14);
  ctx.closePath();
  ctx.fillStyle = '#7b5bc9';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.stroke();
  // Живот с пёрышками
  fillEllipse(ctx, 0, 12, 16, 19, '#b7a4ef', INK, 3.5);
  ctx.strokeStyle = '#8f7bda';
  ctx.lineWidth = 2.6;
  for (const [px, py] of [
    [-6, 6],
    [5, 6],
    [0, 13],
    [-6, 20],
    [6, 20],
  ] as const) {
    ctx.beginPath();
    ctx.arc(px, py, 4, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }
  // Пояс-шарф с золотой звездой
  ctx.beginPath();
  ctx.moveTo(-19, 24);
  ctx.quadraticCurveTo(0, 31, 19, 24);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.strokeStyle = '#ffd15c';
  ctx.lineWidth = 5;
  ctx.stroke();
  drawStar(ctx, 0, 28, 5.5, '#fff4d6', INK, 2, 0);

  // Голова (сливается с телом)
  fillCircle(ctx, 0, -27, 26, '#7b5bc9', INK, 4.8);

  // Большие глаза-диски
  for (const sx of [-1, 1] as const) {
    fillCircle(ctx, sx * 11, -27, 12.5, '#f6eedb', INK, 4);
  }
  // Радужка и зрачки (смотрит вправо)
  for (const sx of [-1, 1] as const) {
    fillCircle(ctx, sx * 11 + 2, -27, 6.3, '#ffc93d', INK, 2.4);
    fillCircle(ctx, sx * 11 + 3.2, -27, 3.4, INK);
    fillCircle(ctx, sx * 11 + 1.8, -29, 1.8, '#ffffff');
  }
  // Брови-перья
  ctx.beginPath();
  ctx.moveTo(-23, -39);
  ctx.quadraticCurveTo(-12, -45, -3, -38);
  ctx.strokeStyle = '#4a318e';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(23, -39);
  ctx.quadraticCurveTo(12, -45, 3, -38);
  ctx.stroke();
  // Клюв
  ctx.beginPath();
  ctx.moveTo(-5, -20);
  ctx.lineTo(0, -10);
  ctx.lineTo(5, -20);
  ctx.closePath();
  ctx.fillStyle = '#ffb347';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Ведьмовская шляпа
  ctx.save();
  ctx.translate(0, -46);
  ctx.rotate(-0.04 + Math.sin(t * 2.1) * 0.015);
  // поля
  fillEllipse(ctx, 0, 1, 37, 10, '#4b3395', INK, 4.8);
  // конус
  ctx.beginPath();
  ctx.moveTo(-22, -1);
  ctx.quadraticCurveTo(-14, -32, -4, -46);
  ctx.quadraticCurveTo(4, -53, 22 + sway * 0.6, -40);
  ctx.quadraticCurveTo(14, -36, 11, -30);
  ctx.quadraticCurveTo(17, -10, 22, -1);
  ctx.closePath();
  ctx.fillStyle = '#5b3fa8';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.8;
  ctx.stroke();
  // Лента
  ctx.beginPath();
  ctx.moveTo(-21, -7);
  ctx.quadraticCurveTo(0, 2, 21, -7);
  ctx.lineTo(20, -14);
  ctx.quadraticCurveTo(0, -6, -20, -14);
  ctx.closePath();
  ctx.fillStyle = '#ffd15c';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  // Звёзды и заплатка на шляпе
  drawStar(ctx, -5, -25, 5, '#ffe27a', INK, 1.8, 0.2);
  drawStar(ctx, 9, -35, 3.5, '#8fe9ff', INK, 1.6, -0.2);
  fillRoundRect(ctx, -15, -25, 8, 8, 2, '#ff8fc7', INK, 2, );
  // пряжка
  fillRoundRect(ctx, -6, -12, 12, 10, 3, '#fff4d6', INK, 2.8);
  ctx.restore();

  // Громовой посох (справа)
  ctx.save();
  ctx.translate(30, 4);
  ctx.rotate(0.1 + flash * 0.15);
  // древко
  fillRoundRect(ctx, -4, -52, 8, 86, 4, '#6e4b3c', INK, 4);
  // изолента
  fillRoundRect(ctx, -5, 14, 10, 7, 2, '#5fe3c0', INK, 2.5);
  fillRoundRect(ctx, -5, -20, 10, 7, 2, '#5fe3c0', INK, 2.5);
  // навершие-кристалл
  const gy = -60;
  glow(ctx, 0, gy, 38 + flash * 22, '#ffe27a', 0.5 + flash * 0.45);
  // рога-дуги
  ctx.beginPath();
  ctx.arc(0, gy + 8, 17, Math.PI * 1.1, Math.PI * 1.9);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = '#ffd15c';
  ctx.lineWidth = 3.8;
  ctx.stroke();
  // молния-кристалл
  ctx.beginPath();
  ctx.moveTo(2, -16);
  ctx.lineTo(-8, -5);
  ctx.lineTo(-1, -5);
  ctx.lineTo(-5, 8);
  ctx.lineTo(9, -7);
  ctx.lineTo(1, -7);
  ctx.lineTo(6, -16);
  ctx.closePath();
  ctx.fillStyle = flash > 0 ? '#fff6c9' : '#ffe27a';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
  // Крыло, держащее посох
  fillEllipse(ctx, 27, 6, 8.5, 12, '#7b5bc9', INK, 4, -0.2);
  inkLine(ctx, 23, 4, 31, 8, '#4a318e', 2.4);
  inkLine(ctx, 23, 10, 31, 14, '#4a318e', 2.4);

  if (flash > 0) {
    glow(ctx, 30, -56, 46, '#ffe27a', 0.4 * flash);
  }
}

/** Рисует героя в отдельный canvas-портрет (для меню и карточек). */
export function drawHeroPortrait(
  canvas: HTMLCanvasElement,
  heroId: HeroId,
  time: number,
  moving = false,
  dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1),
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.clientWidth || canvas.width;
  const h = canvas.clientHeight || canvas.height;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2 + 8);
  const scale = Math.min(w / 150, h / 150);
  ctx.scale(scale, scale);
  drawHeroArt(ctx, heroId, { time, moving, flip: 1 });
  ctx.restore();
}
