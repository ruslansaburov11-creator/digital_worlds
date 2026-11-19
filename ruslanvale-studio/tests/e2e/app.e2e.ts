/**
 * Full acceptance run against the REAL Electron app (not the browser stub):
 * create project → import script → scenes → images/video → voice → music/SFX → preview → export MP4 → restart → continue.
 * Native file dialogs are replaced in the main process with canned answers; everything else is real UI + real IPC + real FFmpeg.
 * Run:  xvfb-run -a npm run e2e
 */
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { probe } from '../../src/core/ffmpeg'
import { tmpDir, makePng, makeMp4, makeWav, makeMp3 } from '../helpers'

const require = createRequire(import.meta.url)
const { _electron } = require('playwright')
const electronPath: string = require('electron')

const root = path.resolve(import.meta.dirname, '../..')
const work = tmpDir('rv-e2e-')
const userData = path.join(work, 'userdata')
const shots = process.env.RV_SHOTS ?? path.join(work, 'shots')
fs.mkdirSync(shots, { recursive: true })

const fx = path.join(work, 'fx'); fs.mkdirSync(fx)
makePng(path.join(fx, 'img1.png')); makePng(path.join(fx, 'img2.png'))
makeMp4(path.join(fx, 'clip.mp4'), 3)
makeWav(path.join(fx, 'voice1.wav'), 2.5); makeWav(path.join(fx, 'voice2.wav'), 3, 330)
makeMp3(path.join(fx, 'music.mp3'), 12); makeWav(path.join(fx, 'boom.wav'), 1, 90)
fs.writeFileSync(path.join(fx, 'script.txt'), 'Сцена 1: Лес\nТёмный лес встретил путников тишиной.\n\nСцена 2: Дом\nВ глубине леса стоял старый дом. Окна его светились.\n\nСцена 3: Дверь\nДверь открылась сама.')
const out = path.join(work, 'result.mp4')

async function launch() {
  const app = await _electron.launch({ executablePath: electronPath, args: [root, '--no-sandbox', `--user-data-dir=${userData}`], cwd: root })
  const page = await app.firstWindow()
  page.on('dialog', (d: any) => d.accept())
  page.on('pageerror', (e: Error) => { console.error('PAGE ERROR', e); errors.push(String(e)) })
  await page.setViewportSize({ width: 1500, height: 920 })
  return { app, page }
}
const errors: string[] = []
const stubOpen = (app: any, files: string[]) => app.evaluate(({ dialog }: any, f: string[]) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: f }) }, files)
const ok = (m: string) => console.log('✔', m)

let { app, page } = await launch()
await page.waitForSelector('[data-testid=new-project]')
await page.screenshot({ path: path.join(shots, '01-dashboard.png') })

// 2. create project
await page.click('[data-testid=new-project]')
await page.fill('[data-testid=project-name]', 'E2E Horror')
await page.click('[data-testid=create-project]')
await page.waitForSelector('[data-testid=script-text]')
ok('2. проект создан')

// 3. import script
await stubOpen(app, [path.join(fx, 'script.txt')])
await page.click('[data-testid=import-script]')
await page.waitForFunction(() => (document.querySelector('[data-testid=script-text]') as HTMLTextAreaElement).value.includes('Тёмный лес'))
await page.click('[data-testid=split-replace]')
await page.waitForSelector('[data-testid=scene-card]')
assert.equal(await page.locator('[data-testid=scene-card]').count(), 3)
ok('3-4. сценарий импортирован, создано 3 сцены')

// scene editing: add + delete + reorder
await page.click('[data-testid=add-scene]')
assert.equal(await page.locator('[data-testid=scene-card]').count(), 4)
await page.locator('[data-testid=delete-scene]').last().click()
assert.equal(await page.locator('[data-testid=scene-card]').count(), 3)
await page.locator('[data-testid=scene-card]').nth(2).locator('button[title="Выше"]').click()
assert.equal(await page.locator('[data-testid=scene-title]').nth(1).inputValue(), 'Дверь')
await page.locator('[data-testid=scene-card]').nth(2).locator('button[title="Выше"]').click() // restore order: Лес, Дом, Дверь
assert.equal(await page.locator('[data-testid=scene-title]').nth(1).inputValue(), 'Дом')
ok('4. добавление/удаление/смена порядка сцен')

// 5. visuals
await page.click('[data-testid=nav-visual]')
await stubOpen(app, [path.join(fx, 'img1.png'), path.join(fx, 'img2.png')])
await page.click('[data-testid=import-images]')
await page.waitForFunction(() => document.querySelectorAll('[data-testid=asset]').length === 2)
await stubOpen(app, [path.join(fx, 'clip.mp4')])
await page.click('[data-testid=import-videos]')
await page.waitForFunction(() => document.querySelectorAll('[data-testid=asset]').length === 3)
for (let i = 0; i < 3; i++) {
  await page.locator('[data-testid=visual-scene]').nth(i).click()
  await page.locator('[data-testid=asset]').nth(i).click()
}
await page.screenshot({ path: path.join(shots, '02-visual.png') })
ok('5. изображения и видео импортированы и привязаны к сценам')

// 6. voice
await page.click('[data-testid=nav-voice]')
await stubOpen(app, [path.join(fx, 'voice1.wav'), path.join(fx, 'voice2.wav')])
await page.click('[data-testid=import-voice]')
await page.waitForFunction(() => document.querySelectorAll('[data-testid=voice-select] option').length >= 2 * 3)
await page.locator('[data-testid=voice-select]').nth(0).selectOption({ index: 1 })
await page.locator('[data-testid=voice-select]').nth(1).selectOption({ index: 2 })
await page.locator('[data-testid=fit-voice]').first().click()
ok('6. озвучка импортирована и привязана')

// 7. music + sfx
await page.click('[data-testid=nav-sound]')
await stubOpen(app, [path.join(fx, 'music.mp3'), path.join(fx, 'boom.wav')])
await page.click('[data-testid=import-audio]')
await page.waitForFunction(() => document.querySelectorAll('[data-testid=audio-asset]').length === 4)
const names = await page.locator('[data-testid=audio-asset]').allInnerTexts()
const mi = names.findIndex((n: string) => n.includes("music.mp3")); const bi = names.findIndex((n: string) => n.includes("boom.wav"))
await page.locator('[data-testid=add-music]').nth(mi).click()
await page.locator('[data-testid=add-sfx]').nth(bi).click()
await page.waitForSelector('[data-testid=clip-music]'); await page.waitForSelector('[data-testid=clip-sfx]')
await page.screenshot({ path: path.join(shots, '03-sound-timeline.png') })
ok('7. музыка и SFX на шкале')

// 8. preview: play and watch the timecode advance
await page.click('[data-testid=play]')
await page.waitForTimeout(1500)
const tc = await page.textContent('[data-testid=timecode]')
await page.click('[data-testid=play]')
assert.ok(!tc!.startsWith('00:00.0'), 'timecode advanced: ' + tc)
await page.screenshot({ path: path.join(shots, '04-preview.png') })
ok('8. предпросмотр воспроизводится: ' + tc)

// 9. export (real ffmpeg)
await page.click('[data-testid=nav-export]')
await app.evaluate(({ dialog }: any, f: string) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }) }, out)
await page.selectOption('[data-testid=export-quality]', 'draft')
await page.click('[data-testid=export-start]')
await page.waitForFunction(() => /Видео сохранено|Ошибка/.test(document.querySelector('[data-testid=export-status]')?.textContent ?? ''), null, { timeout: 120000 })
await page.screenshot({ path: path.join(shots, '05-export.png') })
const st = await page.textContent('[data-testid=export-status]')
assert.ok(st!.includes('Видео сохранено'), st ?? '')
const info = await probe(out)
assert.equal(info.width, 960); assert.equal(info.height, 540); assert.ok(info.hasAudio)
ok(`9. MP4 экспортирован (${info.width}x${info.height}, ${info.duration.toFixed(1)} с) ${fs.statSync(out).size} байт`)

// full-quality 1080p export too
await page.selectOption('[data-testid=export-quality]', 'standard')
const out2 = path.join(work, 'result1080.mp4')
await app.evaluate(({ dialog }: any, f: string) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }) }, out2)
await page.click('[data-testid=export-start]')
await page.waitForFunction(() => /Видео сохранено|Ошибка/.test(document.querySelector('[data-testid=export-status]')?.textContent ?? ''), null, { timeout: 180000 })
const i2 = await probe(out2)
assert.equal(i2.width, 1920); assert.equal(i2.height, 1080)
ok(`9b. 1920x1080 экспорт: ${i2.duration.toFixed(1)} с`)

// 10. restart and continue
const scenesBefore = await (async () => { await page.click('[data-testid=nav-scenes]'); return page.locator('[data-testid=scene-card]').count() })()
await page.waitForFunction(() => document.querySelector('[data-testid=save-state]')?.textContent === 'Сохранено')
await app.close()
;({ app, page } = await launch())
await page.waitForSelector('[data-testid=project-card]')
assert.ok((await page.textContent('[data-testid=project-card]'))!.includes('E2E Horror'))
await page.click('[data-testid=project-card]')
await page.waitForSelector('[data-testid=scene-card]')
assert.equal(await page.locator('[data-testid=scene-card]').count(), scenesBefore)
assert.equal(await page.locator('[data-testid=tl-scene]').count(), 3)
assert.equal(await page.locator('[data-testid=clip-music]').count(), 1)
assert.equal(await page.locator('[data-testid=clip-sfx]').count(), 1)
// media still loads after restart (custom protocol)
const loaded = await page.evaluate(async () => {
  const imgs = [...document.querySelectorAll('[data-testid=tl-scene] img')] as HTMLImageElement[]
  await Promise.all(imgs.map((i) => i.decode().catch(() => {})))
  return imgs.length > 0 && imgs.every((i) => i.naturalWidth > 0)
})
assert.ok(loaded, 'images load via rvmedia:// after restart')
await page.screenshot({ path: path.join(shots, '06-after-restart.png') })
ok('10. после перезапуска проект, сцены, медиа и аудиоклипы на месте')

// vertical export
await page.click('[data-testid=nav-export]')
await page.selectOption('[data-testid=export-format]', '9:16')
await page.selectOption('[data-testid=export-quality]', 'standard')
const out3 = path.join(work, 'vertical.mp4')
await app.evaluate(({ dialog }: any, f: string) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }) }, out3)
await page.click('[data-testid=export-start]')
await page.waitForFunction(() => /Видео сохранено|Ошибка/.test(document.querySelector('[data-testid=export-status]')?.textContent ?? ''), null, { timeout: 180000 })
const i3 = await probe(out3)
assert.equal(i3.width, 1080); assert.equal(i3.height, 1920)
ok('11. вертикальный 1080x1920 экспорт')

assert.deepEqual(errors, [])
await app.close()
console.log('\nE2E OK. Файлы:', work)
