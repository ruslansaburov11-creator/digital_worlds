// Verifies by measuring the exported audio that volume, fade-in/out and SFX placement really reach the MP4.
import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { Database } from '../src/core/db'
import { importMedia } from '../src/core/media'
import { runExport } from '../src/core/export'
import { resolveBinaries } from '../src/core/ffmpeg'
import { newProject, newScene, uid, cameraFromPreset } from '../src/shared/model'
import type { AudioClip } from '../src/shared/types'
import { tmpDir, makePng, makeWav } from './helpers'

function meanDb(file: string, from: number, dur: number, af = 'anull'): number {
  const r = spawnSync(resolveBinaries().ffmpeg, ['-ss', String(from), '-t', String(dur), '-i', file, '-af', `${af},volumedetect`, '-f', 'null', '-'], { encoding: 'utf8' })
  return Number(/mean_volume: (-?[\d.]+) dB/.exec(r.stderr)?.[1] ?? -91)
}

async function render(musicVolume: number) {
  const db = new Database(tmpDir())
  const src = tmpDir()
  makePng(path.join(src, 'i.png'))
  makeWav(path.join(src, 'music.wav'), 10, 300)   // low tone
  makeWav(path.join(src, 'sfx.wav'), 0.5, 3000)   // high tone, easy to isolate
  const p = newProject('mix', 'youtube-long')
  p.exportSettings.quality = 'draft'
  const dir = db.projectDir(p.id)
  const img = await importMedia(dir, path.join(src, 'i.png'), 'image')
  const music = await importMedia(dir, path.join(src, 'music.wav'), 'audio')
  const sfx = await importMedia(dir, path.join(src, 'sfx.wav'), 'audio')
  p.assets.push(img, music, sfx)
  const s1 = newScene({ duration: 3, mediaSource: 'local', mediaAssetId: img.id, camera: cameraFromPreset('static') })
  const s2 = newScene({ duration: 5, mediaSource: 'local', mediaAssetId: img.id, transition: { type: 'none', duration: 0 } })
  p.scenes.push(s1, s2)
  const c = (x: Partial<AudioClip>): AudioClip => ({ id: uid(), kind: 'music', assetId: music.id, start: 0, trimStart: 0, duration: 8, volume: musicVolume, fadeIn: 2, fadeOut: 2, loop: false, ...x })
  // SFX anchored to scene 2 at +1.0 s  → absolute 4.0 s
  p.audioClips.push(c({}), c({ kind: 'sfx', assetId: sfx.id, anchorSceneId: s2.id, start: 1, duration: 0.5, volume: 1, fadeIn: 0, fadeOut: 0 }))
  const out = path.join(tmpDir(), 'mix.mp4')
  const r = await runExport(p, dir, out, () => {}).promise
  assert.equal(r.phase, 'done', r.message ?? '')
  db.close()
  return out
}

test('fade-in, fade-out, volume and SFX position are audible in the exported MP4', async () => {
  const loud = await render(1)
  const start = meanDb(loud, 0, 0.3), mid = meanDb(loud, 2.5, 1), end = meanDb(loud, 7.7, 0.3)
  assert.ok(mid - start > 10, `fade-in: start ${start} dB vs middle ${mid} dB`)
  assert.ok(mid - end > 10, `fade-out: end ${end} dB vs middle ${mid} dB`)
  // SFX: high-pass isolates the 3 kHz tone; it must be present at 4.0–4.5 s and absent elsewhere
  const hp = 'highpass=f=2000,highpass=f=2000'
  const sfxAt = meanDb(loud, 4.05, 0.4, hp), sfxBefore = meanDb(loud, 2.5, 1, hp), sfxAfter = meanDb(loud, 5.0, 1, hp)
  assert.ok(sfxAt - sfxBefore > 20 && sfxAt - sfxAfter > 20, `SFX at 4s: ${sfxAt} dB, before ${sfxBefore}, after ${sfxAfter}`)
  // volume: 25% ≈ -12 dB
  const quiet = await render(0.25)
  const diff = mid - meanDb(quiet, 2.5, 1)
  assert.ok(diff > 10 && diff < 14, `volume 100%→25% difference ${diff} dB (expected ≈12)`)
})
