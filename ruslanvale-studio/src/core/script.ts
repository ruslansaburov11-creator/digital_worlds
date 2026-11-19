import type { Scene } from '../shared/types'
import { newScene } from '../shared/model'

export interface SplitOptions {
  /** Max words per scene before a long paragraph is split on sentence boundaries. */
  maxWords?: number
  /** Narration speed used to estimate scene length. */
  wordsPerMinute?: number
  minDuration?: number
}

const HEADING = /^\s*(?:#{1,6}\s+|\[?\s*(?:сцена|scene|кадр|shot)\s*\d*\s*[:.\-–—)\]]*\s*\]?\s*)/i

export function countWords(text: string): number {
  return (text.match(/[\p{L}\p{N}'’-]+/gu) ?? []).length
}

export function estimateDuration(text: string, wpm = 140, min = 2): number {
  const words = countWords(text)
  return Math.max(min, Math.round((words / wpm) * 60 * 2) / 2)
}

function splitSentences(text: string): string[] {
  const parts = text.match(/[^.!?…]+[.!?…]+["'»”)]*\s*|[^.!?…]+$/g)
  return (parts ?? [text]).map((s) => s.trim()).filter(Boolean)
}

/**
 * Splits a script into scene drafts.
 * Rules: explicit headings ("Сцена 2", "Scene 2", "## ...") start a new scene; otherwise blank lines
 * separate scenes; paragraphs longer than maxWords are split on sentence boundaries.
 */
export function splitScript(text: string, opts: SplitOptions = {}): Scene[] {
  const maxWords = opts.maxWords ?? 45
  const wpm = opts.wordsPerMinute ?? 140
  const minDuration = opts.minDuration ?? 2
  const norm = text.replace(/\r\n?/g, '\n').trim()
  if (!norm) return []

  const blocks: { title: string; body: string }[] = []
  let cur: { title: string; lines: string[] } | null = null
  const flush = () => {
    if (cur) {
      const body = cur.lines.join(' ').replace(/\s+/g, ' ').trim()
      if (body || cur.title) blocks.push({ title: cur.title, body })
    }
    cur = null
  }
  const isHead = (l: string) => HEADING.test(l) && l.trim().length < 120
  const hasHeadings = norm.split('\n').some(isHead)
  for (const line of norm.split('\n')) {
    if (hasHeadings && isHead(line)) {
      flush()
      cur = { title: line.replace(HEADING, '').trim(), lines: [] }
    } else if (!line.trim()) {
      if (!hasHeadings) flush()
    } else {
      if (!cur) cur = { title: '', lines: [] }
      cur.lines.push(line.trim())
    }
  }
  flush()

  const scenes: Scene[] = []
  for (const b of blocks) {
    let chunk: string[] = []
    let words = 0
    const emit = (title: string) => {
      const narration = chunk.join(' ').trim()
      chunk = []
      words = 0
      if (!narration && !title) return
      scenes.push(newScene({ title, narration, duration: estimateDuration(narration, wpm, minDuration) }))
    }
    let first = true
    for (const s of splitSentences(b.body)) {
      const w = countWords(s)
      if (words > 0 && words + w > maxWords) {
        emit(first ? b.title : '')
        first = false
      }
      chunk.push(s)
      words += w
    }
    emit(first ? b.title : '')
  }
  scenes.forEach((s, i) => {
    if (!s.title) s.title = `Сцена ${i + 1}`
  })
  return scenes
}
