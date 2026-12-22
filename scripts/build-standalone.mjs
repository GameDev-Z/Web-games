#!/usr/bin/env node
// Собирает автономные версии игры в release/:
//   - sumrak.html               — одна HTML-страница со встроенными JS/CSS/шрифтами (любая ОС, открывается двойным кликом)
//   - sumrak-<os>-<arch>[.exe]  — один исполняемый файл (Node SEA) с локальным сервером и автозапуском браузера
//   - SHA256SUMS.txt            — контрольные суммы ассетов
//
// Требует уже собранный dist/ (npm run build) и Node.js 20.12+ (рекомендуется 24).
// Запуск: npm run build:standalone

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postject from 'postject';

const __filename = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(__filename), '..');
const distDir = path.join(repoRoot, 'dist');
const releaseDir = path.join(repoRoot, 'release');
const appEntry = path.join(repoRoot, 'tools', 'standalone-app.cjs');
const SEA_FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';

const MIME_BY_EXT = {
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
};

function fail(message) {
  console.error(`\nОшибка сборки standalone: ${message}\n`);
  process.exit(1);
}

function ensureDist() {
  if (!existsSync(path.join(distDir, 'index.html'))) {
    fail('нет dist/index.html — сначала выполните npm run build');
  }
}

function listFiles(dir, base = dir) {
  const result = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      result.push(...listFiles(fullPath, base));
    } else {
      result.push({
        fullPath,
        key: path.relative(base, fullPath).split(path.sep).join('/'),
      });
    }
  }
  return result.sort((a, b) => a.key.localeCompare(b.key));
}

function dataUri(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_BY_EXT[ext] || 'application/octet-stream';
  return `data:${mime};base64,${readFileSync(filePath).toString('base64')}`;
}

function resolveDistAsset(url) {
  const cleaned = url.replace(/^\.\//, '').replace(/^\/+/, '');
  const filePath = path.resolve(distDir, cleaned);
  if (!filePath.startsWith(distDir + path.sep)) {
    fail(`подозрительный путь ассета: ${url}`);
  }
  return filePath;
}

function buildSingleHtml() {
  let html = readFileSync(path.join(distDir, 'index.html'), 'utf8');

  // 1. Инлайним все подключённые стили и шрифты (CSS лежит в dist/assets).
  html = html.replace(/<link\b[^>]*\brel="stylesheet"[^>]*>/gi, (tag) => {
    const hrefMatch = tag.match(/\bhref="([^"]+)"/i);
    if (!hrefMatch) return tag;
    const cssPath = resolveDistAsset(hrefMatch[1]);
    if (!existsSync(cssPath)) fail(`не найден CSS: ${hrefMatch[1]}`);
    let css = readFileSync(cssPath, 'utf8');
    css = css.replace(/url\((['"]?)([^)'"]+)\1\)/g, (match, _quote, target) => {
      if (/^(data:|https?:|blob:|#)/i.test(target)) return match;
      const filePath = path.resolve(path.dirname(cssPath), target);
      if (!filePath.startsWith(distDir + path.sep) || !existsSync(filePath)) {
        fail(`не найден ассет из CSS: ${target}`);
      }
      return `url("${dataUri(filePath)}")`;
    });
    return `<style>\n${css}\n</style>`;
  });

  // 2. Инлайним JS-модуль (Vite собирает один бандл; динамических импортов нет).
  let scriptCount = 0;
  html = html.replace(
    /<script\b([^>]*)\bsrc="([^"]+)"([^>]*)><\/script>/gi,
    (_tag, before, src, after) => {
      const jsPath = resolveDistAsset(src);
      if (!existsSync(jsPath)) fail(`не найден JS: ${src}`);
      scriptCount += 1;
      const isModule = /type="module"/i.test(`${before} ${after}`);
      const js = readFileSync(jsPath, 'utf8').replace(/<\/script/gi, '<\\/script');
      return `<script${isModule ? ' type="module"' : ''}>\n${js}\n</script>`;
    },
  );
  if (scriptCount === 0) fail('в dist/index.html не найден подключаемый JS');

  if (/<link\b[^>]*\brel="stylesheet"[^>]*>/i.test(html)) {
    fail('в итоговом HTML осталась внешняя таблица стилей');
  }

  const outPath = path.join(releaseDir, 'sumrak.html');
  writeFileSync(outPath, html, 'utf8');
  return outPath;
}

async function buildSeaExecutable() {
  const nodeVersion = process.versions.node.split('.').map(Number);
  const supportsSea = nodeVersion[0] > 20 || (nodeVersion[0] === 20 && nodeVersion[1] >= 12);
  if (!supportsSea) fail(`нужен Node.js 20.12+ для SEA, текущий ${process.versions.node}`);

  const platformName =
    process.platform === 'win32'
      ? 'windows'
      : process.platform === 'darwin'
        ? 'macos'
        : process.platform;
  const exeExt = process.platform === 'win32' ? '.exe' : '';
  const exeName = `sumrak-${platformName}-${process.arch}${exeExt}`;
  const outPath = path.join(releaseDir, exeName);

  const tempDir = mkdtempSync(path.join(os.tmpdir(), 'sumrak-sea-'));
  try {
    const files = listFiles(distDir);
    const manifestPath = path.join(tempDir, 'manifest.json');
    writeFileSync(manifestPath, JSON.stringify(files.map((file) => file.key)), 'utf8');

    const assets = {
      __manifest: manifestPath,
      ...Object.fromEntries(files.map((file) => [file.key, file.fullPath])),
    };
    const blobPath = path.join(tempDir, 'sea-prep.blob');
    const configPath = path.join(tempDir, 'sea-config.json');
    writeFileSync(
      configPath,
      JSON.stringify(
        {
          main: appEntry,
          output: blobPath,
          disableExperimentalSEAWarning: true,
          useSnapshot: false,
          useCodeCache: false,
          assets,
        },
        null,
        2,
      ),
      'utf8',
    );

    console.log('  Генерирую SEA blob...');
    execFileSync(process.execPath, ['--experimental-sea-config', configPath], {
      cwd: repoRoot,
      stdio: 'inherit',
    });

    copyFileSync(process.execPath, outPath);

    if (process.platform === 'darwin') {
      try {
        execFileSync('codesign', ['--remove-signature', outPath], { stdio: 'ignore' });
      } catch {
        // подпись может отсутствовать — не критично
      }
    }

    console.log(`  Внедряю blob в ${exeName} (${(statSync(process.execPath).size / 1024 / 1024).toFixed(1)} МБ)...`);
    // На Windows подпись Node.js становится недействительной — это ожидаемо для неподписанной сборки.
    await postject.inject(outPath, 'NODE_SEA_BLOB', readFileSync(blobPath), {
      sentinelFuse: SEA_FUSE,
      overwrite: true,
    });

    if (process.platform === 'darwin') {
      try {
        execFileSync('codesign', ['--sign', '-', outPath], { stdio: 'ignore' });
      } catch {
        // ad-hoc подпись не обязательна для локального запуска
      }
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }

  return outPath;
}

function writeChecksums(files) {
  const lines = files
    .filter((name) => name !== 'SHA256SUMS.txt')
    .map((name) => {
      const hash = createHash('sha256')
        .update(readFileSync(path.join(releaseDir, name)))
        .digest('hex');
      return `${hash}  ${name}`;
    });
  const outPath = path.join(releaseDir, 'SHA256SUMS.txt');
  writeFileSync(outPath, `${lines.join('\n')}\n`, 'utf8');
  return outPath;
}

async function main() {
  ensureDist();
  rmSync(releaseDir, { recursive: true, force: true });
  mkdirSync(releaseDir, { recursive: true });

  console.log('\nСборка standalone-версий «СУМРАК»...');
  const htmlPath = buildSingleHtml();
  console.log(`  ✓ ${path.relative(repoRoot, htmlPath)} (${(statSync(htmlPath).size / 1024).toFixed(0)} КБ)`);

  const exePath = await buildSeaExecutable();
  console.log(`  ✓ ${path.relative(repoRoot, exePath)} (${(statSync(exePath).size / 1024 / 1024).toFixed(1)} МБ)`);

  const assetNames = readdirSync(releaseDir).filter((name) => name !== 'SHA256SUMS.txt');
  const sumsPath = writeChecksums(assetNames);
  console.log(`  ✓ ${path.relative(repoRoot, sumsPath)}`);
  console.log('\nГотово! Файлы лежат в release/. Загрузить их в GitHub Release: npm run release:publish -- v1.0.0\n');
}

await main();
