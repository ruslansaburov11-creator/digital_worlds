import type { AudioClip, Camera, CameraPreset, ColorGrade, FrameFormat, MediaAsset, Project, Scene, SubtitleStyle, VideoType } from './types'
import { VIDEO_TYPES } from './types'

let counter = 0
export function uid(): string {
  counter = (counter + 1) % 1e6
  return Date.now().toString(36) + counter.toString(36) + Math.random().toString(36).slice(2, 8)
}

export function cameraFromPreset(preset: CameraPreset): Camera {
  const base = { preset, zoomStart: 1, zoomEnd: 1, fxStart: 0.5, fyStart: 0.5, fxEnd: 0.5, fyEnd: 0.5 }
  switch (preset) {
    case 'zoom-in': return { ...base, zoomEnd: 1.25 }
    case 'zoom-out': return { ...base, zoomStart: 1.25 }
    case 'pan-left': return { ...base, zoomStart: 1.2, zoomEnd: 1.2, fxStart: 1, fxEnd: 0 }
    case 'pan-right': return { ...base, zoomStart: 1.2, zoomEnd: 1.2, fxStart: 0, fxEnd: 1 }
    case 'pan-up': return { ...base, zoomStart: 1.2, zoomEnd: 1.2, fyStart: 1, fyEnd: 0 }
    case 'pan-down': return { ...base, zoomStart: 1.2, zoomEnd: 1.2, fyStart: 0, fyEnd: 1 }
    default: return base
  }
}

export const DEFAULT_COLOR: ColorGrade = { brightness: 0, contrast: 1, saturation: 1 }

export const DEFAULT_SUBTITLES: SubtitleStyle = {
  enabled: false, font: 'Inter', size: 5.5, color: '#FFFFFF', outline: '#000000', position: 'bottom', uppercase: false, maxWords: 6
}

export function newScene(partial: Partial<Scene> = {}): Scene {
  return {
    id: uid(),
    title: '',
    duration: 5,
    narration: '',
    visualPrompt: '',
    mediaType: 'image',
    mediaSource: 'none',
    camera: cameraFromPreset('zoom-in'),
    color: { ...DEFAULT_COLOR },
    transition: { type: 'fade', duration: 0.5 },
    voiceVolume: 1,
    ...partial
  }
}

export function newProject(name: string, videoType: VideoType, format?: FrameFormat): Project {
  const now = Date.now()
  const def = VIDEO_TYPES.find((t) => t.id === videoType)
  return {
    id: uid(),
    name: name.trim() || 'Новый проект',
    videoType,
    format: format ?? def?.defaultFormat ?? '16:9',
    script: '',
    scenes: [],
    assets: [],
    audioClips: [],
    exportSettings: { quality: 'standard', fps: 30 },
    subtitles: { ...DEFAULT_SUBTITLES },
    createdAt: now,
    updatedAt: now,
    schemaVersion: 1
  }
}

/** Effective transition duration into scene i (clamped so it never exceeds half of neighbouring scenes). */
export function effectiveTransition(scenes: Scene[], i: number): number {
  if (i <= 0) return 0
  const t = scenes[i].transition
  if (!t || t.type === 'none') return 0
  const limit = 0.5 * Math.min(scenes[i - 1].duration, scenes[i].duration)
  return Math.max(0, Math.min(t.duration, limit))
}

export function sceneStarts(scenes: Scene[]): number[] {
  const out: number[] = []
  let t = 0
  for (const s of scenes) {
    out.push(t)
    t += s.duration
  }
  return out
}

export function totalDuration(scenes: Scene[]): number {
  return scenes.reduce((a, s) => a + s.duration, 0)
}

export function clipStart(clip: AudioClip, scenes: Scene[]): number {
  if (clip.anchorSceneId) {
    const idx = scenes.findIndex((s) => s.id === clip.anchorSceneId)
    if (idx >= 0) return sceneStarts(scenes)[idx] + clip.start
  }
  return clip.start
}

export function findAsset(p: Pick<Project, 'assets'>, id?: string): MediaAsset | undefined {
  return id ? p.assets.find((a) => a.id === id) : undefined
}

export function frameSize(format: FrameFormat, quality: 'draft' | 'standard' | 'high'): { width: number; height: number } {
  const [w, h] = format === '16:9' ? [1920, 1080] : [1080, 1920]
  if (quality === 'draft') return { width: w / 2, height: h / 2 }
  return { width: w, height: h }
}

export function fmtTime(sec: number): string {
  const s = Math.max(0, sec)
  const m = Math.floor(s / 60)
  const r = s - m * 60
  return `${String(m).padStart(2, '0')}:${r.toFixed(1).padStart(4, '0')}`
}

/** Validates/normalises a project loaded from disk (defensive against older/corrupt data). */
export function normalizeProject(raw: any): Project {
  const p = raw as Project
  p.scenes = (p.scenes ?? []).map((s) => ({ ...newScene(), ...s, camera: { ...cameraFromPreset('static'), ...s.camera }, color: { ...DEFAULT_COLOR, ...s.color } }))
  p.assets = p.assets ?? []
  p.audioClips = p.audioClips ?? []
  p.exportSettings = { ...{ quality: 'standard', fps: 30 }, ...(p.exportSettings ?? {}) } as Project['exportSettings']
  p.script = p.script ?? ''
  p.subtitles = { ...DEFAULT_SUBTITLES, ...(p.subtitles ?? {}) }
  return p
}
