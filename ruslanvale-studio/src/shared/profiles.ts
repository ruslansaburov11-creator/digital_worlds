// Niche profiles: the rules auto-assembly applies so every video of a channel looks and sounds consistent.
import type { CameraPreset, ColorGrade, FrameFormat, SubtitleStyle, TransitionType, VideoType } from './types'

export interface NicheProfile {
  id: string
  name: string
  description: string
  videoType: VideoType
  format: FrameFormat
  transition: { type: TransitionType; duration: number }
  /** Camera moves applied to still images in turn (videos stay static). */
  cameraCycle: CameraPreset[]
  /** Zoom amount for zoom/pan moves (1.0 = none). */
  cameraStrength: number
  color: ColorGrade
  /** Silence added after each voice-over before the next scene, seconds. */
  voicePadding: number
  /** Scene length limits when there is no voice-over (estimated from the text). */
  minScene: number
  maxScene: number
  wordsPerMinute: number
  music: { volume: number; fadeIn: number; fadeOut: number }
  subtitles: SubtitleStyle
}

export const PROFILES: NicheProfile[] = [
  {
    id: 'horror',
    name: 'Хоррор-истории',
    description: 'Медленный темп, тёмная холодная картинка, плавные заходы через чёрный, тихая тревожная музыка, паузы после реплик.',
    videoType: 'horror',
    format: '16:9',
    transition: { type: 'fadeblack', duration: 0.6 },
    cameraCycle: ['zoom-in', 'pan-right', 'zoom-out', 'pan-left'],
    cameraStrength: 1.15,
    color: { brightness: -0.05, contrast: 1.15, saturation: 0.65 },
    voicePadding: 0.8,
    minScene: 3,
    maxScene: 12,
    wordsPerMinute: 130,
    music: { volume: 0.18, fadeIn: 2, fadeOut: 3 },
    subtitles: { enabled: true, font: 'Oswald', size: 5.2, color: '#F2F2F2', outline: '#000000', position: 'bottom', uppercase: false, maxWords: 7 }
  },
  {
    id: 'facts',
    name: 'Интересные факты',
    description: 'Shorts 9:16: быстрый темп, яркая картинка, резкие сдвиги, крупные субтитры по 3 слова в центре кадра.',
    videoType: 'youtube-shorts',
    format: '9:16',
    transition: { type: 'slideleft', duration: 0.25 },
    cameraCycle: ['zoom-in', 'zoom-out', 'pan-up', 'zoom-in'],
    cameraStrength: 1.2,
    color: { brightness: 0.02, contrast: 1.08, saturation: 1.15 },
    voicePadding: 0.25,
    minScene: 2,
    maxScene: 6,
    wordsPerMinute: 165,
    music: { volume: 0.22, fadeIn: 0.5, fadeOut: 1.5 },
    subtitles: { enabled: true, font: 'Inter', size: 6.5, color: '#FFE14D', outline: '#000000', position: 'middle', uppercase: true, maxWords: 3 }
  }
]

export function getProfile(id: string | undefined): NicheProfile {
  return PROFILES.find((p) => p.id === id) ?? PROFILES[0]
}
