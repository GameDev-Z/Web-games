import { ATTR_MAX, ATTR_MIN } from './constants';
import { ALL_ENEMY_DEFS } from './enemies';
import type { AnyEnemyKind } from './types';

/**
 * Debug Mode доступен только на dev-сервере (`npm run dev`).
 * В production-сборке (`npm run build`, preview, standalone HTML/exe) режим скрыт и заблокирован.
 */
export const DEBUG_MODE_AVAILABLE = import.meta.env.DEV;

/** Debug Mode — режим-песочница для разработки, доступный из главного меню только в dev. */
export const DEBUG_SLOTS_STORAGE_KEY = 'sumrak.debugSlots.v1';
export const DEBUG_SLOT_COUNT = 10;
export const DEBUG_GROUP_ENEMY_LIMIT = 50;
export const DEBUG_GROUP_TOTAL_LIMIT = 100;

export type DebugEnemyCounts = Partial<Record<AnyEnemyKind, number>>;
export type DebugSlots = Array<DebugEnemyCounts | null>;

const VALID_ENEMY_KINDS = new Set<AnyEnemyKind>(ALL_ENEMY_DEFS.map((def) => def.kind));
const MINIBOSS_KINDS = new Set<AnyEnemyKind>(['slime_king', 'bone_baron', 'frost_queen']);

export function isValidEnemyKind(kind: unknown): kind is AnyEnemyKind {
  return typeof kind === 'string' && VALID_ENEMY_KINDS.has(kind as AnyEnemyKind);
}

export function clampDebugAttr(value: number): number {
  if (!Number.isFinite(value)) return ATTR_MIN;
  return Math.max(ATTR_MIN, Math.min(ATTR_MAX, Math.round(value)));
}

/** Максимум одного вида врага в группе: босс один, минибоссов до 10, обычных до 50 (и не больше 100 всего). */
export function debugMaxCountForKind(kind: AnyEnemyKind): number {
  if (kind === 'boss') return 1;
  if (MINIBOSS_KINDS.has(kind)) return 10;
  return DEBUG_GROUP_ENEMY_LIMIT;
}

export function clampDebugCount(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

export function debugCountTotal(counts: DebugEnemyCounts): number {
  let total = 0;
  for (const kind of Object.keys(counts) as AnyEnemyKind[]) {
    if (!isValidEnemyKind(kind)) continue;
    total += clampDebugCount(counts[kind] ?? 0);
  }
  return total;
}

export function cloneDebugCounts(counts: DebugEnemyCounts): DebugEnemyCounts {
  const copy: DebugEnemyCounts = {};
  for (const [kind, value] of Object.entries(counts) as Array<[AnyEnemyKind, number]>) {
    if (!isValidEnemyKind(kind)) continue;
    const count = clampDebugCount(value);
    if (count > 0) copy[kind] = Math.min(count, debugMaxCountForKind(kind));
  }
  return copy;
}

/** Меняет количество одного вида на целое (обычно ±1), не опускаясь ниже 0 и не превышая лимиты группы. */
export function debugAdjustCount(counts: DebugEnemyCounts, kind: AnyEnemyKind, delta: number): DebugEnemyCounts {
  if (!isValidEnemyKind(kind) || !Number.isFinite(delta)) return cloneDebugCounts(counts);
  const current = clampDebugCount(counts[kind] ?? 0);
  let next = clampDebugCount(current + Math.trunc(delta));
  if (next > current) {
    const roomKind = debugMaxCountForKind(kind) - current;
    const roomTotal = DEBUG_GROUP_TOTAL_LIMIT - debugCountTotal(counts);
    next = current + Math.min(next - current, Math.max(0, roomKind), Math.max(0, roomTotal));
  }
  const copy = cloneDebugCounts(counts);
  if (next <= 0) delete copy[kind];
  else copy[kind] = next;
  return copy;
}

/** Разворачивает состав группы в стабильный список видов для призыва. */
export function debugExpandCounts(counts: DebugEnemyCounts): AnyEnemyKind[] {
  const kinds: AnyEnemyKind[] = [];
  for (const def of ALL_ENEMY_DEFS) {
    const kind = def.kind;
    if (!isValidEnemyKind(kind)) continue;
    const count = Math.min(debugMaxCountForKind(kind), clampDebugCount(counts[kind] ?? 0));
    for (let i = 0; i < count && kinds.length < DEBUG_GROUP_TOTAL_LIMIT; i++) {
      kinds.push(kind);
    }
  }
  return kinds;
}

export function createEmptyDebugSlots(): DebugSlots {
  return Array.from({ length: DEBUG_SLOT_COUNT }, () => null);
}

/** Клавиши 1..9 и 0 соответствуют слотам 1..10 (индексы 0..9). */
export function debugSlotIndexFromCode(code: string): number | null {
  if (code === 'Digit0' || code === 'Numpad0') return 9;
  const match = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  return match ? Number(match[1]) - 1 : null;
}

/** Подпись клавиши слота: 1..9 и 0 для десятого. */
export function debugSlotKeyLabel(index: number): string {
  const normalized = ((Math.floor(index) % DEBUG_SLOT_COUNT) + DEBUG_SLOT_COUNT) % DEBUG_SLOT_COUNT;
  return normalized === 9 ? '0' : String(normalized + 1);
}

/** Безопасно разбирает сохранённые слоты групп из localStorage. */
export function normalizeDebugSlots(raw: unknown): DebugSlots {
  let data = raw;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return createEmptyDebugSlots();
    }
  }
  if (data && typeof data === 'object' && !Array.isArray(data) && Array.isArray((data as { slots?: unknown }).slots)) {
    data = (data as { slots: unknown[] }).slots;
  }
  const slots = createEmptyDebugSlots();
  if (!Array.isArray(data)) return slots;
  for (let index = 0; index < DEBUG_SLOT_COUNT; index++) {
    const rawSlot = data[index];
    if (!rawSlot || typeof rawSlot !== 'object') continue;
    const counts: DebugEnemyCounts = {};
    let totalForSlot = 0;
    for (const [kind, value] of Object.entries(rawSlot as Record<string, unknown>)) {
      if (!isValidEnemyKind(kind) || typeof value !== 'number' || !Number.isFinite(value)) continue;
      const requested = clampDebugCount(value);
      if (requested <= 0) continue;
      const max = Math.min(debugMaxCountForKind(kind), DEBUG_GROUP_TOTAL_LIMIT);
      const count = Math.min(requested, max, DEBUG_GROUP_TOTAL_LIMIT - totalForSlot);
      if (count <= 0) continue;
      counts[kind] = count;
      totalForSlot += count;
    }
    if (totalForSlot > 0) slots[index] = counts;
  }
  return slots;
}
