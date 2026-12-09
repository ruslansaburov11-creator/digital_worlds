import { spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import type { ExportProgress, Project, Scene } from '../shared/types'
import { clipStart, effectiveTransition, findAsset, frameSize, sceneStarts, totalDuration } from '../shared/model'
import { resolveBinaries } from './ffmpeg'
import { resolveAsset } from './media'
import { buildCues } from '../shared/subtitles'
import { filterPath, toAss, writeSubtitleBundle } from './subtitles'

const FPS = 30
const f = (n: number, d = 4) => String(Number(n.toFixed(d)))

export interface ExportPlan {
  args: string[]
  duration: number
  width: number
  height: number
  warnings: string[]
}

/** zoompan expression for a camera move over N frames. `on` = output frame index. */
function zoomExpr(s: Scene, frames: number) {
  const c = s.camera
  const n = Math.max(1, frames - 1)
  const z = `${f(c.zoomStart)}+(${f(c.zoomEnd - c.zoomStart)})*on/${n}`
  const fx = `(${f(c.fxStart)}+(${f(c.fxEnd - c.fxStart)})*on/${n})`
  const fy = `(${f(c.fyStart)}+(${f(c.fyEnd - c.fyStart)})*on/${n})`
  return { z: `'${z}'`, x: `'(iw-iw/zoom)*${fx}'`, y: `'(ih-ih/zoom)*${fy}'` }
}

function isMoving(s: Scene): boolean {
  const c = s.camera
  return c.zoomStart !== 1 || c.zoomEnd !== 1 || c.fxStart !== c.fxEnd || c.fyStart !== c.fyEnd
}

function colorFilter(s: Scene): string | null {
  const { brightness, contrast, saturation } = s.color
  if (brightness === 0 && contrast === 1 && saturation === 1) return null
  return `eq=brightness=${f(brightness)}:contrast=${f(contrast)}:saturation=${f(saturation)}`
}

/**
 * Builds the complete ffmpeg command for a project.
 *
 * Timing model (kept in sync with the editor/preview):
 *  - Scene i starts at the sum of previous durations (transitions never shift audio sync).
 *  - A transition INTO scene i cross-fades during the first t seconds of scene i; to make that possible the
 *    previous scene's clip is rendered t seconds longer (its tail) and overlapped via xfade/concat.
 */
export interface PlanOptions {
  /** ASS captions file + folder with its font (see core/subtitles). */
  subtitles?: { assPath: string; fontsDir: string }
}

export function buildExportPlan(project: Project, projectDir: string, outFile: string, opts: PlanOptions = {}): ExportPlan {
  const warnings: string[] = []
  const scenes = project.scenes
  if (scenes.length === 0) throw new Error('В проекте нет сцен — нечего экспортировать.')
  const { width: W, height: H } = frameSize(project.format, project.exportSettings.quality)
  const total = totalDuration(scenes)
  const starts = sceneStarts(scenes)
  const args: string[] = ['-hide_banner', '-nostdin', '-y', '-progress', 'pipe:1', '-nostats']
  const filters: string[] = []
  let inputIndex = 0

  // ---- video inputs ----
  const sceneLabels: string[] = []
  scenes.forEach((s, i) => {
    const tail = i + 1 < scenes.length ? effectiveTransition(scenes, i + 1) : 0
    const dur = s.duration + tail
    const frames = Math.round(dur * FPS)
    const asset = s.mediaSource === 'local' ? findAsset(project, s.mediaAssetId) : undefined
    const label = `v${i}`
    const chain: string[] = []
    const cf = colorFilter(s)
    const abs = asset && asset.kind !== 'audio' ? resolveAsset(projectDir, asset.file) : null
    if (abs && !fs.existsSync(abs)) {
      warnings.push(`Сцена ${i + 1}: файл «${asset!.name}» не найден — использован чёрный кадр.`)
    }
    if (abs && fs.existsSync(abs) && asset!.kind === 'image') {
      args.push('-loop', '1', '-framerate', String(FPS), '-t', f(dur), '-i', abs)
      // Upscale 2x before zoompan to avoid sub-pixel jitter
      chain.push(`scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase`, `crop=${W * 2}:${H * 2}`)
      if (isMoving(s)) {
        const e = zoomExpr(s, frames)
        chain.push(`zoompan=z=${e.z}:x=${e.x}:y=${e.y}:d=1:s=${W}x${H}:fps=${FPS}`)
      } else {
        chain.push(`scale=${W}:${H}`)
      }
    } else if (abs && fs.existsSync(abs) && asset!.kind === 'video') {
      args.push('-stream_loop', '-1', '-t', f(dur), '-i', abs)
      chain.push(`fps=${FPS}`, `scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase`, `crop=${W * 2}:${H * 2}`)
      if (isMoving(s)) {
        const e = zoomExpr(s, frames)
        chain.push(`zoompan=z=${e.z}:x=${e.x}:y=${e.y}:d=1:s=${W}x${H}:fps=${FPS}`)
      } else {
        chain.push(`scale=${W}:${H}`)
      }
    } else {
      if (!abs) warnings.push(`Сцена ${i + 1}: медиа не привязано — чёрный кадр.`)
      args.push('-f', 'lavfi', '-t', f(dur), '-i', `color=c=0x0b0b10:s=${W}x${H}:r=${FPS}`)
    }
    if (cf) chain.push(cf)
    chain.push('setsar=1', 'format=yuv420p', 'settb=AVTB', 'setpts=PTS-STARTPTS', `fps=${FPS}`)
    filters.push(`[${inputIndex}:v]${chain.join(',')}[${label}]`)
    sceneLabels.push(label)
    inputIndex++
  })

  // ---- chain scenes with xfade / concat ----
  let cur = sceneLabels[0]
  for (let i = 1; i < scenes.length; i++) {
    const t = effectiveTransition(scenes, i)
    const out = `m${i}`
    if (t <= 0) {
      filters.push(`[${cur}][${sceneLabels[i]}]concat=n=2:v=1:a=0[${out}]`)
    } else {
      const type = scenes[i].transition.type
      filters.push(`[${cur}][${sceneLabels[i]}]xfade=transition=${type}:duration=${f(t)}:offset=${f(starts[i])}[${out}]`)
    }
    cur = out
  }
  const subs = opts.subtitles
    ? `,subtitles=filename='${filterPath(opts.subtitles.assPath)}':fontsdir='${filterPath(opts.subtitles.fontsDir)}'`
    : ''
  filters.push(`[${cur}]trim=duration=${f(total)},setpts=PTS-STARTPTS${subs}[vout]`)

  // ---- audio ----
  const audioLabels: string[] = []
  const addAudio = (file: string, chain: string[], delaySec: number) => {
    args.push('-i', file)
    const label = `a${audioLabels.length}`
    const ms = Math.max(0, Math.round(delaySec * 1000))
    filters.push(`[${inputIndex}:a]${chain.concat(`adelay=${ms}:all=1`).join(',')}[${label}]`)
    audioLabels.push(label)
    inputIndex++
  }
  scenes.forEach((s, i) => {
    const a = findAsset(project, s.voiceAssetId)
    if (!a || a.kind !== 'audio') return
    const abs = resolveAsset(projectDir, a.file)
    if (!fs.existsSync(abs)) return void warnings.push(`Сцена ${i + 1}: файл озвучки «${a.name}» не найден.`)
    if (a.duration > s.duration + 0.05) warnings.push(`Сцена ${i + 1}: озвучка (${a.duration.toFixed(1)} с) длиннее сцены (${s.duration.toFixed(1)} с) и будет обрезана.`)
    const fade = Math.min(0.03, s.duration / 4)
    addAudio(abs, [
      `atrim=0:${f(s.duration)}`, 'asetpts=PTS-STARTPTS', `volume=${f(s.voiceVolume)}`,
      `afade=t=out:st=${f(Math.max(0, Math.min(a.duration, s.duration) - fade))}:d=${f(fade)}`
    ], starts[i])
  })
  for (const c of project.audioClips) {
    const a = findAsset(project, c.assetId)
    if (!a || a.kind !== 'audio') continue
    const abs = resolveAsset(projectDir, a.file)
    if (!fs.existsSync(abs)) {
      warnings.push(`Файл «${a.name}» не найден — пропущен.`)
      continue
    }
    const start = clipStart(c, scenes)
    if (start >= total) {
      warnings.push(`«${a.name}» начинается после конца видео — пропущен.`)
      continue
    }
    const dur = Math.max(0.05, Math.min(c.duration, total - start))
    const chain: string[] = []
    if (c.loop) chain.push('aloop=loop=-1:size=2147483647')
    chain.push(`atrim=${f(c.trimStart)}:${f(c.trimStart + dur)}`, 'asetpts=PTS-STARTPTS', `volume=${f(c.volume)}`)
    if (c.fadeIn > 0) chain.push(`afade=t=in:st=0:d=${f(Math.min(c.fadeIn, dur))}`)
    if (c.fadeOut > 0) {
      const fo = Math.min(c.fadeOut, dur)
      chain.push(`afade=t=out:st=${f(dur - fo)}:d=${f(fo)}`)
    }
    addAudio(abs, chain, start)
  }
  if (audioLabels.length === 0) {
    args.push('-f', 'lavfi', '-t', f(total), '-i', 'anullsrc=r=48000:cl=stereo')
    filters.push(`[${inputIndex}:a]anull[aout]`)
    inputIndex++
  } else {
    const ins = audioLabels.map((l) => `[${l}]`).join('')
    filters.push(`${ins}amix=inputs=${audioLabels.length}:normalize=0:duration=longest,alimiter=limit=0.95,aresample=48000,apad=whole_dur=${f(total)},atrim=0:${f(total)}[aout]`)
  }

  const q = project.exportSettings.quality
  const crf = q === 'high' ? '17' : q === 'standard' ? '20' : '26'
  const preset = q === 'draft' ? 'veryfast' : q === 'high' ? 'slow' : 'medium'
  args.push(
    '-filter_complex', filters.join(';\n'),
    '-map', '[vout]', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', preset, '-crf', crf, '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    '-movflags', '+faststart', '-t', f(total), outFile
  )
  return { args, duration: total, width: W, height: H, warnings }
}

export interface ExportHandle {
  promise: Promise<ExportProgress>
  cancel: () => void
}

export interface RunOptions {
  /** Folder with the bundled caption fonts (resources/fonts). Required when the project has subtitles enabled. */
  fontsDir?: string
}

export function runExport(
  project: Project, projectDir: string, outFile: string, onProgress: (p: ExportProgress) => void, opts: RunOptions = {}
): ExportHandle {
  const { ffmpeg } = resolveBinaries()
  let child: ChildProcess | null = null
  let cancelled = false
  const promise = (async (): Promise<ExportProgress> => {
    onProgress({ phase: 'preparing', percent: 0, message: 'Подготовка…' })
    let subsDir: string | undefined
    let planOpts: PlanOptions = {}
    const cues = project.subtitles?.enabled ? buildCues(project) : []
    if (cues.length) {
      if (!opts.fontsDir) throw new Error('Не найдена папка шрифтов для субтитров.')
      const { width, height } = frameSize(project.format, project.exportSettings.quality)
      const b = writeSubtitleBundle(toAss(cues, project.subtitles, width, height), project.subtitles, opts.fontsDir)
      subsDir = b.dir
      planOpts = { subtitles: { assPath: b.assPath, fontsDir: b.dir } }
    }
    const cleanup = () => { if (subsDir) fs.rmSync(subsDir, { recursive: true, force: true }) }
    let plan: ExportPlan
    try {
      plan = buildExportPlan(project, projectDir, outFile, planOpts)
    } catch (e) {
      cleanup()
      throw e
    }
    fs.mkdirSync(path.dirname(outFile), { recursive: true })
    // Write to a temp name and rename on success, so an old file is never left half-overwritten.
    const tmp = outFile + '.part.mp4'
    const args = plan.args.slice(0, -1).concat(tmp)
    return new Promise<ExportProgress>((resolve) => {
      let stderr = ''
      child = spawn(ffmpeg, args)
      let buf = ''
      child.stdout!.on('data', (d: Buffer) => {
        buf += d.toString()
        const lines = buf.split('\n')
        buf = lines.pop() ?? ''
        for (const line of lines) {
          const m = /^out_time_(?:us|ms)=(\d+)/.exec(line)
          if (m) {
            const sec = Number(m[1]) / 1e6
            onProgress({ phase: 'encoding', percent: Math.min(99, (sec / plan.duration) * 100), message: `Кодирование: ${sec.toFixed(1)} / ${plan.duration.toFixed(1)} с` })
          }
        }
      })
      child.stderr!.on('data', (d: Buffer) => { stderr = (stderr + d.toString()).slice(-4000) })
      child.on('error', (e) => { cleanup(); resolve({ phase: 'error', percent: 0, message: String(e) }) })
      child.on('close', (code) => {
        cleanup()
        if (cancelled) {
          fs.rmSync(tmp, { force: true })
          const r: ExportProgress = { phase: 'cancelled', percent: 0, message: 'Экспорт отменён' }
          onProgress(r)
          return resolve(r)
        }
        if (code === 0) {
          fs.renameSync(tmp, outFile)
          const r: ExportProgress = { phase: 'done', percent: 100, message: plan.warnings.join('\n') || 'Готово', outputPath: outFile }
          onProgress(r)
          resolve(r)
        } else {
          fs.rmSync(tmp, { force: true })
          const r: ExportProgress = { phase: 'error', percent: 0, message: `FFmpeg завершился с кодом ${code}.\n${stderr.split('\n').filter((l) => /error|invalid|fail|no such|unable|unknown|cannot/i.test(l)).slice(0, 6).join('\n')}` }
          onProgress(r)
          resolve(r)
        }
      })
    })
  })().catch((e): ExportProgress => {
    const r: ExportProgress = { phase: 'error', percent: 0, message: e instanceof Error ? e.message : String(e) }
    onProgress(r)
    return r
  })
  return { promise, cancel: () => { cancelled = true; child?.kill('SIGKILL') } }
}
