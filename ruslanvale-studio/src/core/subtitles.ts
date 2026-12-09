// Renders captions to an ASS file for FFmpeg's libass `subtitles` filter.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { SubtitleFont, SubtitleStyle } from '../shared/types'
import { captionBottom, type Cue } from '../shared/subtitles'

/** Font files bundled in resources/fonts (SIL OFL) and the family names libass matches. */
export const FONT_FILES: Record<SubtitleFont, { file: string; family: string; bold: boolean }> = {
  Oswald: { file: 'Oswald_700Bold.ttf', family: 'Oswald', bold: true },
  Inter: { file: 'Inter_800ExtraBold.ttf', family: 'Inter ExtraBold', bold: false }
}

function assColor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const v = m ? m[1] : 'FFFFFF'
  return `&H00${v.slice(4, 6)}${v.slice(2, 4)}${v.slice(0, 2)}`.toUpperCase()
}

function assTime(t: number): string {
  const cs = Math.max(0, Math.round(t * 100))
  const h = Math.floor(cs / 360000)
  const m = Math.floor((cs % 360000) / 6000)
  const s = Math.floor((cs % 6000) / 100)
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`
}

/** Plain text only: braces would start override tags, backslashes escape sequences. */
function assText(text: string, upper: boolean): string {
  const t = upper ? text.toLocaleUpperCase('ru-RU') : text
  return t.replace(/[{}]/g, '').replace(/\\/g, '/').replace(/\s+/g, ' ').trim()
}

export function toAss(cues: Cue[], style: SubtitleStyle, width: number, height: number): string {
  const font = FONT_FILES[style.font] ?? FONT_FILES.Inter
  const size = Math.round((height * style.size) / 100)
  const outline = Math.max(1, Math.round(size * 0.09))
  const marginV = Math.round(height * captionBottom(style))
  const marginLR = Math.round(width * 0.08)
  const lines = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Caption,${font.family},${size},${assColor(style.color)},${assColor(style.color)},${assColor(style.outline)},&H80000000,${font.bold ? -1 : 0},0,0,0,100,100,0,0,1,${outline},0,2,${marginLR},${marginLR},${marginV},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'
  ]
  for (const c of cues) {
    const text = assText(c.text, style.uppercase)
    if (text && c.end > c.start) lines.push(`Dialogue: 0,${assTime(c.start)},${assTime(c.end)},Caption,,0,0,0,,${text}`)
  }
  return lines.join('\n') + '\n'
}

/** Escapes a path for use inside a quoted filtergraph option value. */
export function filterPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/'/g, "'\\''").replace(/:/g, '\\:')
}

/**
 * Writes the ASS file plus the needed font into a fresh temp folder (no spaces or quotes in the path,
 * so the filtergraph stays simple). Returns the folder; the caller removes it after the render.
 */
export function writeSubtitleBundle(ass: string, style: SubtitleStyle, fontsDir: string): { dir: string; assPath: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rv-subs-'))
  const assPath = path.join(dir, 'captions.ass')
  fs.writeFileSync(assPath, ass, 'utf8')
  const font = FONT_FILES[style.font] ?? FONT_FILES.Inter
  const src = path.join(fontsDir, font.file)
  if (!fs.existsSync(src)) throw new Error(`Шрифт субтитров не найден: ${font.file}`)
  fs.copyFileSync(src, path.join(dir, font.file))
  return { dir, assPath }
}
