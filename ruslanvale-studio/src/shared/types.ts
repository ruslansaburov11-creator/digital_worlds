// Shared project data model. Used by core (Node), main (Electron) and renderer (React).

export type VideoType =
  | 'youtube-long' | 'youtube-shorts' | 'instagram-reels' | 'tiktok'
  | 'horror' | 'educational' | 'documentary' | 'animation' | 'avatar' | 'advert'

export const VIDEO_TYPES: { id: VideoType; label: string; defaultFormat: FrameFormat }[] = [
  { id: 'youtube-long', label: 'YouTube Long-form', defaultFormat: '16:9' },
  { id: 'youtube-shorts', label: 'YouTube Shorts', defaultFormat: '9:16' },
  { id: 'instagram-reels', label: 'Instagram Reels', defaultFormat: '9:16' },
  { id: 'tiktok', label: 'TikTok', defaultFormat: '9:16' },
  { id: 'horror', label: 'Horror storytelling', defaultFormat: '16:9' },
  { id: 'educational', label: 'Образовательный ролик', defaultFormat: '16:9' },
  { id: 'documentary', label: 'Документальное видео', defaultFormat: '16:9' },
  { id: 'animation', label: 'Анимационная история', defaultFormat: '16:9' },
  { id: 'avatar', label: 'Видео с AI-аватаром', defaultFormat: '9:16' },
  { id: 'advert', label: 'Рекламный ролик', defaultFormat: '9:16' }
]

export type FrameFormat = '16:9' | '9:16'
export type MediaKind = 'image' | 'video' | 'audio'

export interface MediaAsset {
  id: string
  kind: MediaKind
  name: string // original file name
  file: string // path relative to the project folder, e.g. assets/abc.mp4
  duration: number // seconds (0 for images)
  width?: number
  height?: number
  hasAudio?: boolean
}

export type CameraPreset =
  | 'static' | 'zoom-in' | 'zoom-out'
  | 'pan-left' | 'pan-right' | 'pan-up' | 'pan-down' | 'custom'

/** Camera move: zoom and focus point are linearly interpolated over the scene. */
export interface Camera {
  preset: CameraPreset
  zoomStart: number // >= 1
  zoomEnd: number // >= 1
  fxStart: number // 0..1 horizontal focus (0 = left edge, 1 = right edge)
  fyStart: number
  fxEnd: number
  fyEnd: number
}

export type TransitionType = 'none' | 'fade' | 'dissolve' | 'slideleft' | 'slideright' | 'wipeleft' | 'wiperight' | 'fadeblack'
export const TRANSITIONS: { id: TransitionType; label: string }[] = [
  { id: 'none', label: 'Без перехода (склейка)' },
  { id: 'fade', label: 'Плавный (fade)' },
  { id: 'dissolve', label: 'Растворение' },
  { id: 'fadeblack', label: 'Через чёрный' },
  { id: 'slideleft', label: 'Сдвиг влево' },
  { id: 'slideright', label: 'Сдвиг вправо' },
  { id: 'wipeleft', label: 'Шторка влево' },
  { id: 'wiperight', label: 'Шторка вправо' }
]

export interface ColorGrade {
  brightness: number // -1..1 (0 = unchanged)
  contrast: number // 0..3 (1 = unchanged)
  saturation: number // 0..3 (1 = unchanged)
}

export interface Scene {
  id: string
  title: string
  duration: number // seconds
  narration: string // voice-over text
  visualPrompt: string // description of the visual
  mediaType: 'image' | 'video'
  mediaSource: 'none' | 'local' | 'ai' // 'ai' = reserved for future provider adapters
  mediaAssetId?: string
  camera: Camera
  color: ColorGrade
  transition: { type: TransitionType; duration: number } // transition INTO this scene
  voiceAssetId?: string
  voiceVolume: number // 0..2
}

export interface AudioClip {
  id: string
  kind: 'music' | 'sfx'
  assetId: string
  /** If set, `start` is an offset from the start of that scene, otherwise absolute seconds. */
  anchorSceneId?: string
  start: number
  trimStart: number // seconds cut from the source start
  duration: number // played length (seconds)
  volume: number // 0..2
  fadeIn: number
  fadeOut: number
  loop: boolean
}

export interface ExportSettings {
  quality: 'draft' | 'standard' | 'high'
  fps: 30
}

export type SubtitleFont = 'Oswald' | 'Inter'
/** Burned-in captions. Same settings drive the preview overlay and the FFmpeg (libass) render. */
export interface SubtitleStyle {
  enabled: boolean
  font: SubtitleFont
  size: number // % of frame height
  color: string // #RRGGBB
  outline: string // #RRGGBB
  position: 'bottom' | 'middle'
  uppercase: boolean
  maxWords: number // words per caption
}

export interface Project {
  id: string
  name: string
  videoType: VideoType
  format: FrameFormat
  script: string
  scenes: Scene[]
  assets: MediaAsset[]
  audioClips: AudioClip[]
  exportSettings: ExportSettings
  subtitles: SubtitleStyle
  /** Niche profile used by auto-assembly (informational). */
  profileId?: string
  createdAt: number
  updatedAt: number
  schemaVersion: 1
}

export interface ProjectSummary {
  id: string
  name: string
  videoType: VideoType
  format: FrameFormat
  sceneCount: number
  updatedAt: number
  createdAt: number
}

export interface ExportProgress {
  phase: 'preparing' | 'encoding' | 'done' | 'error' | 'cancelled'
  percent: number
  message?: string
  outputPath?: string
}
