import { expect, test } from '@playwright/test';
import type { App } from '../../src/app';
import type { Game } from '../../src/game/Game';

declare global {
  interface Window {
    __app: App;
    __game: Game;
    __SUMRAK__: App;
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.screen--menu')).toBeVisible();
  // Даём headless-браузеру «прогреться»: сразу после первой отрисовки Chromium
  // на короткое время троттлит requestAnimationFrame, и старт забега в этот
  // момент растягивает первые кадры симуляции. Ждём два подряд «здоровых»
  // окна по 200 мс, в каждом из которых успевает пройти не меньше 10 кадров.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let windowStart = performance.now();
        let frames = 0;
        const tick = (now: number): void => {
          frames++;
          if (now - windowStart >= 200) {
            if (frames >= 10) resolve();
            else {
              frames = 0;
              windowStart = now;
              requestAnimationFrame(tick);
            }
          } else {
            requestAnimationFrame(tick);
          }
        };
        requestAnimationFrame(tick);
      }),
  );
});

test.describe('СУМРАК — ключевые сценарии', () => {
  test('главное меню, выбор одного из 5 героев и старт забега', async ({ page }) => {
    await expect(page.locator('.game-logo')).toContainText('СУМРАК');
    await expect(page.getByRole('button', { name: /Сюжетный режим/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Бесконечный режим/ })).toBeVisible();
    await expect(page.locator('.showcase-hero')).toHaveCount(5);
    await expect(page.locator('.record-chip')).toHaveCount(2);

    await page.getByRole('button', { name: /Сюжетный режим/ }).click();
    await expect(page.locator('.screen--select')).toBeVisible();
    await expect(page.locator('.hero-card')).toHaveCount(5);
    const heroIds = await page.locator('.hero-card').evaluateAll((cards) => cards.map((c) => (c as HTMLElement).dataset.hero));
    expect(heroIds.sort()).toEqual(['bum', 'iskra', 'klyk', 'molfar', 'vyuga']);
    await expect(page.locator('.screen--select .select-mode-chip')).toContainText('Сюжетный режим');

    // Клик по каждому герою обновляет выбранную карточку и панель деталей
    for (const id of heroIds) {
      await page.locator(`.hero-card[data-hero="${id}"]`).click();
      await expect(page.locator('.hero-card.is-selected')).toHaveCount(1);
      await expect(page.locator(`.hero-card[data-hero="${id}"]`)).toHaveClass(/is-selected/);
      expect(await page.evaluate(() => window.__app.selectedHero)).toBe(id);
    }

    // Стрелки клавиатуры переключают героя
    const before = await page.evaluate(() => window.__app.selectedHero);
    await page.keyboard.press('ArrowRight');
    expect(await page.evaluate(() => window.__app.selectedHero)).not.toBe(before);

    await page.locator('.hero-card[data-hero="vyuga"]').click();
    await expect(page.locator('[data-hero-detail]')).toContainText('Морозные иглы');
    await expect(page.locator('[data-hero-detail]')).toContainText('Стынь');
    await expect(page.locator('[data-hero-detail]')).toContainText('Стартовые атрибуты');

    await page.locator('[data-action="start-run"]').click();
    await expect(page.locator('.hud')).toBeVisible();
    await expect(page.locator('.hud-player')).toContainText('Вьюга');
    await expect(page.locator('[data-hud="wave-name"]')).toContainText('Волна 1/12');
    await expect(page.locator('.toast').first()).toContainText('Первые тени');

    // Идёт симуляция: появляются враги, таймер тикает
    await page.waitForTimeout(1800);
    const s = await page.evaluate(() => {
      const g = window.__game;
      return { state: g.state, enemies: g.aliveEnemies.length, time: g.time, hp: g.player.hp };
    });
    expect(s.state).toBe('running');
    expect(s.enemies).toBeGreaterThan(0);
    expect(s.time).toBeGreaterThan(1);
    expect(s.hp).toBeGreaterThan(0);
    await expect(page.locator('[data-hud="timer"]')).toHaveText(/^0[45]:\d\d$/);
  });

  test('движение, рывок, повышение уровня, пороговая способность, пауза', async ({ page }) => {
    await page.evaluate(() => window.__app.startRun('iskra', 'story'));
    await page.waitForTimeout(300);

    // Движение с клавиатуры
    const x0 = await page.evaluate(() => window.__game.player.x);
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(420);
    const x1 = await page.evaluate(() => window.__game.player.x);
    expect(x1).toBeGreaterThan(x0 + 35);
    // Рывок вправо
    await page.keyboard.press('Space');
    await page.waitForTimeout(260);
    await page.keyboard.up('KeyD');
    const afterDash = await page.evaluate(() => ({ x: window.__game.player.x, charges: window.__game.player.dashCharges }));
    expect(afterDash.x).toBeGreaterThan(x1 + 80);
    expect(afterDash.charges).toBe(0);

    // Повышаем уровень, пока не предложат Силу (старт Искры: Сила 2 → 3 откроет «Тяжёлый залп»)
    let pickedPower = false;
    for (let attempt = 0; attempt < 28 && !pickedPower; attempt++) {
      await page.evaluate(() => {
        const g = window.__game;
        g.debugGainXp(g.player.xpToNext + 1);
      });
      await expect(page.locator('.modal-backdrop--levelup')).toBeVisible();
      await expect(page.locator('.levelup-card')).toHaveCount(3);
      const info = await page.evaluate(() => ({ state: window.__game.state, choices: window.__game.levelUpChoices }));
      expect(info.state).toBe('levelup');
      if (info.choices.includes('power')) {
        await page.locator('.levelup-card[data-attr="power"]').click();
        pickedPower = true;
      } else {
        await page.locator('.levelup-card').first().click();
        await expect(page.locator('.modal-backdrop--levelup')).toHaveCount(0);
      }
    }
    expect(pickedPower).toBe(true);

    await expect(page.locator('.modal-backdrop--levelup')).toHaveCount(0);
    const after = await page.evaluate(() => ({
      state: window.__game.state,
      power: window.__game.player.attrs.power,
      abilities: window.__app.debugSnapshot().abilities as string[],
      modalHtml: document.querySelector('[data-modal-root]')?.innerHTML ?? '',
    }));
    expect(after.state).toBe('running');
    expect(after.power).toBe(3);
    expect(after.abilities).toContain('iskra:power:3');
    expect(after.modalHtml).toBe('');
    await expect(page.locator('.toast--ability').filter({ hasText: 'Звёздное пробитие' })).toBeVisible();
    await expect(page.locator('.hud-attr-row').nth(0)).toContainText('3');
    await expect(page.locator('.hud-abilities')).toContainText('Звёздное пробитие');
    await expect(page.locator('.toast--ability').filter({ hasText: 'Звёздное пробитие' })).toContainText('Болты пробивают');

    // Следующий уровень выбираем клавишей
    await page.evaluate(() => {
      const g = window.__game;
      g.debugGainXp(g.player.xpToNext + 1);
    });
    await expect(page.locator('.modal-backdrop--levelup')).toBeVisible();
    const levelBefore = await page.evaluate(() => window.__game.player.level);
    await page.keyboard.press('Digit1');
    await expect(page.locator('.modal-backdrop--levelup')).toHaveCount(0);
    const levelInfo = await page.evaluate(() => ({ state: window.__game.state, level: window.__game.player.level, pending: window.__game.player.pendingLevelUps }));
    expect(levelInfo.state).toBe('running');
    expect(levelInfo.level).toBe(levelBefore);
    expect(levelInfo.pending).toBe(0);

    // Пауза: Esc, возобновление, P и кнопка
    await page.keyboard.press('Escape');
    await expect(page.locator('.pause-modal')).toBeVisible();
    await expect(page.locator('.pause-modal')).toContainText('Пауза');
    expect(await page.evaluate(() => window.__game.state)).toBe('paused');
    await page.keyboard.press('Escape');
    await expect(page.locator('.pause-modal')).toHaveCount(0);
    expect(await page.evaluate(() => window.__game.state)).toBe('running');
    await page.keyboard.press('KeyP');
    await expect(page.locator('.pause-modal')).toBeVisible();
    await page.locator('[data-action="resume"]').click();
    await expect(page.locator('.pause-modal')).toHaveCount(0);
    expect(await page.evaluate(() => window.__game.state)).toBe('running');

    // Пауза → «В меню»
    await page.locator('.icon-btn--pause').click();
    await expect(page.locator('.pause-modal')).toBeVisible();
    await page.locator('.pause-modal [data-action="back-menu"]').click();
    await expect(page.locator('.screen--menu')).toBeVisible();
    expect(await page.evaluate(() => window.__game.state)).toBe('idle');
  });

  test('сюжетный режим: волны, босс, вторая фаза, победа и рекорд', async ({ page }) => {
    await page.evaluate(() => window.__app.startRun('bum', 'story'));
    await page.waitForTimeout(300);
    await expect(page.locator('[data-hud="wave-name"]')).toContainText('Первые тени');

    // Переход на следующую волну
    await page.evaluate(() => window.__game.debugSetTime(25.3));
    await page.waitForTimeout(350);
    const wave2 = await page.evaluate(() => ({ index: window.__game.waveStatus.index, name: window.__game.waveStatus.name, text: document.querySelector('[data-hud="wave-name"]')?.textContent }));
    expect(wave2.index).toBe(1);
    expect(wave2.name).toBe('Костяной дозор');
    expect(wave2.text).toContain('Волна 2/12');
    await expect(page.locator('.toast-layer')).toContainText('Костяной дозор');

    // Полночь: появляется босс
    await page.evaluate(() => {
      const g = window.__game;
      g.debugSetTime(299.7);
      g.player.invuln = 50;
    });
    await page.waitForTimeout(700);
    const bossInfo = await page.evaluate(() => {
      const g = window.__game;
      return {
        boss: g.boss ? { name: g.bossName, hp: g.boss.hp, maxHp: g.boss.maxHp, phase: g.boss.boss?.phase, mode: g.boss.boss?.mode } : null,
        spawned: g.bossSpawned,
        hidden: (document.querySelector('[data-hud="boss-wrap"]') as HTMLElement).hidden,
        barName: document.querySelector('[data-hud="boss-name"]')?.textContent,
        waveName: document.querySelector('[data-hud="wave-name"]')?.textContent,
      };
    });
    expect(bossInfo.boss).not.toBeNull();
    expect(bossInfo.spawned).toBe(true);
    expect(bossInfo.boss!.name).toBe('Пожиратель Сумрака');
    expect(bossInfo.boss!.maxHp).toBe(2300);
    expect(bossInfo.hidden).toBe(false);
    expect(bossInfo.barName).toBe('Пожиратель Сумрака');
    expect(bossInfo.waveName).toContain('Финал');
    await expect(page.locator('.toast--boss').filter({ hasText: 'ПОЛНОЧЬ' })).toBeVisible();

    // Босс выходит из интро и атакует; переводим во вторую фазу
    await page.waitForTimeout(2100);
    await page.evaluate(() => {
      const g = window.__game;
      if (g.boss) {
        g.player.invuln = 50;
        g.damageEnemy(g.boss, g.boss.maxHp * 0.56, g.player.x, g.player.y, { source: 'ability' });
      }
    });
    await page.waitForTimeout(300);
    const phaseInfo = await page.evaluate(() => {
      const g = window.__game;
      return {
        boss: g.boss ? { hp: g.boss.hp, phase: g.boss.boss?.phase, mode: g.boss.boss?.mode } : null,
        phaseText: document.querySelector('[data-hud="boss-phase"]')?.textContent,
      };
    });
    expect(phaseInfo.boss).not.toBeNull();
    expect(phaseInfo.boss!.phase).toBe(2);
    expect(phaseInfo.phaseText).toContain('Фаза II');
    await expect(page.locator('.toast-layer')).toContainText('ЯРОСТЬ СУМРАКА');

    // Добиваем босса: непродолжительная пауза на салют, затем экран рассвета
    await page.evaluate(() => {
      const g = window.__game;
      g.player.invuln = 50;
      g.debugKillBoss();
    });
    await page.waitForTimeout(450);
    const during = await page.evaluate(() => ({ state: window.__game.state, boss: window.__game.boss, spawned: window.__game.bossSpawned, kills: window.__game.bossKills }));
    expect(during.boss).toBeNull();
    expect(during.spawned).toBe(false);
    expect(during.kills).toBe(1);
    expect(during.state).toBe('running');

    await expect(page.locator('.screen--victory')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('.result-title')).toHaveText('РАССВЕТ!');
    await expect(page.locator('.result-epilogue')).toContainText('Пожиратель Сумрака рассыпался');
    await expect(page.locator('.record-badge')).toBeVisible();
    await expect(page.locator('.result-actions')).toContainText('Сыграть ещё раз');
    await expect(page.locator('.result-abilities')).toBeVisible();
    const result = await page.evaluate(() => ({ screen: window.__app.screen, gameState: window.__game.state, v: window.__app.lastResult?.victory, mode: window.__app.lastResult?.mode, bossKills: window.__app.lastResult?.bossKills, score: window.__app.lastResult?.score, record: window.__app.lastNewRecord, best: window.__app.records.storyBest }));
    expect(result.screen).toBe('result');
    expect(result.gameState).toBe('victory');
    expect(result.v).toBe(true);
    expect(result.mode).toBe('story');
    expect(result.bossKills).toBe(1);
    expect(result.record).toBe(true);
    expect(result.best).toBe(result.score);
    expect(result.score).toBeGreaterThan(2500);

    // Сыграть ещё раз — новый чистый забег
    await page.locator('.screen--victory [data-action="play-again"]').click();
    await expect(page.locator('.hud')).toBeVisible();
    await page.waitForTimeout(250);
    const again = await page.evaluate(() => ({ state: window.__game.state, hero: window.__game.hero.id, mode: window.__game.mode, kills: window.__game.kills, time: window.__game.time }));
    expect(again.state).toBe('running');
    expect(again.hero).toBe('bum');
    expect(again.mode).toBe('story');
    expect(again.kills).toBe(0);
    expect(again.time).toBeLessThan(2);

    // Рекорд сохраняется и виден в меню
    await page.keyboard.press('Escape');
    await page.locator('.pause-modal [data-action="back-menu"]').click();
    await expect(page.locator('.screen--menu')).toBeVisible();
    await expect(page.locator('.record-chip').first()).not.toContainText(/\b0$/);
    const stored = await page.evaluate(() => Number(localStorage.getItem('sumrak.storyBest.v1')));
    expect(stored).toBe(result.score);
  });

  test('бесконечный режим: таймер вверх, босс каждые 5 волн, поражение и рекорд', async ({ page }) => {
    await page.getByRole('button', { name: /Бесконечный режим/ }).click();
    await expect(page.locator('.select-mode-chip')).toContainText('Бесконечный режим');
    await page.locator('.hero-card[data-hero="iskra"]').click();
    await page.locator('[data-action="start-run"]').click();
    await expect(page.locator('.hud')).toBeVisible();

    // Таймер идёт вверх, счётчик волн без ограничения
    const timer1 = await page.locator('[data-hud="timer"]').textContent();
    await page.waitForTimeout(1250);
    const timer2 = await page.locator('[data-hud="timer"]').textContent();
    const toSec = (t: string | null): number => {
      const [m, s] = (t ?? '00:00').split(':').map(Number);
      return m * 60 + s;
    };
    expect(toSec(timer2)).toBeGreaterThan(toSec(timer1));
    await expect(page.locator('[data-hud="wave-name"]')).toContainText('Волна 1 ·');
    expect(await page.evaluate(() => (window.__app.debugSnapshot().wave as { totalWaves: number | null }).totalWaves)).toBeNull();

    // Волна 5 → босс
    await page.evaluate(() => {
      const g = window.__game;
      g.player.invuln = 50;
      g.debugSetTime(124.6);
    });
    await page.waitForTimeout(900);
    const bossInfo = await page.evaluate(() => {
      const g = window.__game;
      return { boss: !!g.boss, loop: g.boss?.boss?.loop, bossLoop: g.bossLoop, hp: Math.round(g.boss?.hp ?? 0), maxHp: Math.round(g.boss?.maxHp ?? 0), barHidden: (document.querySelector('[data-hud="boss-wrap"]') as HTMLElement).hidden };
    });
    expect(bossInfo.boss).toBe(true);
    expect(bossInfo.loop).toBe(1);
    expect(bossInfo.barHidden).toBe(false);
    expect(bossInfo.maxHp).toBeLessThan(2300); // первый босс бесконечного режима слабее сюжетного
    expect(bossInfo.maxHp).toBeGreaterThan(900);

    // Убиваем босса — забег продолжается, а не завершается победой
    await page.waitForTimeout(1300);
    await page.evaluate(() => {
      const g = window.__game;
      g.player.invuln = 50;
      g.debugKillBoss();
    });
    await page.waitForTimeout(500);
    const afterBoss = await page.evaluate(() => {
      const g = window.__game;
      return { state: g.state, boss: !!g.boss, bossKills: g.bossKills, spawned: g.bossSpawned, modal: !!document.querySelector('.screen--result'), nextBossIn: g.nextBossIn, kills: g.kills, time: g.time };
    });
    expect(afterBoss.state).toBe('running');
    expect(afterBoss.boss).toBe(false);
    expect(afterBoss.bossKills).toBe(1);
    expect(afterBoss.spawned).toBe(false);
    expect(afterBoss.modal).toBe(false);
    expect(afterBoss.nextBossIn).toBeGreaterThan(20);
    await expect(page.locator('[data-hud="boss-wrap"]')).toBeHidden();
    await page.waitForTimeout(350);
    await expect(page.locator('[data-hud="wave-count"]')).toContainText('Босс через');

    // Поражение
    await page.evaluate(() => {
      const g = window.__game;
      g.kills = 42;
      g.time = 173.4;
      g.player.invuln = 0;
      g.damagePlayer(999999, 0, 0);
    });
    await expect(page.locator('.screen--defeat')).toBeVisible();
    await expect(page.locator('.screen--defeat .result-title')).toContainText('Ночь всё не кончается');
    await expect(page.locator('.record-badge')).toContainText('бесконечного режима');
    const defeat = await page.evaluate(() => ({ screen: window.__app.screen, v: window.__app.lastResult?.victory, mode: window.__app.lastResult?.mode, kills: window.__app.lastResult?.kills, wave: window.__app.lastResult?.wave, record: window.__app.records.endlessBest, snapshot: window.__app.debugSnapshot() }));
    expect(defeat.screen).toBe('result');
    expect(defeat.v).toBe(false);
    expect(defeat.mode).toBe('endless');
    expect(defeat.kills).toBe(42);
    expect(defeat.record).toBeGreaterThan(0);

    // Смена героя возвращает в бесконечный выбор героя
    await page.locator('.screen--defeat [data-action="change-hero"]').click();
    await expect(page.locator('.screen--select')).toBeVisible();
    await expect(page.locator('.select-mode-chip')).toContainText('Бесконечный режим');
    await expect(page.locator('.hero-card')).toHaveCount(5);

    // Рекорд переживает перезагрузку страницы
    await page.reload();
    await expect(page.locator('.screen--menu')).toBeVisible();
    const labels = await page.locator('.record-chip').allTextContents();
    expect(labels[1]).not.toMatch(/\b0$/);
  });

  test('бестиарий: 15 мобов и босс; правила; настройки звука сохраняются', async ({ page }) => {
    await page.locator('[data-action="open-bestiary"]').click();
    await expect(page.locator('.screen--bestiary')).toBeVisible();
    // 15 обычных мобов + 3 минибосса + финальный босс = 19 карточек
    await expect(page.locator('.enemy-card')).toHaveCount(19);
    await expect(page.locator('.bestiary-grid .enemy-card')).toHaveCount(15);
    await expect(page.locator('.enemy-card--miniboss')).toHaveCount(3);
    await expect(page.locator('.miniboss-grid .enemy-card--miniboss')).toHaveCount(3);
    await expect(page.locator('.miniboss-grid')).toContainText('Король слизней');
    await expect(page.locator('.miniboss-grid')).toContainText('Костяной барон');
    await expect(page.locator('.miniboss-grid')).toContainText('Ледяная королева');
    await expect(page.locator('.miniboss-grid')).toContainText('каждые 4 минуты');
    await expect(page.locator('.enemy-card--boss')).toHaveCount(1);
    await expect(page.locator('.enemy-card--boss')).toContainText('Пожиратель Сумрака');
    await expect(page.locator('.enemy-card--boss')).toContainText('Три атаки');
    await expect(page.locator('.bestiary-grid canvas[data-enemy-portrait]')).toHaveCount(15);
    await expect(page.locator('.miniboss-grid canvas[data-enemy-portrait]')).toHaveCount(3);
    // Стихии и сопротивления видны у каждого моба и минибосса
    await expect(page.locator('.enemy-card .enemy-elements')).toHaveCount(19);
    await expect(page.locator('.bestiary-grid .enemy-card').first()).toContainText('слабость Огонь');
    const features = await page.locator('.bestiary-grid .enemy-feature p').allTextContents();
    expect(new Set(features).size).toBe(15);
    for (const text of features) expect(text.length).toBeGreaterThan(15);
    const threatRows = await page.locator('.bestiary-grid .enemy-threat').count();
    expect(threatRows).toBe(15);
    await expect(page.locator('.bestiary-boss-wrap canvas[data-enemy-portrait="boss"]')).toBeVisible();

    await page.locator('.screen--bestiary [data-action="back"]').click();
    await expect(page.locator('.screen--menu')).toBeVisible();

    await page.locator('[data-action="open-howto"]').click();
    await expect(page.locator('.screen--howto')).toBeVisible();
    await expect(page.locator('.howto-card')).toHaveCount(3);
    await expect(page.locator('.howto-attr')).toHaveCount(7);
    await expect(page.locator('.howto-attr.is-core')).toHaveCount(7);
    await expect(page.locator('.howto-attr.is-passive')).toHaveCount(0);
    await expect(page.locator('.howto-threshold-pill')).toHaveCount(21);
    // В правилах можно раскрыть способности каждого из 5 героев: 5 × 21 = 105
    await expect(page.locator('.hero-abilities-card')).toHaveCount(5);
    await expect(page.locator('.hero-abilities-card .ha-item')).toHaveCount(105);
    await expect(page.locator('.hero-abilities-card').first()).toContainText('Искра стихии');
    await expect(page.locator('.hero-abilities-card').nth(1)).toContainText('Фитиль стихии');
    await expect(page.locator('.hero-abilities-card').nth(2)).toContainText('Морозная завеса');
    await expect(page.locator('.hero-abilities-card').nth(3)).toContainText('Лунный вой');
    await expect(page.locator('.hero-abilities-card').nth(3)).not.toContainText('Метеор');
    await expect(page.locator('.hero-abilities-card').nth(4)).toContainText('Метеор');
    // Галерея артефактов: ровно 20 уникальных карточек
    await expect(page.locator('.artifact-gallery .artifact-card')).toHaveCount(25);
    const artifactNames = await page.locator('.artifact-gallery .artifact-card strong').allTextContents();
    expect(artifactNames).toHaveLength(25);
    expect(new Set(artifactNames).size).toBe(25);
    await expect(page.locator('.screen--howto')).toContainText('25 артефактов');
    await expect(page.locator('.screen--howto')).toContainText('Пробел');
    await expect(page.locator('.screen--howto')).toContainText('Бесконечный режим');
    await page.locator('.screen--howto .page-topbar [data-action="back"]').click();
    await expect(page.locator('.screen--menu')).toBeVisible();

    // Переключатели музыки и звука
    const music = page.locator('.menu-footer [data-action="toggle-music"]');
    const sound = page.locator('.menu-footer [data-action="toggle-sound"]');
    await expect(music).toHaveAttribute('aria-pressed', 'true');
    await expect(sound).toHaveAttribute('aria-pressed', 'true');
    await music.click();
    await sound.click();
    await expect(music).toHaveAttribute('aria-pressed', 'false');
    await expect(sound).toHaveAttribute('aria-pressed', 'false');
    expect(await page.evaluate(() => ({ sound: window.__app.soundEnabled, music: window.__app.musicEnabled, lsSound: localStorage.getItem('sumrak.sound.v1'), lsMusic: localStorage.getItem('sumrak.music.v1') }))).toEqual({ sound: false, music: false, lsSound: '0', lsMusic: '0' });

    // Настройки переживают перезагрузку
    await page.reload();
    await expect(page.locator('.screen--menu')).toBeVisible();
    await expect(page.locator('.menu-footer [data-action="toggle-music"]')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.menu-footer [data-action="toggle-sound"]')).toHaveAttribute('aria-pressed', 'false');
    await page.locator('.menu-footer [data-action="toggle-sound"]').click();
    await page.locator('[data-action="select-mode"][data-mode="story"]').click();
    await expect(page.locator('.screen--select [data-action="toggle-sound"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.screen--select [data-action="toggle-music"]')).toHaveAttribute('aria-pressed', 'false');
  });

  test('все 5 героев стартуют, атакуют цель и имеют разные характеристики', async ({ page }) => {
    const heroes = ['iskra', 'bum', 'vyuga', 'klyk', 'molfar'] as const;
    const results: Array<{ hero: string; attackType: string; damage: number; passive: string; weapon: string; element: string }> = [];
    for (const hero of heroes) {
      await page.evaluate((h) => {
        window.__app.startRun(h, 'story');
        const g = window.__game;
        g.enemies.length = 0;
        g.player.invuln = 50;
        g.debugSpawnTarget(52, 0, 400, 'slime');
      }, hero);
      await page.waitForTimeout(1050);
      const r = await page.evaluate(() => {
        const g = window.__game;
        return {
          state: g.state,
          attackType: g.hero.attackType,
          weapon: g.hero.weaponName,
          passive: g.hero.passiveName,
          element: g.hero.element,
          hp: g.enemies[0]?.hp ?? 0,
          damage: 400 - (g.enemies[0]?.hp ?? 0),
          attrSum: Object.values(g.player.attrs).reduce((a, b) => a + b, 0),
        };
      });
      expect(r.state).toBe('running');
      expect(r.damage).toBeGreaterThan(0);
      results.push({ hero, attackType: r.attackType, damage: r.damage, passive: r.passive, weapon: r.weapon, element: r.element });
    }
    expect(new Set(results.map((r) => r.attackType)).size).toBe(5);
    expect(new Set(results.map((r) => r.passive)).size).toBe(5);
    expect(new Set(results.map((r) => r.weapon)).size).toBe(5);
    // Немаги (Искра, Бум, Клык) начинают с физическим оружием, маги (Вьюга, Мольфар) — со своей стихией
    expect(new Set(results.map((r) => r.element))).toEqual(new Set(['physical', 'frost', 'storm']));
    expect(results.filter((r) => r.element === 'physical')).toHaveLength(3);
    // Все герои нанесли урон, при этом атаки разные по типу
    expect(results.map((r) => r.attackType).sort()).toEqual(['bolt', 'bomb', 'chain', 'shard', 'slash']);
  });

  test('артефакты: награда за 10-й уровень, подбор с земли и «Второе сердце»', async ({ page }) => {
    await page.evaluate(() => window.__app.startRun('iskra', 'story'));
    await page.waitForTimeout(250);

    // Автоматически берём первые карточки, пока не достигнем 10-го уровня
    const milestone = await page.evaluate(() => {
      const g = window.__game;
      g.player.invuln = 9999;
      let guard = 0;
      while (g.player.level < 10 && guard++ < 120) {
        g.debugGainXp(g.player.xpToNext + 1);
        while (g.state === 'levelup' || g.state === 'infusion') {
          if (g.state === 'levelup') g.chooseAttribute(g.levelUpChoices[0]);
          else g.chooseInfusion(g.infusionOffer[0]);
        }
      }
      return {
        level: g.player.level,
        artifacts: [...g.player.artifacts],
        offer: [...g.artifactOffer],
        state: g.state,
        choicesCount: g.artifactOffer.length,
      };
    });
    expect(milestone.level).toBeGreaterThanOrEqual(10);
    expect(milestone.state).toBe('artifact');
    expect(milestone.artifacts).toHaveLength(0);
    expect(milestone.choicesCount).toBe(3);
    expect(new Set(milestone.offer).size).toBe(3);

    // Величественное окно выбора из трёх карточек
    await expect(page.locator('.modal-backdrop--artifact')).toBeVisible();
    await expect(page.locator('.artifact-modal .artifact-head')).toContainText('Награда за уровень');
    await expect(page.locator('.artifact-modal .artifact-head')).toContainText('Дар за новый уровень');
    await expect(page.locator('.artifact-modal .artifact-meta')).toContainText('Сила артефактов ×');
    await expect(page.locator('.artifact-choice-card')).toHaveCount(3);
    await expect(page.locator('.artifact-choice-card .artifact-choice-rarity')).toHaveCount(3);
    await expect(page.locator('.artifact-choice-card .artifact-choice-category')).toHaveCount(3);
    await expect(page.locator('.artifact-choice-card .artifact-choice-medallion')).toHaveCount(3);
    await expect(page.locator('.artifact-choice-card .artifact-choice-effect')).toHaveCount(3);
    await expect(page.locator('.artifact-choice-card .artifact-choice-flavor')).toHaveCount(3);
    await expect(page.locator('.artifact-choice-card .artifact-choice-pick')).toHaveCount(3);
    const offerIds = await page.locator('.artifact-choice-card').evaluateAll((cards) => cards.map((c) => (c as HTMLElement).dataset.artifact));
    expect(offerIds).toEqual(milestone.offer);

    // Клик по карточке: сначала спецэффект выбора, затем выдача артефакта
    const firstArtifact = milestone.offer[1];
    await page.locator(`.artifact-choice-card[data-artifact="${firstArtifact}"]`).click();
    await expect(page.locator('.artifact-choice-card.is-chosen')).toHaveCount(1);
    await expect(page.locator('.artifact-choice-card.is-dimmed')).toHaveCount(2);
    expect(await page.locator('.artifact-choice-card.is-chosen .artifact-pick-burst').count()).toBe(1);
    await page.waitForTimeout(700);
    await expect(page.locator('.modal-backdrop--artifact')).toHaveCount(0);
    const afterFirst = await page.evaluate(() => {
      const g = window.__game;
      return { state: g.state, artifacts: [...g.player.artifacts], offer: [...g.artifactOffer] };
    });
    expect(afterFirst.state).toBe('running');
    expect(afterFirst.artifacts).toEqual([firstArtifact]);
    expect(afterFirst.offer).toEqual([]);
    await expect(page.locator('.toast--artifact').last()).toContainText('Артефакт · награда за уровень');
    await expect(page.locator('.toast--artifact').last()).toContainText('1/25');
    await expect(page.locator('.hud-artifacts')).toContainText('Артефакты 1/25');

    // Реликвия с минибосса лежит на земле; при подборе открывается выбор из трёх карточек
    const pickup = await page.evaluate(async () => {
      const g = window.__game;
      g.player.invuln = 9999;
      g.spawnArtifactPickup(g.player.x + 54, g.player.y + 16);
      const dropped = g.pickups.filter((p) => p.artifactReward).length;
      await new Promise((r) => setTimeout(r, 850));
      return { dropped, artifacts: [...g.player.artifacts], state: g.state, offer: [...g.artifactOffer] };
    });
    expect(pickup.dropped).toBe(1);
    expect(pickup.artifacts).toEqual([firstArtifact]);
    expect(pickup.state).toBe('artifact');
    expect(pickup.offer).toHaveLength(3);
    expect(pickup.offer).not.toContain(firstArtifact);
    await expect(page.locator('.modal-backdrop--artifact')).toBeVisible();
    await expect(page.locator('.artifact-modal .artifact-head')).toContainText('Добыча с минибосса');
    await expect(page.locator('.artifact-modal .artifact-head')).toContainText('Трофей поверженного владыки');
    await expect(page.locator('.artifact-choice-card')).toHaveCount(3);

    // Выбор второй карточки с клавиатуры (клавиша 2)
    const secondArtifact = pickup.offer[1];
    await page.keyboard.press('2');
    await expect(page.locator(`.artifact-choice-card[data-artifact="${secondArtifact}"].is-chosen`)).toHaveCount(1);
    await page.waitForTimeout(700);
    await expect(page.locator('.modal-backdrop--artifact')).toHaveCount(0);
    const afterPickup = await page.evaluate(() => {
      const g = window.__game;
      return { state: g.state, artifacts: [...g.player.artifacts] };
    });
    expect(afterPickup.state).toBe('running');
    expect(afterPickup.artifacts).toHaveLength(2);
    expect(afterPickup.artifacts).toContain(firstArtifact);
    expect(afterPickup.artifacts).toContain(secondArtifact);
    await expect(page.locator('.hud-artifacts')).toContainText('Артефакты 2/25');
    await expect(page.locator('.toast--artifact').last()).toContainText('добыча с минибосса');

    // «Второе сердце» спасает от смертельного удара
    const revived = await page.evaluate(() => {
      const g = window.__game;
      g.grantArtifact('second_heart', 'level');
      g.player.invuln = 0;
      g.player.stunUntil = 0;
      const before = g.player.hp;
      g.damagePlayer(999999, 0, 0);
      return {
        state: g.state,
        hp: Math.round(g.player.hp),
        maxHp: g.stats.maxHp,
        used: g.player.secondHeartUsed,
        artifacts: [...g.player.artifacts],
        hadSecondHeart: g.stats.secondHeart,
        before: Math.round(before),
      };
    });
    expect(revived.hadSecondHeart).toBe(true);
    expect(revived.used).toBe(true);
    expect(revived.state).toBe('running');
    expect(revived.hp).toBeGreaterThan(0);
    expect(revived.hp).toBeCloseTo(Math.round(revived.maxHp * 0.5), -1);

    // Экран итогов показывает собранные артефакты
    await page.evaluate(() => {
      const g = window.__game;
      g.player.invuln = 0;
      g.player.secondHeartUsed = true;
      g.player.phoenixUsed = true;
      g.damagePlayer(999999, 0, 0);
    });
    await expect(page.locator('.screen--defeat')).toBeVisible();
    await expect(page.locator('.screen--defeat')).toContainText('Артефакты (');
    expect(await page.locator('.result-artifacts .result-artifact').count()).toBeGreaterThanOrEqual(2);
    const result = await page.evaluate(() => ({ artifacts: window.__app.lastResult?.artifacts ?? [] }));
    expect(result.artifacts).toContain('second_heart');
  });

  test('минибосс приходит на 4:00, роняет артефакт и имеет свою полосу здоровья', async ({ page }) => {
    await page.evaluate(() => window.__app.startRun('iskra', 'story'));
    await page.waitForTimeout(250);
    await page.evaluate(() => {
      const g = window.__game;
      g.enemies.length = 0;
      g.player.invuln = 9999;
      g.player.attackTimer = 9999;
      g.debugSetTime(239.7);
    });
    await page.waitForTimeout(750);

    const spawned = await page.evaluate(() => {
      const g = window.__game;
      return {
        state: g.state,
        kind: g.miniboss?.kind ?? null,
        name: document.querySelector('[data-hud="boss-name"]')?.textContent,
        phase: document.querySelector('[data-hud="boss-phase"]')?.textContent,
        hidden: (document.querySelector('[data-hud="boss-wrap"]') as HTMLElement).hidden,
        isMinibossBar: document.querySelector('[data-hud="boss-wrap"]')?.classList.contains('is-miniboss'),
        next: g.nextMinibossTime,
        count: g.minibossCount,
        boss: g.boss,
      };
    });
    const minibossNames: Record<string, string> = {
      slime_king: 'Король слизней',
      bone_baron: 'Костяной барон',
      frost_queen: 'Ледяная королева',
    };
    expect(Object.keys(minibossNames)).toContain(spawned.kind);
    expect(spawned.name).toBe(minibossNames[spawned.kind as string]);
    expect(spawned.phase).toBe('Минибосс');
    expect(spawned.hidden).toBe(false);
    expect(spawned.isMinibossBar).toBe(true);
    expect(spawned.next).toBe(480);
    expect(spawned.count).toBe(1);
    expect(spawned.boss).toBeNull();
    await expect(page.locator('.toast--boss')).toContainText('МИНИБОСС');
    await expect(page.locator('.toast--boss')).toContainText(minibossNames[spawned.kind as string]);

    // Минибосс выходит из интро и начинает действовать
    await page.waitForTimeout(2200);
    const active = await page.evaluate(() => {
      const g = window.__game;
      g.player.invuln = 9999;
      return { mode: g.miniboss?.miniState?.mode, hp: g.miniboss?.hp ?? 0 };
    });
    expect(active.hp).toBeGreaterThan(0);
    expect(active.mode).not.toBe('intro');

    // Убиваем минибосса: он роняет артефакт, который подбирается с земли
    await page.evaluate(() => {
      const g = window.__game;
      g.player.invuln = 9999;
      if (g.miniboss) {
        g.miniboss.x = g.player.x + 44;
        g.miniboss.y = g.player.y + 18;
        g.damageEnemy(g.miniboss, 999999, g.player.x, g.player.y, { source: 'ability', element: 'fire' });
      }
      // Оставляем только реликвию и лечебные искры, чтобы не открывать окно уровня
      g.pickups = g.pickups.filter((pk) => pk.artifactReward || pk.heal > 0);
    });
    await expect(page.locator('.toast-layer')).toContainText('МИНИБОСС ПОВЕРЖЕН');
    await page.waitForTimeout(900);
    const beforeChoice = await page.evaluate(() => {
      const g = window.__game;
      return {
        miniboss: g.miniboss,
        artifacts: [...g.player.artifacts],
        offer: [...g.artifactOffer],
        bossBarHidden: (document.querySelector('[data-hud="boss-wrap"]') as HTMLElement).hidden,
        state: g.state,
      };
    });
    expect(beforeChoice.miniboss).toBeNull();
    expect(beforeChoice.artifacts).toHaveLength(0);
    expect(beforeChoice.state).toBe('artifact');
    expect(beforeChoice.offer).toHaveLength(3);
    expect(beforeChoice.bossBarHidden).toBe(true);
    await expect(page.locator('.modal-backdrop--artifact')).toBeVisible();
    await expect(page.locator('.artifact-modal .artifact-head')).toContainText('Добыча с минибосса');
    await expect(page.locator('.artifact-choice-card')).toHaveCount(3);

    // Выбираем артефакт с минибосса
    await page.locator('.artifact-choice-card').first().click();
    await page.waitForTimeout(700);
    const after = await page.evaluate(() => {
      const g = window.__game;
      return {
        miniboss: g.miniboss,
        artifacts: [...g.player.artifacts],
        artifactToasts: [...document.querySelectorAll('.toast--artifact')].map((t) => t.textContent ?? ''),
        hudArtifacts: document.querySelector('[data-hud="artifacts"]')?.textContent,
        bossBarHidden: (document.querySelector('[data-hud="boss-wrap"]') as HTMLElement).hidden,
        state: g.state,
      };
    });
    expect(after.miniboss).toBeNull();
    expect(after.artifacts).toHaveLength(1);
    expect(after.artifactToasts.join(' ')).toContain('добыча с минибосса');
    expect(after.artifactToasts.join(' ')).toContain('1/25');
    expect(after.hudArtifacts).toContain('Артефакты 1/25');
    expect(after.bossBarHidden).toBe(true);
    expect(after.state).toBe('running');
  });

  test('доработка мобов: паутина оцепеняет, скелеты оставляют кучу костей и собираются обратно', async ({ page }) => {
    await page.evaluate(() => window.__app.startRun('iskra', 'story'));
    await page.waitForTimeout(250);
    await page.evaluate(() => {
      const g = window.__game;
      g.enemies.length = 0;
      g.hazards = [];
      g.blasts = [];
      g.pickups = [];
      g.bonePiles = [];
      g.player.x = 1600;
      g.player.y = 1200;
      g.player.attackTimer = 9999;
      g.player.invuln = 0;
      // Паутина летит прямо в героя
      g.spawnEnemyProjectile({
        kind: 'web',
        x: g.player.x + 26,
        y: g.player.y,
        vx: -70,
        vy: 0,
        radius: 10,
        damage: 5,
        color: '#eaf6ff',
        life: 1.5,
        stunDuration: 0.75,
        element: 'physical',
      });
    });
    await page.waitForTimeout(220);
    const stunned = await page.evaluate(() => {
      const g = window.__game;
      g.player.invuln = 9999;
      return {
        stunned: g.player.stunUntil > g.time,
        remaining: Math.round((g.player.stunUntil - g.time) * 100) / 100,
        x: g.player.x,
        dashText: document.querySelector('[data-hud="dash-text"]')?.textContent,
        dashStunned: document.querySelector('[data-hud="dash-wrap"]')?.classList.contains('is-stunned'),
      };
    });
    expect(stunned.stunned).toBe(true);
    expect(stunned.remaining).toBeGreaterThan(0.3);
    expect(stunned.dashText).toContain('Оцепенение');
    expect(stunned.dashStunned).toBe(true);

    // Во время оцепенения герой не двигается
    await page.evaluate(() => window.__game.input.setVirtualAxis(1, 0));
    await page.waitForTimeout(240);
    const xWhileStunned = await page.evaluate(() => {
      window.__game.input.setVirtualAxis(0, 0);
      return window.__game.player.x;
    });
    expect(Math.abs(xWhileStunned - stunned.x)).toBeLessThan(6);

    // После окончания оцепенения движение возвращается
    await page.waitForTimeout(700);
    await page.evaluate(() => window.__game.input.setVirtualAxis(1, 0));
    await page.waitForTimeout(300);
    const xAfterStun = await page.evaluate(() => {
      window.__game.input.setVirtualAxis(0, 0);
      return window.__game.player.x;
    });
    expect(xAfterStun).toBeGreaterThan(xWhileStunned + 20);
    await expect(page.locator('[data-hud="dash-text"]')).not.toContainText('Оцепенение');

    // Скелет рассыпается в кучу костей: это ещё не убийство и не опыт
    const pileSpawned = await page.evaluate(() => {
      const g = window.__game;
      g.player.invuln = 9999;
      g.player.attackTimer = 9999;
      g.player.x = 1600;
      g.player.y = 1200;
      g.enemies.length = 0;
      g.pickups = [];
      g.bonePiles = [];
      const skel = g.debugSpawnTarget(120, 0, 30, 'skeleton');
      g.damageEnemy(skel, 9999, g.player.x, g.player.y, { source: 'weapon' });
      return {
        kills: g.kills,
        piles: g.bonePiles.length,
        skeletonEnemies: g.aliveEnemies.filter((e) => e.kind === 'skeleton').length,
        xpPickups: g.pickups.filter((pk) => pk.value > 0).length,
        xp: g.player.xp,
        level: g.player.level,
        pileX: g.bonePiles[0]?.x,
        pileY: g.bonePiles[0]?.y,
      };
    });
    expect(pileSpawned.kills).toBe(0);
    expect(pileSpawned.piles).toBe(1);
    expect(pileSpawned.skeletonEnemies).toBe(0);
    // Убийство скелета не даёт ни опыта, ни искр — только растаптывание костей
    expect(pileSpawned.xpPickups).toBe(0);
    expect(pileSpawned.xp).toBe(0);
    expect(pileSpawned.level).toBe(1);
    await expect(page.locator('.toast-layer')).toContainText('Кости не сдаются');

    // Растаптываем кучу: только теперь скелет побеждён и выпадает опыт
    const stomped = await page.evaluate(async () => {
      const g = window.__game;
      const pile = g.bonePiles[0];
      g.player.x = pile.x + 4;
      g.player.y = pile.y + 2;
      await new Promise((r) => setTimeout(r, 220));
      return {
        piles: g.bonePiles.length,
        kills: g.kills,
        pickups: g.pickups.length,
        xp: g.player.xp,
        level: g.player.level,
      };
    });
    expect(stomped.piles).toBe(0);
    expect(stomped.kills).toBe(1);
    // Искры опыта выпали и уже притянулись к стоящему на куче герою
    expect(stomped.level > 1 || stomped.xp > 0 || stomped.pickups > 0).toBe(true);

    // Второй скелет: если не растоптать, через 6 секунд он собирается обратно
    const reassembled = await page.evaluate(async () => {
      const g = window.__game;
      g.player.invuln = 9999;
      g.player.attackTimer = 9999;
      g.player.x = 1600;
      g.player.y = 1200;
      g.enemies.length = 0;
      g.pickups = [];
      g.bonePiles = [];
      const skel = g.debugSpawnTarget(130, 0, 30, 'skeleton');
      g.damageEnemy(skel, 9999, g.player.x, g.player.y, { source: 'weapon' });
      const pile = g.bonePiles[0];
      const pileX = pile.x;
      const pileY = pile.y;
      // Уходим далеко, чтобы не растоптать
      g.player.x = 1200;
      g.player.y = 1500;
      g.pickups = [];
      const startPiles = g.bonePiles.length;
      await new Promise((r) => setTimeout(r, 6350));
      g.enemies = g.enemies.filter((e) => e.x > 0); // ничего не удаляем, просто защита от undefined
      const skels = g.enemies.filter((e) => e.kind === 'skeleton');
      return {
        startPiles,
        endPiles: g.bonePiles.length,
        skels: skels.length,
        hp: skels[0] ? Math.round(skels[0].hp) : 0,
        maxHp: skels[0] ? Math.round(skels[0].maxHp) : 0,
        nearPile: skels.some((e) => Math.hypot(e.x - pileX, e.y - pileY) < 90),
      };
    });
    expect(reassembled.startPiles).toBe(1);
    expect(reassembled.endPiles).toBe(0);
    expect(reassembled.skels).toBeGreaterThanOrEqual(1);
    expect(reassembled.nearPile).toBe(true);
    // Собранный скелет слабее исходного (70% здоровья)
    expect(reassembled.maxHp).toBeLessThan(35);
    expect(reassembled.hp).toBeGreaterThan(0);
  });

  test('способности новых атрибутов: стихийные части оружия и поддержка без прямого урона', async ({ page }) => {
    const base = { power: 1, agility: 1, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 };
    await page.evaluate(() => window.__app.startRun('iskra', 'story'));
    await page.waitForTimeout(250);
    const result = await page.evaluate(async (base) => {
      const app = window.__app;
      const g = window.__game;
      g.enemies.length = 0;
      g.pickups = [];
      g.hazards = [];
      g.blasts = [];
      g.player.invuln = 9999;
      g.player.attackTimer = 9999;

      // 1. Немаг Искра: без стихии — физический удар без поджога
      g.debugApplyBuild({ ...base, element: 1 });
      const physicalHeroElement = g.hero.element;
      const t0 = g.debugSpawnTarget(240, 60, 50000, 'slime');
      g.damageEnemy(t0, 100, g.player.x, g.player.y, { source: 'weapon', element: g.hero.element });
      const noBurn = !(t0.burnUntil > g.time);
      g.enemies.length = 0;

      // 2. Стихия 3: игрок выбрал огненную часть — оружие поджигает
      g.debugApplyBuild({ ...base, element: 3 }, { 3: 'fire' });
      const t3 = g.debugSpawnTarget(240, 60, 50000, 'slime');
      g.damageEnemy(t3, 100, g.player.x, g.player.y, {
        source: 'weapon',
        element: g.hero.element,
        infusions: g.stats.weaponInfusions,
      });
      const fire = { infusions: [...g.stats.weaponInfusions], burn: t3.burnUntil > g.time };
      g.enemies.length = 0;

      // 3. Бум, Стихия 6: бомбы оставляют ядовитые облака
      app.startRun('bum', 'story');
      const gb = window.__game;
      gb.enemies.length = 0;
      gb.pickups = [];
      gb.hazards = [];
      gb.player.invuln = 9999;
      gb.player.attackTimer = 0;
      gb.debugApplyBuild({ ...base, element: 6 }, { 3: 'fire', 6: 'poison' });
      const golem = gb.debugSpawnTarget(120, 0, 50000, 'golem');
      await new Promise((r) => setTimeout(r, 1400));
      const poisonCloud = gb.hazards.some((h) => h.kind === 'poison_cloud');
      const bomber = { infusions: [...gb.stats.weaponInfusions], poisonCloud, poisoned: golem.poisonUntil > gb.time };

      // 4. Искра, Стойкость 3 + Удача 6: щит поглощает урон, подарок и ускорение срабатывают
      app.startRun('iskra', 'story');
      const gs = window.__game;
      gs.enemies.length = 0;
      gs.player.invuln = 9999;
      gs.player.attackTimer = 9999;
      gs.debugApplyBuild({ ...base, resilience: 3, luck: 6 });
      await new Promise((r) => setTimeout(r, 950));
      const barrierHp = gs.player.barrierHp;
      const hasteActive = gs.player.hasteUntil > gs.time;
      const giftArrived = gs.player.xp > 0 || gs.pickups.length > 0;
      gs.player.invuln = 0;
      const hpBefore = gs.player.hp;
      gs.damagePlayer(10, 0, 0, 'physical');
      const shieldAbsorbed = gs.player.hp === hpBefore && gs.player.barrierHp < barrierHp;

      return { physicalHeroElement, noBurn, fire, bomber, barrierHp, hasteActive, giftArrived, shieldAbsorbed };
    }, base);

    expect(result.physicalHeroElement).toBe('physical');
    expect(result.noBurn).toBe(true);
    expect(result.fire.infusions).toEqual(['fire']);
    expect(result.fire.burn).toBe(true);
    expect(result.bomber.infusions).toEqual(['fire', 'poison']);
    expect(result.bomber.poisonCloud).toBe(true);
    expect(result.bomber.poisoned).toBe(true);
    expect(result.barrierHp).toBeGreaterThan(0);
    expect(result.hasteActive).toBe(true);
    expect(result.giftArrived).toBe(true);
    expect(result.shieldAbsorbed).toBe(true);
  });

  test('рероллы карточек артефактов: 3 в сюжете и +1 каждые 2 минуты в бесконечном режиме', async ({ page }) => {
    await page.evaluate(() => window.__app.startRun('iskra', 'story'));
    await page.waitForTimeout(250);
    const initial = await page.evaluate(() => {
      const g = window.__game;
      g.player.invuln = 9999;
      let guard = 0;
      while (g.player.level < 10 && guard++ < 120) {
        g.debugGainXp(g.player.xpToNext + 1);
        while (g.state === 'levelup' || g.state === 'infusion') {
          if (g.state === 'levelup') g.chooseAttribute(g.levelUpChoices[0]);
          else g.chooseInfusion(g.infusionOffer[0]);
        }
      }
      return { state: g.state, offer: [...g.artifactOffer], rerolls: g.rerollsLeft };
    });
    expect(initial.state).toBe('artifact');
    expect(initial.rerolls).toBe(3);
    expect(initial.offer).toHaveLength(3);

    await expect(page.locator('.artifact-modal .artifact-reroll-chip')).toContainText('Рероллы: 3');
    await expect(page.locator('.artifact-reroll-btn')).toBeEnabled();
    await expect(page.locator('.artifact-reroll-btn')).toContainText('Реролл карточек');
    await expect(page.locator('.artifact-reroll-btn')).toContainText('3');
    await expect(page.locator('.artifact-reroll-btn kbd')).toHaveText('R');

    // Реролл кнопкой: анимация, новые три карточки (без прежних), счётчик уменьшается
    await page.locator('.artifact-reroll-btn').click();
    await expect(page.locator('.artifact-modal.is-rerolling')).toHaveCount(1);
    await page.waitForTimeout(520);
    const afterButton = await page.evaluate(() => {
      const g = window.__game;
      return {
        offer: [...g.artifactOffer],
        rerolls: g.rerollsLeft,
        rerolledClass: document.querySelector('.artifact-modal')?.classList.contains('is-rerolled'),
        cardIds: [...document.querySelectorAll<HTMLElement>('.artifact-choice-card')].map((c) => c.dataset.artifact),
      };
    });
    expect(afterButton.rerolls).toBe(2);
    expect(afterButton.rerolledClass).toBe(true);
    expect(afterButton.offer).toHaveLength(3);
    expect(afterButton.cardIds).toEqual(afterButton.offer);
    for (const id of afterButton.offer) expect(initial.offer).not.toContain(id);
    await expect(page.locator('.artifact-modal .artifact-reroll-chip')).toContainText('Рероллы: 2');

    // Реролл клавишей R
    await page.keyboard.press('r');
    await page.waitForTimeout(520);
    const afterKey = await page.evaluate(() => ({ offer: [...window.__game.artifactOffer], rerolls: window.__game.rerollsLeft, state: window.__game.state }));
    expect(afterKey.rerolls).toBe(1);
    expect(afterKey.offer).toHaveLength(3);
    expect(afterKey.state).toBe('artifact');
    await expect(page.locator('.artifact-modal .artifact-reroll-chip')).toContainText('Рероллы: 1');

    // Выбираем карточку; в сюжете рероллы не восстанавливаются со временем
    await page.locator('.artifact-choice-card').first().click();
    await page.waitForTimeout(700);
    const storyAfter = await page.evaluate(async () => {
      const g = window.__game;
      g.player.invuln = 9999;
      g.debugSetTime(125);
      await new Promise((r) => setTimeout(r, 300));
      return { state: g.state, rerolls: g.rerollsLeft, artifacts: g.player.artifacts.length };
    });
    expect(storyAfter.state).toBe('running');
    expect(storyAfter.rerolls).toBe(1);
    expect(storyAfter.artifacts).toBe(1);

    // Бесконечный режим: 3 базовых, +1 на 2:00 и ещё +1 на 4:00
    await page.evaluate(() => window.__app.startRun('iskra', 'endless'));
    await page.waitForTimeout(250);
    const endlessStart = await page.evaluate(() => {
      const g = window.__game;
      g.player.invuln = 9999;
      g.debugSetTime(119.5);
      return g.rerollsLeft;
    });
    expect(endlessStart).toBe(3);
    await page.waitForTimeout(900);
    const atTwoMinutes = await page.evaluate(() => ({ rerolls: window.__game.rerollsLeft, time: window.__game.time }));
    expect(atTwoMinutes.time).toBeGreaterThanOrEqual(120);
    expect(atTwoMinutes.rerolls).toBe(4);
    await expect(page.locator('.toast--reroll')).toContainText('Реролл +1');
    await expect(page.locator('.toast--reroll')).toContainText('4');
    const atFourMinutes = await page.evaluate(async () => {
      const g = window.__game;
      g.debugSetTime(240.5);
      await new Promise((r) => setTimeout(r, 300));
      return g.rerollsLeft;
    });
    expect(atFourMinutes).toBe(5);
  });

  test('получение урона не даёт глобальных фреймов неуязвимости: защищает только недавний источник, рывок — по-прежнему', async ({ page }) => {
    await page.evaluate(() => window.__app.startRun('iskra', 'story'));
    await page.waitForTimeout(250);
    const r = await page.evaluate(async () => {
      const g = window.__game;
      g.enemies.length = 0;
      g.pickups = [];
      g.player.attackTimer = 9999;
      g.debugApplyBuild({ power: 1, agility: 1, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      g.player.invuln = 0;
      g.player.hp = g.stats.maxHp;
      g.player.barrierHp = 0;
      g.player.damageSources = [];
      const hp0 = g.player.hp;

      const dealt1 = g.damagePlayer(10, 0, 0, 'physical', 'enemy:101');
      const hp1 = g.player.hp;
      // Тот же источник в пределах 0,5 с — урона нет
      const dealt2 = g.damagePlayer(10, 0, 0, 'physical', 'enemy:101');
      const hp2 = g.player.hp;
      // Другой источник бьёт сразу, глобальных фреймов неуязвимости больше нет
      const dealt3 = g.damagePlayer(10, 0, 0, 'physical', 'enemy:102');
      const hp3 = g.player.hp;
      // Рывок по-прежнему даёт глобальную неуязвимость
      g.player.dashCharges = g.player.maxDashCharges;
      (g as unknown as { startDash: (x: number, y: number) => void }).startDash(1, 0);
      const dashInvuln = g.player.invuln;
      const dashDealt = g.damagePlayer(50, 0, 0, 'physical', 'enemy:103');
      g.player.dashTime = 0;
      g.player.invuln = 0;
      // Спустя 0,5 с тот же источник снова может ранить
      await new Promise((res) => setTimeout(res, 620));
      g.enemies.length = 0;
      g.player.invuln = 0;
      const afterWaitDealt = g.damagePlayer(10, 0, 0, 'physical', 'enemy:101');
      return { hp0, hp1, hp2, hp3, dealt1, dealt2, dealt3, dashInvuln, dashDealt, afterWaitDealt };
    });
    expect(r.dealt1).toBeGreaterThan(0);
    expect(r.hp1).toBeLessThan(r.hp0);
    expect(r.dealt2).toBe(0);
    expect(r.hp2).toBe(r.hp1);
    expect(r.dealt3).toBeGreaterThan(0);
    expect(r.hp3).toBeLessThan(r.hp1);
    expect(r.dashInvuln).toBeGreaterThan(0);
    expect(r.dashDealt).toBe(0);
    expect(r.afterWaitDealt).toBeGreaterThan(0);
  });

  test('кружки перезарядки способностей и артефактов отображаются внизу HUD', async ({ page }) => {
    await page.evaluate(() => window.__app.startRun('iskra', 'story'));
    await page.waitForTimeout(250);
    await page.evaluate(() => {
      const g = window.__game;
      g.enemies.length = 0;
      g.pickups = [];
      g.player.invuln = 9999;
      g.player.attackTimer = 9999;
      g.debugApplyBuild({ power: 1, agility: 1, vitality: 1, arcana: 10, element: 1, resilience: 3, luck: 3 });
      g.grantArtifact('flame_heart');
      g.grantArtifact('frost_beads');
      g.enemies.length = 0;
      g.pickups = [];
    });
    await page.waitForTimeout(300);

    const readChips = () =>
      page.evaluate(() => {
        const wrap = document.querySelector<HTMLElement>('[data-hud="cooldowns"]')!;
        const chips = [...document.querySelectorAll<HTMLElement>('.cooldown-chip')].map((el) => ({
          id: el.dataset.cooldownId ?? '',
          kind: el.dataset.cooldownKind ?? '',
          state: el.dataset.cooldownState ?? '',
          text: el.querySelector<HTMLElement>('.cooldown-text')?.textContent ?? '',
          title: el.getAttribute('title') ?? '',
          dashOffset: el.querySelector<SVGCircleElement>('.cooldown-ring-fill')?.style.strokeDashoffset ?? '',
        }));
        return {
          hidden: wrap.hidden,
          chips,
          indicators: window.__game.getCooldownIndicators().map((item) => ({
            id: item.id,
            kind: item.kind,
            name: item.name,
            icon: item.icon,
            ready: item.ready,
            remaining: item.remaining,
            total: item.total,
          })),
        };
      });

    const initial = await readChips();
    expect(initial.hidden).toBe(false);
    await expect(page.locator('.hud-cooldowns')).toBeVisible();
    expect(initial.chips.map((c) => c.id).sort()).toEqual([
      'artifact:flame_heart',
      'artifact:frost_beads',
      'iskra:arcana:10',
      'iskra:arcana:6',
      'iskra:luck:3',
      'iskra:resilience:3',
    ]);
    expect(new Set(initial.chips.map((c) => c.id)).size).toBe(initial.chips.length);
    expect(initial.indicators).toHaveLength(initial.chips.length);
    expect(initial.indicators.find((i) => i.id === 'iskra:arcana:6')?.name).toBe('Звездопад');
    expect(initial.indicators.find((i) => i.id === 'iskra:arcana:10')?.name).toBe('Сверхновая');
    expect(initial.indicators.find((i) => i.id === 'iskra:resilience:3')?.name).toBe('Искровой щит');
    expect(initial.indicators.find((i) => i.id === 'artifact:flame_heart')?.name).toBe('Пламенное сердце');
    expect(initial.chips.every((c) => c.title.length > 0)).toBe(true);

    // «Пламенное сердце» готово к бою, пока герой не получал урон
    const flameBefore = initial.chips.find((c) => c.id === 'artifact:flame_heart');
    expect(flameBefore?.state).toBe('ready');
    expect(flameBefore?.text).toBe('');
    expect(Number.parseFloat(flameBefore?.dashOffset || '0')).toBe(0);

    // Получаем урон: сердце срабатывает и уходит на 5-секундную перезарядку
    await page.evaluate(() => {
      const g = window.__game;
      g.player.invuln = 0;
      g.damagePlayer(5, 0, 0);
      g.player.invuln = 9999;
      g.player.attackTimer = 9999;
      g.enemies.length = 0;
      g.pickups = [];
    });
    await page.waitForTimeout(900);
    const cooling = await readChips();
    const flameAfter = cooling.chips.find((c) => c.id === 'artifact:flame_heart');
    expect(flameAfter?.state).toBe('cooling');
    expect(flameAfter?.text).not.toBe('');
    const flameRemaining1 = Number.parseFloat(flameAfter?.text ?? '0');
    expect(flameRemaining1).toBeGreaterThan(3);
    expect(flameRemaining1).toBeLessThan(5);

    // Остальные способности и «Ледяные чётки» показывают числовой таймер и прогресс-кольцо
    const shield = cooling.chips.find((c) => c.id === 'iskra:resilience:3');
    expect(shield?.state).toBe('cooling');
    expect(Number.parseFloat(shield?.text ?? '0')).toBeGreaterThan(0);
    expect(shield?.dashOffset).not.toBe('');
    expect(Number.parseFloat(shield?.dashOffset || '0')).toBeGreaterThan(0);
    const strike = cooling.chips.find((c) => c.id === 'iskra:arcana:6');
    expect(strike).toBeDefined();
    expect(strike?.title).toContain('Звездопад');

    // Таймеры тикают вниз
    await page.waitForTimeout(600);
    const later = await readChips();
    const flameLater = later.chips.find((c) => c.id === 'artifact:flame_heart');
    expect(Number.parseFloat(flameLater?.text ?? '0')).toBeLessThan(flameRemaining1);
    const shieldLater = later.chips.find((c) => c.id === 'iskra:resilience:3');
    expect(Number.parseFloat(shieldLater?.text ?? '0')).toBeLessThan(Number.parseFloat(shield?.text ?? '999'));
  });

  test('бесконечный режим: минибосс не остаётся призраком с 0 HP после гибели и не блокирует следующих минибоссов', async ({ page }) => {
    await page.evaluate(() => window.__app.startRun('iskra', 'endless'));
    await page.waitForTimeout(250);
    await page.evaluate(() => {
      const g = window.__game;
      g.enemies.length = 0;
      g.pickups = [];
      g.bonePiles = [];
      g.projectiles = [];
      g.blasts = [];
      g.hazards = [];
      g.player.invuln = 9999;
      g.player.attackTimer = 9999;
      // Изолируем сценарий: сначала минибосс на 4:00, без основного босса
      (g as unknown as { endlessBossTimer: number }).endlessBossTimer = 9999;
      g.debugSetTime(239.7);
    });
    await page.waitForTimeout(800);

    const first = await page.evaluate(() => {
      const g = window.__game;
      return {
        kind: g.miniboss?.kind ?? null,
        name: document.querySelector('[data-hud="boss-name"]')?.textContent ?? '',
        count: g.minibossCount,
        next: g.nextMinibossTime,
        barHidden: document.querySelector<HTMLElement>('[data-hud="boss-wrap"]')!.hidden,
      };
    });
    expect(first.kind).not.toBeNull();
    expect(first.count).toBe(1);
    expect(first.next).toBe(480);
    expect(first.barHidden).toBe(false);

    // Пока минибосс жив, появляется основной босс (его полоса имеет приоритет)
    await page.evaluate(() => {
      const g = window.__game;
      (g as unknown as { endlessBossTimer: number }).endlessBossTimer = 300;
      g.debugSpawnBoss();
    });
    await page.waitForTimeout(300);
    const both = await page.evaluate(() => {
      const g = window.__game;
      return {
        boss: g.boss?.kind ?? null,
        mini: g.miniboss?.kind ?? null,
        isMinibossBar: document.querySelector('[data-hud="boss-wrap"]')?.classList.contains('is-miniboss'),
        barHidden: document.querySelector<HTMLElement>('[data-hud="boss-wrap"]')!.hidden,
      };
    });
    expect(both.boss).toBe('boss');
    expect(both.mini).toBe(first.kind);
    expect(both.barHidden).toBe(false);
    expect(both.isMinibossBar).toBe(false);

    // Убиваем основного босса: минибосс не должен погибнуть вместе с ним и остаться призраком
    await page.evaluate(() => {
      const g = window.__game;
      g.debugKillBoss();
      // Убираем лечебные искры босса, чтобы не подбирать их и не открывать окно уровня
      g.pickups = g.pickups.filter((pk) => pk.artifactReward);
    });
    await page.waitForTimeout(350);
    const afterBoss = await page.evaluate(() => {
      const g = window.__game;
      return {
        boss: g.boss,
        minibossKind: g.miniboss?.kind ?? null,
        minibossHp: g.miniboss?.hp ?? 0,
        minibossId: g.miniboss?.id ?? null,
        bossBarHidden: document.querySelector<HTMLElement>('[data-hud="boss-wrap"]')!.hidden,
        isMinibossBar: document.querySelector('[data-hud="boss-wrap"]')?.classList.contains('is-miniboss'),
        state: g.state,
        minibossRelics: g.pickups.filter((pk) => pk.artifactReward).length,
      };
    });
    expect(afterBoss.boss).toBeNull();
    expect(afterBoss.state).toBe('running');
    // Смерть босса не убивает минибосса: он жив, а bossbar переключается обратно на него
    expect(afterBoss.minibossKind).toBe(first.kind);
    expect(afterBoss.minibossHp).toBeGreaterThan(0);
    expect(afterBoss.minibossId).not.toBeNull();
    expect(afterBoss.minibossRelics).toBe(0);
    expect(afterBoss.bossBarHidden).toBe(false);
    expect(afterBoss.isMinibossBar).toBe(true);

    // Добиваем минибосса обычным уроном: теперь он должен исчезнуть без призрака в bossbar
    await page.evaluate(() => {
      const g = window.__game;
      if (g.miniboss) {
        g.damageEnemy(g.miniboss, 999999, g.player.x, g.player.y, { source: 'ability', element: 'fire' });
      }
      // Оставляем только реликвию минибосса, чтобы не подбирать опыт и не открывать окно уровня
      g.pickups = g.pickups.filter((pk) => pk.artifactReward);
    });
    await page.waitForTimeout(350);
    const afterMini = await page.evaluate(() => {
      const g = window.__game;
      return {
        miniboss: g.miniboss,
        bossBarHidden: document.querySelector<HTMLElement>('[data-hud="boss-wrap"]')!.hidden,
        state: g.state,
        minibossRelics: g.pickups.filter((pk) => pk.artifactReward).length,
      };
    });
    expect(afterMini.miniboss).toBeNull();
    expect(afterMini.bossBarHidden).toBe(true);
    expect(afterMini.state).toBe('running');
    expect(afterMini.minibossRelics).toBeGreaterThanOrEqual(1);

    // Следующий минибосс приходит на 8:00, как и положено, а не блокируется навсегда
    await page.evaluate(() => {
      const g = window.__game;
      g.pickups = [];
      (g as unknown as { endlessBossTimer: number }).endlessBossTimer = 9999;
      g.debugSetTime(479.7);
    });
    await page.waitForTimeout(800);
    const second = await page.evaluate(() => {
      const g = window.__game;
      return {
        kind: g.miniboss?.kind ?? null,
        count: g.minibossCount,
        next: g.nextMinibossTime,
        barHidden: document.querySelector<HTMLElement>('[data-hud="boss-wrap"]')!.hidden,
        isMinibossBar: document.querySelector('[data-hud="boss-wrap"]')?.classList.contains('is-miniboss'),
      };
    });
    expect(second.kind).not.toBeNull();
    expect(second.kind).not.toBe(first.kind);
    expect(second.count).toBe(2);
    expect(second.next).toBe(720);
    expect(second.barHidden).toBe(false);
    expect(second.isMinibossBar).toBe(true);
  });

  test('бесконечный режим: убийство Пожирателя Сумрака не убивает остальных мобов на карте', async ({ page }) => {
    await page.evaluate(() => window.__app.startRun('iskra', 'endless'));
    await page.waitForTimeout(250);
    await page.evaluate(() => {
      const g = window.__game;
      g.enemies.length = 0;
      g.pickups = [];
      g.bonePiles = [];
      g.projectiles = [];
      g.blasts = [];
      g.hazards = [];
      g.player.invuln = 9999;
      g.player.attackTimer = 9999;
      // Неподвижные обычные мобы, чтобы проверить именно эффект смерти босса
      const slime = g.debugSpawnTarget(-140, 0, 777, 'slime');
      const bat = g.debugSpawnTarget(140, 0, 888, 'bat');
      (window as unknown as { __mobIds: number[] }).__mobIds = [slime.id, bat.id];
      g.debugSpawnBoss();
    });
    await page.waitForTimeout(300);
    const before = await page.evaluate(() => {
      const g = window.__game;
      const ids = (window as unknown as { __mobIds: number[] }).__mobIds;
      return {
        boss: g.boss?.kind ?? null,
        mobs: g.enemies.filter((e) => ids.includes(e.id)).map((e) => ({ id: e.id, kind: e.kind, hp: e.hp })),
        kills: g.kills,
      };
    });
    expect(before.boss).toBe('boss');
    expect(before.mobs).toHaveLength(2);
    expect(before.mobs.map((m) => m.kind).sort()).toEqual(['bat', 'slime']);

    await page.evaluate(() => {
      const g = window.__game;
      g.player.invuln = 9999;
      g.debugKillBoss();
      g.pickups = g.pickups.filter((pk) => pk.artifactReward);
    });
    await page.waitForTimeout(350);
    const after = await page.evaluate(() => {
      const g = window.__game;
      const ids = (window as unknown as { __mobIds: number[] }).__mobIds;
      return {
        boss: g.boss,
        bossBarHidden: document.querySelector<HTMLElement>('[data-hud="boss-wrap"]')!.hidden,
        state: g.state,
        bossKills: g.bossKills,
        mobs: g.enemies.filter((e) => ids.includes(e.id)).map((e) => ({ id: e.id, kind: e.kind, hp: e.hp })),
      };
    });
    expect(after.boss).toBeNull();
    expect(after.bossBarHidden).toBe(true);
    expect(after.state).toBe('running');
    expect(after.bossKills).toBe(1);
    // Оба обычных моба живы и не потеряли здоровье
    expect(after.mobs).toHaveLength(2);
    expect(after.mobs.map((m) => m.kind).sort()).toEqual(['bat', 'slime']);
    expect(after.mobs.find((m) => m.kind === 'slime')?.hp).toBe(777);
    expect(after.mobs.find((m) => m.kind === 'bat')?.hp).toBe(888);
  });

  test('пауза: кнопка «Мои артефакты» показывает все собранные артефакты и их описание', async ({ page }) => {
    await page.evaluate(() => {
      window.__app.startRun('iskra', 'story');
      const g = window.__game;
      g.enemies.length = 0;
      g.player.invuln = 9999;
      g.grantArtifact('ember');
      g.grantArtifact('frost_beads');
      g.enemies.length = 0;
      g.pickups = [];
    });
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
    await expect(page.locator('.pause-modal')).toBeVisible();
    const pauseBtn = page.locator('[data-action="pause-artifacts"]');
    await expect(pauseBtn).toBeVisible();
    await expect(pauseBtn).toContainText('2/25');
    await pauseBtn.click();

    await expect(page.locator('.pause-modal--artifacts')).toBeVisible();
    const cards = page.locator('.pause-artifact-card');
    await expect(cards).toHaveCount(2);
    const gallery = page.locator('.pause-artifact-gallery');
    await expect(gallery).toContainText('Уголёк Искры');
    await expect(gallery).toContainText('+30% к урону огнём');
    await expect(gallery).toContainText('Ледяные чётки');
    await expect(gallery).toContainText('морозная волна');
    // Игра остаётся на паузе, пока игрок изучает коллекцию
    expect(await page.evaluate(() => window.__game.state)).toBe('paused');

    // Esc из коллекции возвращает к меню паузы, а не снимает игру с паузы
    await page.keyboard.press('Escape');
    await expect(page.locator('.pause-modal')).toBeVisible();
    await expect(page.locator('.pause-modal--artifacts')).toHaveCount(0);
    expect(await page.evaluate(() => window.__game.state)).toBe('paused');

    // Кнопка «Назад к паузе» также работает
    await pauseBtn.click();
    await expect(page.locator('.pause-modal--artifacts')).toBeVisible();
    await page.locator('[data-action="pause-back"]').click();
    await expect(page.locator('.pause-modal')).toBeVisible();
    await page.locator('[data-action="resume"]').click();
    await expect(page.locator('.hud')).toBeVisible();
    expect(await page.evaluate(() => window.__game.state)).toBe('running');
  });

  test('новые артефакты: процентный урон, многослойный яд и мгновенное горение работают в бою', async ({ page }) => {
    await page.evaluate(() => {
      window.__app.startRun('iskra', 'story');
      const g = window.__game;
      g.enemies.length = 0;
      g.pickups = [];
      g.player.invuln = 9999;
      g.player.attackTimer = 9999;
    });
    await page.waitForTimeout(250);
    const r = await page.evaluate(() => {
      const g = window.__game;
      // 1. «Клык охотника»: процентный урон от максимального HP цели
      g.grantArtifact('hunter_fang');
      const t1 = g.debugSpawnTarget(100, 0, 1000, 'slime');
      const dealt = g.damageEnemy(t1, 10, g.player.x, g.player.y, { source: 'weapon', element: 'physical' });
      const hp1 = t1.hp;

      // 2. Яд: длительность, процент HP за тик, ускоренные тики и стаки
      g.grantArtifact('venom_vial');
      g.grantArtifact('toxic_sac');
      g.grantArtifact('toxic_tooth');
      g.grantArtifact('venom_gland');
      g.grantArtifact('plague_idol');
      const t2 = g.debugSpawnTarget(120, 0, 10000, 'slime');
      g.damageEnemy(t2, 100, g.player.x, g.player.y, { source: 'weapon', element: 'poison' });
      const oneDps = t2.poisonDps;
      g.damageEnemy(t2, 100, g.player.x, g.player.y, { source: 'weapon', element: 'poison' });
      const twoDps = t2.poisonDps;

      // 3. Пламя: длительность, 20% урона-триггера в секунду и мгновенное горение
      g.grantArtifact('ember');
      g.grantArtifact('burn_wick');
      g.grantArtifact('pyre');
      const t3 = g.debugSpawnTarget(140, 0, 10000, 'slime');
      g.damageEnemy(t3, 100, g.player.x, g.player.y, { source: 'weapon', element: 'fire' });
      const burnDuration = t3.burnUntil - g.time;
      const burnTrigger = t3.burnTriggerDps;
      g.grantArtifact('solar_flare');
      const t4 = g.debugSpawnTarget(160, 0, 10000, 'slime');
      const fireDealt = g.damageEnemy(t4, 100, g.player.x, g.player.y, { source: 'weapon', element: 'fire' });
      const instantBurnUntil = t4.burnUntil;

      g.enemies.length = 0;
      return {
        dealt,
        hp1,
        oneDps,
        twoDps,
        poisonDurationBonus: g.stats.poisonDurationBonus,
        poisonTickIntervalMult: g.stats.poisonTickIntervalMult,
        poisonMaxHpTickPct: g.stats.poisonMaxHpTickPct,
        burnDuration,
        burnTrigger,
        fireDealt,
        instantBurnUntil,
      };
    });
    expect(r.dealt).toBeGreaterThan(15); // 10 базового + ~10 (1% от 1000 HP)
    expect(r.hp1).toBeCloseTo(1000 - r.dealt);
    expect(r.oneDps).toBeGreaterThan(0);
    expect(r.twoDps).toBeGreaterThan(r.oneDps); // «Змеиный идол» складывает яд
    expect(r.poisonDurationBonus).toBeCloseTo(0.5);
    expect(r.poisonTickIntervalMult).toBeCloseTo(1 / 1.2);
    expect(r.poisonMaxHpTickPct).toBeCloseTo(0.001);
    expect(r.burnDuration).toBeGreaterThan(4.5); // 3 + 2 секунды
    expect(r.burnTrigger).toBeGreaterThan(0);
    expect(r.fireDealt).toBeGreaterThan(100); // весь урон горения уже внутри удара
    expect(r.instantBurnUntil).toBe(0); // горение не остаётся висеть
  });

  test('мобы: иммунитет к яду, усиленный рывок пса, прыжок паука и быстрое выныривание пиявки', async ({ page }) => {
    await page.evaluate(() => {
      window.__app.startRun('iskra', 'story');
      const g = window.__game;
      g.enemies.length = 0;
      g.pickups = [];
      g.player.invuln = 9999;
      g.player.attackTimer = 9999;
    });
    await page.waitForTimeout(200);

    // Скелет, призрак и тыквенный рыцарь не получают урона от яда (в т.ч. чистого яда), но получают физический урон
    const immunity = await page.evaluate(() => {
      const g = window.__game;
      const result: Record<string, { poison: number; physical: number }> = {};
      for (const kind of ['skeleton', 'ghost', 'pumpkin'] as const) {
        g.enemies.length = 0;
        const enemy = g.debugSpawnTarget(60, 0, 500, kind);
        const poison = g.damageEnemy(enemy, 100, g.player.x, g.player.y, { element: 'poison' });
        const physical = g.damageEnemy(enemy, 100, g.player.x, g.player.y, { element: 'physical' });
        result[kind] = { poison, physical };
      }
      g.enemies.length = 0;
      const slime = g.debugSpawnTarget(60, 0, 500, 'slime');
      const slimePoison = g.damageEnemy(slime, 100, g.player.x, g.player.y, { element: 'poison' });
      g.enemies.length = 0;
      return { result, slimePoison };
    });
    for (const kind of ['skeleton', 'ghost', 'pumpkin']) {
      expect(immunity.result[kind].poison).toBe(0);
      expect(immunity.result[kind].physical).toBeGreaterThan(0);
    }
    expect(immunity.slimePoison).toBeGreaterThan(0);

    // Костяной пёс на рывке наносит повышенный урон
    const hound = await page.evaluate(() => {
      const g = window.__game;
      g.enemies.length = 0;
      g.player.invuln = 0;
      g.player.hp = g.stats.maxHp;
      g.player.damageSources = [];
      g.player.stunUntil = 0;
      const h = g.spawnEnemy('hound', { x: g.player.x + 28, y: g.player.y });
      h.state = 'dash';
      h.timer = 0.4;
      h.lockedAngle = Math.PI;
      h.facing = Math.PI;
      (window as unknown as { __hound: { id: number; before: number } }).__hound = { id: h.id, before: g.player.hp };
      return { before: g.player.hp, damage: h.damage };
    });
    await page.waitForTimeout(140);
    const houndAfter = await page.evaluate(() => {
      const g = window.__game;
      const info = (window as unknown as { __hound: { id: number; before: number } }).__hound;
      return { hp: g.player.hp, before: info.before, state: g.enemies.find((e) => e.id === info.id)?.state ?? null };
    });
    expect(houndAfter.hp).toBeLessThan(hound.before);
    expect(hound.before - houndAfter.hp).toBeGreaterThan(hound.damage * 1.2);

    // Паук, пока герой в паутине, с шансом прыгает, травит и отступает
    await page.evaluate(() => {
      const g = window.__game;
      g.enemies.length = 0;
      g.player.invuln = 0;
      g.player.hp = g.stats.maxHp;
      g.player.damageSources = [];
      g.player.poisonUntil = 0;
      g.player.poisonDps = 0;
      g.player.x = 1600;
      g.player.y = 1200;
      g.player.stunUntil = g.time + 5;
      const spider = g.spawnEnemy('spider', { x: g.player.x + 200, y: g.player.y });
      spider.state = 'chase';
      spider.timer = 0.001;
      spider.attackCd = 999;
      (g as unknown as { rng: { chance: (p: number) => boolean } }).rng.chance = () => true;
    });
    await page.waitForTimeout(750);
    const spider = await page.evaluate(() => {
      const g = window.__game;
      const e = g.enemies.find((x) => x.kind === 'spider');
      return {
        state: e?.state ?? null,
        poisonUntil: g.player.poisonUntil,
        poisonDps: g.player.poisonDps,
        time: g.time,
      };
    });
    expect(spider.poisonDps).toBeGreaterThan(0);
    expect(spider.poisonUntil).toBeGreaterThan(spider.time);
    expect(['retreat', 'chase']).toContain(spider.state);

    // Пиявка выныривает быстрее (0.42 с вместо 0.78 с)
    await page.evaluate(() => {
      const g = window.__game;
      g.enemies.length = 0;
      g.player.stunUntil = 0;
      g.player.invuln = 9999;
      const leech = g.spawnEnemy('leech', { x: g.player.x + 100, y: g.player.y });
      leech.state = 'submerge';
      leech.timer = 0.01;
      leech.intangible = true;
    });
    await page.waitForTimeout(120);
    const leech = await page.evaluate(() => {
      const g = window.__game;
      const e = g.enemies.find((x) => x.kind === 'leech');
      return { state: e?.state ?? null, timer: e?.timer ?? 999 };
    });
    expect(leech.state).toBe('emerge');
    expect(leech.timer).toBeLessThan(0.45);
  });

  test('физический герой выбирает стихийную часть оружия на пороге Стихии', async ({ page }) => {
    await page.evaluate(() => {
      window.__app.startRun('iskra', 'story');
      const g = window.__game;
      g.enemies.length = 0;
      g.pickups = [];
      g.player.invuln = 9999;
      g.player.attackTimer = 9999;
      g.player.attrs = { ...g.player.attrs, element: 2 };
      g.player.pendingLevelUps = 1;
      g.state = 'levelup';
      g.levelUpChoices = ['element'];
      g.chooseAttribute('element');
    });
    await expect(page.locator('.infusion-modal')).toBeVisible();
    const cards = page.locator('.infusion-card');
    await expect(cards).toHaveCount(4);
    await expect(page.locator('.infusion-cards')).toContainText('Огонь');
    await expect(page.locator('.infusion-cards')).toContainText('Лёд');
    await expect(page.locator('.infusion-cards')).toContainText('Гроза');
    await expect(page.locator('.infusion-cards')).toContainText('Яд');

    await page.locator('.infusion-card[data-element="frost"]').click();
    await expect(page.locator('.infusion-modal')).toHaveCount(0);
    const res = await page.evaluate(() => {
      const g = window.__game;
      return {
        state: g.state,
        infusions: [...g.stats.weaponInfusions],
        choice: g.player.infusionChoices[3],
        pending: g.player.pendingLevelUps,
      };
    });
    expect(res.state).toBe('running');
    expect(res.infusions).toEqual(['frost']);
    expect(res.choice).toBe('frost');
    expect(res.pending).toBe(0);
    await expect(page.locator('.toast--ability').last()).toContainText('Искра стихии');
  });

  test('Бум: физические бомбы и пониженная живучесть; Вьюга: ледяная копия на рывке', async ({ page }) => {
    // Бум: базовая бомба физическая (не поджигает и не режется огнестойкостью), герой менее живучий
    const bum = await page.evaluate(() => {
      window.__app.startRun('bum', 'story');
      const g = window.__game;
      g.enemies.length = 0;
      g.pickups = [];
      g.hazards = [];
      g.player.invuln = 9999;
      g.player.attackTimer = 0;
      const target = g.debugSpawnTarget(110, 0, 500, 'imp');
      target.speed = 0;
      target.damage = 0;
      (window as unknown as { __bumTarget: number }).__bumTarget = target.id;
      return {
        baseHp: g.hero.baseHp,
        damageTakenMult: g.stats.damageTakenMult,
        targetId: target.id,
      };
    });
    expect(bum.baseHp).toBe(120);
    expect(bum.damageTakenMult).toBeCloseTo(0.88);
    await page.waitForTimeout(1200);
    const bumAfter = await page.evaluate(() => {
      const g = window.__game;
      const target = g.enemies.find((e) => e.id === (window as unknown as { __bumTarget: number }).__bumTarget);
      return {
        hp: target?.hp ?? 0,
        burned: target ? target.burnUntil > g.time : false,
        time: g.time,
      };
    });
    expect(bumAfter.hp).toBeLessThan(500);
    expect(500 - bumAfter.hp).toBeGreaterThan(20); // физический урон, а не огненный с сопротивлением беса
    expect(bumAfter.burned).toBe(false);

    // Вьюга: рывок оставляет ледяную копию с увеличенной перезарядкой; копия взрывается при контакте
    const vyuga = await page.evaluate(() => {
      window.__app.startRun('vyuga', 'story');
      const g = window.__game;
      g.enemies.length = 0;
      g.pickups = [];
      g.blasts = [];
      g.player.invuln = 9999;
      g.player.attackTimer = 9999;
      const target = g.debugSpawnTarget(30, 0, 500, 'slime');
      target.speed = 0;
      target.damage = 0;
      (window as unknown as { __vyugaTarget: number }).__vyugaTarget = target.id;
      (g as unknown as { startDash: (x: number, y: number) => void }).startDash(1, 0);
      const clone = g.iceClones[0];
      return {
        clones: g.iceClones.length,
        cloneLife: clone?.life ?? 0,
        cloneMaxLife: clone?.maxLife ?? 0,
        cloneDamage: clone?.damage ?? 0,
        dashRecharge: g.player.dashRecharge,
      };
    });
    expect(vyuga.clones).toBe(1);
    expect(vyuga.cloneLife).toBeCloseTo(2);
    expect(vyuga.cloneMaxLife).toBeCloseTo(2);
    expect(vyuga.cloneDamage).toBeGreaterThan(0);
    expect(vyuga.dashRecharge).toBeGreaterThan(2.5); // базовая перезарядка Вьюги увеличена до 3.2 с

    await page.waitForTimeout(200);
    const vyugaAfter = await page.evaluate(() => {
      const g = window.__game;
      const target = g.enemies.find((e) => e.id === (window as unknown as { __vyugaTarget: number }).__vyugaTarget);
      return {
        clones: g.iceClones.length,
        hp: target?.hp ?? 0,
        slowed: target ? target.slowUntil > g.time : false,
      };
    });
    expect(vyugaAfter.clones).toBe(0);
    expect(vyugaAfter.hp).toBeLessThan(500);
    expect(vyugaAfter.slowed).toBe(true);
  });

  test('Ловкость Искры: +1 заряд, 8/16 болтов по кругу, неуязвимость и пассивка +1% крит. урона за 50 выстрелов', async ({ page }) => {
    await page.evaluate(() => window.__app.startRun('iskra', 'story'));
    await page.waitForTimeout(150);

    const a3 = await page.evaluate(() => {
      const g = window.__game;
      g.mode = 'debug';
      g.enemies = [];
      g.projectiles = [];
      g.blasts = [];
      g.player.attackTimer = 9999;
      g.player.invuln = 9999;
      g.debugApplyBuild({ power: 1, agility: 3, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      return {
        charges: g.player.maxDashCharges,
        cooldown: g.stats.dashCooldownMult,
        shots: g.stats.dashRingShots,
      };
    });
    expect(a3.charges).toBe(2);
    expect(a3.cooldown).toBeCloseTo(1);
    expect(a3.shots).toBe(0);

    await page.evaluate(() => {
      const g = window.__game;
      g.debugApplyBuild({ power: 1, agility: 6, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      g.projectiles = [];
      g.player.shotsFired = 0;
      g.player.attackTimer = 9999;
      g.player.dashCharges = g.player.maxDashCharges;
      (g as unknown as { startDash: (x: number, y: number) => void }).startDash(1, 0);
    });
    await page.waitForFunction(
      () => window.__game.projectiles.filter((pr) => pr.kind === 'bolt' && pr.team === 'player').length > 0,
      null,
      { polling: 20, timeout: 2000 },
    );
    const mid = await page.evaluate(() => ({
      bolts: window.__game.projectiles.filter((pr) => pr.kind === 'bolt' && pr.team === 'player').length,
    }));
    expect(mid.bolts).toBeGreaterThan(0);
    expect(mid.bolts).toBeLessThan(8);
    await page.waitForFunction(
      () => window.__game.projectiles.filter((pr) => pr.kind === 'bolt' && pr.team === 'player').length >= 8,
      null,
      { polling: 20, timeout: 2000 },
    );
    const a6 = await page.evaluate(() => {
      const g = window.__game;
      return {
        bolts: g.projectiles.filter((pr) => pr.kind === 'bolt' && pr.team === 'player').length,
        phantom: g.stats.phantomDash,
      };
    });
    expect(a6.bolts).toBe(8);
    expect(a6.phantom).toBe(false);

    const a10 = await page.evaluate(() => {
      const g = window.__game;
      g.debugApplyBuild({ power: 1, agility: 10, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      g.projectiles = [];
      g.player.attackTimer = 9999;
      g.player.dashCharges = g.player.maxDashCharges;
      g.player.invuln = 0;
      (g as unknown as { startDash: (x: number, y: number) => void }).startDash(1, 0);
      return { invuln: g.player.invuln, shots: g.stats.dashRingShots };
    });
    expect(a10.shots).toBe(16);
    expect(a10.invuln).toBeGreaterThan(0.8);
    await page.waitForFunction(
      () => window.__game.projectiles.filter((pr) => pr.kind === 'bolt' && pr.team === 'player').length >= 16,
      null,
      { polling: 20, timeout: 2500 },
    );
    const bolts16 = await page.evaluate(() => ({
      bolts: window.__game.projectiles.filter((pr) => pr.kind === 'bolt' && pr.team === 'player').length,
      shots: window.__game.player.shotsFired,
    }));
    expect(bolts16.bolts).toBe(16);
    expect(bolts16.shots).toBe(24);
    // Пассивка Искры: каждые 50 выстрелов дают +1% к критическому урону
    const passive = await page.evaluate(() => {
      const g = window.__game;
      const shotsBefore = g.player.shotsFired;
      const critBase = g.currentCritMult();
      g.player.shotsFired = 49;
      const at49 = g.currentCritMult();
      g.player.shotsFired = 50;
      const at50 = g.currentCritMult();
      g.player.shotsFired = 120;
      const at120 = g.currentCritMult();
      const snapshot = window.__app.debugSnapshot();
      return { shotsBefore, critBase, at49, at50, at120, snapCrit: snapshot.critMult, snapShots: snapshot.shotsFired };
    });
    expect(passive.shotsBefore).toBe(24);
    expect(passive.critBase).toBeCloseTo(2);
    expect(passive.at49).toBeCloseTo(2);
    expect(passive.at50).toBeCloseTo(2.01);
    expect(passive.at120).toBeCloseTo(2.02);
    expect(passive.snapCrit).toBeCloseTo(2.02);
    expect(passive.snapShots).toBe(120);
  });

  test('Ловкость Бума: скорость +15%, бомба на месте старта (6) и три бомбы треугольником (10)', async ({ page }) => {
    await page.evaluate(() => window.__app.startRun('bum', 'story'));
    await page.waitForTimeout(150);

    const a3 = await page.evaluate(() => {
      const g = window.__game;
      g.mode = 'debug';
      g.enemies = [];
      g.projectiles = [];
      g.blasts = [];
      g.player.attackTimer = 9999;
      g.player.invuln = 9999;
      g.debugApplyBuild({ power: 1, agility: 3, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      return {
        charges: g.player.maxDashCharges,
        cooldown: g.stats.dashCooldownMult,
        speedRatio: g.stats.moveSpeed / (g.hero.moveSpeed * (1 + 0.03 * 2)),
      };
    });
    expect(a3.charges).toBe(1);
    expect(a3.cooldown).toBeCloseTo(1);
    expect(a3.speedRatio).toBeCloseTo(1.15);

    const a6 = await page.evaluate(() => {
      const g = window.__game;
      g.debugApplyBuild({ power: 1, agility: 6, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      g.enemies = [];
      g.projectiles = [];
      g.blasts = [];
      g.player.attackTimer = 9999;
      g.player.invuln = 9999;
      g.player.dashCharges = g.player.maxDashCharges;
      const startX = g.player.x;
      const startY = g.player.y;
      const target = g.debugSpawnTarget(20, 0, 1000);
      (window as unknown as { __t: number; __startB: { x: number; y: number } }).__t = target.id;
      (window as unknown as { __startB: { x: number; y: number } }).__startB = { x: startX, y: startY };
      (g as unknown as { startDash: (x: number, y: number) => void }).startDash(1, 0);
      const bombs = g.projectiles.filter((pr) => pr.kind === 'bomb' && pr.lob);
      return {
        bombCount: bombs.length,
        tx: bombs[0]?.lob?.tx,
        ty: bombs[0]?.lob?.ty,
        startX,
        startY,
        charges: g.player.maxDashCharges,
        duration: bombs[0]?.lob?.dur,
        radius: bombs[0]?.radius,
        expectedRadius: (g.hero.bombRadius ?? 82) * g.stats.areaMult * g.stats.bombRadiusMult * 1.15 * 1.5,
      };
    });
    expect(a6.bombCount).toBe(1);
    expect(a6.tx).toBeCloseTo(a6.startX, 1);
    expect(a6.ty).toBeCloseTo(a6.startY, 1);
    expect(a6.charges).toBe(1);
    expect(a6.duration).toBeCloseTo(2);
    expect(a6.radius).toBeCloseTo(a6.expectedRadius, 2);
    await page.waitForTimeout(650);
    // Через 0,65 с бомба ещё не взорвалась; Бум уже переместился
    const earlyA6 = await page.evaluate(() => {
      const g = window.__game;
      const w = window as unknown as { __t: number; __startB: { x: number; y: number } };
      const target = g.enemies.find((e) => e.id === w.__t);
      return { hp: target?.hp ?? 0, moved: g.player.x - w.__startB.x, bombs: g.projectiles.filter((pr) => pr.kind === 'bomb').length };
    });
    expect(earlyA6.hp).toBe(1000);
    expect(earlyA6.bombs).toBe(1);
    expect(earlyA6.moved).toBeGreaterThan(100);
    // Взрыв происходит через 2 секунды после появления бомбы
    await page.waitForFunction(
      () => {
        const g = window.__game;
        const target = g.enemies.find((e) => e.id === (window as unknown as { __t: number }).__t);
        return target !== undefined && target.hp < 1000;
      },
      null,
      { polling: 50, timeout: 3500 },
    );
    const a6Damage = await page.evaluate(() => {
      const g = window.__game;
      const w = window as unknown as { __t: number; __startB: { x: number; y: number } };
      const target = g.enemies.find((e) => e.id === w.__t);
      return { hp: target?.hp ?? 0, moved: g.player.x - w.__startB.x };
    });
    expect(a6Damage.hp).toBeLessThan(1000);
    expect(a6Damage.moved).toBeGreaterThan(100);

    const a10 = await page.evaluate(() => {
      const g = window.__game;
      g.debugApplyBuild({ power: 1, agility: 10, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      g.enemies = [];
      g.projectiles = [];
      g.blasts = [];
      g.player.attackTimer = 9999;
      g.player.invuln = 9999;
      g.player.dashCharges = g.player.maxDashCharges;
      const startX = g.player.x;
      const startY = g.player.y;
      const target = g.debugSpawnTarget(20, 0, 2000);
      (window as unknown as { __t2: number }).__t2 = target.id;
      (g as unknown as { startDash: (x: number, y: number) => void }).startDash(1, 0);
      const bombs = g.projectiles.filter((pr) => pr.kind === 'bomb' && pr.lob);
      return {
        points: bombs.map((pr) => ({ x: pr.lob?.tx ?? 0, y: pr.lob?.ty ?? 0 })),
        startX,
        startY,
        durations: bombs.map((pr) => pr.lob?.dur ?? 0),
        radii: bombs.map((pr) => pr.radius),
        expectedRadius: (g.hero.bombRadius ?? 82) * g.stats.areaMult * g.stats.bombRadiusMult * 1.15 * 1.5,
      };
    });
    expect(a10.points).toHaveLength(3);
    a10.durations.forEach((d) => expect(d).toBeCloseTo(2));
    a10.radii.forEach((r) => expect(r).toBeCloseTo(a10.expectedRadius, 2));
    const avgX = a10.points.reduce((sum, p) => sum + p.x, 0) / 3;
    const avgY = a10.points.reduce((sum, p) => sum + p.y, 0) / 3;
    expect(avgX).toBeCloseTo(a10.startX, 1);
    expect(avgY).toBeCloseTo(a10.startY, 1);
    const radii = a10.points.map((p) => Math.hypot(p.x - a10.startX, p.y - a10.startY));
    radii.forEach((r) => expect(r).toBeCloseTo(radii[0], 2));
    expect(radii[0]).toBeGreaterThan(50);
    const sides = [
      Math.hypot(a10.points[0].x - a10.points[1].x, a10.points[0].y - a10.points[1].y),
      Math.hypot(a10.points[1].x - a10.points[2].x, a10.points[1].y - a10.points[2].y),
      Math.hypot(a10.points[2].x - a10.points[0].x, a10.points[2].y - a10.points[0].y),
    ];
    sides.forEach((s) => expect(s).toBeCloseTo(sides[0], 2));
    await page.waitForFunction(
      () => {
        const g = window.__game;
        const target = g.enemies.find((e) => e.id === (window as unknown as { __t2: number }).__t2);
        return target !== undefined && target.hp < 2000;
      },
      null,
      { polling: 50, timeout: 4000 },
    );
    const a10Hp = await page.evaluate(() => {
      const g = window.__game;
      const target = g.enemies.find((e) => e.id === (window as unknown as { __t2: number }).__t2);
      return target?.hp ?? 0;
    });
    expect(a10Hp).toBeLessThan(2000);
  });

  test('Ловкость Вьюги: −20% перезарядки, морозный конус за спиной (6) и 5 льдинок вдоль рывка (10)', async ({ page }) => {
    await page.evaluate(() => window.__app.startRun('vyuga', 'story'));
    await page.waitForTimeout(150);

    const a3 = await page.evaluate(() => {
      const g = window.__game;
      g.mode = 'debug';
      g.enemies = [];
      g.projectiles = [];
      g.blasts = [];
      g.player.attackTimer = 9999;
      g.player.invuln = 9999;
      g.debugApplyBuild({ power: 1, agility: 3, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      return { charges: g.player.maxDashCharges, cooldown: g.stats.dashCooldownMult };
    });
    expect(a3.charges).toBe(1);
    expect(a3.cooldown).toBeCloseTo(0.8);

    const a6 = await page.evaluate(() => {
      const g = window.__game;
      g.debugApplyBuild({ power: 1, agility: 6, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      g.enemies = [];
      g.projectiles = [];
      g.blasts = [];
      g.player.attackTimer = 9999;
      g.player.invuln = 9999;
      g.player.dashCharges = g.player.maxDashCharges;
      const behind = g.debugSpawnTarget(-110, 0, 600);
      const farBehind = g.debugSpawnTarget(-450, 0, 600);
      const front = g.debugSpawnTarget(110, 0, 600);
      (window as unknown as { __ids: number[] }).__ids = [behind.id, farBehind.id, front.id];
      g.fx.clear();
      (g as unknown as { startDash: (x: number, y: number) => void }).startDash(1, 0);
      return {
        cone: g.stats.dashFrostCone,
        waves: g.fx.waves.map((w) => ({ arc: w.arc, endRadius: w.endRadius, angle: w.angle, life: w.life })),
        slashes: g.fx.slashes.length,
      };
    });
    expect(a6.cone).toBe(true);
    // Конус Вьюги — расходящаяся волна от героя, а не росчерк-сектор
    expect(a6.slashes).toBe(0);
    expect(a6.waves).toHaveLength(1);
    expect(a6.waves[0].arc).toBeCloseTo(Math.PI / 2);
    expect(a6.waves[0].arc).toBeLessThanOrEqual(Math.PI);
    expect(a6.waves[0].endRadius).toBeCloseTo(300, 1);
    expect(Math.abs(a6.waves[0].angle)).toBeCloseTo(Math.PI, 3);
    expect(a6.waves[0].life).toBeGreaterThan(0);
    await page.waitForTimeout(100);
    const coneResult = await page.evaluate(() => {
      const g = window.__game;
      const ids = (window as unknown as { __ids: number[] }).__ids;
      const [behind, farBehind, front] = ids.map((id) => g.enemies.find((e) => e.id === id));
      return {
        behindHp: behind?.hp ?? 600,
        behindSlowed: (behind?.slowUntil ?? 0) > g.time,
        farBehindHp: farBehind?.hp ?? 600,
        frontHp: front?.hp ?? 600,
      };
    });
    expect(coneResult.behindHp).toBeLessThan(600);
    expect(coneResult.behindSlowed).toBe(true);
    expect(coneResult.farBehindHp).toBe(600);
    expect(coneResult.frontHp).toBe(600);

    const a10 = await page.evaluate(() => {
      const g = window.__game;
      g.debugApplyBuild({ power: 1, agility: 10, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      g.enemies = [];
      g.projectiles = [];
      g.blasts = [];
      g.player.attackTimer = 9999;
      g.player.invuln = 9999;
      g.player.dashCharges = g.player.maxDashCharges;
      const startX = g.player.x;
      const startY = g.player.y;
      const target = g.debugSpawnTarget(60, 0, 1000);
      (window as unknown as { __t: number; __start: { x: number; y: number } }).__t = target.id;
      (window as unknown as { __start: { x: number; y: number } }).__start = { x: startX, y: startY };
      (g as unknown as { startDash: (x: number, y: number) => void }).startDash(1, 0);
      return {
        startX,
        startY,
        icicles: g.blasts
          .filter((b) => b.source === 'icicle')
          .map((b) => ({ x: b.x, y: b.y, delay: b.delay, radius: b.radius }))
          .sort((a, b) => a.delay - b.delay),
      };
    });
    expect(a10.icicles).toHaveLength(5);
    expect(a10.icicles.map((i) => Number(i.delay.toFixed(2)))).toEqual([0.1, 0.2, 0.3, 0.4, 0.5]);
    expect(a10.icicles[0].x).toBeCloseTo(a10.startX, 1);
    expect(a10.icicles[0].y).toBeCloseTo(a10.startY, 1);
    a10.icicles.forEach((i) => expect(i.radius).toBeCloseTo(70, 1));
    await page.waitForTimeout(250);
    const mid = await page.evaluate(() => {
      const g = window.__game;
      const last = g.blasts.find((b) => b.source === 'icicle' && b.maxDelay > 0.49);
      return { endX: last?.x, playerX: g.player.x };
    });
    expect(mid.endX).toBeDefined();
    expect(mid.endX!).toBeCloseTo(mid.playerX, 1);
    await page.waitForTimeout(450);
    const after = await page.evaluate(() => {
      const g = window.__game;
      const target = g.enemies.find((e) => e.id === (window as unknown as { __t: number }).__t);
      return { hp: target?.hp ?? 0, iciclesLeft: g.blasts.filter((b) => b.source === 'icicle').length };
    });
    expect(after.hp).toBeLessThan(1000);
    expect(after.iciclesLeft).toBe(0);
  });

  test('Ловкость Клыка: +1 заряд, красная линия с широкой коллизией (6) и усиленный взмах перед рывком (10)', async ({ page }) => {
    await page.evaluate(() => window.__app.startRun('klyk', 'story'));
    await page.waitForTimeout(150);

    const a3 = await page.evaluate(() => {
      const g = window.__game;
      g.mode = 'debug';
      g.enemies = [];
      g.projectiles = [];
      g.blasts = [];
      g.player.attackTimer = 9999;
      g.player.invuln = 9999;
      g.debugApplyBuild({ power: 1, agility: 3, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      return { charges: g.player.maxDashCharges, cooldown: g.stats.dashCooldownMult };
    });
    expect(a3.charges).toBe(2);
    expect(a3.cooldown).toBeCloseTo(1);

    const a6 = await page.evaluate(() => {
      const g = window.__game;
      g.debugApplyBuild({ power: 1, agility: 6, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      g.enemies = [];
      g.projectiles = [];
      g.blasts = [];
      g.klykDashLines = [];
      g.player.attackTimer = 9999;
      g.player.invuln = 9999;
      g.player.dashCharges = g.player.maxDashCharges;
      const onPath = g.debugSpawnTarget(70, 0, 1000);
      const nearPath = g.debugSpawnTarget(70, 70, 1000);
      const offPath = g.debugSpawnTarget(70, 200, 1000);
      (window as unknown as { __ids: number[] }).__ids = [onPath.id, nearPath.id, offPath.id];
      (g as unknown as { startDash: (x: number, y: number) => void }).startDash(1, 0);
      const line = g.klykDashLines[0];
      return {
        through: g.stats.dashSlashThrough,
        lines: g.klykDashLines.length,
        lineRadius: line?.radius ?? 0,
        expectedRadius: (g.hero.meleeRange ?? 86) * g.stats.areaMult * g.stats.meleeRangeMult,
        phase: line?.phase ?? '',
        baseDamage: g.hero.attackDamage * g.stats.damageMult,
      };
    });
    expect(a6.through).toBe(true);
    expect(a6.lines).toBe(1);
    expect(a6.lineRadius).toBeCloseTo(a6.expectedRadius, 2);
    expect(a6.lineRadius).toBeGreaterThan(60);
    expect(a6.phase).toBe('dash');
    // Во время рывка и сразу после него урон ещё не наносится — линия ждёт разрыва
    await page.waitForFunction(
      () => window.__game.klykDashLines[0]?.phase === 'fuse',
      null,
      { polling: 20, timeout: 2000 },
    );
    const duringFuse = await page.evaluate(() => {
      const g = window.__game;
      const ids = (window as unknown as { __ids: number[] }).__ids;
      const [onPath, nearPath, offPath] = ids.map((id) => g.enemies.find((e) => e.id === id));
      return {
        onPathHp: onPath?.hp ?? 1000,
        nearPathHp: nearPath?.hp ?? 1000,
        offPathHp: offPath?.hp ?? 1000,
        lines: g.klykDashLines.length,
        timer: g.klykDashLines[0]?.timer ?? 0,
        lineX2: g.klykDashLines[0]?.x2 ?? 0,
        playerX: g.player.x,
      };
    });
    expect(duringFuse.onPathHp).toBe(1000);
    expect(duringFuse.nearPathHp).toBe(1000);
    expect(duringFuse.offPathHp).toBe(1000);
    expect(duringFuse.lines).toBe(1);
    expect(duringFuse.lineX2).toBeCloseTo(duringFuse.playerX, 1);
    expect(duringFuse.timer).toBeGreaterThan(0);
    expect(duringFuse.timer).toBeLessThanOrEqual(0.3);
    // Через 0,3 с после окончания рывка линия разрывается и бьёт по всей широкой коллизии
    await page.waitForFunction(
      () => window.__game.klykDashLines.length === 0,
      null,
      { polling: 20, timeout: 2000 },
    );
    const passResult = await page.evaluate(() => {
      const g = window.__game;
      const [onPath, nearPath, offPath] = (window as unknown as { __ids: number[] }).__ids.map((id) => g.enemies.find((e) => e.id === id));
      return { onPathHp: onPath?.hp ?? 1000, nearPathHp: nearPath?.hp ?? 1000, offPathHp: offPath?.hp ?? 1000 };
    });
    expect(1000 - passResult.onPathHp).toBeCloseTo(a6.baseDamage, 1);
    expect(1000 - passResult.nearPathHp).toBeCloseTo(a6.baseDamage, 1);
    expect(passResult.offPathHp).toBe(1000);

    const a10 = await page.evaluate(() => {
      const g = window.__game;
      g.debugApplyBuild({ power: 1, agility: 10, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      g.enemies = [];
      g.projectiles = [];
      g.blasts = [];
      g.klykDashLines = [];
      g.player.attackTimer = 9999;
      g.player.invuln = 9999;
      g.player.dashCharges = g.player.maxDashCharges;
      const inSlash = g.debugSpawnTarget(140, 0, 2000);
      const outside = g.debugSpawnTarget(400, 0, 2000);
      const beforeIn = inSlash.hp;
      const beforeOut = outside.hp;
      (window as unknown as { __ids: number[] }).__ids = [inSlash.id, outside.id];
      (g as unknown as { startDash: (x: number, y: number) => void }).startDash(1, 0);
      return {
        inHp: inSlash.hp,
        outHp: outside.hp,
        beforeIn,
        beforeOut,
        baseDamage: g.hero.attackDamage * g.stats.damageMult,
        phantom: g.stats.phantomDash,
        lines: g.klykDashLines.length,
      };
    });
    expect(a10.phantom).toBe(false);
    expect(a10.lines).toBe(1);
    expect(a10.beforeIn - a10.inHp).toBeCloseTo(a10.baseDamage * 1.5, 0);
    expect(a10.outHp).toBe(a10.beforeOut);
    await page.waitForFunction(
      () => window.__game.klykDashLines.length === 0,
      null,
      { polling: 20, timeout: 2000 },
    );
    const a10After = await page.evaluate(() => {
      const g = window.__game;
      const [inSlash, outside] = (window as unknown as { __ids: number[] }).__ids.map((id) => g.enemies.find((e) => e.id === id));
      return { inHp: inSlash?.hp ?? 0, outsideHp: outside?.hp ?? 0 };
    });
    expect(a10After.inHp).toBeLessThan(a10.inHp);
    expect(a10After.outsideHp).toBe(a10.beforeOut);
  });

  test('Мольфар: дальность рывка +100% (Ловкость 3), талисман через 1 с (6), 9 молний по 33% (10) и урон от дистанции', async ({ page }) => {
    await page.evaluate(() => window.__app.startRun('molfar', 'story'));
    await page.waitForTimeout(150);

    const a3 = await page.evaluate(() => {
      const g = window.__game;
      g.mode = 'debug';
      g.enemies = [];
      g.projectiles = [];
      g.blasts = [];
      g.player.attackTimer = 9999;
      g.player.invuln = 9999;
      g.debugApplyBuild({ power: 1, agility: 3, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      const startX = g.player.x;
      // Базовая скорость рывка 3.5 × 1.5 = 5.25, у Мольфара дальность ×2
      const expectedDistance = g.stats.moveSpeed * 5.25 * 0.17 * g.stats.dashDistanceMult;
      g.player.dashCharges = g.player.maxDashCharges;
      (g as unknown as { startDash: (x: number, y: number) => void }).startDash(1, 0);
      (window as unknown as { __startX: number }).__startX = startX;
      return {
        charges: g.player.maxDashCharges,
        cooldown: g.stats.dashCooldownMult,
        distanceMult: g.stats.dashDistanceMult,
        expectedDistance,
        attackDamage: g.hero.attackDamage,
      };
    });
    expect(a3.charges).toBe(1);
    expect(a3.cooldown).toBeCloseTo(1);
    expect(a3.distanceMult).toBeCloseTo(2.0);
    expect(a3.attackDamage).toBe(8);
    await page.waitForTimeout(250);
    const dashDistance = await page.evaluate(() => window.__game.player.x - (window as unknown as { __startX: number }).__startX);
    expect(dashDistance).toBeCloseTo(a3.expectedDistance, 0);

    await page.evaluate(() => {
      const g = window.__game;
      g.debugApplyBuild({ power: 1, agility: 6, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      g.enemies = [];
      g.projectiles = [];
      g.blasts = [];
      g.player.attackTimer = 9999;
      g.player.invuln = 9999;
      g.player.dashCharges = g.player.maxDashCharges;
      const startX = g.player.x;
      const startY = g.player.y;
      const target = g.debugSpawnTarget(20, 0, 1000);
      (window as unknown as { __t: number; __m6: { x: number; y: number } }).__t = target.id;
      (window as unknown as { __m6: { x: number; y: number } }).__m6 = { x: startX, y: startY };
      (g as unknown as { startDash: (x: number, y: number) => void }).startDash(1, 0);
      const base = g.blasts.find((b) => b.source === 'talisman');
      (window as unknown as { __base6: Record<string, number> | null }).__base6 = base
        ? {
            x: base.x,
            y: base.y,
            delay: base.delay,
            radius: base.radius,
            echoCount: base.echoCount ?? 0,
          }
        : null;
    });
    await page.waitForTimeout(450);
    const early6 = await page.evaluate(() => {
      const g = window.__game;
      const w = window as unknown as {
        __t: number;
        __m6: { x: number; y: number };
        __base6: { x: number; y: number; delay: number; radius: number; echoCount: number } | null;
      };
      const target = g.enemies.find((e) => e.id === w.__t);
      return { hp: target?.hp ?? 0, base: w.__base6, center: w.__m6 };
    });
    expect(early6.base).not.toBeNull();
    expect(early6.base!.delay).toBeCloseTo(1);
    expect(early6.base!.radius).toBeCloseTo(100, 1);
    expect(early6.base!.echoCount).toBe(0);
    expect(early6.base!.x).toBeCloseTo(early6.center.x, 0);
    expect(early6.base!.y).toBeCloseTo(early6.center.y, 0);
    expect(early6.hp).toBe(1000);
    await page.waitForTimeout(700);
    const late6 = await page.evaluate(() => {
      const g = window.__game;
      const target = g.enemies.find((e) => e.id === (window as unknown as { __t: number }).__t);
      return { hp: target?.hp ?? 0, talismansLeft: g.blasts.filter((b) => b.source === 'talisman').length };
    });
    expect(late6.hp).toBeLessThan(1000);
    expect(late6.talismansLeft).toBe(0);

    await page.evaluate(() => {
      const g = window.__game;
      g.debugApplyBuild({ power: 1, agility: 10, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      g.enemies = [];
      g.projectiles = [];
      g.blasts = [];
      g.player.attackTimer = 9999;
      g.player.invuln = 9999;
      g.player.dashCharges = g.player.maxDashCharges;
      const startX = g.player.x;
      const startY = g.player.y;
      const target = g.debugSpawnTarget(10, 0, 3000);
      const w = window as unknown as {
        __t10: number;
        __m10: { x: number; y: number };
        __base10: { x: number; y: number; damage: number; echoDamage: number; echoCount: number; radius: number; echoRadius: number; echoSpread: number } | null;
        __echoes: Array<{ delay: number; damage: number; x: number; y: number; radius: number }>;
      };
      w.__t10 = target.id;
      w.__m10 = { x: startX, y: startY };
      w.__echoes = [];
      const seen = new Set<number>();
      let current = g.blasts;
      Object.defineProperty(g, 'blasts', {
        configurable: true,
        get: () => current,
        set: (value: typeof g.blasts) => {
          current = value;
          for (const b of value) {
            if (b.source === 'talisman_extra' && !seen.has(b.id)) {
              seen.add(b.id);
              w.__echoes.push({ delay: b.maxDelay, damage: b.damage, x: b.x, y: b.y, radius: b.radius });
            }
          }
        },
      });
      (g as unknown as { startDash: (x: number, y: number) => void }).startDash(1, 0);
      const base = g.blasts.find((b) => b.source === 'talisman');
      w.__base10 = base
        ? {
            x: base.x,
            y: base.y,
            damage: base.damage,
            echoDamage: base.echoDamage ?? 0,
            echoCount: base.echoCount ?? 0,
            radius: base.radius,
            echoRadius: base.echoRadius ?? 0,
            echoSpread: base.echoSpread ?? 0,
          }
        : null;
    });
    await page.waitForTimeout(800);
    const early10 = await page.evaluate(() => {
      const g = window.__game;
      const target = g.enemies.find((e) => e.id === (window as unknown as { __t10: number }).__t10);
      return { hp: target?.hp ?? 0, base: (window as unknown as { __base10: { delay?: number; echoCount: number } | null }).__base10 };
    });
    expect(early10.hp).toBe(3000);
    expect(early10.base?.echoCount).toBe(9);
    await page.waitForTimeout(900);
    const late10 = await page.evaluate(() => {
      const g = window.__game;
      const w = window as unknown as {
        __t10: number;
        __m10: { x: number; y: number };
        __base10: { x: number; y: number; damage: number; echoDamage: number; echoCount: number; radius: number; echoRadius: number; echoSpread: number } | null;
        __echoes: Array<{ delay: number; damage: number; x: number; y: number; radius: number }>;
      };
      const target = g.enemies.find((e) => e.id === w.__t10);
      return {
        hp: target?.hp ?? 0,
        base: w.__base10,
        echoes: w.__echoes,
        center: w.__m10,
      };
    });
    expect(late10.hp).toBeLessThan(3000);
    expect(late10.base).not.toBeNull();
    expect(late10.base!.damage).toBeGreaterThan(0);
    expect(late10.base!.echoDamage).toBeCloseTo(late10.base!.damage * 0.33, 3);
    expect(late10.base!.radius).toBeCloseTo(100, 1);
    expect(late10.base!.echoRadius).toBeCloseTo(60, 1);
    expect(late10.base!.echoSpread).toBeCloseTo(85, 1);
    expect(late10.echoes).toHaveLength(9);
    expect(late10.echoes.map((e) => Number(e.delay.toFixed(2)))).toEqual([0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45]);
    for (const echo of late10.echoes) {
      expect(echo.damage).toBeCloseTo(late10.base!.echoDamage, 3);
      expect(echo.radius).toBeCloseTo(60, 1);
      const dist = Math.hypot(echo.x - late10.center.x, echo.y - late10.center.y);
      expect(dist).toBeLessThanOrEqual(85.01);
    }
  });

  test('Мольфар: пассивка усиливает урон с расстоянием до +150% на 1000, базовая атака снижена до 8', async ({ page }) => {
    await page.evaluate(() => window.__app.startRun('molfar', 'story'));
    await page.waitForTimeout(150);
    const res = await page.evaluate(() => {
      const g = window.__game;
      g.mode = 'debug';
      g.enemies = [];
      g.projectiles = [];
      g.blasts = [];
      g.player.attackTimer = 9999;
      g.player.invuln = 9999;
      g.debugApplyBuild({ power: 1, agility: 1, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      const distances = [0, 250, 500, 1000, 1200];
      const results: Array<{ dist: number; dealt: number }> = [];
      for (const dist of distances) {
        const target = g.debugSpawnTarget(dist, 0, 50000);
        const before = target.hp;
        g.damageEnemy(target, 100, g.player.x, g.player.y, { source: 'weapon', element: 'storm' });
        results.push({ dist: Math.round(target.x - g.player.x), dealt: before - target.hp });
      }
      return {
        results,
        attackDamage: g.hero.attackDamage,
        elementMult: g.stats.elementMult.storm,
        critChance: g.stats.critChance,
      };
    });
    expect(res.attackDamage).toBe(8);
    expect(res.critChance).toBe(0);
    expect(res.results.map((r) => r.dist)).toEqual([0, 250, 500, 1000, 1200]);
    const base = 100 * res.elementMult;
    expect(res.results[0].dealt).toBeCloseTo(base, 1);
    expect(res.results[1].dealt).toBeCloseTo(base * (1 + 0.375), 1);
    expect(res.results[2].dealt).toBeCloseTo(base * (1 + 0.75), 1);
    expect(res.results[3].dealt).toBeCloseTo(base * 2.5, 1);
    // На дистанции больше 1000 бонус не растёт (верхний предел +150%)
    expect(res.results[4].dealt).toBeCloseTo(base * 2.5, 1);
  });

  test('Клык: Двойной серп (Сила 6) рисует две дуги разного радиуса в одном направлении и бьёт обеими', async ({ page }) => {
    await page.evaluate(() => window.__app.startRun('klyk', 'story'));
    await page.waitForTimeout(150);
    const res = await page.evaluate(() => {
      const g = window.__game;
      g.mode = 'debug';
      g.enemies = [];
      g.projectiles = [];
      g.blasts = [];
      g.fx.clear();
      g.player.attackTimer = 9999;
      g.player.invuln = 9999;
      g.debugApplyBuild({ power: 6, agility: 1, vitality: 1, arcana: 1, element: 1, resilience: 1, luck: 1 });
      g.stats.critChance = 0;
      const near = g.debugSpawnTarget(60, 0, 1000);
      const far = g.debugSpawnTarget(110, 0, 1000);
      const beforeNear = near.hp;
      const beforeFar = far.hp;
      (g as unknown as { performAttack: (t: unknown) => void }).performAttack(near);
      return {
        slashes: g.fx.slashes.map((s) => ({ range: s.range, angle: s.angle, arc: s.arc, dir: s.dir })),
        nearDrop: beforeNear - near.hp,
        farDrop: beforeFar - far.hp,
        baseDamage: g.hero.attackDamage * g.stats.damageMult,
        meleeRange: (g.hero.meleeRange ?? 86) * g.stats.areaMult * g.stats.meleeRangeMult,
      };
    });
    expect(res.slashes).toHaveLength(2);
    expect(res.slashes[0].dir).toBe(1);
    expect(res.slashes[1].dir).toBe(1);
    expect(res.slashes[0].angle).toBeCloseTo(res.slashes[1].angle, 5);
    expect(res.slashes[0].arc).toBeLessThanOrEqual(Math.PI);
    expect(res.slashes[0].range).toBeCloseTo(res.meleeRange, 2);
    expect(res.slashes[1].range).toBeCloseTo(res.meleeRange * 0.78, 2);
    expect(res.nearDrop).toBeCloseTo(res.baseDamage * 2, 1);
    expect(res.farDrop).toBeCloseTo(res.baseDamage, 1);
  });

  test('Debug Mode скрыт и недоступен в production-сборке', async ({ page }) => {
    // Кнопки режима нет в главном меню
    await expect(page.locator('[data-action="select-mode"][data-mode="debug"]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Debug Mode/ })).toHaveCount(0);

    // Прямой вызов выбора режима подменяет debug на сюжетный
    await page.evaluate(() => window.__app.goHeroSelect('debug'));
    await expect(page.locator('.screen--select')).toBeVisible();
    await expect(page.locator('.select-mode-chip')).toContainText('Сюжетный режим');
    await expect(page.locator('.select-mode-chip')).not.toContainText('Debug Mode');

    // Программный запуск debug-режима через App приводит к обычному сюжетному забегу
    await page.evaluate(() => window.__app.startRun('iskra', 'debug'));
    await page.waitForTimeout(250);
    expect(
      await page.evaluate(() => ({
        appMode: window.__app.mode,
        gameMode: window.__game.mode,
        state: window.__game.state,
        waveTotal: window.__game.waveStatus.totalWaves,
      })),
    ).toEqual({ appMode: 'story', gameMode: 'story', state: 'running', waveTotal: 12 });
    await expect(page.locator('.debug-editor')).toHaveCount(0);
    await expect(page.locator('[data-action="debug-toggle"]')).toHaveCount(0);
    await expect(page.locator('.hud-wave')).not.toContainText('DEBUG MODE');

    // F2 и debug-методы редактора в production ничего не открывают и не меняют
    await page.keyboard.press('F2');
    await expect(page.locator('.debug-editor')).toHaveCount(0);
    expect(await page.evaluate(() => window.__game.state)).toBe('running');
    const guarded = await page.evaluate(() => {
      const g = window.__game;
      const before = { power: g.player?.attrs.power, enemies: g.enemies.length };
      const attrResult = g.debugSetAttribute('power', 10);
      const artifactResult = g.debugSetArtifact('ember', true);
      const summoned = g.debugSummonEnemies(['slime']);
      return {
        attrResult,
        artifactResult,
        summoned: summoned.length,
        afterPower: g.player?.attrs.power,
        afterEnemies: g.enemies.length,
        before,
      };
    });
    expect(guarded.attrResult).toBe(false);
    expect(guarded.artifactResult).toBe(false);
    expect(guarded.summoned).toBe(0);
    expect(guarded.afterPower).toBe(guarded.before.power);
    expect(guarded.afterEnemies).toBe(guarded.before.enemies);

    // Прямой вызов Game.startRun с mode: 'debug' тоже подменяется на сюжет
    const forcedMode = await page.evaluate(() => {
      window.__game.startRun({ heroId: 'iskra', mode: 'debug' });
      return window.__game.mode;
    });
    expect(forcedMode).toBe('story');

    // После возврата в меню кнопки Debug Mode по-прежнему нет
    await page.evaluate(() => window.__app.goMenu());
    await expect(page.locator('.screen--menu')).toBeVisible();
    await expect(page.locator('[data-action="select-mode"][data-mode="debug"]')).toHaveCount(0);
  });
});
