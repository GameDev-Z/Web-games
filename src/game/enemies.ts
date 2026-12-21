// ВРЕМЕННАЯ ЗАГЛУШКА для ветки heroes-combat.
// Полноценные 15 видов врагов, их ИИ и босс будут добавлены в ветках enemies и game-modes.
import { ENEMY_KINDS } from './constants';
import type { AnyEnemyKind, Enemy, EnemyDef } from './types';
import type { Game } from './Game';

const placeholders = new Map<AnyEnemyKind, EnemyDef>();

function placeholderDef(kind: AnyEnemyKind): EnemyDef {
  let def = placeholders.get(kind);
  if (!def) {
    def = {
      kind,
      name: kind,
      title: '',
      description: '',
      feature: '',
      threat: 1,
      unlockWave: 1,
      radius: kind === 'boss' ? 60 : 18,
      hp: kind === 'boss' ? 3000 : 40,
      speed: 70,
      damage: 8,
      xp: 4,
      cost: 1,
      color: '#ff8a8a',
      isBoss: kind === 'boss',
    };
    placeholders.set(kind, def);
  }
  return def;
}

export function getEnemyDef(kind: AnyEnemyKind): EnemyDef {
  return placeholderDef(kind);
}

export function createEnemy(
  _game: Game,
  def: EnemyDef,
  id: number,
  x: number,
  y: number,
  opts: { mini?: boolean; summoned?: boolean; hpMult?: number; damageMult?: number; fromSummon?: boolean } = {},
): Enemy {
  const hpMult = opts.hpMult ?? 1;
  const dmgMult = opts.damageMult ?? 1;
  const scale = opts.mini ? 0.65 : 1;
  return {
    id,
    kind: def.kind,
    x,
    y,
    radius: def.radius * scale,
    hp: def.hp * hpMult,
    maxHp: def.hp * hpMult,
    speed: def.speed,
    damage: def.damage * dmgMult,
    baseDamage: def.damage * dmgMult,
    xp: def.xp,
    facing: 0,
    animTime: 0,
    state: 'chase',
    timer: 0,
    attackCd: 0,
    hitFlash: 0,
    slowUntil: 0,
    slowFactor: 1,
    stunUntil: 0,
    knockVx: 0,
    knockVy: 0,
    mini: opts.mini ?? false,
    summoned: opts.summoned ?? false,
    intangible: false,
    shieldUp: false,
    telegraph: 0,
    seed: Math.random() * Math.PI * 2,
    isBoss: def.kind === 'boss',
    hpScale: hpMult,
  };
}

export function updateEnemyAI(_game: Game, _enemy: Enemy, _dt: number): void {
  // заглушка
  void ENEMY_KINDS;
}
