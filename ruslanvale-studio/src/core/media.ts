import fs from 'node:fs'
import path from 'node:path'
import type { MediaAsset, MediaKind } from '../shared/types'
import { uid } from '../shared/model'
import { probe } from './ffmpeg'

const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.gif', '.tif', '.tiff'])
const VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v', '.mkv', '.webm', '.avi'])
const AUDIO_EXT = new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac'])

export const FILTERS: Record<MediaKind, string[]> = {
  image: [...IMAGE_EXT].map((e) => e.slice(1)),
  video: [...VIDEO_EXT].map((e) => e.slice(1)),
  audio: [...AUDIO_EXT].map((e) => e.slice(1))
}

export function kindOf(file: string): MediaKind | null {
  const e = path.extname(file).toLowerCase()
  if (IMAGE_EXT.has(e)) return 'image'
  if (VIDEO_EXT.has(e)) return 'video'
  if (AUDIO_EXT.has(e)) return 'audio'
  return null
}

/** Copies a user file into the project's assets folder (project stays portable) and probes it. */
export async function importMedia(projectDir: string, src: string, expect?: MediaKind): Promise<MediaAsset> {
  const kind = kindOf(src)
  if (!kind) throw new Error(`Неподдерживаемый формат файла: ${path.basename(src)}`)
  if (expect && kind !== expect) throw new Error(`Ожидался файл типа «${expect}», получен «${kind}»: ${path.basename(src)}`)
  const info = await probe(src)
  if (kind === 'video' && !info.hasVideo) throw new Error(`В файле нет видеодорожки: ${path.basename(src)}`)
  if (kind === 'audio' && !info.hasAudio) throw new Error(`В файле нет звука: ${path.basename(src)}`)
  const id = uid()
  const ext = path.extname(src).toLowerCase()
  const rel = path.posix.join('assets', `${id}${ext}`)
  fs.mkdirSync(path.join(projectDir, 'assets'), { recursive: true })
  fs.copyFileSync(src, path.join(projectDir, rel))
  return {
    id, kind, name: path.basename(src), file: rel,
    duration: kind === 'image' ? 0 : info.duration,
    width: info.width, height: info.height, hasAudio: info.hasAudio
  }
}

/** Resolves a project-relative asset path and refuses anything that escapes the project folder. */
export function resolveAsset(projectDir: string, rel: string): string {
  const abs = path.resolve(projectDir, rel)
  if (!abs.startsWith(path.resolve(projectDir) + path.sep)) throw new Error('Недопустимый путь к файлу')
  return abs
}
