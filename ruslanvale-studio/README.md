# RuslanVale AI Studio — Этап 1

Локальное настольное приложение для сборки видео (BYOK — свои API-ключи, без облака и подписок).
**Electron + React + TypeScript + Tailwind + SQLite (`node:sqlite`) + FFmpeg.**

## Установка готовой сборки (.dmg)

Установщик собирает GitHub Actions (workflow «Studio — macOS build») при каждом пуше в ветку.
1. GitHub → вкладка **Actions** → последний зелёный запуск «Studio — macOS build» → раздел **Artifacts**.
2. Скачайте `RuslanVale-AI-Studio-mac-arm64` (Mac на M1–M4) или `…-x64` (Mac на Intel), распакуйте zip, откройте `.dmg`
   и перетащите приложение в «Программы».
3. Сборка не подписана сертификатом Apple, поэтому при первом запуске macOS её заблокирует.
   Откройте «Системные настройки → Конфиденциальность и безопасность → Всё равно открыть»
   или выполните в Терминале: `xattr -cr "/Applications/RuslanVale AI Studio.app"`.

## Как запустить из исходников на Mac

Нужен Node.js 22+ (https://nodejs.org). В Терминале:

```bash
cd ruslanvale-studio
npm install          # скачает Electron и FFmpeg (≈ 300 МБ), один раз
npm run dev          # запуск приложения (режим разработки)
# или как обычное приложение:
npm run build && npm start
# собрать установщик .dmg:
npm run pack:mac
```

Данные (проекты, медиа, БД) лежат в `~/Library/Application Support/ruslanvale-ai-studio/`
(`studio.sqlite` + `projects/<id>/assets/`). Путь виден в «Настройки → О системе».

## Проверки

```bash
npm run typecheck    # типы
npm test             # 11 тестов ядра: сценарий, SQLite, импорт, реальный экспорт MP4 (ffprobe), отмена
xvfb-run -a npm run e2e   # (Linux) полный сценарий приёмки в настоящем Electron; на Mac: npm run e2e
```

## Структура

```
src/shared/     модель данных (Project/Scene/AudioClip), тайминг-математика, IPC-контракт
src/core/       Node-ядро без Electron: db.ts (SQLite), media.ts (импорт+ffprobe), export.ts (граф FFmpeg),
                script.ts (разбивка сценария), providers/ (интерфейсы + реестр), license.ts (заглушка)
src/main/       процесс Electron: окно, IPC, протокол rvmedia://, хранилище ключей (safeStorage)
src/preload/    безопасный мост window.studio (contextIsolation, sandbox)
src/renderer/   React-интерфейс: модули, таймлайн, предпросмотр, свойства
tests/          unit/integration + tests/e2e (Electron)
docs/           ARCHITECTURE.md, LIMITATIONS.md
```

Подробности: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), дизайн-система: [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md), ограничения: [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

Горячие клавиши: `?` в приложении (Пробел — play, ←/→ — кадр, ↑/↓ — сцены, ⌘S, ⌘D, Delete, ⌘1…7, F — полный экран).
