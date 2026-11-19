# RuslanVale AI Studio — Этап 1

Локальное настольное приложение для сборки видео (BYOK — свои API-ключи, без облака и подписок).
**Electron + React + TypeScript + Tailwind + SQLite (`node:sqlite`) + FFmpeg.**

## Как запустить на Mac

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
