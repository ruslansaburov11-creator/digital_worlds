// Caption timing shared by the preview overlay and the FFmpeg export, so both show the same text at the same time.
import type { Project, SubtitleStyle } from './types'
import { findAsset, sceneStarts } from './model'

export interface Cue {
  start: number
  end: number
  text: string
}

/** Splits text into chunks of at most `maxWords` words, preferring to break after punctuation. */
export function chunkWords(text: string, maxWords: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  const out: string[] = []
  let cur: string[] = []
  for (const w of words) {
    cur.push(w)
    const punct = /[.!?…,;:—–]$/.test(w)
    if (cur.length >= maxWords || (punct && cur.length >= Math.ceil(maxWords / 2))) {
      out.push(cur.join(' '))
      cur = []
    }
  }
  if (cur.length) out.push(cur.join(' '))
  return out
}

/**
 * Builds timed captions from each scene's narration.
 * There is no word-level timing, so chunks are spread over the scene's voice-over length
 * (or the scene length when there is no voice) proportionally to their character count.
 */
export function buildCues(project: Pick<Project, 'scenes' | 'assets' | 'subtitles'>): Cue[] {
  const cues: Cue[] = []
  const starts = sceneStarts(project.scenes)
  const maxWords = Math.max(1, Math.round(project.subtitles.maxWords))
  project.scenes.forEach((s, i) => {
    const text = s.narration.trim()
    if (!text || s.duration <= 0.2) return
    const voice = findAsset(project, s.voiceAssetId)
    const span = voice && voice.kind === 'audio' && voice.duration > 0
      ? Math.min(voice.duration, s.duration)
      : Math.max(0.3, s.duration - 0.3)
    const chunks = chunkWords(text, maxWords)
    const weights = chunks.map((c) => c.length + 2)
    const sum = weights.reduce((a, b) => a + b, 0)
    let t = starts[i]
    chunks.forEach((c, k) => {
      const len = (weights[k] / sum) * span
      cues.push({ start: round(t), end: round(t + len), text: c })
      t += len
    })
  })
  return cues
}

const round = (n: number) => Math.round(n * 1000) / 1000

export function cueAt(cues: Cue[], time: number): Cue | undefined {
  return cues.find((c) => time >= c.start && time < c.end)
}

/** Vertical offset of the caption baseline from the bottom edge, as a fraction of frame height (export and preview). */
export function captionBottom(style: Pick<SubtitleStyle, 'position'>): number {
  return style.position === 'middle' ? 0.3 : 0.08
}

/**
 * libass sizes text by the font's full line height (OS/2 winAscent + winDescent), browsers by the em.
 * These ratios (line height / em, measured from the bundled fonts) let the preview match the MP4 exactly.
 */
export const CAPTION_LINE_RATIO: Record<SubtitleStyle['font'], number> = { Oswald: 1.702, Inter: 1.43 }
