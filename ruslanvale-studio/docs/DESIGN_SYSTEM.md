# Дизайн-система RuslanVale AI Studio

Единственный источник цветов — `src/renderer/styles/tokens.css` (CSS-переменные). Tailwind (`tailwind.config.js`) ссылается только на эти переменные; компонентные классы — в `src/renderer/index.css` (`@layer components`).

## Токены
| Группа | Токены |
|---|---|
| Поверхности | `bg` #090710 · `sunken` · `surface` #151020 · `elevated` #1D162A · `overlay` · `border` #302340 · `border-strong` |
| Бренд | `primary` #8B5CF6 · `primary-hover` #A78BFA · `primary-soft` #C4B5FD · `primary-deep` |
| Текст | `fg` #F5F3FF · `fg-muted` #A6A0B4 · `fg-subtle` |
| Семантика | `success` · `warning` · `danger` · `info` |
| Дорожки (функционально) | `track-video` фиолетовый · `track-voice` розовый · `track-music` бирюзовый · `track-sfx` янтарный · `playhead` |
| Форма | `--radius-sm/md/lg/xl` = 6/8/12/16 px |
| Глубина | `--shadow-1/2/3`, `--glow` (выделение), `--ring` (фокус клавиатуры) |

## Типографика
Inter Variable (вшит в приложение, без интернета). Шкала: 10 / 11 / 12 / **13 (основной)** / 14 / 16 / 20 / 26 / 40 px. Цифры таймкодов — `tabular` и моноширинный шрифт.

## Компоненты (классы и React)
* Кнопки: `.btn` + `.btn-primary | .btn-ghost | .btn-danger | .btn-active`, размеры `.btn-sm | .btn-lg | .btn-icon`.
* Поля: `.input`, `.select`, `.textarea`, `.label`, `.hint`; ползунок `.range` (`--p` = заполнение); вертикальный фейдер `.fader`.
* Поверхности: `.card`, `.card-hover`, `.selected` (обводка + мягкое свечение), `.section-title`, `.divider`.
* Бейджи: `.badge-neutral | -primary | -success | -warning | -danger`. Вкладки: `.tabs` / `.tab[aria-selected]`. `.kbd`.
* React (`components/ui.tsx`): `NumField`, `Slider`, `Tabs`, `Section`, `EmptyState`, `Spinner`, `Kbd`, `Waveform`, `Splitter`, `Modal`, `ConfirmHost` (+ `confirmDialog()`), `ContextMenuHost` (+ `openMenu()`), `TooltipLayer` (атрибут `data-tip`), `Toasts`.

## Правила
* Цвет дорожек и статусов — только семантические токены, не декоративно.
* Свечение — только у выделенного элемента, основной кнопки и playhead.
* Анимации короткие (≤ 200 мс), звёздный фон — только на стартовом экране; `prefers-reduced-motion` отключает анимации.
* Любая кнопка выполняет реальное действие; «будущие» функции показаны бейджем «скоро», а не кнопкой.
