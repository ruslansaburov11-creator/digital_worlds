import { spawn, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'

const nodeRequire = createRequire(import.meta.url)

function unpacked(p: string): string {
  // Binaries inside an .asar archive cannot be executed; electron-builder unpacks them.
  return p.replace('app.asar' + (process.platform === 'win32' ? '\\' : '/'), 'app.asar.unpacked' + (process.platform === 'win32' ? '\\' : '/'))
}

/**
 * 'slow' = still running when the timeout hit. On macOS the very first run of a freshly installed binary
 * is scanned by Gatekeeper/XProtect and can take many seconds; that is not a missing FFmpeg.
 */
function check(bin: string): 'ok' | 'slow' | 'fail' {
  try {
    const r = spawnSync(bin, ['-version'], { timeout: 60000 })
    if (r.status === 0) return 'ok'
    if (r.error && (r.error as NodeJS.ErrnoException).code === 'ETIMEDOUT') return 'slow'
    return 'fail'
  } catch {
    return 'fail'
  }
}

/** A file path that exists is accepted if it runs or is merely slow on first start; bare names must run. */
function usable(c: string): boolean {
  const isPath = c.includes('/') || c.includes('\\')
  if (isPath && !fs.existsSync(c)) return false
  const r = check(c)
  return r === 'ok' || (isPath && r === 'slow')
}

let cache: { ffmpeg: string; ffprobe: string } | null = null

/** Bundled static binaries first (ffmpeg-static / ffprobe-static), then system PATH. */
export function resolveBinaries(): { ffmpeg: string; ffprobe: string } {
  if (cache) return cache
  const candidatesF: string[] = []
  const candidatesP: string[] = []
  if (process.env.RV_FFMPEG) candidatesF.push(process.env.RV_FFMPEG)
  if (process.env.RV_FFPROBE) candidatesP.push(process.env.RV_FFPROBE)
  try {
    const p = nodeRequire('ffmpeg-static') as string | null
    if (p) candidatesF.push(unpacked(p))
  } catch { /* not installed */ }
  try {
    const p = nodeRequire('ffprobe-static')?.path as string | undefined
    if (p) candidatesP.push(unpacked(p))
  } catch { /* not installed */ }
  candidatesF.push('ffmpeg', '/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg')
  candidatesP.push('ffprobe', '/opt/homebrew/bin/ffprobe', '/usr/local/bin/ffprobe')
  const ffmpeg = candidatesF.find(usable)
  const ffprobe = candidatesP.find(usable)
  if (!ffmpeg || !ffprobe) throw new Error('FFmpeg/ffprobe не найдены. Переустановите приложение или установите FFmpeg (brew install ffmpeg).')
  cache = { ffmpeg, ffprobe }
  return cache
}

export function ffmpegVersion(): string {
  const { ffmpeg } = resolveBinaries()
  const out = spawnSync(ffmpeg, ['-version'], { encoding: 'utf8' }).stdout
  return out.split('\n')[0] ?? 'ffmpeg'
}

export interface ProbeResult {
  duration: number
  width?: number
  height?: number
  hasVideo: boolean
  hasAudio: boolean
  videoCodec?: string
}

export function probe(file: string): Promise<ProbeResult> {
  const { ffprobe } = resolveBinaries()
  return new Promise((resolve, reject) => {
    const p = spawn(ffprobe, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file])
    let out = ''
    let err = ''
    p.stdout.on('data', (d) => (out += d))
    p.stderr.on('data', (d) => (err += d))
    p.on('error', reject)
    p.on('close', (code) => {
      if (code !== 0) return reject(new Error('Не удалось прочитать файл: ' + err.trim().split('\n').pop()))
      try {
        const j = JSON.parse(out)
        const v = (j.streams ?? []).find((s: any) => s.codec_type === 'video')
        const a = (j.streams ?? []).find((s: any) => s.codec_type === 'audio')
        resolve({
          duration: Number(j.format?.duration ?? v?.duration ?? 0) || 0,
          width: v?.width,
          height: v?.height,
          hasVideo: !!v,
          hasAudio: !!a,
          videoCodec: v?.codec_name
        })
      } catch (e) {
        reject(e)
      }
    })
  })
}

/** Peak envelope (0..1) of an audio file for timeline waveforms. */
export function waveform(file: string, buckets = 400): Promise<number[]> {
  const { ffmpeg } = resolveBinaries()
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpeg, ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', '-'])
    const chunks: Buffer[] = []
    p.stdout.on('data', (d) => chunks.push(d))
    p.on('error', reject)
    p.on('close', () => {
      const buf = Buffer.concat(chunks)
      const n = Math.floor(buf.length / 2)
      if (n === 0) return resolve(new Array(buckets).fill(0))
      const per = Math.max(1, Math.floor(n / buckets))
      const peaks: number[] = []
      for (let b = 0; b < buckets; b++) {
        let max = 0
        const s = b * per
        const e = Math.min(n, s + per)
        for (let i = s; i < e; i++) max = Math.max(max, Math.abs(buf.readInt16LE(i * 2)))
        peaks.push(Math.min(1, max / 32768))
      }
      resolve(peaks)
    })
  })
}
