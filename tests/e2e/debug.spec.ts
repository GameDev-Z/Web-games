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

// Debug Mode доступен только на dev-сервере (npm run dev), поэтому этот файл
// запускается Playwright-проектом "dev" против Vite dev-сервера на порту 5173.
test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.screen--menu')).toBeVisible();
});

test.describe('СУМРАК — Debug Mode (только npm run dev)', () => {
  test('Debug Mode: кнопка в меню, редактор со всеми противниками, счётчиками, атрибутами и артефактами', async ({ page }) => {
    await expect(page.locator('[data-action="select-mode"][data-mode="debug"]')).toBeVisible();
    await page.locator('[data-action="select-mode"][data-mode="debug"]').click();
    await expect(page.locator('.screen--select')).toBeVisible();
    await expect(page.locator('.select-mode-chip')).toContainText('Debug Mode');
    await page.locator('.hero-card[data-hero="iskra"]').click();
    await page.locator('[data-action="start-run"]').click();

    await expect(page.locator('.debug-editor')).toBeVisible();
    expect(
      await page.evaluate(() => ({
        mode: window.__game.mode,
        state: window.__game.state,
        waveTotal: window.__game.waveStatus.totalWaves,
      })),
    ).toEqual({ mode: 'debug', state: 'paused', waveTotal: null });

    // Все 19 противников (15 мобов + 3 минибосса + босс) с картинками и счётчиками
    await expect(page.locator('.debug-enemy-card')).toHaveCount(19);
    await expect(page.locator('.debug-enemy-portrait canvas')).toHaveCount(19);
    const initialCounts = await page.locator('.debug-count-value').allTextContents();
    expect(initialCounts).toHaveLength(19);
    expect(initialCounts.every((value) => value === '0')).toBe(true);
    const slimeCard = page.locator('.debug-enemy-card[data-debug-enemy="slime"]');
    await expect(slimeCard.locator('[data-delta="-1"]')).toBeDisabled();

    // Плюсы/минусы: целое неотрицательное число
    await slimeCard.locator('[data-delta="1"]').click();
    await slimeCard.locator('[data-delta="1"]').click();
    await slimeCard.locator('[data-delta="1"]').click();
    await page.locator('.debug-enemy-card[data-debug-enemy="mushroom"] [data-delta="1"]').click();
    await expect(slimeCard.locator('.debug-count-value')).toHaveText('3');
    await slimeCard.locator('[data-delta="-1"]').click();
    await expect(slimeCard.locator('.debug-count-value')).toHaveText('2');
    await slimeCard.locator('[data-delta="-1"]').click();
    await slimeCard.locator('[data-delta="-1"]').click();
    await expect(slimeCard.locator('.debug-count-value')).toHaveText('0');
    await expect(slimeCard.locator('[data-delta="-1"]')).toBeDisabled();

    // Свободное редактирование атрибутов
    await page.locator('[data-action="debug-attr"][data-attr="power"][data-delta="1"]').click();
    await expect(page.locator('[data-debug-attr-value="power"]')).toHaveText('3');
    expect(await page.evaluate(() => window.__game.player.attrs.power)).toBe(3);
    await page.locator('[data-action="debug-attr"][data-attr="power"][data-delta="-1"]').click();
    await expect(page.locator('[data-debug-attr-value="power"]')).toHaveText('2');

    // Свободное редактирование набора артефактов (добавить и убрать)
    const emberTile = page.locator('[data-action="debug-artifact"][data-artifact="ember"]');
    await expect(emberTile).toHaveAttribute('aria-pressed', 'false');
    await emberTile.click();
    await expect(emberTile).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => window.__game.player.artifacts)).toContain('ember');
    await emberTile.click();
    await expect(emberTile).toHaveAttribute('aria-pressed', 'false');
    expect(await page.evaluate(() => window.__game.player.artifacts)).not.toContain('ember');

    // Закрытие редактора возобновляет игру; враги сами не появляются
    await page.locator('[data-action="debug-close"]').click();
    await expect(page.locator('.debug-editor')).toHaveCount(0);
    expect(await page.evaluate(() => window.__game.state)).toBe('running');
    await page.waitForTimeout(800);
    const idle = await page.evaluate(() => ({
      enemies: window.__game.aliveEnemies.length,
      invulnerable: window.__game.player.invuln,
    }));
    expect(idle.enemies).toBe(0);

    // F2 открывает и закрывает редактор обратно
    await page.keyboard.press('F2');
    await expect(page.locator('.debug-editor')).toBeVisible();
    expect(await page.evaluate(() => window.__game.state)).toBe('paused');
    await page.keyboard.press('F2');
    await expect(page.locator('.debug-editor')).toHaveCount(0);
    expect(await page.evaluate(() => window.__game.state)).toBe('running');
  });

  test('Debug Mode: Ctrl+число сохраняет группу в слот 1–10, а клавиши 1–0 вызывают её', async ({ page }) => {
    await page.locator('[data-action="select-mode"][data-mode="debug"]').click();
    await page.locator('.hero-card[data-hero="iskra"]').click();
    await page.locator('[data-action="start-run"]').click();
    await expect(page.locator('.debug-editor')).toBeVisible();

    // Черновик: 2 слизня + 1 мышь → Ctrl+1 сохраняет в слот 1
    const slimePlus = page.locator('.debug-enemy-card[data-debug-enemy="slime"] [data-delta="1"]');
    await slimePlus.click();
    await slimePlus.click();
    await page.locator('.debug-enemy-card[data-debug-enemy="bat"] [data-delta="1"]').click();
    await page.keyboard.press('Control+1');
    await expect(page.locator('.debug-slot-btn[data-slot="0"]')).toHaveClass(/has-group/);
    await expect(page.locator('.debug-editor-notice')).toContainText('слот 1');

    // Черновик: 1 огонёк → Ctrl+0 сохраняет в слот 10 (клавиша 0)
    await page.locator('[data-action="debug-clear-draft"]').click();
    await page.locator('.debug-enemy-card[data-debug-enemy="wisp"] [data-delta="1"]').click();
    await page.keyboard.press('Control+0');
    await expect(page.locator('.debug-slot-btn[data-slot="9"]')).toHaveClass(/has-group/);

    // Загрузка слота кликом возвращает состав в черновик
    await page.locator('.debug-slot-btn[data-slot="0"]').click();
    await expect(page.locator('.debug-enemy-card[data-debug-enemy="slime"] .debug-count-value')).toHaveText('2');
    await expect(page.locator('.debug-enemy-card[data-debug-enemy="bat"] .debug-count-value')).toHaveText('1');

    // Закрываем редактор и вызываем группы клавишами 1 и 0
    await page.locator('[data-action="debug-close"]').click();
    await expect(page.locator('.debug-editor')).toHaveCount(0);
    // Отключаем автоатаку героя, чтобы мышь не погибла до проверки состава призванных
    await page.evaluate(() => {
      window.__game.player.attackTimer = 9999;
    });
    await page.keyboard.press('1');
    await page.waitForTimeout(200);
    let kinds = await page.evaluate(() => window.__game.aliveEnemies.map((e) => e.kind).sort());
    expect(kinds).toEqual(['bat', 'slime', 'slime']);

    // Пустой слот 2 ничего не вызывает
    await page.keyboard.press('2');
    await page.waitForTimeout(120);
    expect(await page.evaluate(() => window.__game.aliveEnemies.length)).toBe(3);

    // Слот 10 вызывается клавишей 0
    await page.keyboard.press('0');
    await page.waitForTimeout(150);
    kinds = await page.evaluate(() => window.__game.aliveEnemies.map((e) => e.kind).sort());
    expect(kinds).toEqual(['bat', 'slime', 'slime', 'wisp']);

    // Редактор можно открыть из HUD, очистить поле и сохранить кнопкой в активный слот
    await page.locator('[data-action="debug-toggle"]').first().click();
    await expect(page.locator('.debug-editor')).toBeVisible();
    await page.locator('[data-action="debug-clear-field"]').click();
    expect(await page.evaluate(() => window.__game.aliveEnemies.length)).toBe(0);
    await page.locator('.debug-slot-btn[data-slot="9"]').click();
    await expect(page.locator('.debug-enemy-card[data-debug-enemy="wisp"] .debug-count-value')).toHaveText('1');
    await page.locator('.debug-enemy-card[data-debug-enemy="wisp"] [data-delta="1"]').click();
    await page.locator('[data-action="debug-save-slot"]').click();
    await expect(page.locator('.debug-editor-notice')).toContainText('слот 10');
    await expect(page.locator('.debug-slot-btn[data-slot="9"] .debug-slot-total')).toHaveText('2');

    // Слоты сохраняются в localStorage и переживают перезапуск Debug Mode
    const stored = await page.evaluate(() => localStorage.getItem('sumrak.debugSlots.v1'));
    const parsed = JSON.parse(stored ?? '[]');
    expect(parsed[0].slime).toBe(2);
    expect(parsed[9].wisp).toBe(2);
  });
});
