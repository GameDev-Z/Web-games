import { describe, expect, it } from 'vitest';
import {
  DEBUG_GROUP_ENEMY_LIMIT,
  DEBUG_GROUP_TOTAL_LIMIT,
  DEBUG_SLOT_COUNT,
  clampDebugAttr,
  clampDebugCount,
  cloneDebugCounts,
  createEmptyDebugSlots,
  debugAdjustCount,
  debugCountTotal,
  debugExpandCounts,
  debugMaxCountForKind,
  debugSlotIndexFromCode,
  debugSlotKeyLabel,
  isValidEnemyKind,
  normalizeDebugSlots,
  type DebugEnemyCounts,
} from '../../src/game/debug';
import { ATTR_MAX, ATTR_MIN } from '../../src/game/constants';
import { menuTemplate } from '../../src/ui/templates';

describe('Debug Mode helpers', () => {
  it('clamps attribute values to the allowed range', () => {
    expect(clampDebugAttr(0)).toBe(ATTR_MIN);
    expect(clampDebugAttr(1)).toBe(ATTR_MIN);
    expect(clampDebugAttr(5.4)).toBe(5);
    expect(clampDebugAttr(99)).toBe(ATTR_MAX);
    expect(clampDebugAttr(Number.NaN)).toBe(ATTR_MIN);
  });

  it('validates enemy kinds', () => {
    expect(isValidEnemyKind('slime')).toBe(true);
    expect(isValidEnemyKind('boss')).toBe(true);
    expect(isValidEnemyKind('slime_king')).toBe(true);
    expect(isValidEnemyKind('dragon')).toBe(false);
    expect(isValidEnemyKind(null)).toBe(false);
  });

  it('keeps enemy counts integer and non-negative when adjusting plus/minus', () => {
    let counts: DebugEnemyCounts = {};
    counts = debugAdjustCount(counts, 'slime', 1);
    expect(counts).toEqual({ slime: 1 });
    counts = debugAdjustCount(counts, 'slime', 2);
    expect(counts).toEqual({ slime: 3 });
    counts = debugAdjustCount(counts, 'slime', -10);
    expect(counts).toEqual({});
    expect(counts.slime).toBeUndefined();
    expect(clampDebugCount(-5)).toBe(0);
    expect(clampDebugCount(3.9)).toBe(3);
    expect(clampDebugCount(Number.NaN)).toBe(0);
    // Дробная дельта округляется до целой, количество остаётся целым
    expect(debugAdjustCount({}, 'bat', 1.8)).toEqual({ bat: 1 });
  });

  it('enforces per-kind and total group limits', () => {
    expect(debugMaxCountForKind('slime')).toBe(DEBUG_GROUP_ENEMY_LIMIT);
    expect(debugMaxCountForKind('boss')).toBe(1);
    expect(debugMaxCountForKind('slime_king')).toBe(10);
    const many = debugAdjustCount({}, 'slime', 999);
    expect(many.slime).toBe(DEBUG_GROUP_ENEMY_LIMIT);
    const boss = debugAdjustCount({}, 'boss', 5);
    expect(boss.boss).toBe(1);
    const mixed: DebugEnemyCounts = { slime: 50, bat: 50 };
    expect(debugCountTotal(mixed)).toBe(DEBUG_GROUP_TOTAL_LIMIT);
    const overflow = debugAdjustCount(mixed, 'ghost', 1);
    expect(debugCountTotal(overflow)).toBe(DEBUG_GROUP_TOTAL_LIMIT);
    expect(overflow.ghost).toBeUndefined();
  });

  it('expands a group into a stable enemy list in ALL_ENEMY_DEFS order', () => {
    const entries: DebugEnemyCounts = { bat: 2, slime: 1, boss: 1, slime_king: 2 };
    expect(debugExpandCounts(entries)).toEqual(['slime', 'bat', 'bat', 'boss', 'slime_king', 'slime_king']);
    expect(debugExpandCounts({})).toEqual([]);
    expect(debugExpandCounts({ boss: 99 })).toEqual(['boss']);
  });

  it('maps keys 1..9 and 0 to group slots 1..10', () => {
    expect(DEBUG_SLOT_COUNT).toBe(10);
    expect(debugSlotIndexFromCode('Digit1')).toBe(0);
    expect(debugSlotIndexFromCode('Digit9')).toBe(8);
    expect(debugSlotIndexFromCode('Digit0')).toBe(9);
    expect(debugSlotIndexFromCode('Numpad5')).toBe(4);
    expect(debugSlotIndexFromCode('Numpad0')).toBe(9);
    expect(debugSlotIndexFromCode('KeyA')).toBeNull();
    expect(debugSlotKeyLabel(0)).toBe('1');
    expect(debugSlotKeyLabel(8)).toBe('9');
    expect(debugSlotKeyLabel(9)).toBe('0');
  });

  it('creates empty slots and clones only valid positive counts', () => {
    const slots = createEmptyDebugSlots();
    expect(slots).toHaveLength(DEBUG_SLOT_COUNT);
    expect(slots.every((slot) => slot === null)).toBe(true);
    expect(cloneDebugCounts({ slime: 2, bat: 0, ghost: -3, boss: 5 })).toEqual({ slime: 2, boss: 1 });
  });

  it('renders the Debug Mode menu button only when debug mode is available', () => {
    const base = { storyBest: 0, endlessBest: 0, musicEnabled: true, soundEnabled: true };
    const devMenu = menuTemplate({ ...base, debugModeAvailable: true });
    expect(devMenu).toContain('data-action="select-mode" data-mode="debug"');
    expect(devMenu).toContain('Debug Mode');
    const prodMenu = menuTemplate({ ...base, debugModeAvailable: false });
    expect(prodMenu).not.toContain('data-mode="debug"');
    expect(prodMenu).not.toContain('Debug Mode');
    // По умолчанию (флаг не передан) режим тоже скрыт
    expect(menuTemplate(base)).not.toContain('data-mode="debug"');
  });

  it('normalizes saved slots from storage and drops malformed entries', () => {
    const raw = JSON.stringify([
      { slime: 2, dragon: 5, bat: -1, ghost: 2.9 },
      null,
      { boss: 10, slime_king: 999 },
      { slime: '3' },
      { slime: 0 },
    ]);
    const slots = normalizeDebugSlots(raw);
    expect(slots).toHaveLength(DEBUG_SLOT_COUNT);
    expect(slots[0]).toEqual({ slime: 2, ghost: 2 });
    expect(slots[1]).toBeNull();
    expect(slots[2]).toEqual({ boss: 1, slime_king: 10 });
    expect(slots[3]).toBeNull();
    expect(slots[4]).toBeNull();
    expect(slots.slice(5).every((slot) => slot === null)).toBe(true);
    // Поддерживается и обёртка { slots: [...] }
    expect(normalizeDebugSlots(JSON.stringify({ slots: [{ bat: 1 }] }))[0]).toEqual({ bat: 1 });
    expect(normalizeDebugSlots('not json').every((slot) => slot === null)).toBe(true);
    expect(normalizeDebugSlots({}).every((slot) => slot === null)).toBe(true);
    // Лимит 100 применяется к каждой группе отдельно, а не ко всем слотам вместе
    const fullA = { slime: 50, bat: 50 };
    const fullB = { ghost: 50, skeleton: 50 };
    const many = normalizeDebugSlots(JSON.stringify([fullA, null, fullB]));
    expect(many[0]).toEqual(fullA);
    expect(many[2]).toEqual(fullB);
  });
});
