import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { Database } from '../src/core/db'
import { importMedia } from '../src/core/media'
import { runExport } from '../src/core/export'
import { probe } from '../src/core/ffmpeg'
import { cameraFromPreset, newProject, newScene, uid } from '../src/shared/model'
import type { AudioClip, Project } from '../src/shared/types'
import { spawnSync } from 'node:child_process'
import { resolveBinaries } from '../src/core/ffmpeg'
import { tmpDir, makePng, makeMp4, makeWav, makeMp3 } from './helpers'

async function build(format: '16:9' | '9:16', quality: 'draft' | 'standard' | 'high') {
  const db = new Database(tmpDir())
  const src = tmpDir()
  makePng(path.join(src, 'img.png'))
  makeMp4(path.join(src, 'clip.mp4'), 2)
  makeWav(path.join(src, 'voice.wav'), 2)
  makeMp3(path.join(src, 'music.mp3'), 6)
  makeWav(path.join(src, 'sfx.wav'), 1, 900)
  const p: Project = newProject('E2E', 'youtube-long', format)
  p.exportSettings.quality = quality
  const dir = db.projectDir(p.id)
  const img = await importMedia(dir, path.join(src, 'img.png'), 'image')
  const vid = await importMedia(dir, path.join(src, 'clip.mp4'), 'video')
  const voice = await importMedia(dir, path.join(src, 'voice.wav'), 'audio')
  const music = await importMedia(dir, path.join(src, 'music.mp3'), 'audio')
  const sfx = await importMedia(dir, path.join(src, 'sfx.wav'), 'audio')
  p.assets.push(img, vid, voice, music, sfx)
  const s1 = newScene({ duration: 3, mediaSource: 'local', mediaType: 'image', mediaAssetId: img.id, voiceAssetId: voice.id, camera: cameraFromPreset('zoom-in') })
  const s2 = newScene({ duration: 3, mediaSource: 'local', mediaType: 'video', mediaAssetId: vid.id, camera: cameraFromPreset('pan-left'), transition: { type: 'fade', duration: 0.5 }, color: { brightness: 0.05, contrast: 1.1, saturation: 1.2 } })
  const s3 = newScene({ duration: 2, mediaSource: 'none', transition: { type: 'none', duration: 0 } })
  p.scenes.push(s1, s2, s3)
  const clip = (kind: 'music' | 'sfx', assetId: string, extra: Partial<AudioClip>): AudioClip => ({ id: uid(), kind, assetId, start: 0, trimStart: 0, duration: 5, volume: 0.5, fadeIn: 0.5, fadeOut: 0.5, loop: false, ...extra })
  p.audioClips.push(clip('music', music.id, { duration: 8 }), clip('sfx', sfx.id, { anchorSceneId: s2.id, start: 0.5, duration: 1, volume: 1, fadeIn: 0, fadeOut: 0 }))
  db.saveProject(p)
  return { db, p, dir }
}

test('real MP4 export 1920x1080, 30fps, with video+image+voice+music+sfx', async () => {
  const { db, p, dir } = await build('16:9', 'standard')
  const out = path.join(tmpDir(), 'out.mp4')
  const last: number[] = []
  const h = runExport(p, dir, out, (pr) => last.push(pr.percent))
  const res = await h.promise
  assert.equal(res.phase, 'done', res.message ?? '')
  const info = await probe(out)
  assert.equal(info.width, 1920)
  assert.equal(info.height, 1080)
  assert.equal(info.hasAudio, true)
  assert.ok(Math.abs(info.duration - 8) < 0.15, `duration ${info.duration}`)
  assert.ok(last.some((x) => x > 0 && x < 100), 'progress reported')
  // audio must be audible (voice 0-2s, music 0-8s, sfx at 3.5s), not silence
  const vd = spawnSync(resolveBinaries().ffmpeg, ['-i', out, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr
  const mean = Number(/mean_volume: (-?[\d.]+) dB/.exec(vd)![1])
  assert.ok(mean > -50, `mean volume ${mean} dB`)
  // later part (after voice ends, only music) must also be audible
  const vd2 = spawnSync(resolveBinaries().ffmpeg, ['-ss', '5', '-i', out, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr
  assert.ok(Number(/mean_volume: (-?[\d.]+) dB/.exec(vd2)![1]) > -50, 'music audible at the end')
  if (process.env.RV_KEEP_OUT) (await import('node:fs')).copyFileSync(out, process.env.RV_KEEP_OUT)
  db.close()
})

test('real MP4 export 1080x1920 (vertical)', async () => {
  const { db, p, dir } = await build('9:16', 'standard')
  const out = path.join(tmpDir(), 'v.mp4')
  const res = await runExport(p, dir, out, () => {}).promise
  assert.equal(res.phase, 'done', res.message ?? '')
  const info = await probe(out)
  assert.equal(info.width, 1080)
  assert.equal(info.height, 1920)
  db.close()
})

test('export without any audio still yields an audio track; empty project is rejected', async () => {
  const p = newProject('x', 'tiktok')
  p.scenes.push(newScene({ duration: 2 }))
  const out = path.join(tmpDir(), 'n.mp4')
  const res = await runExport(p, tmpDir(), out, () => {}).promise
  assert.equal(res.phase, 'done', res.message ?? '')
  assert.equal((await probe(out)).hasAudio, true)
  const empty = await runExport(newProject('e', 'tiktok'), tmpDir(), path.join(tmpDir(), 'e.mp4'), () => {}).promise
  assert.equal(empty.phase, 'error')
})

test('cancel stops export and leaves no partial file', async () => {
  const { db, p, dir } = await build('16:9', 'high')
  const out = path.join(tmpDir(), 'c.mp4')
  const h = runExport(p, dir, out, () => {})
  setTimeout(() => h.cancel(), 300)
  const res = await h.promise
  assert.equal(res.phase, 'cancelled')
  const fs = await import('node:fs')
  assert.ok(!fs.existsSync(out) && !fs.existsSync(out + '.part.mp4'))
  db.close()
})
