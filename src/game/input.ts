const MOVE_LEFT = ['KeyA', 'ArrowLeft'];
const MOVE_RIGHT = ['KeyD', 'ArrowRight'];
const MOVE_UP = ['KeyW', 'ArrowUp'];
const MOVE_DOWN = ['KeyS', 'ArrowDown'];
const DASH_KEYS = ['Space', 'ShiftLeft', 'ShiftRight'];
const PREVENT = new Set([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
]);

/**
 * Клавиатура + виртуальный джойстик (для сенсорных экранов).
 * «Нажатия» (pressed) живут до конца кадра; Game забирает их через consumePress.
 */
export class Input {
  private readonly down = new Set<string>();
  private readonly pressed = new Set<string>();
  private virtualX = 0;
  private virtualY = 0;
  private virtualDash = false;
  private enabled = true;

  constructor(private readonly target: Window = window) {
    target.addEventListener('keydown', this.onKeyDown);
    target.addEventListener('keyup', this.onKeyUp);
    target.addEventListener('blur', this.onBlur);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.enabled) return;
    const code = e.code;
    if (PREVENT.has(code)) e.preventDefault();
    if (e.repeat) return;
    this.down.add(code);
    this.pressed.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.down.delete(e.code);
  };

  private onBlur = (): void => {
    this.down.clear();
    this.virtualX = 0;
    this.virtualY = 0;
    this.virtualDash = false;
  };

  isDown(code: string): boolean {
    return this.down.has(code) || (code === 'Space' && this.virtualDash);
  }

  wasPressed(code: string): boolean {
    return this.pressed.has(code);
  }

  consumePress(code: string): boolean {
    if (!this.pressed.has(code)) return false;
    this.pressed.delete(code);
    return true;
  }

  /** Вектор движения, нормализованный до длины 1. */
  getAxis(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    if (MOVE_LEFT.some((k) => this.down.has(k))) x -= 1;
    if (MOVE_RIGHT.some((k) => this.down.has(k))) x += 1;
    if (MOVE_UP.some((k) => this.down.has(k))) y -= 1;
    if (MOVE_DOWN.some((k) => this.down.has(k))) y += 1;
    x += this.virtualX;
    y += this.virtualY;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  get dashHeld(): boolean {
    return DASH_KEYS.some((k) => this.down.has(k)) || this.virtualDash;
  }

  setVirtualAxis(x: number, y: number): void {
    this.virtualX = x;
    this.virtualY = y;
  }

  setVirtualDash(down: boolean): void {
    if (down && !this.virtualDash) this.pressed.add('Space');
    this.virtualDash = down;
  }

  /** Вызывается в конце кадра, чтобы очистить разовые нажатия. */
  endFrame(): void {
    this.pressed.clear();
  }

  reset(): void {
    this.down.clear();
    this.pressed.clear();
    this.virtualX = 0;
    this.virtualY = 0;
    this.virtualDash = false;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.reset();
  }

  destroy(): void {
    this.target.removeEventListener('keydown', this.onKeyDown);
    this.target.removeEventListener('keyup', this.onKeyUp);
    this.target.removeEventListener('blur', this.onBlur);
  }
}
