import { describe, expect, it } from 'vitest';
import {
  DEBUG_GROUP_ENEMY_LIMIT,
  clampDebugAttr,
  expandEnemyGroup,
  isValidEnemyKind,
  normalizeSavedGroups,
  summarizeEnemyKinds,
} from '../../src/game/debug';
import { ATTR_MAX, ATTR_MIN } from '../../src/game/constants';
import type { AnyEnemyKind } from '../../src/game/types';

describe('debug helpers', () => {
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

  it('summarizes and expands an enemy group preserving counts and order', () => {
    const kinds: AnyEnemyKind[] = ['slime', 'bat', 'slime', 'slime_king', 'bat'];
    const entries = summarizeEnemyKinds(kinds);
    expect(entries).toEqual([
      { kind: 'slime', count: 2 },
      { kind: 'bat', count: 2 },
      { kind: 'slime_king', count: 1 },
    ]);
    expect(expandEnemyGroup(entries)).toEqual(['slime', 'slime', 'bat', 'bat', 'slime_king']);
  });

  it('clamps counts when expanding a saved group', () => {
    const expanded = expandEnemyGroup([{ kind: 'bat', count: 999 }, { kind: 'slime', count: 0 }]);
    expect(expanded.filter((kind) => kind === 'bat')).toHaveLength(DEBUG_GROUP_ENEMY_LIMIT);
    expect(expanded.filter((kind) => kind === 'slime')).toHaveLength(1);
  });

  it('normalizes saved groups from storage and drops malformed entries', () => {
    const raw = JSON.stringify([
      { id: 'g1', name: 'Группа 1', enemies: [{ kind: 'slime', count: 2 }, { kind: 'dragon', count: 1 }] },
      { id: 'g2', name: 'Пустая', enemies: [] },
      { id: 'g1', name: 'Дубль', enemies: [{ kind: 'bat', count: 1 }] },
      { id: 42, name: 'Плохая', enemies: [{ kind: 'bat', count: 1 }] },
    ]);
    expect(normalizeSavedGroups(raw)).toEqual([
      { id: 'g1', name: 'Группа 1', enemies: [{ kind: 'slime', count: 2 }] },
    ]);
    expect(normalizeSavedGroups('not json')).toEqual([]);
    expect(normalizeSavedGroups({})).toEqual([]);
  });
});
