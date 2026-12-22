#!/usr/bin/env node
// Публикует уже собранные файлы из release/ как GitHub Release.
// Использование:
//   GITHUB_TOKEN=<token> npm run release:publish -- v1.0.0
// Токену нужны права contents: write (classic PAT с repo или fine-grained Contents: Read and write).
// Если релиз с таким тегом уже существует, скрипт обновит описание и перезальёт ассеты.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(__filename), '..');
const releaseDir = path.join(repoRoot, 'release');
const notesPath = path.join(repoRoot, 'docs', 'RELEASE_NOTES.md');

const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
const repo = process.env.GITHUB_REPOSITORY || 'GameDev-Z/Web-games';
const tag = process.argv[2];
const explicitTitle = process.argv.slice(3).join(' ').trim();

if (!token) {
  console.error('\nНужен токен: установите переменную GITHUB_TOKEN (или GH_TOKEN) с правом contents: write.\n');
  process.exit(1);
}
if (!tag) {
  console.error('\nУкажите тег релиза, например: npm run release:publish -- v1.0.0\n');
  process.exit(1);
}
if (!existsSync(releaseDir)) {
  console.error('\nНет папки release/ — сначала выполните npm run build:standalone.\n');
  process.exit(1);
}

const assetNames = readdirSync(releaseDir)
  .filter((name) => !name.startsWith('.'))
  .sort();
if (assetNames.length === 0) {
  console.error('\nПапка release/ пуста — сначала выполните npm run build:standalone.\n');
  process.exit(1);
}

const bodyTemplate = existsSync(notesPath)
  ? readFileSync(notesPath, 'utf8')
  : `# СУМРАК ${tag}\n\nАвтономная сборка игры.`;
const body = bodyTemplate.replaceAll('{{TAG}}', tag);
const title = explicitTitle || `СУМРАК ${tag}`;

const headers = {
  Accept: 'application/vnd.github+json',
  Authorization: `Bearer ${token}`,
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'sumrak-release-script',
};

async function api(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...headers, ...(options.headers || {}) } });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { response, data };
}

async function main() {
  const base = `https://api.github.com/repos/${repo}`;
  let release = null;

  const existing = await api(`${base}/releases/tags/${encodeURIComponent(tag)}`);
  if (existing.response.ok) {
    release = existing.data;
    console.log(`Найден существующий релиз ${tag} (#${release.id}), обновляю...`);
    const updated = await api(`${base}/releases/${release.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: title, body, draft: false, prerelease: false }),
    });
    if (!updated.response.ok) {
      throw new Error(`Не удалось обновить релиз: ${updated.response.status} ${JSON.stringify(updated.data)}`);
    }
    release = updated.data;
  } else if (existing.response.status === 404) {
    console.log(`Создаю релиз ${tag} в ${repo}...`);
    const created = await api(`${base}/releases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tag_name: tag,
        target_commitish: process.env.RELEASE_TARGET || 'main',
        name: title,
        body,
        draft: false,
        prerelease: false,
      }),
    });
    if (!created.response.ok) {
      throw new Error(`Не удалось создать релиз: ${created.response.status} ${JSON.stringify(created.data)}`);
    }
    release = created.data;
  } else {
    throw new Error(`Не удалось проверить релиз: ${existing.response.status} ${JSON.stringify(existing.data)}`);
  }

  // Удаляем старые ассеты с теми же именами (перезаливка).
  for (const asset of release.assets || []) {
    if (assetNames.includes(asset.name)) {
      console.log(`  Удаляю старый ассет ${asset.name}...`);
      const deleted = await api(`${base}/releases/assets/${asset.id}`, { method: 'DELETE' });
      if (!deleted.response.ok && deleted.response.status !== 404) {
        throw new Error(`Не удалось удалить ассет ${asset.name}: ${deleted.response.status}`);
      }
    }
  }

  for (const name of assetNames) {
    const filePath = path.join(releaseDir, name);
    const data = readFileSync(filePath);
    const contentType = name.endsWith('.html')
      ? 'text/html; charset=utf-8'
      : name.endsWith('.txt')
        ? 'text/plain; charset=utf-8'
        : 'application/octet-stream';
    console.log(`  Загружаю ${name} (${(statSync(filePath).size / 1024 / 1024).toFixed(2)} МБ)...`);
    const upload = await api(
      `https://uploads.github.com/repos/${repo}/releases/${release.id}/assets?name=${encodeURIComponent(name)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': contentType, 'Content-Length': String(data.length) },
        body: data,
      },
    );
    if (!upload.response.ok) {
      throw new Error(`Не удалось загрузить ${name}: ${upload.response.status} ${JSON.stringify(upload.data)}`);
    }
    console.log(`    ✓ ${upload.data.browser_download_url}`);
  }

  console.log(`\nГотово: ${release.html_url}\n`);
}

main().catch((error) => {
  console.error(`\nОшибка публикации: ${error.message}\n`);
  process.exit(1);
});
