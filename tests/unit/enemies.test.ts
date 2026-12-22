import { describe, expect, it } from 'vitest';
import {
  ALL_ENEMY_DEFS,
  BOSS_DEF,
  ENEMY_DEFS,
  ENEMY_DEF_LIST,
  MINIBOSS_DEFS,
  MINIBOSS_LIST,
  getEnemyDef,
} from '../../src/game/enemies';
import { ENEMY_KINDS, STORY_WAVE_COUNT } from '../../src/game/constants';
import type { EnemyKind } from '../../src/game/types';

describe('hostile bestiary', () => {
  it('contains exactly 15 regular mobs, 3 minibosses and a boss', () => {
    expect(ENEMY_DEF_LIST).toHaveLength(15);
    expect(MINIBOSS_LIST).toHaveLength(3);
    expect(ALL_ENEMY_DEFS).toHaveLength(19);
    expect(new Set(ENEMY_DEF_LIST.map((e) => e.kind)).size).toBe(15);
    expect(ENEMY_DEF_LIST.map((e) => e.kind).sort()).toEqual([...ENEMY_KINDS].sort());
    expect(BOSS_DEF.isBoss).toBe(true);
    expect(BOSS_DEF.kind).toBe('boss');
    for (const kind of ENEMY_KINDS) {
      expect(getEnemyDef(kind)).toBe(ENEMY_DEFS[kind as EnemyKind]);
      expect(getEnemyDef(kind).isBoss).toBeFalsy();
      expect(getEnemyDef(kind).isMiniboss).toBeFalsy();
    }
    expect(getEnemyDef('boss')).toBe(BOSS_DEF);
    for (const mini of MINIBOSS_LIST) {
      expect(mini.isMiniboss).toBe(true);
      expect(mini.isBoss).toBeFalsy();
      expect(getEnemyDef(mini.kind)).toBe(MINIBOSS_DEFS[mini.kind as keyof typeof MINIBOSS_DEFS]);
      expect(mini.feature.toLowerCase()).toContain('артефакт');
    }
    expect(MINIBOSS_LIST.map((m) => m.kind).sort()).toEqual(['bone_baron', 'frost_queen', 'slime_king']);
  });

  it('every mob has distinct name, behavior feature, description and stats', () => {
    const names = new Set(ALL_ENEMY_DEFS.map((e) => e.name));
    const features = new Set(ALL_ENEMY_DEFS.map((e) => e.feature));
    const descriptions = new Set(ALL_ENEMY_DEFS.map((e) => e.description));
    expect(names.size).toBe(19);
    expect(features.size).toBe(19);
    expect(descriptions.size).toBe(19);
    for (const def of ALL_ENEMY_DEFS) {
      expect(def.name.length).toBeGreaterThan(3);
      expect(def.feature.length).toBeGreaterThan(15);
      expect(def.description.length).toBeGreaterThan(30);
      expect(def.title.length).toBeGreaterThan(2);
      expect(def.threat).toBeGreaterThanOrEqual(1);
      expect(def.threat).toBeLessThanOrEqual(5);
      expect(def.unlockWave).toBeGreaterThanOrEqual(1);
      expect(def.unlockWave).toBeLessThanOrEqual(STORY_WAVE_COUNT);
      expect(def.hp).toBeGreaterThan(0);
      expect(def.speed).toBeGreaterThan(0);
      expect(def.damage).toBeGreaterThan(0);
      expect(def.xp).toBeGreaterThan(0);
      expect(def.color).toMatch(/^#[0-9a-f]{6}$/i);
    }
    const hpValues = new Set(ENEMY_DEF_LIST.map((e) => e.hp));
    expect(hpValues.size).toBeGreaterThanOrEqual(10);
  });

  it('covers every unlock wave from 1 to 12', () => {
    const waves = new Set(ENEMY_DEF_LIST.map((e) => e.unlockWave));
    for (let wave = 1; wave <= 12; wave++) {
      expect(waves.has(wave)).toBe(true);
    }
  });

  it('every enemy has an attack element and elemental weaknesses/resistances', () => {
    const elements = ['physical', 'fire', 'frost', 'storm', 'poison'];
    const attackElements = new Set<string>();
    for (const def of ALL_ENEMY_DEFS) {
      expect(elements).toContain(def.element);
      attackElements.add(def.element);
      const res = def.resist ?? {};
      const entries = Object.entries(res);
      expect(entries.length).toBeGreaterThanOrEqual(2);
      for (const [element, value] of entries) {
        expect(elements).toContain(element);
        expect(element).not.toBe('physical');
        expect(value).toBeGreaterThanOrEqual(-0.5);
        expect(value).toBeLessThanOrEqual(0.95);
      }
      // У каждого моба есть хотя бы одна слабость или заметное сопротивление
      expect(entries.some(([, value]) => Math.abs(value) >= 0.2)).toBe(true);
    }
    expect(attackElements).toEqual(new Set(['physical', 'fire', 'frost', 'storm', 'poison']));
    // Стихийные тематические враги
    expect(ENEMY_DEFS.slime.resist?.fire).toBeLessThan(0);
    expect(ENEMY_DEFS.frost.resist?.frost).toBeGreaterThan(0.7);
    expect(ENEMY_DEFS.imp.resist?.fire).toBeGreaterThan(0.5);
    expect(ENEMY_DEFS.frost.element).toBe('frost');
    expect(ENEMY_DEFS.imp.element).toBe('fire');
  });

  it('boss is significantly stronger than regular mobs', () => {
    const maxRegularHp = Math.max(...ENEMY_DEF_LIST.map((e) => e.hp));
    expect(BOSS_DEF.hp).toBeGreaterThan(maxRegularHp * 10);
    expect(BOSS_DEF.radius).toBeGreaterThan(50);
    expect(BOSS_DEF.threat).toBe(5);
  });
});
