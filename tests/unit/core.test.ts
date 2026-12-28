import { describe, expect, it } from 'vitest';
import { angleDiff, clamp, RNG } from '../../src/game/rng';
import { Camera } from '../../src/game/camera';
import { ARENA_H, ARENA_W, ARENA_CX, ARENA_CY } from '../../src/game/constants';

describe('RNG', () => {
  it('is deterministic for the same seed', () => {
    const a = new RNG(12345);
    const b = new RNG(12345);
    const seqA = Array.from({ length: 8 }, () => a.next());
    const seqB = Array.from({ length: 8 }, () => b.next());
    expect(seqA).toEqual(seqB);
    expect(new Set(seqA).size).toBeGreaterThan(5);
  });

  it('shuffle does not mutate the source array', () => {
    const src = [1, 2, 3, 4, 5];
    const rng = new RNG(7);
    const shuffled = rng.shuffle(src);
    expect(src).toEqual([1, 2, 3, 4, 5]);
    expect([...shuffled].sort()).toEqual(src);
  });
});

describe('math helpers', () => {
  it('clamps values', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-2, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });

  it('wraps angle difference to [-PI, PI]', () => {
    expect(angleDiff(0.1, 0.4)).toBeCloseTo(0.3);
    expect(angleDiff(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2);
    expect(Math.abs(angleDiff(0, Math.PI * 2))).toBeLessThan(1e-9);
  });
});

describe('Camera', () => {
  it('computes zoom and view size for a desktop viewport', () => {
    const cam = new Camera();
    cam.resize(1440, 900);
    expect(cam.zoom).toBeCloseTo((1440 / 1180) * 0.6);
    expect(cam.viewW).toBeCloseTo(1440 / cam.zoom);
    expect(cam.viewH).toBeCloseTo(900 / cam.zoom);
  });

  it('gives the same wider FOV at 100% browser zoom as 60% browser zoom', () => {
    const cam = new Camera();
    cam.resize(1920, 1080);
    expect(cam.zoom).toBeCloseTo(1.28 * 0.6);
    expect(cam.viewW).toBeCloseTo(2500);
    expect(cam.viewH).toBeCloseTo(1080 / (1.28 * 0.6));
  });

  it('clamps its center to arena bounds', () => {
    const cam = new Camera();
    cam.resize(1440, 900);
    cam.snapTo(-5000, 99999);
    expect(cam.x).toBeGreaterThanOrEqual(cam.viewW / 2);
    expect(cam.y).toBeLessThanOrEqual(ARENA_H - cam.viewH / 2);
    cam.snapTo(ARENA_CX, ARENA_CY);
    expect(cam.x).toBe(ARENA_CX);
    expect(cam.y).toBe(ARENA_CY);
    expect(cam.worldToScreen(ARENA_CX, ARENA_CY)).toEqual({ x: 720, y: 450 });
    expect(ARENA_W).toBeGreaterThan(2000);
  });
});
