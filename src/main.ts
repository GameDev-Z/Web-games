import '@fontsource/russo-one/cyrillic-400.css';
import '@fontsource/russo-one/latin-400.css';
import '@fontsource/nunito/cyrillic-600.css';
import '@fontsource/nunito/cyrillic-700.css';
import '@fontsource/nunito/cyrillic-800.css';
import '@fontsource/nunito/cyrillic-900.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import './style.css';
import { App } from './app';
import type { Game } from './game/Game';

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
const uiRoot = document.querySelector<HTMLElement>('#ui-root');
if (!canvas || !uiRoot) throw new Error('Не найдены canvas или контейнер интерфейса');

const app = new App(canvas, uiRoot);

declare global {
  interface Window {
    __SUMRAK__: App;
    __app: App;
    __game: Game;
  }
}

// Отладочные хуки для e2e-тестов и проверки баланса
window.__SUMRAK__ = app;
window.__app = app;
window.__game = app.game;
