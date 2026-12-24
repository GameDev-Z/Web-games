# Сборка бинаря и публикация релизов

Игра — браузерная, поэтому «бинарь» для неё — это автономный исполняемый файл, внутри которого лежат и сама игра, и локальный веб-сервер, и Node.js. Скачал → запустил → браузер открылся с игрой. Дополнительно собирается один самодостаточный HTML-файл, который работает в любой ОС вообще без запуска чего-либо.

## Что получается

После `npm run build:standalone` в папке `release/` (в `.gitignore`) появляются:

| Файл | Что это |
| --- | --- |
| `sumrak.html` | Одна HTML-страница со встроенными JS, CSS и шрифтами (~0.7 МБ). Открывается двойным кликом в Chrome/Edge/Firefox/Safari на Windows, macOS и Linux. Работает офлайн. |
| `sumrak-windows-x64.exe` | Портативный exe для Windows x64 (~89 МБ, Node.js SEA). Внутри — статический сервер и все ассеты. При запуске открывает браузер на `http://127.0.0.1:48731/`. Если порт занят, выбирает свободный. Окно консоли нужно держать открытым; `Ctrl+C` или закрытие окна — выход. |
| `SHA256SUMS.txt` | SHA-256 контрольные суммы файлов релиза. |

На Linux/macOS скрипт собирает бинарь для текущей платформы и архитектуры: `sumrak-linux-x64`, `sumrak-macos-arm64` и т. д. (имя зависит от ОС и `process.arch`). Windows-exe удобнее всего собирать на Windows или в GitHub Actions (`windows-latest`).

## Требования

- Node.js **24** (минимум 20.12 для Node SEA; в проекте проверено на 24.18).
- Установленные зависимости: `npm ci` (или `npm install`).
- Для Windows-exe ничего дополнительно ставить не нужно: `postject` уже в `devDependencies`.

## Локальная сборка

```bash
npm ci
npm run build:standalone
```

Команда запускает `npm run build` (typecheck + Vite), затем `scripts/build-standalone.mjs`:

1. читает `dist/index.html` и инлайнит в него CSS, JS и шрифты (data URI) → `release/sumrak.html`;
2. складывает все файлы `dist/` в Node SEA blob (`--experimental-sea-config`), копирует `node.exe` и внедряет blob через `postject` → `release/sumrak-windows-x64.exe`;
3. считает `SHA256SUMS.txt`.

### Проверка собранного

```bash
# HTML: открыть файл в браузере вручную или через Playwright file://
# EXE: запустить без автозапуска браузера и открыть URL
SUMRAK_NO_OPEN=1 SUMRAK_PORT=48732 ./release/sumrak-windows-x64.exe
# в другом терминале:
curl http://127.0.0.1:48732/
```

Переменные окружения бинаря:

- `SUMRAK_PORT` — порт локального сервера (по умолчанию `48731`; `0` — случайный свободный).
- `SUMRAK_NO_OPEN=1` — не открывать браузер автоматически.

> **SmartScreen:** exe не подписан сертификатом, а подпись Node.js после внедрения blob становится недействительной (postject выводит `warning: The signature seems corrupted!`). Windows может показать «Неизвестный издатель» — это ожидаемо для локальной/инди-сборки. Если не хочется предупреждений, используйте `sumrak.html` или подпишите exe своим сертификатом (`signtool sign /fd SHA256 ...`).

## Публикация в GitHub Releases

> **Важно:** релизы публикуются только по явному запросу владельца проекта. Не пушьте теги `v*`, не запускайте workflow публикации и `npm run release:publish` для обычных изменений — они должны попадать только в `main`.

### Вариант 1: автоматически по тегу (GitHub Actions)

В репозитории есть workflow `.github/workflows/release.yml`. Он срабатывает на пуш тега вида `v*` (и вручную через `workflow_dispatch`):

```bash
git tag -a v1.0.0 -m "СУМРАК v1.0.0"
git push origin v1.0.0
```

Workflow на `windows-latest`: `npm ci` → `npm test` → `npm run build:standalone` → `gh release create` (или обновление существующего релиза) с ассетами `sumrak.html`, `sumrak-windows-x64.exe`, `SHA256SUMS.txt` и описанием из `docs/RELEASE_NOTES.md`. В `docs/RELEASE_NOTES.md` можно использовать плейсхолдер `{{TAG}}` — он заменяется на тег релиза.

### Вариант 2: вручную с локальной машины

```powershell
# Собрать ассеты
npm run build:standalone

# Нужен токен с правом contents: write (classic PAT repo или fine-grained Contents: Read and write)
$env:GITHUB_TOKEN = "ghp_..."
npm run release:publish -- v1.0.0
```

Скрипт `scripts/publish-release.mjs` создаёт релиз (или обновляет существующий с тем же тегом), загружает файлы из `release/` и печатает ссылку. Репозиторий по умолчанию — `GameDev-Z/Web-games`; переопределяется переменной `GITHUB_REPOSITORY=owner/repo`, ветка для нового тега — `RELEASE_TARGET` (по умолчанию `main`).

### Обновление notes и версии

1. Поправьте `docs/RELEASE_NOTES.md` и при необходимости версию в `package.json`.
2. Для нового релиза создайте новый тег (`v1.0.1` и т. д.) и повторите публикацию.
3. Для перезаливки существующего релиза скрипт сам удалит старые ассеты с теми же именами и загрузит новые.

## Почему Node SEA, а не Electron/Tauri

- **Один файл и никаких зависимостей:** Node SEA использует уже установленный Node.js как основу и добавляет к нему blob с игрой; не нужен Chromium/WebView2 рантайм, установщик и сотни мегабайт.
- **Игра и так браузерная:** незачем тащить второй браузер внутри — открываем системный.
- **Простая воспроизводимость:** только `postject` в devDependencies; сборка занимает секунды и легко повторяется в CI.
- **Минусы:** exe больше, чем нативный (внутри Node), требует Windows x64 и подписи для доверия SmartScreen; для пользователей других ОС есть `sumrak.html`. При желании легко добавить Electron/Tauri-обёртку или сборки под Linux/macOS в матрицу workflow.
