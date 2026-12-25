import { ATTR_MAX, ATTR_MIN } from './constants';
import { ALL_ENEMY_DEFS } from './enemies';
import type { AnyEnemyKind } from './types';

/** Отладочный режим доступен только в dev-сборке (`npm run dev`). */
export const DEV_MODE = import.meta.env.DEV === true;

export const DEBUG_GROUPS_STORAGE_KEY = 'sumrak.debugGroups.v1';
export const DEBUG_GROUP_LIMIT = 20;
export const DEBUG_GROUP_ENEMY_LIMIT = 50;

export interface SavedEnemyEntry {
  kind: AnyEnemyKind;
  count: number;
}

export interface SavedEnemyGroup {
  id: string;
  name: string;
  enemies: SavedEnemyEntry[];
}

const VALID_ENEMY_KINDS = new Set<AnyEnemyKind>(ALL_ENEMY_DEFS.map((def) => def.kind));

export function isValidEnemyKind(kind: unknown): kind is AnyEnemyKind {
  return typeof kind === 'string' && VALID_ENEMY_KINDS.has(kind as AnyEnemyKind);
}

export function clampDebugAttr(value: number): number {
  if (!Number.isFinite(value)) return ATTR_MIN;
  return Math.max(ATTR_MIN, Math.min(ATTR_MAX, Math.round(value)));
}

/** Сжимает список видов врагов в группу «вид → количество», сохраняя порядок первого появления. */
export function summarizeEnemyKinds(kinds: readonly AnyEnemyKind[]): SavedEnemyEntry[] {
  const counts = new Map<AnyEnemyKind, number>();
  for (const kind of kinds) {
    if (!isValidEnemyKind(kind)) continue;
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  return [...counts.entries()].map(([kind, count]) => ({ kind, count }));
}

/** Разворачивает сохранённую группу обратно в список видов для призыва. */
export function expandEnemyGroup(entries: readonly SavedEnemyEntry[]): AnyEnemyKind[] {
  const kinds: AnyEnemyKind[] = [];
  for (const entry of entries) {
    if (!isValidEnemyKind(entry.kind)) continue;
    const count = Math.max(1, Math.min(DEBUG_GROUP_ENEMY_LIMIT, Math.round(entry.count)));
    for (let i = 0; i < count; i++) kinds.push(entry.kind);
  }
  return kinds;
}

/** Безопасно разбирает сохранённые в localStorage отладочные группы. */
export function normalizeSavedGroups(raw: unknown): SavedEnemyGroup[] {
  let data = raw;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(data)) return [];
  const groups: SavedEnemyGroup[] = [];
  const seenIds = new Set<string>();
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<SavedEnemyGroup>;
    if (typeof rec.id !== 'string' || !rec.id || seenIds.has(rec.id)) continue;
    if (typeof rec.name !== 'string' || !rec.name.trim()) continue;
    if (!Array.isArray(rec.enemies)) continue;
    const enemies: SavedEnemyEntry[] = [];
    for (const entry of rec.enemies) {
      if (!entry || typeof entry !== 'object') continue;
      const kind = (entry as Partial<SavedEnemyEntry>).kind;
      const count = (entry as Partial<SavedEnemyEntry>).count;
      if (!isValidEnemyKind(kind) || typeof count !== 'number' || !Number.isFinite(count)) continue;
      const safeCount = Math.max(1, Math.min(DEBUG_GROUP_ENEMY_LIMIT, Math.round(count)));
      enemies.push({ kind, count: safeCount });
    }
    if (enemies.length === 0) continue;
    seenIds.add(rec.id);
    groups.push({ id: rec.id, name: rec.name.trim().slice(0, 60), enemies });
    if (groups.length >= DEBUG_GROUP_LIMIT) break;
  }
  return groups;
}
