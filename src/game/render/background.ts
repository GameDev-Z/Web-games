import {
  ARENA_CX,
  ARENA_CY,
  ARENA_H,
  ARENA_W,
  ARENA_MARGIN,
  COLORS,
} from '../constants';
import { RNG } from '../rng';
import type { Camera } from '../camera';
import {
  Ctx,
  circlePath,
  ellipsePath,
  fillCircle,
  fillEllipse,
  fillRoundRect,
  glow,
  highlight,
  inkLine,
  inkPath,
  roundRectPath,
  starPath,
} from './primitives';

type Prop =
  | { type: 'tree'; x: number; y: number; size: number; variant: number }
  | { type: 'bush'; x: number; y: number; size: number; variant: number }
  | { type: 'tuft'; x: number; y: number; size: number; variant: number; tint: string }
  | { type: 'flower'; x: number; y: number; size: number; variant: number; color: string }
  | { type: 'mushroom'; x: number; y: number; size: number; variant: number; color: string }
  | { type: 'stone'; x: number; y: number; size: number; variant: number }
  | { type: 'lantern'; x: number; y: number; size: number; variant: number };

interface Pond {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rot: number;
}

const TREE_PALETTES = [
  { dark: '#1d5b52', mid: '#247060', light: '#348c74' },
  { dark: '#22564f', mid: '#2c7262', light: '#48a07e' },
  { dark: '#274f63', mid: '#2e6d7e', light: '#4d98a1' },
  { dark: '#3a4a78', mid: '#4c6199', light: '#7489c4' },
];

const FLOWER_COLORS = ['#ffd15c', '#ff9ccb', '#fff4d6', '#8fe9ff', '#ff8b6b', '#c6a8ff'];

export class BackgroundRenderer {
  private pattern: CanvasPattern | null = null;
  private props: Prop[] = [];
  private ponds: Pond[] = [];
  private readonly rng = new RNG(0x51a7c0de);
  private time = 0;

  constructor(private readonly tileSize = 512) {
    this.buildPonds();
    this.buildProps();
  }

  private ensurePattern(ctx: Ctx): CanvasPattern | null {
    if (this.pattern) return this.pattern;
    if (typeof document === 'undefined') return null;
    const tile = document.createElement('canvas');
    tile.width = this.tileSize;
    tile.height = this.tileSize;
    const tctx = tile.getContext('2d');
    if (!tctx) return null;
    this.paintTile(tctx);
    this.pattern = ctx.createPattern(tile, 'repeat');
    return this.pattern;
  }

  private paintTile(tctx: Ctx): void {
    const rng = new RNG(0x7e11a);
    const s = this.tileSize;
    tctx.fillStyle = '#2f7565';
    tctx.fillRect(0, 0, s, s);

    // Крупные мягкие пятна травы (не касаются краёв, чтобы не было швов)
    for (let i = 0; i < 26; i++) {
      const x = rng.range(70, s - 70);
      const y = rng.range(70, s - 70);
      const rx = rng.range(28, 74);
      const ry = rng.range(20, 52);
      const colors = ['#36806c', '#2a6b5f', '#3a8770', '#2d7164'];
      tctx.globalAlpha = rng.range(0.25, 0.5);
      fillEllipse(tctx, x, y, rx, ry, rng.pick(colors), undefined, 0, rng.angle());
    }
    tctx.globalAlpha = 1;

    // Мелкие травинки
    for (let i = 0; i < 90; i++) {
      const x = rng.range(16, s - 16);
      const y = rng.range(20, s - 12);
      const h = rng.range(6, 12);
      const lean = rng.range(-4, 4);
      const color = rng.chance(0.5) ? '#245c54' : '#55a486';
      tctx.globalAlpha = 0.55;
      inkLine(tctx, x, y, x + lean, y - h, color, 2.4);
      inkLine(tctx, x + 3, y, x + 3 + lean + 3, y - h * 0.8, color, 2);
      tctx.globalAlpha = 1;
    }

    // Клевер и мелкие крапинки
    for (let i = 0; i < 46; i++) {
      const x = rng.range(12, s - 12);
      const y = rng.range(12, s - 12);
      const c = rng.chance(0.5) ? '#64b391' : '#25635a';
      tctx.globalAlpha = 0.45;
      fillCircle(tctx, x, y, rng.range(1.5, 3), c);
      if (rng.chance(0.4)) {
        fillCircle(tctx, x + 5, y + 3, rng.range(1.2, 2.2), c);
        fillCircle(tctx, x - 3, y + 5, rng.range(1.2, 2.2), c);
      }
    }
    tctx.globalAlpha = 1;
  }

  private buildPonds(): void {
    this.ponds = [
      { x: 1125, y: 905, rx: 160, ry: 98, rot: -0.22 },
      { x: 2640, y: 585, rx: 175, ry: 105, rot: 0.18 },
      { x: 585, y: 1835, rx: 200, ry: 118, rot: -0.12 },
      { x: 2620, y: 1780, rx: 140, ry: 86, rot: 0.25 },
    ];
  }

  private buildProps(): void {
    const rng = this.rng;

    // ── Лесная кайма: деревья в два ряда ─────────────────────────────────────
    const addTreeRow = (inset: number, step: number, sizeMin: number, sizeMax: number): void => {
      const left = inset;
      const right = ARENA_W - inset;
      const top = inset;
      const bottom = ARENA_H - inset;
      // верх и низ
      for (let x = left; x <= right; x += step * rng.range(0.82, 1.18)) {
        this.props.push({
          type: 'tree',
          x: x + rng.range(-18, 18),
          y: top + rng.range(-14, 22),
          size: rng.range(sizeMin, sizeMax),
          variant: rng.int(0, 4),
        });
        this.props.push({
          type: 'tree',
          x: x + rng.range(-18, 18),
          y: bottom + rng.range(-22, 14),
          size: rng.range(sizeMin, sizeMax),
          variant: rng.int(0, 4),
        });
      }
      // лево и право (без углов, чтобы не дублировать)
      for (let y = top + step; y <= bottom - step; y += step * rng.range(0.82, 1.18)) {
        this.props.push({
          type: 'tree',
          x: left + rng.range(-14, 22),
          y: y + rng.range(-18, 18),
          size: rng.range(sizeMin, sizeMax),
          variant: rng.int(0, 4),
        });
        this.props.push({
          type: 'tree',
          x: right + rng.range(-22, 14),
          y: y + rng.range(-18, 18),
          size: rng.range(sizeMin, sizeMax),
          variant: rng.int(0, 4),
        });
      }
    };
    // Внешний ряд — крупные тёмные деревья
    addTreeRow(18, 132, 1.35, 1.8);
    // Внутренний ряд — деревья поменьше
    addTreeRow(88, 156, 0.95, 1.3);

    // Кусты вдоль внутренней границы каймы
    for (let i = 0; i < 74; i++) {
      const side = rng.int(0, 3);
      const t = rng.range(0.03, 0.97);
      let x = 0;
      let y = 0;
      if (side === 0) {
        x = rng.range(80, ARENA_W - 80);
        y = ARENA_MARGIN - rng.range(10, 34);
      } else if (side === 1) {
        x = rng.range(80, ARENA_W - 80);
        y = ARENA_H - ARENA_MARGIN + rng.range(10, 34);
      } else if (side === 2) {
        x = ARENA_MARGIN - rng.range(8, 32);
        y = t * ARENA_H;
      } else {
        x = ARENA_W - ARENA_MARGIN + rng.range(8, 32);
        y = t * ARENA_H;
      }
      this.props.push({ type: 'bush', x, y, size: rng.range(22, 40), variant: rng.int(0, 3) });
    }

    // ── Фонарики вокруг центральной площадки ─────────────────────────────────
    const lampAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (const a of lampAngles) {
      this.props.push({
        type: 'lantern',
        x: ARENA_CX + Math.cos(a) * 300,
        y: ARENA_CY + Math.sin(a) * 245,
        size: 1,
        variant: 0,
      });
    }
    // Пара фонариков в глубине поля
    const lampSpots = [
      [990, 1310],
      [2210, 1060],
      [1510, 700],
      [1730, 1740],
      [760, 760],
      [2470, 1640],
    ];
    for (const [x, y] of lampSpots) {
      this.props.push({ type: 'lantern', x, y, size: 0.9, variant: 1 });
    }

    // ── Дикие цветы, грибы, камни, кустики ───────────────────────────────────
    const nearDais = (x: number, y: number, minDist: number): boolean =>
      Math.hypot(x - ARENA_CX, y - ARENA_CY) < minDist;
    const insidePond = (x: number, y: number, pad = 24): boolean =>
      this.ponds.some((p) => {
        const dx = x - p.x;
        const dy = y - p.y;
        const c = Math.cos(-p.rot);
        const s = Math.sin(-p.rot);
        const lx = dx * c - dy * s;
        const ly = dx * s + dy * c;
        return (lx * lx) / ((p.rx + pad) * (p.rx + pad)) + (ly * ly) / ((p.ry + pad) * (p.ry + pad)) < 1;
      });
    const randomFieldPoint = (pad = 190): { x: number; y: number } => ({
      x: rng.range(pad, ARENA_W - pad),
      y: rng.range(pad, ARENA_H - pad),
    });

    // Цветы (иногда группами)
    for (let i = 0; i < 120; i++) {
      const p = randomFieldPoint(200);
      if (nearDais(p.x, p.y, 205) || insidePond(p.x, p.y, 18)) continue;
      const color = rng.pick(FLOWER_COLORS);
      const count = rng.int(1, 3);
      for (let k = 0; k < count; k++) {
        this.props.push({
          type: 'flower',
          x: p.x + rng.range(-16, 16),
          y: p.y + rng.range(-12, 12),
          size: rng.range(0.85, 1.25),
          variant: rng.int(0, 2),
          color: rng.chance(0.75) ? color : rng.pick(FLOWER_COLORS),
        });
      }
    }

    // Грибные семейки
    for (let i = 0; i < 26; i++) {
      const p = randomFieldPoint(210);
      if (nearDais(p.x, p.y, 220) || insidePond(p.x, p.y, 20)) continue;
      const color = rng.pick(['#ff6b6b', '#b18cff', '#69c8ff', '#ffd15c']);
      const count = rng.int(1, 3);
      for (let k = 0; k < count; k++) {
        this.props.push({
          type: 'mushroom',
          x: p.x + rng.range(-18, 18),
          y: p.y + rng.range(-12, 12),
          size: rng.range(0.8, 1.3),
          variant: 0,
          color,
        });
      }
    }

    // Камни
    for (let i = 0; i < 42; i++) {
      const p = randomFieldPoint(205);
      if (nearDais(p.x, p.y, 235) || insidePond(p.x, p.y, 26)) continue;
      this.props.push({ type: 'stone', x: p.x, y: p.y, size: rng.range(0.7, 1.5), variant: rng.int(0, 2) });
    }

    // Кустики в поле (редко, чтобы не перекрывать героя)
    for (let i = 0; i < 20; i++) {
      const p = randomFieldPoint(250);
      if (nearDais(p.x, p.y, 300) || insidePond(p.x, p.y, 50)) continue;
      this.props.push({ type: 'bush', x: p.x, y: p.y, size: rng.range(18, 28), variant: rng.int(0, 3) });
    }

    // Крупные пучки травы
    for (let i = 0; i < 190; i++) {
      const p = randomFieldPoint(185);
      if (insidePond(p.x, p.y, 8)) continue;
      const tints = ['#1f5a53', '#59a98b', '#3c8a72', '#2a6b60'];
      this.props.push({
        type: 'tuft',
        x: p.x,
        y: p.y,
        size: rng.range(0.8, 1.6),
        variant: rng.int(0, 2),
        tint: rng.pick(tints),
      });
    }

    // Сортируем по y, чтобы деревья и кусты перекрывались естественно
    this.props.sort((a, b) => a.y - b.y);
  }

  draw(ctx: Ctx, camera: Camera, time: number): void {
    this.time = time;
    const view = camera.getViewBounds(140);
    ctx.save();
    ctx.fillStyle = '#2f7565';
    ctx.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top);
    const pattern = this.ensurePattern(ctx);
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top);
    }

    this.drawGround(ctx, view, time);

    // Сначала «плоские» объекты, потом высокие
    for (const p of this.props) {
      if (p.x < view.left - 160 || p.x > view.right + 160 || p.y < view.top - 80 || p.y > view.bottom + 260) continue;
      switch (p.type) {
        case 'tuft':
          this.drawTuft(ctx, p.x, p.y, p.size, p.variant, p.tint);
          break;
        case 'flower':
          this.drawFlower(ctx, p.x, p.y, p.size, p.color, time);
          break;
        case 'mushroom':
          this.drawMushroom(ctx, p.x, p.y, p.size, p.color);
          break;
        case 'stone':
          this.drawStone(ctx, p.x, p.y, p.size, p.variant);
          break;
        case 'bush':
          this.drawBush(ctx, p.x, p.y, p.size, p.variant);
          break;
        case 'tree':
          this.drawTree(ctx, p.x, p.y, p.size, p.variant, time);
          break;
        case 'lantern':
          this.drawLantern(ctx, p.x, p.y, p.size, time);
          break;
      }
    }

    ctx.restore();
  }

  // ── Земля: поляна, тропинки, пруды, площадка ──────────────────────────────

  private drawGround(ctx: Ctx, view: { left: number; top: number; right: number; bottom: number }, _time: number): void {
    // Центральная поляна — несколько мягких овалов
    ctx.save();
    ctx.globalAlpha = 0.55;
    const clearingGrad = ctx.createRadialGradient(ARENA_CX, ARENA_CY, 60, ARENA_CX, ARENA_CY, 640);
    clearingGrad.addColorStop(0, 'rgba(108, 160, 111, 0.55)');
    clearingGrad.addColorStop(0.55, 'rgba(86, 142, 104, 0.3)');
    clearingGrad.addColorStop(1, 'rgba(60, 120, 100, 0)');
    ctx.fillStyle = clearingGrad;
    ctx.beginPath();
    ctx.ellipse(ARENA_CX, ARENA_CY, 640, 500, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Тропинки от площадки в четыре стороны
    const paths: Array<[number, number, number, number, number, number]> = [
      [ARENA_CX, ARENA_CY - 150, ARENA_CX - 180, 800, ARENA_CX - 70, 160],
      [ARENA_CX + 150, ARENA_CY, 2600, ARENA_CY - 190, ARENA_W - 160, ARENA_CY - 120],
      [ARENA_CX - 140, ARENA_CY + 40, 1100, 1930, 220, 1690],
      [ARENA_CX + 60, ARENA_CY + 150, 1760, 1920, 1900, ARENA_H - 160],
    ];
    for (const [sx, sy, cx, cy, ex, ey] of paths) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(cx, cy, ex, ey);
      ctx.strokeStyle = 'rgba(125, 155, 105, 0.26)';
      ctx.lineWidth = 96;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(165, 180, 125, 0.18)';
      ctx.lineWidth = 54;
      ctx.stroke();
      // Камешки вдоль тропинки
      ctx.setLineDash([4, 54]);
      ctx.strokeStyle = 'rgba(60, 80, 85, 0.25)';
      ctx.lineWidth = 18;
      ctx.stroke();
      ctx.restore();
    }

    this.drawDais(ctx);

    for (const pond of this.ponds) {
      if (
        pond.x + pond.rx < view.left - 60 ||
        pond.x - pond.rx > view.right + 60 ||
        pond.y + pond.ry < view.top - 60 ||
        pond.y - pond.ry > view.bottom + 60
      ) {
        continue;
      }
      this.drawPond(ctx, pond);
    }
  }

  private drawDais(ctx: Ctx): void {
    const cx = ARENA_CX;
    const cy = ARENA_CY;
    ctx.save();
    // Мягкая тень-ореол
    fillEllipse(ctx, cx, cy + 8, 205, 180, 'rgba(15, 25, 45, 0.25)');

    // Внешнее кольцо из каменных плит
    const stones = 12;
    for (let i = 0; i < stones; i++) {
      const a0 = (i / stones) * Math.PI * 2 + 0.035;
      const a1 = ((i + 1) / stones) * Math.PI * 2 - 0.035;
      const rIn = 126;
      const rOut = 172 + (i % 2 === 0 ? 4 : -3);
      ctx.beginPath();
      ctx.arc(cx, cy, rOut, a0, a1);
      ctx.arc(cx, cy, rIn, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? '#7c8d9c' : '#6e8291';
      ctx.fill();
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.stroke();
      // Блик на плите
      ctx.beginPath();
      ctx.arc(cx, cy, rOut - 8, a0 + 0.04, a1 - 0.04);
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    // Центральный круг
    fillCircle(ctx, cx, cy, 120, '#55687c', COLORS.ink, 5);
    fillCircle(ctx, cx, cy, 106, '#62798d', '#2c3852', 3);
    fillCircle(ctx, cx, cy, 92, 'rgba(120, 225, 205, 0.14)');

    // Светящиеся руны по кругу
    const runeColor = '#8ff4dd';
    ctx.strokeStyle = runeColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([8, 16]);
    ctx.beginPath();
    ctx.arc(cx, cy, 84, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Звезда-компас
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? 66 : 26;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      fillCircle(ctx, cx + Math.cos(a) * 91, cy + Math.sin(a) * 91, 4.5, runeColor);
    }
    ctx.restore();
  }

  private drawPond(ctx: Ctx, p: Pond): void {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    // Берег
    fillEllipse(ctx, 0, 8, p.rx + 18, p.ry + 15, '#5b8f72', undefined, 0);
    fillEllipse(ctx, 0, 2, p.rx + 9, p.ry + 7, '#3d6a63', COLORS.ink, 5);
    fillEllipse(ctx, 0, 0, p.rx, p.ry, '#1d5b7c', '#163a5c', 4);
    // Глубина и блики
    fillEllipse(ctx, 6, 10, p.rx * 0.68, p.ry * 0.58, '#226e90', undefined, 0);
    fillEllipse(ctx, -p.rx * 0.25, -p.ry * 0.3, p.rx * 0.3, p.ry * 0.16, 'rgba(143, 233, 255, 0.22)', undefined, 0, -0.3);
    // Волны
    ctx.strokeStyle = 'rgba(143, 233, 255, 0.45)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const [ox, oy, w] of [
      [-0.35, 0.1, 34],
      [0.2, 0.28, 28],
      [0.28, -0.2, 24],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(ox * p.rx, oy * p.ry);
      ctx.quadraticCurveTo(ox * p.rx + w / 2, oy * p.ry - 5, ox * p.rx + w, oy * p.ry);
      ctx.stroke();
    }
    // Лилия
    const lx = p.rx * 0.32;
    const ly = -p.ry * 0.1;
    fillEllipse(ctx, lx, ly, 17, 11, '#4c9d78', COLORS.ink, 3, 0.2);
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + 15, ly + 2);
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    fillCircle(ctx, lx - 5, ly - 3, 4.5, '#ff9ccb', COLORS.ink, 2);
    // Камыши
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2.5;
    for (const [rx, ry, h] of [
      [-p.rx * 0.82, -p.ry * 0.1, 36],
      [-p.rx * 0.9, 8, 28],
    ] as const) {
      inkLine(ctx, rx, ry, rx - 5, ry - h, '#2f7d5e', 5);
      fillEllipse(ctx, rx - 5, ry - h - 4, 5, 12, '#7a5040', COLORS.ink, 2.5, 0.1);
    }
    ctx.restore();
  }

  // ── Объекты ────────────────────────────────────────────────────────────────

  private drawTuft(ctx: Ctx, x: number, y: number, s: number, variant: number, tint: string): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = tint;
    ctx.lineWidth = 3.2 * s;
    const blades = variant === 0 ? [-1, 0, 1] : variant === 1 ? [-1.4, -0.4, 0.5, 1.3] : [-0.8, 0.2, 1];
    for (const b of blades) {
      ctx.beginPath();
      ctx.moveTo(x + b * 5 * s, y);
      ctx.quadraticCurveTo(x + b * 8 * s, y - 10 * s, x + b * 13 * s, y - 15 * s);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawFlower(ctx: Ctx, x: number, y: number, s: number, color: string, time: number): void {
    const sway = Math.sin(time * 1.4 + x * 0.05 + y * 0.03) * 2.2 * s;
    ctx.save();
    ctx.translate(x, y);
    // стебелёк
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(sway * 0.4, -10 * s, sway, -18 * s);
    ctx.strokeStyle = '#1e5c50';
    ctx.lineWidth = 2.6 * s;
    ctx.lineCap = 'round';
    ctx.stroke();
    // лепестки
    ctx.translate(sway, -20 * s);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      fillCircle(ctx, Math.cos(a) * 5.2 * s, Math.sin(a) * 4.6 * s, 4.2 * s, color, COLORS.ink, 1.8 * s);
    }
    fillCircle(ctx, 0, 0, 3.2 * s, '#ffe27a', COLORS.ink, 1.8 * s);
    ctx.restore();
  }

  private drawMushroom(ctx: Ctx, x: number, y: number, s: number, color: string): void {
    ctx.save();
    ctx.translate(x, y);
    fillEllipse(ctx, 0, 2, 11 * s, 4 * s, 'rgba(10,10,35,0.25)');
    // ножка
    fillRoundRect(ctx, -5 * s, -16 * s, 10 * s, 18 * s, 4 * s, '#f2e4c4', COLORS.ink, 3 * s);
    // шляпка
    ctx.beginPath();
    ctx.moveTo(-15 * s, -15 * s);
    ctx.quadraticCurveTo(-14 * s, -33 * s, 0, -34 * s);
    ctx.quadraticCurveTo(14 * s, -33 * s, 15 * s, -15 * s);
    ctx.quadraticCurveTo(0, -11 * s, -15 * s, -15 * s);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3 * s;
    ctx.lineJoin = 'round';
    ctx.stroke();
    fillCircle(ctx, -6 * s, -24 * s, 3.2 * s, '#fff4d6');
    fillCircle(ctx, 5 * s, -19 * s, 2.4 * s, '#fff4d6');
    ctx.restore();
  }

  private drawStone(ctx: Ctx, x: number, y: number, s: number, variant: number): void {
    ctx.save();
    ctx.translate(x, y);
    fillEllipse(ctx, 0, 3 * s, 17 * s, 6 * s, 'rgba(10,10,35,0.22)');
    const fill = variant === 0 ? '#7f93a1' : variant === 1 ? '#8b9aa8' : '#6f8595';
    ctx.beginPath();
    ctx.moveTo(-15 * s, 2 * s);
    ctx.quadraticCurveTo(-17 * s, -10 * s, -6 * s, -14 * s);
    ctx.quadraticCurveTo(8 * s, -18 * s, 15 * s, -7 * s);
    ctx.quadraticCurveTo(19 * s, 1 * s, 11 * s, 4 * s);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3.2 * s;
    ctx.lineJoin = 'round';
    ctx.stroke();
    highlight(ctx, -5 * s, -8 * s, 5 * s, 2.5 * s, -0.4, 0.35);
    ctx.restore();
  }

  private drawBush(ctx: Ctx, x: number, y: number, s: number, variant: number): void {
    const pal = TREE_PALETTES[variant % TREE_PALETTES.length];
    ctx.save();
    ctx.translate(x, y);
    fillEllipse(ctx, 0, 4, s * 1.35, s * 0.38, 'rgba(10,10,35,0.24)');
    const puffs: Array<[number, number, number, string]> = [
      [-s * 0.72, -s * 0.45, s * 0.72, pal.dark],
      [s * 0.72, -s * 0.42, s * 0.7, pal.dark],
      [0, -s * 0.72, s * 0.86, pal.mid],
      [-s * 0.3, -s * 0.85, s * 0.52, pal.light],
    ];
    for (const [px, py, r, c] of puffs) fillCircle(ctx, px, py, r, c, COLORS.ink, 4);
    // блик
    highlight(ctx, -s * 0.28, -s * 1.02, s * 0.3, s * 0.16, -0.4, 0.28);
    if (variant % 2 === 0) {
      fillCircle(ctx, s * 0.35, -s * 0.62, s * 0.13, '#ff9ccb', COLORS.ink, 2);
      fillCircle(ctx, -s * 0.48, -s * 0.5, s * 0.12, '#ffd15c', COLORS.ink, 2);
    }
    ctx.restore();
  }

  private drawTree(ctx: Ctx, x: number, y: number, s: number, variant: number, time: number): void {
    const pal = TREE_PALETTES[variant % TREE_PALETTES.length];
    const sway = Math.sin(time * 0.7 + x * 0.013 + y * 0.01) * 2.5 * s;
    ctx.save();
    ctx.translate(x, y);
    fillEllipse(ctx, 0, 2, 48 * s, 16 * s, 'rgba(8, 10, 30, 0.3)');
    // Ствол
    ctx.beginPath();
    ctx.moveTo(-17 * s, 0);
    ctx.quadraticCurveTo(-11 * s, -30 * s, -12 * s, -68 * s);
    ctx.lineTo(12 * s, -68 * s);
    ctx.quadraticCurveTo(11 * s, -30 * s, 18 * s, 0);
    ctx.closePath();
    ctx.fillStyle = '#6a4a3d';
    ctx.fill();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.stroke();
    // кора
    inkLine(ctx, -4 * s, -14 * s, -3 * s, -46 * s, '#4f352d', 3);
    inkLine(ctx, 6 * s, -8 * s, 5 * s, -30 * s, '#4f352d', 2.5);
    // Корни
    inkLine(ctx, -14 * s, -2 * s, -24 * s, 4 * s, COLORS.ink, 5);
    inkLine(ctx, 14 * s, -2 * s, 24 * s, 4 * s, COLORS.ink, 5);

    // Крона — несколько пушистых кругов
    ctx.translate(sway, 0);
    const puffs: Array<[number, number, number, string]> = [
      [-42 * s, -86 * s, 42 * s, pal.dark],
      [42 * s, -84 * s, 43 * s, pal.dark],
      [-4 * s, -132 * s, 42 * s, pal.mid],
      [-46 * s, -122 * s, 36 * s, pal.mid],
      [43 * s, -124 * s, 35 * s, pal.mid],
      [0, -94 * s, 48 * s, pal.mid],
    ];
    for (const [px, py, r, c] of puffs) fillCircle(ctx, px, py, r, c, COLORS.ink, 5.5);
    // Внутренние блики
    fillCircle(ctx, -8 * s, -136 * s, 24 * s, pal.light);
    fillCircle(ctx, -46 * s, -128 * s, 18 * s, pal.light);
    fillCircle(ctx, 36 * s, -128 * s, 16 * s, pal.light);
    fillCircle(ctx, 12 * s, -92 * s, 22 * s, pal.light);
    // Мелкие листики-искры
    highlight(ctx, -20 * s, -146 * s, 13 * s, 6 * s, -0.5, 0.26);
    if (variant === 3) {
      fillCircle(ctx, 38 * s, -108 * s, 4 * s, '#ffd15c');
      fillCircle(ctx, -28 * s, -102 * s, 3.5 * s, '#ff9ccb');
      fillCircle(ctx, 4 * s, -150 * s, 3.5 * s, '#8fe9ff');
    } else if (variant === 2) {
      fillCircle(ctx, 30 * s, -110 * s, 3.5 * s, '#b6f5ff');
      fillCircle(ctx, -36 * s, -146 * s, 3 * s, '#b6f5ff');
    }
    ctx.restore();
  }

  private drawLantern(ctx: Ctx, x: number, y: number, s: number, time: number): void {
    const warm = 0.75 + Math.sin(time * 2.2 + x * 0.07) * 0.12;
    ctx.save();
    ctx.translate(x, y);
    fillEllipse(ctx, 0, 2, 15 * s, 6 * s, 'rgba(10,10,35,0.3)');
    // столбик
    fillRoundRect(ctx, -4 * s, -52 * s, 8 * s, 54 * s, 4 * s, '#6c4b3f', COLORS.ink, 3.5);
    // перекладина
    inkLine(ctx, 0, -50 * s, 14 * s, -50 * s, COLORS.ink, 4.5);
    inkLine(ctx, 14 * s, -50 * s, 14 * s, -42 * s, COLORS.ink, 3);
    // фонарик
    fillRoundRect(ctx, 7 * s, -42 * s, 14 * s, 17 * s, 5 * s, '#ffd15c', COLORS.ink, 3.2);
    fillRoundRect(ctx, 10 * s, -38 * s, 8 * s, 9 * s, 3 * s, '#fff6c9');
    fillRoundRect(ctx, 8 * s, -46 * s, 12 * s, 5 * s, 2 * s, '#3c3652', COLORS.ink, 2.5);
    ctx.restore();
    glow(ctx, x + 14 * s, y - 34 * s, 94 * s, 'rgba(255, 209, 92, 0.55)', 0.5 * warm);
    glow(ctx, x + 14 * s, y - 34 * s, 34 * s, 'rgba(255, 244, 200, 0.8)', 0.55 * warm);
  }
}
