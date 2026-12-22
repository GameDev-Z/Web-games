'use strict';

// Встроенный HTTP-сервер для standalone-сборки «СУМРАК».
// Запускается внутри Node SEA (single executable application): все файлы игры
// лежат в самом .exe, интернет и установка не нужны.

const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');
const sea = require('node:sea');

const DEFAULT_PORT = 48731;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.txt': 'text/plain; charset=utf-8',
};

function readEnvInt(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 65535 ? parsed : fallback;
}

function openBrowser(url) {
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch (error) {
    console.log(`Не удалось автоматически открыть браузер: ${error.message}`);
    console.log(`Откройте вручную: ${url}`);
  }
}

function main() {
  if (!sea.isSea()) {
    console.error('Этот файл — только для standalone-сборки. Запустите npm run build:standalone.');
    process.exit(1);
  }

  const manifest = JSON.parse(sea.getAsset('__manifest', 'utf8'));
  const keys = new Set(manifest);
  const preferredPort = readEnvInt('SUMRAK_PORT', DEFAULT_PORT);
  const shouldOpen = process.env.SUMRAK_NO_OPEN !== '1';

  const server = http.createServer((req, res) => {
    try {
      const requestUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let key = decodeURIComponent(requestUrl.pathname);
      if (key === '/' || key === '') key = 'index.html';
      key = key.replace(/^\/+/, '');
      if (!keys.has(key)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 — файл не найден');
        return;
      }
      const data = sea.getAsset(key);
      const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
      const ext = path.extname(key).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': buffer.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(buffer);
      }
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`Ошибка сервера: ${error.message}`);
    }
  });

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE' && preferredPort !== 0 && process.env.SUMRAK_PORT === undefined) {
      console.log(`Порт ${preferredPort} занят, выбираю свободный порт...`);
      server.listen(0, '127.0.0.1');
      return;
    }
    console.error(`Не удалось запустить локальный сервер: ${error.message}`);
    process.exit(1);
  });

  server.on('listening', () => {
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : preferredPort;
    const url = `http://127.0.0.1:${port}/`;
    console.log('');
    console.log('  СУМРАК — Рассвет не наступит сам');
    console.log(`  Игра запущена: ${url}`);
    console.log('  Не закрывайте это окно, пока играете. Ctrl+C или закрытие окна — выход.');
    console.log('');
    if (shouldOpen) openBrowser(url);
  });

  server.listen(preferredPort, '127.0.0.1');
}

main();
