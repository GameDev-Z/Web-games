import type { Enemy, EnemyKind, Vec } from './types';
import type { Game } from './Game';

type BossPending = 'burst' | 'charge' | 'summon' | 'spiral';

const SEQUENCE_PHASE_1: BossPending[] = ['burst', 'charge', 'burst', 'summon'];
const SEQUENCE_PHASE_2: BossPending[] = ['burst', 'spiral', 'charge', 'summon', 'burst', 'spiral', 'charge'];

const ADDS_PHASE_1: EnemyKind[] = ['bat', 'imp', 'leech', 'slime'];
const ADDS_PHASE_2: EnemyKind[] = ['imp', 'hound', 'leech', 'wisp', 'bat'];

/**
 * ИИ босса «Пожиратель Сумрака»:
 *  - залп сфер по кругу + прицельные сферы;
 *  - таран с телеграфом и ударной волной;
 *  - призыв свиты;
 *  - во второй фазе (≤ 50% HP) — спиральные залпы и ускорение.
 */
export function updateBossAI(game: Game, enemy: Enemy, dt: number): void {
  const boss = enemy.boss;
  if (!boss || enemy.hp <= 0) return;
  const p = game.player;
  const dx = p.x - enemy.x;
  const dy = p.y - enemy.y;
  const d = Math.hypot(dx, dy) || 1;
  const ang = Math.atan2(dy, dx);
  const slow = game.time < enemy.slowUntil ? enemy.slowFactor : 1;
  const phase2 = boss.phase === 2;

  // Переход во вторую фазу
  if (boss.phase === 1 && enemy.hp <= enemy.maxHp * 0.5) {
    boss.phase = 2;
    boss.enragedShown = true;
    boss.mode = 'recover';
    boss.modeTimer = 0.55;
    boss.pending = null;
    enemy.telegraph = 0.55;
    game.triggerBossEnrage(enemy);
  }

  const moveSpeed = enemy.speed * (boss.phase === 2 ? 1.28 : 1) * slow;

  switch (boss.mode) {
    case 'intro': {
      enemy.facing = ang;
      boss.modeTimer -= dt;
      enemy.timer = Math.max(0, boss.modeTimer);
      enemy.telegraph = 0;
      if (boss.modeTimer <= 0) {
        boss.mode = 'idle';
        boss.modeTimer = 0.35;
      }
      return;
    }

    case 'idle': {
      enemy.facing = ang;
      // Держит дистанцию, плавно обходя героя
      const tangent = ang + Math.PI / 2;
      if (d > 300) {
        enemy.x += Math.cos(ang) * moveSpeed * 0.62 * dt;
        enemy.y += Math.sin(ang) * moveSpeed * 0.62 * dt;
      } else if (d < 200) {
        enemy.x -= Math.cos(ang) * moveSpeed * 0.5 * dt;
        enemy.y -= Math.sin(ang) * moveSpeed * 0.5 * dt;
      } else {
        enemy.x += Math.cos(tangent) * moveSpeed * 0.32 * dt;
        enemy.y += Math.sin(tangent) * moveSpeed * 0.32 * dt;
      }
      boss.modeTimer -= dt;
      if (boss.modeTimer <= 0) {
        let next = chooseNext(game, boss);
        if (next === 'summon' && game.aliveEnemies.filter((e) => !e.isBoss).length > 14) {
          next = 'burst';
        }
        boss.pending = next;
        if (next === 'burst') {
          boss.mode = 'windup';
          boss.modeTimer = 0.62;
        } else if (next === 'charge') {
          boss.mode = 'windup';
          boss.modeTimer = 0.82;
          boss.chargeX = Math.cos(ang);
          boss.chargeY = Math.sin(ang);
          enemy.lockedAngle = ang;
          game.fx.ring(enemy.x, enemy.y, 120, 0.4, '#ff5d73', 6);
        } else if (next === 'summon') {
          boss.mode = 'windup';
          boss.modeTimer = 0.72;
        } else {
          boss.mode = 'windup';
          boss.modeTimer = 0.55;
        }
        enemy.telegraph = boss.modeTimer;
      }
      return;
    }

    case 'windup': {
      boss.modeTimer -= dt;
      enemy.timer = Math.max(0, boss.modeTimer);
      enemy.telegraph = Math.max(0, boss.modeTimer);
      if (boss.pending === 'charge') {
        // Целится в героя до последнего момента, затем фиксирует направление
        if (boss.modeTimer > 0.16) {
          boss.chargeX = Math.cos(ang);
          boss.chargeY = Math.sin(ang);
          enemy.lockedAngle = ang;
          enemy.facing = ang;
        }
      } else {
        enemy.facing = ang;
      }
      if (boss.modeTimer > 0) return;

      if (boss.pending === 'burst') {
        fireBurst(game, enemy, ang, phase2);
        boss.mode = 'recover';
        boss.modeTimer = phase2 ? 0.95 : 1.2;
      } else if (boss.pending === 'charge') {
        boss.mode = 'charge';
        boss.modeTimer = 0.56;
        enemy.lockedAngle = Math.atan2(boss.chargeY, boss.chargeX);
        enemy.facing = enemy.lockedAngle;
        enemy.attackCd = Math.max(enemy.attackCd, 0.5);
        boss.pending = null;
        game.fx.ring(enemy.x, enemy.y, 90, 0.3, '#ff8fc7', 6, false, 30);
      } else if (boss.pending === 'summon') {
        summonAdds(game, enemy, phase2);
        boss.mode = 'recover';
        boss.modeTimer = 1.25;
        boss.pending = null;
      } else if (boss.pending === 'spiral') {
        boss.mode = 'spiral';
        boss.modeTimer = 0.1;
        boss.spiralLeft = phase2 ? 5 : 4;
        boss.spiralAngle = ang;
        boss.pending = null;
      }
      return;
    }

    case 'charge': {
      boss.modeTimer -= dt;
      enemy.timer = Math.max(0, boss.modeTimer);
      const la = enemy.lockedAngle ?? ang;
      enemy.facing = la;
      const chargeSpeed = 560 * (slow < 1 ? 0.75 : 1);
      enemy.x += Math.cos(la) * chargeSpeed * dt;
      enemy.y += Math.sin(la) * chargeSpeed * dt;
      if (game.chanceForPlayer(0.7)) {
        game.fx.burst(enemy.x - Math.cos(la) * 24, enemy.y - Math.sin(la) * 24 + 16, 1, {
          colors: ['#b18cff', '#ff5d73', '#3a2470'],
          speedMin: 10,
          speedMax: 50,
          sizeMin: 6,
          sizeMax: 12,
          lifeMin: 0.2,
          lifeMax: 0.4,
          shape: 'dot',
          behind: true,
        });
      }
      const b = game.playBounds;
      const hitWall = enemy.x <= b.minX + 5 || enemy.x >= b.maxX - 5 || enemy.y <= b.minY + 5 || enemy.y >= b.maxY - 5;
      if (boss.modeTimer <= 0 || hitWall) {
        game.scheduleEnemyBlast(enemy.x, enemy.y, 150, 0.34, enemy.baseDamage * 1.25, 'shockwave', '#ff8a3d', 'storm');
        game.fx.ring(enemy.x, enemy.y, 100, 0.32, '#ffd15c', 7);
        boss.mode = 'recover';
        boss.modeTimer = phase2 ? 1.0 : 1.3;
      }
      return;
    }

    case 'spiral': {
      enemy.facing = ang;
      boss.modeTimer -= dt;
      if (boss.modeTimer <= 0 && boss.spiralLeft > 0) {
        boss.modeTimer = 0.24;
        const waves = 6;
        for (let i = 0; i < waves; i++) {
          const a = boss.spiralAngle + (i / waves) * Math.PI * 2;
          spawnBossOrb(game, enemy, a, 178, enemy.baseDamage * 0.72, 9);
        }
        // Один прицельный сгусток в каждом втором залпе
        if (boss.spiralLeft % 2 === 0) {
          spawnBossOrb(game, enemy, ang, 235, enemy.baseDamage * 0.65, 8);
        }
        boss.spiralAngle += 0.42;
        boss.spiralLeft--;
        game.fx.ring(enemy.x, enemy.y, 72, 0.22, phase2 ? '#ff8fc7' : '#b18cff', 4, false, 30);
      }
      if (boss.spiralLeft <= 0) {
        boss.mode = 'recover';
        boss.modeTimer = phase2 ? 0.9 : 1.15;
      }
      return;
    }

    case 'burst':
    case 'summon': {
      boss.modeTimer -= dt;
      if (boss.modeTimer <= 0) {
        boss.mode = 'recover';
        boss.modeTimer = 1.0;
      }
      return;
    }

    case 'recover': {
      enemy.facing = ang;
      boss.modeTimer -= dt;
      boss.pending = null;
      // Медленно надвигается
      if (d > 260) {
        enemy.x += Math.cos(ang) * moveSpeed * 0.35 * dt;
        enemy.y += Math.sin(ang) * moveSpeed * 0.35 * dt;
      }
      if (boss.modeTimer <= 0) {
        boss.mode = 'idle';
        boss.modeTimer = phase2 ? game.rng.range(0.35, 0.6) : game.rng.range(0.6, 0.9);
      }
      return;
    }
  }
}

function chooseNext(game: Game, boss: NonNullable<Enemy['boss']>): BossPending {
  const seq = boss.phase === 2 ? SEQUENCE_PHASE_2 : SEQUENCE_PHASE_1;
  const pick = seq[boss.attackIndex % seq.length];
  boss.attackIndex++;
  void game;
  return pick;
}

function fireBurst(game: Game, enemy: Enemy, aimAngle: number, phase2: boolean): void {
  const count = phase2 ? 18 : 14;
  const offset = game.rng.angle();
  const speed = phase2 ? 205 : 185;
  for (let i = 0; i < count; i++) {
    const a = offset + (i / count) * Math.PI * 2;
    spawnBossOrb(game, enemy, a, speed, enemy.baseDamage * 0.82, 10);
  }
  // Три прицельных сферы
  for (const spread of [-0.2, 0, 0.2]) {
    spawnBossOrb(game, enemy, aimAngle + spread, speed + 55, enemy.baseDamage * 0.68, 8);
  }
  game.fx.ring(enemy.x, enemy.y, 130, 0.42, phase2 ? '#ff8fc7' : '#b18cff', 10);
  game.fx.ring(enemy.x, enemy.y, 82, 0.3, '#fff4d6', 5);
  game.fx.burst(enemy.x, enemy.y - 8, 18, {
    colors: ['#b18cff', '#ff8fc7', '#ffe27a'],
    speedMin: 100,
    speedMax: 300,
    sizeMin: 4,
    sizeMax: 8,
    lifeMin: 0.3,
    lifeMax: 0.55,
    shape: 'star',
  });
}

function spawnBossOrb(game: Game, enemy: Enemy, angle: number, speed: number, damage: number, radius: number): void {
  const phase2 = enemy.boss?.phase === 2;
  game.spawnEnemyProjectile({
    kind: 'boss_orb',
    x: enemy.x + Math.cos(angle) * 48,
    y: enemy.y + Math.sin(angle) * 48 - 12,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius,
    damage,
    color: phase2 ? '#ff8fc7' : '#b18cff',
    life: 6.5,
    element: 'storm',
  });
}

function summonAdds(game: Game, enemy: Enemy, phase2: boolean): void {
  const pool = phase2 ? ADDS_PHASE_2 : ADDS_PHASE_1;
  const count = phase2 ? 4 : 3;
  const b = game.playBounds;
  const baseHpMult = Math.max(0.8, enemy.hpScale);
  const baseDmgMult = Math.max(0.8, enemy.baseDamage / 16);
  const startAngle = game.rng.angle();
  for (let i = 0; i < count; i++) {
    const kind = pool[(i + (phase2 ? 1 : 0)) % pool.length];
    const a = startAngle + (i / count) * Math.PI * 2;
    const x = Math.max(b.minX + 30, Math.min(b.maxX - 30, enemy.x + Math.cos(a) * 105));
    const y = Math.max(b.minY + 30, Math.min(b.maxY - 30, enemy.y + Math.sin(a) * 105));
    game.spawnEnemy(kind, {
      x,
      y,
      summoned: true,
      hpMult: baseHpMult,
      damageMult: baseDmgMult,
    });
    game.fx.ring(x, y, 56, 0.4, '#b18cff', 5, false, 6);
    game.fx.burst(x, y, 10, {
      colors: ['#b18cff', '#3a2470', '#ff8fc7'],
      speedMin: 40,
      speedMax: 150,
      sizeMin: 3,
      sizeMax: 7,
      lifeMin: 0.25,
      lifeMax: 0.5,
      shape: 'dot',
    });
  }
}

/** Точка, куда босс прыгнет при таране (для отрисовки телеграфа). */
export function bossChargeTarget(game: Game, enemy: Enemy, distance = 560): Vec {
  const boss = enemy.boss;
  const a = boss ? Math.atan2(boss.chargeY, boss.chargeX) : enemy.facing;
  const b = game.playBounds;
  return {
    x: Math.max(b.minX, Math.min(b.maxX, enemy.x + Math.cos(a) * distance)),
    y: Math.max(b.minY, Math.min(b.maxY, enemy.y + Math.sin(a) * distance)),
  };
}
