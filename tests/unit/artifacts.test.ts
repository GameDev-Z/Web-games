import { describe, expect, it } from 'vitest';
import {
  ARTIFACTS,
  ARTIFACT_IDS,
  ARTIFACT_LIST,
  ARTIFACT_RARITY_LABEL,
  artifactChoices,
  artifactPotency,
  artifactRarityWeights,
  getArtifact,
  rollArtifact,
} from '../../src/game/artifacts';
import { HEROES } from '../../src/game/heroes';
import { baseAttrs, deriveStats } from '../../src/game/upgrades';
import { RNG } from '../../src/game/rng';
import type { ArtifactId, AttrId } from '../../src/game/types';

const attrs = (p: number, a: number, v: number, ar: number, el = 1, res = 1, lk = 1): Record<AttrId, number> => ({
  power: p,
  agility: a,
  vitality: v,
  arcana: ar,
  element: el,
  resilience: res,
  luck: lk,
});

describe('artifact collection', () => {
  it('defines 25 unique artifacts with icons, descriptions and flavor', () => {
    expect(ARTIFACT_LIST).toHaveLength(25);
    expect(ARTIFACT_IDS).toHaveLength(25);
    expect(new Set(ARTIFACT_LIST.map((a) => a.id)).size).toBe(25);
    expect(new Set(ARTIFACT_LIST.map((a) => a.name)).size).toBe(25);
    expect(new Set(ARTIFACT_LIST.map((a) => a.icon)).size).toBeGreaterThanOrEqual(23);
    for (const artifact of ARTIFACT_LIST) {
      expect(artifact.description.length).toBeGreaterThan(12);
      expect(artifact.flavor.length).toBeGreaterThan(10);
      expect(artifact.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(['rare', 'epic', 'legendary']).toContain(artifact.rarity);
      expect(ARTIFACT_RARITY_LABEL[artifact.rarity].length).toBeGreaterThan(4);
      expect(artifact.category.length).toBeGreaterThanOrEqual(2);
      expect(getArtifact(artifact.id)).toBe(artifact);
      expect(ARTIFACTS[artifact.id]).toBe(artifact);
    }
    // Редких больше, эпические — заготовки, легендарные — ядро билдов
    const rarities = ARTIFACT_LIST.map((a) => a.rarity);
    expect(rarities.filter((r) => r === 'rare')).toHaveLength(11);
    expect(rarities.filter((r) => r === 'epic')).toHaveLength(10);
    expect(rarities.filter((r) => r === 'legendary')).toHaveLength(4);
  });

  it('offers exactly three distinct unowned artifacts for the choice modal', () => {
    const rng = new RNG(9001);
    const seenFirst = new Set<ArtifactId>();
    for (let run = 0; run < 30; run++) {
      const offer = artifactChoices([], rng);
      expect(offer).toHaveLength(3);
      expect(new Set(offer.map((a) => a.id)).size).toBe(3);
      seenFirst.add(offer[0].id);
      // Предложение не зависит от уже собранных артефактов
      const owned: ArtifactId[] = ['ember', 'second_heart', 'wind_feather'];
      const filtered = artifactChoices(owned, rng);
      expect(filtered).toHaveLength(3);
      for (const a of filtered) expect(owned).not.toContain(a.id);
    }
    expect(seenFirst.size).toBeGreaterThan(5);
    // Когда осталось меньше трёх — показываем сколько есть
    const almostAll = ARTIFACT_LIST.slice(0, ARTIFACT_LIST.length - 2).map((a) => a.id);
    const lastTwo = artifactChoices(almostAll, rng);
    expect(lastTwo).toHaveLength(2);
    expect(new Set(lastTwo.map((a) => a.id))).toEqual(new Set(ARTIFACT_LIST.slice(-2).map((a) => a.id)));
    const oneLeft = artifactChoices(ARTIFACT_LIST.slice(0, ARTIFACT_LIST.length - 1).map((a) => a.id), rng);
    expect(oneLeft).toHaveLength(1);
    expect(artifactChoices([...ARTIFACT_IDS], rng)).toEqual([]);
  });

  it('rarity weights favor rare artifacts and Luck raises epic/legendary chances', () => {
    const base = artifactRarityWeights(1);
    const lucky = artifactRarityWeights(10);
    expect(base.rare).toBeGreaterThan(base.epic);
    expect(base.epic).toBeGreaterThan(base.legendary);
    expect(lucky.epic).toBeGreaterThan(base.epic);
    expect(lucky.legendary).toBeGreaterThan(base.legendary);
    expect(base.rare / (base.rare + base.epic + base.legendary)).toBeGreaterThan(0.7);
    expect(lucky.epic / (lucky.rare + lucky.epic + lucky.legendary)).toBeGreaterThan(base.epic / (base.rare + base.epic + base.legendary));
    // Эмпирически: при высокой Удаче легендарных и эпических карточек в предложениях больше
    const countHigh = (luck: number, seed: number): number => {
      const rng = new RNG(seed);
      let high = 0;
      for (let i = 0; i < 300; i++) {
        for (const a of artifactChoices([], rng, 3, luck)) {
          if (a.rarity !== 'rare') high++;
        }
      }
      return high;
    };
    expect(countHigh(10, 123)).toBeGreaterThan(countHigh(1, 123));
  });

  it('rolls only unowned artifacts and returns null when all are collected', () => {
    const rng = new RNG(2024);
    const owned: ArtifactId[] = [];
    const seen = new Set<ArtifactId>();
    for (let i = 0; i < ARTIFACT_LIST.length; i++) {
      const next = rollArtifact(owned, rng);
      expect(next).not.toBeNull();
      expect(owned).not.toContain(next!.id);
      seen.add(next!.id);
      owned.push(next!.id);
    }
    expect(seen.size).toBe(ARTIFACT_LIST.length);
    expect(rollArtifact(owned, rng)).toBeNull();
    expect(owned.sort()).toEqual([...ARTIFACT_IDS].sort());
  });

  it('artifact potency scales with luck and lucky coin', () => {
    expect(artifactPotency(1, [])).toBeCloseTo(1);
    expect(artifactPotency(6, [])).toBeCloseTo(1.2);
    expect(artifactPotency(1, ['lucky_coin'])).toBeCloseTo(1.2);
    expect(artifactPotency(6, ['lucky_coin'])).toBeCloseTo(1.44);
  });

  it('every artifact id is wired into derived stats without errors', () => {
    for (const id of ARTIFACT_IDS) {
      const stats = deriveStats(HEROES.iskra, baseAttrs(), [id]);
      expect(stats.maxHp).toBeGreaterThan(0);
      expect(stats.damageMult).toBeGreaterThan(0);
      expect(Number.isFinite(stats.elementResist)).toBe(true);
    }
  });
});

describe('artifact effects in derived stats', () => {
  it('elemental artifacts boost only their element', () => {
    const base = deriveStats(HEROES.iskra, baseAttrs());
    expect(base.elementMult.fire).toBeCloseTo(1);
    const fire = deriveStats(HEROES.iskra, baseAttrs(), ['ember']);
    expect(fire.elementMult.fire).toBeCloseTo(1.3);
    expect(fire.elementMult.frost).toBeCloseTo(1);
    const frost = deriveStats(HEROES.iskra, baseAttrs(), ['frost_vein']);
    expect(frost.elementMult.frost).toBeCloseTo(1.3);
    const storm = deriveStats(HEROES.iskra, baseAttrs(), ['lightning_rod']);
    expect(storm.elementMult.storm).toBeCloseTo(1.3);
    const poison = deriveStats(HEROES.iskra, baseAttrs(), ['venom_vial']);
    expect(poison.elementMult.poison).toBeCloseTo(1.3);
  });

  it('lucky coin amplifies other artifacts, but not itself', () => {
    const withEmber = deriveStats(HEROES.iskra, baseAttrs(), ['ember']);
    expect(withEmber.elementMult.fire).toBeCloseTo(1 + 0.3);
    const withCoinAndEmber = deriveStats(HEROES.iskra, baseAttrs(), ['ember', 'lucky_coin']);
    expect(withCoinAndEmber.elementMult.fire).toBeCloseTo(1 + 0.36);
    // Удача 6 (+20% к артефактам)
    const lucky = deriveStats(HEROES.iskra, attrs(1, 1, 1, 1, 1, 1, 6), ['ember']);
    expect(lucky.elementMult.fire).toBeCloseTo(1 + 0.36);
  });

  it('stat artifacts modify health, speed, crits, attack speed, area and pickup radius', () => {
    const hero = HEROES.vyuga;
    const base = deriveStats(hero, baseAttrs());
    const giant = deriveStats(hero, baseAttrs(), ['giant_heart']);
    expect(giant.maxHp).toBe(Math.round(hero.baseHp * 1.25));

    const wind = deriveStats(hero, baseAttrs(), ['wind_feather']);
    expect(wind.moveSpeed).toBeCloseTo(base.moveSpeed * 1.1);
    expect(wind.dashCooldownMult).toBeCloseTo(0.8);
    // Вместе с порогом Ловкости 3 Вьюги (−20% перезарядки рывка): 0.8 × 0.8
    expect(deriveStats(hero, attrs(1, 3, 1, 1), ['wind_feather']).dashCooldownMult).toBeCloseTo(0.64);

    const claw = deriveStats(hero, baseAttrs(), ['raven_claw']);
    expect(claw.critChance).toBeCloseTo(base.critChance + 0.08);
    expect(claw.critMult).toBeCloseTo(2.25);
    // У Искры уже есть 18% крита от пассивки
    expect(deriveStats(HEROES.iskra, baseAttrs(), ['raven_claw']).critChance).toBeCloseTo(0.26);

    const hourglass = deriveStats(hero, baseAttrs(), ['hourglass']);
    expect(hourglass.attackSpeedMult).toBeCloseTo(base.attackSpeedMult * 1.12);
    expect(hourglass.cooldownMult).toBeCloseTo(0.9);
    expect(hourglass.dashCooldownMult).toBeCloseTo(base.dashCooldownMult * 0.9);
    // «Песочные часы» ускоряют и периодические способности, и поддерживающие импульсы
    const vyugaPulse = deriveStats(HEROES.vyuga, attrs(1, 1, 1, 1, 6), []);
    const vyugaPulseFast = deriveStats(HEROES.vyuga, attrs(1, 1, 1, 1, 6), ['hourglass']);
    expect(vyugaPulse.supportPulses[0].interval).toBeCloseTo(7);
    expect(vyugaPulseFast.supportPulses[0].interval).toBeCloseTo(7 * 0.9);
    const iskraStrike = deriveStats(HEROES.iskra, attrs(1, 1, 1, 6), ['hourglass']);
    expect(iskraStrike.periodicStrike?.interval).toBeCloseTo(4.5 * 0.9);

    const lens = deriveStats(hero, baseAttrs(), ['star_lens']);
    expect(lens.areaMult).toBeCloseTo(1.18);
    expect(lens.pickupRadius).toBeCloseTo(86 * 1.15);

    const magnet = deriveStats(hero, baseAttrs(), ['wanderer_magnet']);
    expect(magnet.pickupRadius).toBeCloseTo(86 * 1.25);
    expect(magnet.pickupHeal).toBe(1);
  });

  it('combat artifacts: execute, lifesteal, shields, thorns, extra life and proc flags', () => {
    const hero = HEROES.iskra;
    const base = deriveStats(hero, baseAttrs());

    const fang = deriveStats(hero, baseAttrs(), ['hunter_fang']);
    expect(fang.weaponMaxHpPct).toBeCloseTo(0.01);
    expect(fang.executeThreshold).toBe(0);
    expect(fang.executeBonus).toBe(0);

    const chalice = deriveStats(hero, baseAttrs(), ['blood_chalice']);
    expect(chalice.lifesteal).toBeCloseTo(base.lifesteal + 0.04);
    // У Клыка уже есть 10% вампиризма
    expect(deriveStats(HEROES.klyk, baseAttrs(), ['blood_chalice']).lifesteal).toBeCloseTo(0.14);

    const mirror = deriveStats(hero, baseAttrs(), ['mirror_shield']);
    expect(mirror.elementResist).toBeCloseTo(0.12);
    expect(mirror.damageTakenMult).toBeCloseTo(base.damageTakenMult * 0.95);

    const flags = deriveStats(hero, baseAttrs(), ['flame_heart', 'frost_beads', 'storm_horseshoe', 'toxic_tooth', 'second_heart']);
    expect(flags.flameHeart).toBe(true);
    expect(flags.frostBeads).toBe(true);
    expect(flags.stormHorseshoe).toBe(true);
    expect(flags.toxicTooth).toBe(true);
    expect(flags.secondHeart).toBe(true);
    // Без артефактов флаги выключены
    expect(base.flameHeart || base.frostBeads || base.stormHorseshoe || base.toxicTooth || base.secondHeart).toBe(false);
  });

  it('poison and incineration artifact sets prepare and define their playstyles', () => {
    const hero = HEROES.iskra;
    const rares = deriveStats(hero, baseAttrs(), ['venom_vial', 'toxic_sac']);
    expect(rares.poisonDurationBonus).toBeCloseTo(0.5);
    expect(rares.elementMult.poison).toBeCloseTo(1.3);

    const epicPoison = deriveStats(hero, baseAttrs(), ['toxic_tooth', 'venom_gland']);
    expect(epicPoison.toxicTooth).toBe(true);
    expect(epicPoison.poisonMaxHpTickPct).toBeCloseTo(0.001);
    expect(epicPoison.poisonTickIntervalMult).toBeCloseTo(1 / 1.2);
    expect(epicPoison.poisonStacking).toBe(false);

    const stacker = deriveStats(hero, baseAttrs(), ['plague_idol']);
    expect(stacker.poisonStacking).toBe(true);

    const burnRares = deriveStats(hero, baseAttrs(), ['ember', 'burn_wick']);
    expect(burnRares.elementMult.fire).toBeCloseTo(1.3);
    expect(burnRares.burnDurationBonus).toBeCloseTo(2);

    const pyre = deriveStats(hero, baseAttrs(), ['pyre']);
    expect(pyre.burnTriggerRatio).toBeCloseTo(0.2);
    expect(pyre.instantBurn).toBe(false);

    const solar = deriveStats(hero, baseAttrs(), ['solar_flare']);
    expect(solar.instantBurn).toBe(true);
  });

  it('resilience and mirror shield stack but stay within the 70% resistance cap', () => {
    const tank = deriveStats(HEROES.bum, attrs(1, 1, 1, 1, 1, 10, 10), ['mirror_shield']);
    expect(tank.elementResist).toBeGreaterThan(0.3);
    expect(tank.elementResist).toBeLessThanOrEqual(0.7);
    // Броня: 9% от Стойкости 10 + 5% от зеркального щита (с учётом силы артефактов)
    expect(tank.damageTakenMult).toBeLessThan(0.88 * 0.91);
    expect(tank.damageTakenMult).toBeGreaterThan(0.6);
  });
});
