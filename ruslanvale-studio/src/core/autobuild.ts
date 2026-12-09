// Auto-assembly: turns a folder of numbered files into a ready-to-review project using a niche profile.
//
// Folder convention (all optional except at least one numbered file):
//   01.png | 01.mp4      visual of scene 1        01.mp3 | 01.wav   voice-over of scene 1
//   01.txt               narration / caption text of scene 1
//   music.mp3            background music (any audio named music/музыка/bgm/фон, or the only unnumbered audio)
//   script.txt           narration for all scenes, one paragraph per scene (used when NN.txt is absent)
//   manifest.json        exact order and overrides (see Manifest)
import fs from 'node:fs'
import path from 'node:path'
import type { AudioClip, Camera, CameraPreset, FrameFormat, MediaAsset, Project, Scene } from '../shared/types'
import { cameraFromPreset, newProject, newScene, totalDuration, uid } from '../shared/model'
import type { NicheProfile } from '../shared/profiles'
import { estimateDuration } from './script'
import { kindOf } from './media'

export interface ScannedScene {
  key: string // number from the file name, or manifest position
  visual?: string // absolute paths
  voice?: string
  text?: string
  title?: string
  duration?: number // manifest override
}

export interface FolderScan {
  dir: string
  name: string
  scenes: ScannedScene[]
  music?: string
  manifest: boolean
  warnings: string[]
  ignored: string[]
}

export interface Manifest {
  title?: string
  music?: string
  scenes?: { visual?: string; voice?: string; text?: string; title?: string; duration?: number }[]
}

const NUMBERED = /^(\d{1,4})(?=$|[\s._\-–—)])/
const MUSIC_NAME = /music|музык|bgm|фон|soundtrack/i
const TEXT_EXT = new Set(['.txt', '.md'])
const SCRIPT_NAME = /^(script|сценарий|текст|story|история)\b/i
const MAX_TEXT = 1024 * 1024

function readText(file: string): string {
  if (fs.statSync(file).size > MAX_TEXT) throw new Error(`Текстовый файл больше 1 МБ: ${path.basename(file)}`)
  return fs.readFileSync(file, 'utf8').replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim()
}

/** Resolves a manifest path and refuses anything outside the folder. */
function inside(dir: string, rel: string): string {
  const abs = path.resolve(dir, rel)
  if (!abs.startsWith(path.resolve(dir) + path.sep)) throw new Error(`Путь вне папки сборки: ${rel}`)
  if (!fs.existsSync(abs)) throw new Error(`Файл из manifest.json не найден: ${rel}`)
  return abs
}

function paragraphs(text: string): string[] {
  return text.split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean)
}

export function scanFolder(dir: string): FolderScan {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new Error('Папка не найдена')
  const warnings: string[] = []
  const ignored: string[] = []
  const files = fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))

  // ---- manifest.json: exact order ----
  const manifestName = files.find((f) => f.toLowerCase() === 'manifest.json')
  if (manifestName) {
    let m: Manifest
    try {
      m = JSON.parse(readText(path.join(dir, manifestName)))
    } catch (e) {
      throw new Error('manifest.json не удалось прочитать: ' + (e instanceof Error ? e.message : String(e)))
    }
    if (m.scenes?.length) {
      const scenes = m.scenes.map((s, i): ScannedScene => {
        const sc: ScannedScene = { key: String(i + 1), title: s.title, duration: typeof s.duration === 'number' && s.duration > 0 ? s.duration : undefined }
        if (s.visual) {
          sc.visual = inside(dir, s.visual)
          const k = kindOf(sc.visual)
          if (k !== 'image' && k !== 'video') throw new Error(`manifest.json, сцена ${i + 1}: «${s.visual}» — не изображение и не видео`)
        }
        if (s.voice) {
          sc.voice = inside(dir, s.voice)
          if (kindOf(sc.voice) !== 'audio') throw new Error(`manifest.json, сцена ${i + 1}: «${s.voice}» — не аудиофайл`)
        }
        if (s.text) sc.text = String(s.text).trim()
        return sc
      })
      const music = m.music ? inside(dir, m.music) : undefined
      return { dir, name: m.title?.trim() || path.basename(dir), scenes, music, manifest: true, warnings, ignored }
    }
    warnings.push('В manifest.json нет списка scenes — порядок взят из номеров файлов.')
  }

  // ---- numbered files ----
  const byKey = new Map<string, ScannedScene>()
  const get = (key: string) => {
    const k = String(Number(key))
    if (!byKey.has(k)) byKey.set(k, { key: k })
    return byKey.get(k)!
  }
  const unnumberedAudio: string[] = []
  const unnumberedVisual: string[] = []
  let script: string | undefined
  for (const f of files) {
    if (f === manifestName) continue
    const abs = path.join(dir, f)
    const ext = path.extname(f).toLowerCase()
    const kind = kindOf(f)
    const num = NUMBERED.exec(f)?.[1]
    if (num) {
      const s = get(num)
      if (kind === 'image' || kind === 'video') {
        if (s.visual) warnings.push(`Сцена ${s.key}: несколько изображений/видео — взят «${path.basename(s.visual)}», «${f}» пропущен.`)
        else s.visual = abs
      } else if (kind === 'audio') {
        if (s.voice) warnings.push(`Сцена ${s.key}: несколько аудиофайлов — взят «${path.basename(s.voice)}», «${f}» пропущен.`)
        else s.voice = abs
      } else if (TEXT_EXT.has(ext)) {
        s.text = readText(abs).replace(/\s+/g, ' ')
      } else ignored.push(f)
      continue
    }
    if (kind === 'audio') unnumberedAudio.push(abs)
    else if (kind === 'image' || kind === 'video') unnumberedVisual.push(abs)
    else if (TEXT_EXT.has(ext) && (SCRIPT_NAME.test(f) || !script)) script = readText(abs)
    else ignored.push(f)
  }

  // Music: a clearly named file wins, otherwise the only unnumbered audio file.
  let music = unnumberedAudio.find((f) => MUSIC_NAME.test(path.basename(f)))
  if (!music && unnumberedAudio.length === 1) music = unnumberedAudio[0]
  for (const a of unnumberedAudio) if (a !== music) ignored.push(path.basename(a))

  // No numbered visuals at all → take unnumbered images/videos in name order.
  const scenesHaveVisual = [...byKey.values()].some((s) => s.visual)
  if (!scenesHaveVisual && unnumberedVisual.length) {
    unnumberedVisual.forEach((v, i) => { get(String(i + 1)).visual = v })
    warnings.push('Файлы без номеров — порядок сцен взят по алфавиту. Для точного порядка назовите файлы 01, 02, 03…')
  } else {
    for (const v of unnumberedVisual) ignored.push(path.basename(v))
  }

  const scenes = [...byKey.values()].sort((a, b) => Number(a.key) - Number(b.key))
  // script.txt: one paragraph per scene, used where NN.txt is absent
  if (script) {
    const paras = paragraphs(script)
    if (scenes.length === 0) {
      paras.forEach((p, i) => { get(String(i + 1)).text = p })
      scenes.push(...[...byKey.values()].sort((a, b) => Number(a.key) - Number(b.key)))
    } else {
      if (paras.length !== scenes.length) warnings.push(`В сценарии абзацев: ${paras.length}, сцен: ${scenes.length}. Тексты расставлены по порядку — проверьте субтитры.`)
      scenes.forEach((s, i) => { if (!s.text && paras[i]) s.text = paras[i] })
    }
  }
  scenes.forEach((s) => {
    if (!s.visual) warnings.push(`Сцена ${s.key}: нет изображения/видео — будет чёрный кадр.`)
  })
  if (scenes.length === 0) throw new Error('В папке нет подходящих файлов. Назовите их 01.png, 01.mp3, 02.png… или добавьте script.txt.')
  return { dir, name: path.basename(dir), scenes, music, manifest: false, warnings, ignored }
}

export function cameraFor(preset: CameraPreset, strength: number): Camera {
  const c = cameraFromPreset(preset)
  const z = Math.max(1, strength)
  if (preset === 'zoom-in') return { ...c, zoomEnd: z }
  if (preset === 'zoom-out') return { ...c, zoomStart: z }
  if (preset.startsWith('pan-')) return { ...c, zoomStart: z, zoomEnd: z }
  return c
}

const r1 = (n: number) => Math.round(n * 10) / 10

export interface AssembleOptions {
  name?: string
  format?: FrameFormat
}

/**
 * Builds the project. `importFile` copies a source file into the project and returns its asset
 * (core/media.importMedia in the app); it is injected so the assembly rules stay testable.
 */
export async function assembleProject(
  scan: FolderScan, profile: NicheProfile, opts: AssembleOptions,
  importFile: (projectId: string, abs: string) => Promise<MediaAsset>
): Promise<Project> {
  const p = newProject(opts.name?.trim() || scan.name, profile.videoType, opts.format ?? profile.format)
  p.profileId = profile.id
  const assets = new Map<string, MediaAsset>()
  const imp = async (abs: string) => {
    if (!assets.has(abs)) {
      const a = await importFile(p.id, abs)
      assets.set(abs, a)
      p.assets.push(a)
    }
    return assets.get(abs)!
  }
  let imageIndex = 0
  for (const [i, s] of scan.scenes.entries()) {
    const visual = s.visual ? await imp(s.visual) : undefined
    const voice = s.voice ? await imp(s.voice) : undefined
    const text = s.text ?? ''
    let duration: number
    if (s.duration) duration = s.duration
    else if (voice) duration = voice.duration + profile.voicePadding
    else if (text) duration = Math.min(profile.maxScene, Math.max(profile.minScene, estimateDuration(text, profile.wordsPerMinute, profile.minScene)))
    else if (visual?.kind === 'video') duration = Math.min(profile.maxScene, Math.max(profile.minScene, visual.duration))
    else duration = profile.minScene
    const camera = visual?.kind === 'image'
      ? cameraFor(profile.cameraCycle[imageIndex++ % profile.cameraCycle.length], profile.cameraStrength)
      : cameraFromPreset('static')
    const scene: Scene = newScene({
      title: s.title || (text ? text.split(/\s+/).slice(0, 5).join(' ').replace(/[.,!?…:;]+$/, '') : `Сцена ${i + 1}`),
      duration: Math.max(0.5, r1(duration)),
      narration: text,
      mediaType: visual?.kind === 'video' ? 'video' : 'image',
      mediaSource: visual ? 'local' : 'none',
      mediaAssetId: visual?.id,
      voiceAssetId: voice?.id,
      camera,
      color: { ...profile.color },
      transition: { ...profile.transition }
    })
    p.scenes.push(scene)
  }
  p.script = scan.scenes.map((s) => s.text ?? '').filter(Boolean).join('\n\n')
  if (scan.music) {
    const m = await imp(scan.music)
    const total = totalDuration(p.scenes)
    const clip: AudioClip = {
      id: uid(), kind: 'music', assetId: m.id, start: 0, trimStart: 0, duration: r1(total),
      volume: profile.music.volume, fadeIn: Math.min(profile.music.fadeIn, total / 4), fadeOut: Math.min(profile.music.fadeOut, total / 4),
      loop: m.duration < total
    }
    p.audioClips.push(clip)
  }
  p.subtitles = { ...profile.subtitles, enabled: profile.subtitles.enabled && p.scenes.some((s) => s.narration) }
  return p
}
