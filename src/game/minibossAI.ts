import type { Enemy } from './types';
import type { Game } from './Game';

// ─────────────────────────────────────────────────────────────────────────────
//  Минибоссы: приходят каждые 4 минуты, с них падает артефакт.
//  Король слизней (прыжок + яд), Костяной барон (стрелы + призыв + таран),
//  Ледяная королева (веер + нова + телепорт).
// ─────────────────────────────────────────────────────────────────────────────

function moveToward(enemy: Enemy, tx: number, ty: number, speed: number, dt: number, stopDist = 0): void {
  const dx = tx - enemy.x;
  const dy = ty - enemy.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d <= stopDist) return;
  enemy.x += (dx / d) * speed * dt;
  enemy.y += (dy / d) * speed * dt;
}

function clampToBounds(game: Game, x: number, y: number): { x: number; y: number } {
  const b = game.playBounds;
  return {
    x: Math.max(b.minX + 20, Math.min(b.maxX - 20, x)),
    y: Math.max(b.minY + 20, Math.min(b.maxY - 20, y)),
  };
}

export function updateMinibossAI(game: Game, enemy: Enemy, dt: number): void {
  const state = enemy.miniState;
  if (!state || enemy.hp <= 0) return;
  const p = game.player;
  const dx = p.x - enemy.x;
  const dy = p.y - enemy.y;
  const d = Math.hypot(dx, dy) || 1;
  const ang = Math.atan2(dy, dx);
  const slow = game.time < enemy.slowUntil ? enemy.slowFactor : 1;
  const speed = enemy.speed * slow;

  if (state.mode === 'intro') {
    enemy.facing = ang;
    state.timer -= dt;
    enemy.timer = Math.max(0, state.timer);
    if (state.timer <= 0) {
      state.mode = 'idle';
      state.timer = 0.45;
    }
    return;
  }

  switch (enemy.kind) {
    case 'slime_king':
      updateSlimeKing(game, enemy, dt, ang, d, speed);
      break;
    case 'bone_baron':
      updateBoneBaron(game, enemy, dt, ang, d, speed, slow);
      break;
    case 'frost_queen':
      updateFrostQueen(game, enemy, dt, ang, d, speed);
      break;
    default:
      break;
  }
}

function updateSlimeKing(game: Game, enemy: Enemy, dt: number, ang: number, d: number, speed: number): void {
  const state = enemy.miniState!;
  const p = game.player;
  enemy.facing = ang;

  if (state.mode === 'idle') {
    if (d > 85) moveToward(enemy, p.x, p.y, speed * 0.62, dt, 60);
    state.timer -= dt;
    enemy.timer = Math.max(0, state.timer);
    if (state.timer <= 0) {
      const seq: Array<'slam' | 'spit'> = ['slam', 'spit'];
      const next = seq[state.attackIndex % seq.length];
      state.attackIndex++;
      state.pending = next;
      state.mode = 'windup';
      if (next === 'slam') {
        state.timer = 0.72;
        const pos = clampToBounds(game, p.x, p.y);
        state.targetX = pos.x;
        state.targetY = pos.y;
      } else {
        state.timer = 0.5;
      }
      enemy.timer = state.timer;
    }
    return;
  }

  if (state.mode === 'windup') {
    state.timer -= dt;
    enemy.timer = Math.max(0, state.timer);
    if (state.timer > 0) return;

    if (state.pending === 'slam') {
      enemy.x = state.targetX;
      enemy.y = state.targetY;
      enemy.attackCd = Math.max(enemy.attackCd, 0.35);
      game.scheduleEnemyBlast(enemy.x, enemy.y, 128, 0.32, enemy.baseDamage * 1.05, 'miniboss', '#b9ef5a', 'poison', 0.75, 1.2);
      game.fx.ring(enemy.x, enemy.y, 96, 0.32, '#b9ef5a', 8, false, 24);
      game.fx.burst(enemy.x, enemy.y + 10, 20, {
        colors: ['#b9ef5a', '#8fe06b', '#ffffff', '#3f7d4a'],
        speedMin: 70,
        speedMax: 280,
        sizeMin: 4,
        sizeMax: 9,
        lifeMin: 0.3,
        lifeMax: 0.6,
        shape: 'dot',
      });
      game.addShake(6, 0.25);
      // Призыв двух мелких слизняков
      if (game.aliveEnemies.length < 140) {
        for (const side of [-1, 1] as const) {
          const pos = clampToBounds(game, enemy.x + side * 52, enemy.y + 26);
          game.spawnEnemy('slime', {
            x: pos.x,
            y: pos.y,
            summoned: true,
            hpMult: Math.max(0.9, enemy.hpScale * 0.95),
            damageMult: Math.max(0.8, (enemy.baseDamage / 15) * 0.8),
          });
        }
      }
      state.mode = 'recover';
      state.timer = 0.95;
      state.pending = null;
    } else {
      // Веер ядовитых плевков
      const count = 5;
      for (let i = 0; i < count; i++) {
        const a = ang + (i - (count - 1) / 2) * 0.18;
        game.spawnEnemyProjectile({
          kind: 'orb',
          x: enemy.x + Math.cos(a) * 34,
          y: enemy.y + Math.sin(a) * 34 - 8,
          vx: Math.cos(a) * 260,
          vy: Math.sin(a) * 260,
          radius: 10,
          damage: enemy.baseDamage * 0.8,
          color: '#b9ef5a',
          life: 4.2,
          element: 'poison',
        });
      }
      game.fx.burst(enemy.x + Math.cos(ang) * 36, enemy.y + Math.sin(ang) * 36 - 8, 12, {
        colors: ['#b9ef5a', '#e3ff9e', '#ffffff'],
        speedMin: 50,
        speedMax: 190,
        sizeMin: 3,
        sizeMax: 6,
        lifeMin: 0.2,
        lifeMax: 0.4,
        shape: 'dot',
        angle: ang,
        spread: 0.8,
      });
      state.mode = 'recover';
      state.timer = 0.8;
      state.pending = null;
    }
    return;
  }

  if (state.mode === 'recover') {
    state.timer -= dt;
    enemy.timer = Math.max(0, state.timer);
    if (state.timer <= 0) {
      state.mode = 'idle';
      state.timer = 0.45;
    }
  }
}

function updateBoneBaron(game: Game, enemy: Enemy, dt: number, ang: number, d: number, speed: number, slow: number): void {
  const state = enemy.miniState!;
  const p = game.player;

  if (state.mode === 'idle') {
    enemy.facing = ang;
    if (d > 295) moveToward(enemy, p.x, p.y, speed * 0.8, dt, 260);
    else if (d < 215) moveToward(enemy, p.x, p.y, -speed * 0.65, dt, 0);
    state.timer -= dt;
    enemy.timer = Math.max(0, state.timer);
    if (state.timer <= 0) {
      const seq: Array<'volley' | 'summon' | 'charge'> = ['volley', 'summon', 'volley', 'charge'];
      const next = seq[state.attackIndex % seq.length];
      state.attackIndex++;
      state.pending = next;
      state.mode = 'windup';
      if (next === 'volley') {
        state.timer = 0.55;
      } else if (next === 'summon') {
        state.timer = 0.7;
      } else {
        state.timer = 0.68;
        enemy.lockedAngle = ang;
        const pos = clampToBounds(game, enemy.x + Math.cos(ang) * 430, enemy.y + Math.sin(ang) * 430);
        state.targetX = pos.x;
        state.targetY = pos.y;
      }
      enemy.timer = state.timer;
    }
    return;
  }

  if (state.mode === 'windup') {
    if (state.pending === 'charge' && state.timer > 0.14) {
      enemy.facing = ang;
      enemy.lockedAngle = ang;
      const pos = clampToBounds(game, enemy.x + Math.cos(ang) * 430, enemy.y + Math.sin(ang) * 430);
      state.targetX = pos.x;
      state.targetY = pos.y;
    }
    state.timer -= dt;
    enemy.timer = Math.max(0, state.timer);
    if (state.timer > 0) return;

    if (state.pending === 'volley') {
      const count = 5;
      const a0 = ang;
      for (let i = 0; i < count; i++) {
        const a = a0 + (i - (count - 1) / 2) * 0.2;
        game.spawnEnemyProjectile({
          kind: 'arrow',
          x: enemy.x + Math.cos(a) * 26,
          y: enemy.y + Math.sin(a) * 26 - 10,
          vx: Math.cos(a) * 315,
          vy: Math.sin(a) * 315,
          radius: 8,
          damage: enemy.baseDamage * 0.8,
          color: '#e8e3d5',
          life: 4.5,
          element: 'physical',
        });
      }
      game.fx.burst(enemy.x + Math.cos(ang) * 30, enemy.y + Math.sin(ang) * 30 - 10, 10, {
        colors: ['#e8e3d5', '#ffd15c', '#ffffff'],
        speedMin: 40,
        speedMax: 170,
        sizeMin: 2.5,
        sizeMax: 5,
        lifeMin: 0.15,
        lifeMax: 0.35,
        shape: 'spark',
        angle: ang,
        spread: 0.7,
      });
      state.mode = 'recover';
      state.timer = 1.05;
      state.pending = null;
    } else if (state.pending === 'summon') {
      if (game.aliveEnemies.length < 145) {
        for (const side of [-1, 1] as const) {
          const pos = clampToBounds(game, enemy.x + side * 62, enemy.y + 24);
          game.spawnEnemy('skeleton', {
            x: pos.x,
            y: pos.y,
            summoned: true,
            hpMult: Math.max(0.85, enemy.hpScale * 0.9),
            damageMult: Math.max(0.8, (enemy.baseDamage / 16) * 0.85),
          });
          game.fx.ring(pos.x, pos.y, 44, 0.35, '#d9d2c0', 4, false, 6);
        }
      }
      game.fx.burst(enemy.x, enemy.y - 6, 14, {
        colors: ['#d9d2c0', '#b18cff', '#ffffff'],
        speedMin: 40,
        speedMax: 170,
        sizeMin: 3,
        sizeMax: 6,
        lifeMin: 0.25,
        lifeMax: 0.5,
        shape: 'dot',
      });
      state.mode = 'recover';
      state.timer = 1.3;
      state.pending = null;
    } else {
      // Рывок-таран
      const la = enemy.lockedAngle ?? ang;
      state.mode = 'dash';
      state.timer = 0.42;
      state.pending = null;
      enemy.timer = 0.42;
      enemy.attackCd = Math.max(enemy.attackCd, 0.35);
      game.fx.ring(enemy.x, enemy.y, 80, 0.28, '#ffd15c', 6, false, 24);
    }
    return;
  }

  if (state.mode === 'dash') {
    state.timer -= dt;
    enemy.timer = Math.max(0, state.timer);
    const la = enemy.lockedAngle ?? ang;
    enemy.facing = la;
    enemy.x += Math.cos(la) * 480 * slow * dt;
    enemy.y += Math.sin(la) * 480 * slow * dt;
    if (game.chanceForPlayer(0.6)) {
      game.fx.burst(enemy.x - Math.cos(la) * 20, enemy.y - Math.sin(la) * 20 + 14, 1, {
        colors: ['#d9d2c0', '#ffd15c'],
        speedMin: 10,
        speedMax: 40,
        sizeMin: 5,
        sizeMax: 9,
        lifeMin: 0.2,
        lifeMax: 0.35,
        shape: 'dot',
        behind: true,
      });
    }
    if (state.timer <= 0) {
      game.scheduleEnemyBlast(enemy.x, enemy.y, 100, 0.28, enemy.baseDamage * 1.0, 'shockwave', '#ffd15c', 'physical');
      game.fx.ring(enemy.x, enemy.y, 78, 0.3, '#ffd15c', 6, false, 16);
      state.mode = 'recover';
      state.timer = 1.2;
    }
    return;
  }

  if (state.mode === 'recover') {
    state.timer -= dt;
    enemy.timer = Math.max(0, state.timer);
    if (state.timer <= 0) {
      state.mode = 'idle';
      state.timer = 0.45;
    }
  }
}

function updateFrostQueen(game: Game, enemy: Enemy, dt: number, ang: number, d: number, speed: number): void {
  const state = enemy.miniState!;
  const p = game.player;
  enemy.facing = ang;

  if (state.mode === 'idle') {
    const orbit = state.attackIndex % 2 === 0 ? 1 : -1;
    if (d > 325) moveToward(enemy, p.x, p.y, speed * 0.8, dt, 300);
    else if (d < 220) moveToward(enemy, p.x, p.y, -speed * 0.7, dt, 0);
    else {
      const tangent = ang + (Math.PI / 2) * orbit;
      enemy.x += Math.cos(tangent) * speed * 0.45 * dt;
      enemy.y += Math.sin(tangent) * speed * 0.45 * dt;
    }
    state.timer -= dt;
    enemy.timer = Math.max(0, state.timer);
    if (state.timer <= 0) {
      const seq: Array<'fan' | 'nova' | 'blink'> = ['fan', 'nova', 'blink', 'fan', 'nova'];
      const next = seq[state.attackIndex % seq.length];
      state.attackIndex++;
      state.pending = next;
      state.mode = 'windup';
      state.timer = next === 'nova' ? 0.6 : 0.45;
      enemy.timer = state.timer;
    }
    return;
  }

  if (state.mode === 'windup') {
    state.timer -= dt;
    enemy.timer = Math.max(0, state.timer);
    if (state.timer > 0) return;

    if (state.pending === 'fan') {
      const count = 7;
      for (let i = 0; i < count; i++) {
        const a = ang + (i - (count - 1) / 2) * 0.16;
        game.spawnEnemyProjectile({
          kind: 'iceshard',
          x: enemy.x + Math.cos(a) * 26,
          y: enemy.y + Math.sin(a) * 26 - 8,
          vx: Math.cos(a) * 265,
          vy: Math.sin(a) * 265,
          radius: 9,
          damage: enemy.baseDamage * 0.8,
          color: '#8fe0ff',
          life: 4.2,
          slowFactor: 0.65,
          slowDuration: 1.5,
          element: 'frost',
        });
      }
      game.fx.burst(enemy.x + Math.cos(ang) * 30, enemy.y + Math.sin(ang) * 30 - 8, 12, {
        colors: ['#c9f5ff', '#8fe0ff', '#ffffff'],
        speedMin: 40,
        speedMax: 160,
        sizeMin: 3,
        sizeMax: 6,
        lifeMin: 0.2,
        lifeMax: 0.4,
        shape: 'star',
        angle: ang,
        spread: 0.9,
      });
      state.mode = 'recover';
      state.timer = 1.05;
      state.pending = null;
    } else if (state.pending === 'nova') {
      const count = 12;
      const offset = game.rng.angle();
      for (let i = 0; i < count; i++) {
        const a = offset + (i / count) * Math.PI * 2;
        game.spawnEnemyProjectile({
          kind: 'iceshard',
          x: enemy.x + Math.cos(a) * 24,
          y: enemy.y + Math.sin(a) * 24 - 8,
          vx: Math.cos(a) * 215,
          vy: Math.sin(a) * 215,
          radius: 9,
          damage: enemy.baseDamage * 0.75,
          color: '#8fe0ff',
          life: 4.2,
          slowFactor: 0.65,
          slowDuration: 1.5,
          element: 'frost',
        });
      }
      game.fx.ring(enemy.x, enemy.y, 96, 0.4, '#8fe0ff', 8, false, 20);
      game.fx.burst(enemy.x, enemy.y - 8, 20, {
        colors: ['#c9f5ff', '#8fe0ff', '#ffffff'],
        speedMin: 80,
        speedMax: 280,
        sizeMin: 3,
        sizeMax: 7,
        lifeMin: 0.25,
        lifeMax: 0.5,
        shape: 'star',
      });
      state.mode = 'recover';
      state.timer = 1.25;
      state.pending = null;
    } else {
      // Телепорт-метель: исчезаем и появляемся в 250 px от героя
      const oldX = enemy.x;
      const oldY = enemy.y;
      game.fx.ring(oldX, oldY, 96, 0.4, '#c9f5ff', 7, false, 20);
      game.fx.burst(oldX, oldY - 6, 20, {
        colors: ['#c9f5ff', '#ffffff', '#8fe0ff'],
        speedMin: 50,
        speedMax: 220,
        sizeMin: 3,
        sizeMax: 7,
        lifeMin: 0.25,
        lifeMax: 0.55,
        shape: 'star',
      });
      const a = ang + Math.PI + game.rng.range(-0.9, 0.9);
      const pos = clampToBounds(game, p.x + Math.cos(a) * 250, p.y + Math.sin(a) * 250);
      enemy.x = pos.x;
      enemy.y = pos.y;
      enemy.attackCd = Math.max(enemy.attackCd, 0.45);
      game.fx.ring(enemy.x, enemy.y, 86, 0.4, '#c9f5ff', 7, false, 16);
      game.fx.burst(enemy.x, enemy.y - 6, 20, {
        colors: ['#c9f5ff', '#ffffff', '#8fe0ff'],
        speedMin: 50,
        speedMax: 220,
        sizeMin: 3,
        sizeMax: 7,
        lifeMin: 0.25,
        lifeMax: 0.55,
        shape: 'star',
      });
      state.mode = 'recover';
      state.timer = 0.7;
      state.pending = null;
    }
    return;
  }

  if (state.mode === 'recover') {
    state.timer -= dt;
    enemy.timer = Math.max(0, state.timer);
    if (state.timer <= 0) {
      state.mode = 'idle';
      state.timer = 0.4;
    }
  }
}
