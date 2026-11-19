import { useStore, type ModuleId } from './store'
import { usePlay } from './playback'
import { useUi, confirmDialog } from './ui-store'
import { sceneStarts } from '../shared/model'

export const SHORTCUTS: { keys: string; label: string }[] = [
  { keys: 'Пробел', label: 'Воспроизвести / пауза' },
  { keys: '← / →', label: 'Кадр назад / вперёд' },
  { keys: 'Shift + ← / →', label: '1 секунда назад / вперёд' },
  { keys: '↑ / ↓', label: 'Предыдущая / следующая сцена' },
  { keys: 'Home / End', label: 'В начало / в конец' },
  { keys: '⌘ S', label: 'Сохранить сейчас' },
  { keys: '⌘ D', label: 'Дублировать выбранную сцену' },
  { keys: 'Delete', label: 'Удалить выбранный клип или сцену' },
  { keys: '⌘ 1 … 7', label: 'Перейти к модулю' },
  { keys: '⌘ N', label: 'Новый проект' },
  { keys: 'F', label: 'Полноэкранный предпросмотр' },
  { keys: '?', label: 'Список горячих клавиш' }
]

const MODULE_KEYS: ModuleId[] = ['script', 'scenes', 'visual', 'voice', 'sound', 'export', 'settings']

export function handleShortcut(e: KeyboardEvent) {
  const t = e.target as HTMLElement
  const typing = t.matches('input:not([type=range]):not([type=checkbox]),textarea,select,[contenteditable]')
  const mod = e.metaKey || e.ctrlKey
  const s = useStore.getState()
  const play = usePlay.getState()
  if (useUi.getState().confirm || useUi.getState().newProject) return

  if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); void s.flush().then(() => s.project && s.say('Проект сохранён', 'success')); return }
  if (mod && e.key.toLowerCase() === 'n') { e.preventDefault(); useUi.setState({ newProject: {} }); return }
  if (mod && /^[1-7]$/.test(e.key) && s.project) { e.preventDefault(); s.setModule(MODULE_KEYS[+e.key - 1]); return }
  if (typing) return
  if (mod && e.key.toLowerCase() === 'd' && s.sceneId) { e.preventDefault(); s.duplicateScene(s.sceneId); return }
  if (!s.project) return
  const scenes = s.project.scenes
  const starts = sceneStarts(scenes)
  const curIdx = () => { let k = 0; for (let i = 0; i < scenes.length; i++) if (play.time >= starts[i] - 1e-6) k = i; return k }
  switch (e.key) {
    case ' ': e.preventDefault(); play.toggle(); break
    case 'ArrowLeft': e.preventDefault(); play.seek(play.time - (e.shiftKey ? 1 : 1 / 30)); break
    case 'ArrowRight': e.preventDefault(); play.seek(play.time + (e.shiftKey ? 1 : 1 / 30)); break
    case 'ArrowUp': if (scenes.length) { e.preventDefault(); const k = Math.max(0, curIdx() - (play.time - starts[curIdx()] > 0.3 ? 0 : 1)); play.seek(starts[k]); s.selectScene(scenes[k].id) } break
    case 'ArrowDown': if (scenes.length) { e.preventDefault(); const k = Math.min(scenes.length - 1, curIdx() + 1); play.seek(starts[k]); s.selectScene(scenes[k].id) } break
    case 'Home': e.preventDefault(); play.seek(0); break
    case 'End': e.preventDefault(); play.seek(1e9); break
    case 'f': case 'F': document.dispatchEvent(new CustomEvent('rv:fullscreen')); break
    case '?': useUi.setState({ shortcuts: true }); break
    case 'Delete': case 'Backspace': {
      e.preventDefault()
      if (s.clipId) { s.removeClip(s.clipId); s.say('Клип удалён') }
      else if (s.sceneId) {
        const i = scenes.findIndex((x) => x.id === s.sceneId)
        void confirmDialog({ title: `Удалить сцену ${i + 1}?`, message: `«${scenes[i]?.title}» будет удалена вместе со звуковыми эффектами, привязанными к ней.`, confirmLabel: 'Удалить', danger: true })
          .then((ok) => ok && s.removeScene(s.sceneId!))
      }
    }
  }
}
