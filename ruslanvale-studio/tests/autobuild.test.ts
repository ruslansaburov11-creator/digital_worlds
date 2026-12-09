// Auto-assembly from a folder + burned-in captions, verified on real files and a real FFmpeg render.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { Database } from '../src/core/db'
import { importMedia } from '../src/core/media'
import { assembleProject, scanFolder } from '../src/core/autobuild'
import { runExport } from '../src/core/export'
import { probe, resolveBinaries } from '../src/core/ffmpeg'
import { toAss } from '../src/core/subtitles'
import { buildCues, chunkWords } from '../src/shared/subtitles'
import { getProfile } from '../src/shared/profiles'
import { sceneStarts, totalDuration } from '../src/shared/model'
import { tmpDir, makePng, makeMp4, makeWav, makeMp3 } from './helpers'

const FONTS = path.resolve(import.meta.dirname, '../resources/fonts')

function fixtureFolder() {
  const dir = path.join(tmpDir(), 'Старый дом')
  fs.mkdirSync(dir)
  makePng(path.join(dir, '01.png'))
  makeWav(path.join(dir, '01.wav'), 2)
  makeMp4(path.join(dir, '02 подвал.mp4'), 2)
  makeWav(path.join(dir, '02.wav'), 1.5)
  makePng(path.join(dir, '03.png'))
  makeMp3(path.join(dir, 'music.mp3'), 3)
  fs.writeFileSync(path.join(dir, 'script.txt'), 'Этот дом стоял пустым уже сорок лет.\n\nНо каждую ночь в подвале кто-то включал свет.\n\nИ однажды я решил спуститься туда сам, чтобы узнать правду.\n')
  fs.writeFileSync(path.join(dir, 'notes.pdf'), 'x')
  return dir
}

test('scanFolder: numbered files, script paragraphs, music, ignored files', () => {
  const dir = fixtureFolder()
  const s = scanFolder(dir)
  assert.equal(s.name, 'Старый дом')
  assert.equal(s.scenes.length, 3)
  assert.match(path.basename(s.scenes[0].visual!), /^01\.png$/)
  assert.match(path.basename(s.scenes[1].visual!), /^02 подвал\.mp4$/)
  assert.match(path.basename(s.scenes[1].voice!), /^02\.wav$/)
  assert.equal(s.scenes[2].voice, undefined)
  assert.match(s.scenes[2].text!, /спуститься/)
  assert.match(path.basename(s.music!), /music\.mp3/)
  assert.deepEqual(s.ignored, ['notes.pdf'])
})

test('scanFolder: manifest.json order wins and paths cannot leave the folder', () => {
  const dir = fixtureFolder()
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ title: 'Порядок', scenes: [{ visual: '03.png', text: 'Первая' }, { visual: '01.png', voice: '01.wav' }] }))
  const s = scanFolder(dir)
  assert.equal(s.name, 'Порядок')
  assert.deepEqual(s.scenes.map((x) => path.basename(x.visual!)), ['03.png', '01.png'])
  assert.equal(s.music, undefined)
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ scenes: [{ visual: '../../etc/passwd' }] }))
  assert.throws(() => scanFolder(dir), /вне папки/)
})

test('scanFolder: empty folder gives a clear error', () => {
  assert.throws(() => scanFolder(tmpDir()), /нет подходящих файлов/)
})

test('assembleProject applies the horror profile rules', async () => {
  const dir = fixtureFolder()
  const db = new Database(tmpDir())
  const prof = getProfile('horror')
  const p = await assembleProject(scanFolder(dir), prof, {}, (pid, abs) => importMedia(db.projectDir(pid), abs))
  assert.equal(p.name, 'Старый дом')
  assert.equal(p.format, '16:9')
  assert.equal(p.profileId, 'horror')
  assert.equal(p.scenes.length, 3)
  // voice length + profile padding
  assert.ok(Math.abs(p.scenes[0].duration - (2 + prof.voicePadding)) < 0.11, `s1 ${p.scenes[0].duration}`)
  assert.ok(Math.abs(p.scenes[1].duration - (1.5 + prof.voicePadding)) < 0.11, `s2 ${p.scenes[1].duration}`)
  assert.ok(p.scenes[2].duration >= prof.minScene && p.scenes[2].duration <= prof.maxScene)
  // camera cycles on images only; video stays static
  assert.equal(p.scenes[0].camera.preset, 'zoom-in')
  assert.equal(p.scenes[0].camera.zoomEnd, prof.cameraStrength)
  assert.equal(p.scenes[1].camera.preset, 'static')
  assert.equal(p.scenes[2].camera.preset, 'pan-right')
  assert.deepEqual(p.scenes[0].color, prof.color)
  assert.equal(p.scenes[1].transition.type, 'fadeblack')
  assert.match(p.scenes[1].narration, /подвале/)
  // music spans the whole video and loops because it is shorter
  assert.equal(p.audioClips.length, 1)
  const total = totalDuration(p.scenes)
  assert.ok(Math.abs(p.audioClips[0].duration - total) < 0.11)
  assert.equal(p.audioClips[0].loop, true)
  assert.equal(p.audioClips[0].volume, prof.music.volume)
  assert.equal(p.subtitles.enabled, true)
  assert.equal(p.subtitles.font, 'Oswald')
  // files were copied into the project, the source folder is untouched
  for (const a of p.assets) assert.ok(fs.existsSync(path.join(db.projectDir(p.id), a.file)))
  assert.ok(fs.existsSync(path.join(dir, '01.png')))
})

test('captions: chunking and timing follow the voice-over', async () => {
  assert.deepEqual(chunkWords('один два три четыре пять', 2), ['один два', 'три четыре', 'пять'])
  assert.deepEqual(chunkWords('Стой. Кто там? Я не знаю', 4), ['Стой. Кто там?', 'Я не знаю'])
  const dir = fixtureFolder()
  const db = new Database(tmpDir())
  const p = await assembleProject(scanFolder(dir), getProfile('horror'), {}, (pid, abs) => importMedia(db.projectDir(pid), abs))
  const cues = buildCues(p)
  const starts = sceneStarts(p.scenes)
  const s1 = cues.filter((c) => c.end <= starts[1] + 1e-6)
  assert.ok(s1.length >= 1)
  assert.equal(s1[0].start, 0)
  assert.ok(Math.abs(s1[s1.length - 1].end - 2) < 0.01, 'scene-1 captions end with its 2 s voice-over')
  for (let i = 1; i < cues.length; i++) assert.ok(cues[i].start >= cues[i - 1].end - 1e-6, 'no overlap')
  const ass = toAss(cues, p.subtitles, 1920, 1080)
  assert.match(ass, /PlayResY: 1080/)
  assert.match(ass, /Style: Caption,Oswald,56,/)
  assert.match(ass, /Dialogue: 0,0:00:00\.00,/)
})

/** Counts bright pixels in a horizontal band of a frame (fractions of height from the top). */
function brightPixels(file: string, t: number, top: number, height: number): number {
  const r = spawnSync(resolveBinaries().ffmpeg, ['-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1',
    '-vf', `crop=iw:ih*${height}:0:ih*${top},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 64 << 20 })
  const buf = r.stdout as Buffer
  let n = 0
  for (const v of buf) if (v > 200) n++
  return n
}

async function renderCaptions(profileId: string, enabled: boolean) {
  const db = new Database(tmpDir())
  const dir = path.join(tmpDir(), 'caps')
  fs.mkdirSync(dir)
  makeWav(path.join(dir, '01.wav'), 3)
  fs.writeFileSync(path.join(dir, '01.txt'), 'Тьма пришла тихо')
  // no visual → black frame, so any bright pixels come from the captions
  const p = await assembleProject(scanFolder(dir), getProfile(profileId), {}, (pid, abs) => importMedia(db.projectDir(pid), abs))
  p.exportSettings.quality = 'draft'
  p.subtitles.enabled = enabled
  const out = path.join(tmpDir(), `${profileId}-${enabled}.mp4`)
  const r = await runExport(p, db.projectDir(p.id), out, () => {}, { fontsDir: FONTS }).promise
  assert.equal(r.phase, 'done', r.message ?? '')
  return { out, p }
}

test('export burns captions in: bottom band for horror (16:9)', async () => {
  const on = await renderCaptions('horror', true)
  const off = await renderCaptions('horror', false)
  const info = await probe(on.out)
  assert.equal(info.width, 960)
  assert.ok(brightPixels(on.out, 1, 0.7, 0.3) > 300, 'caption pixels in the bottom band')
  assert.equal(brightPixels(on.out, 1, 0, 0.6), 0, 'nothing in the top of the frame')
  assert.equal(brightPixels(off.out, 1, 0.7, 0.3), 0, 'no captions when disabled')
})

test('export burns captions in: middle band for facts Shorts (9:16)', async () => {
  const on = await renderCaptions('facts', true)
  const info = await probe(on.out)
  assert.equal(info.width, 540)
  assert.equal(info.height, 960)
  // facts captions are yellow; count luma > 200 in the band around 70% of height
  assert.ok(brightPixels(on.out, 1, 0.55, 0.2) > 200, 'caption pixels in the middle-low band')
  assert.equal(brightPixels(on.out, 1, 0.85, 0.15), 0, 'bottom stays clear for Shorts UI')
})
