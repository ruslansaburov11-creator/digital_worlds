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
  page.on('console', (m: any) => {
    // Chromium's own CSP-in-dev notice is not an app error; everything else at error/warning level counts.
    if ((m.type() === 'error' || m.type() === 'warning') && !/Electron Security Warning/.test(m.text())) { console.error('CONSOLE', m.type(), m.text()); errors.push(m.text()) }
  })
  await app.evaluate(({ BrowserWindow }: any) => BrowserWindow.getAllWindows()[0].setContentSize(1500, 920))
  await page.waitForFunction(() => window.innerWidth === 1500)
  return { app, page }
}
const errors: string[] = []
const stubOpen = (app: any, files: string[]) => app.evaluate(({ dialog }: any, f: string[]) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: f }) }, files)
const ok = (m: string) => console.log('✔', m)

let { app, page } = await launch()
await page.waitForSelector('[data-testid=new-project]')
await page.screenshot({ path: path.join(shots, '00-start-empty.png') })
// template → project with prepared scenes
await page.click('[data-testid=start-tpl-horror]')
await page.waitForSelector('[data-testid=new-project-form]')
await page.screenshot({ path: path.join(shots, '01-new-project-modal.png') })
await page.fill('[data-testid=project-name]', 'Из шаблона')
await page.click('[data-testid=create-project]')
await page.waitForSelector('[data-testid=scene-card]')
assert.equal(await page.locator('[data-testid=scene-card]').count(), 5)
ok('шаблон Horror создал проект с 5 сценами')
await page.click('[data-testid=nav-dashboard]')
await page.waitForSelector('[data-testid=project-card]')
await page.screenshot({ path: path.join(shots, '01b-start-with-projects.png') })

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
const titles = () => page.locator('[data-testid=scene-card-title]').allInnerTexts()
await page.click('[data-testid=add-scene]')
assert.equal(await page.locator('[data-testid=scene-card]').count(), 4)
await page.click('[data-testid=delete-scene]') // deletes the newly added (selected) scene
await page.click('[data-testid=confirm-ok]')
assert.equal(await page.locator('[data-testid=scene-card]').count(), 3)
await page.locator('[data-testid=scene-card]').nth(2).click()
await page.click('button[aria-label="Переместить выше"]')
assert.deepEqual(await titles(), ['Лес', 'Дверь', 'Дом'])
await page.locator('[data-testid=scene-card]').nth(2).click()
await page.click('button[aria-label="Переместить выше"]') // restore: Лес, Дом, Дверь
assert.deepEqual(await titles(), ['Лес', 'Дом', 'Дверь'])
// edit narration in the detail panel and see it on the card
await page.locator('[data-testid=scene-card]').nth(0).click()
await page.fill('[data-testid=scene-title]', 'Лес ночью')
assert.equal((await titles())[0], 'Лес ночью')
await page.fill('[data-testid=scene-title]', 'Лес')
await page.screenshot({ path: path.join(shots, '02-scene-studio.png') })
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
await page.screenshot({ path: path.join(shots, '03-visual.png') })
ok('5. изображения и видео импортированы и привязаны к сценам')

// 6. voice
await page.click('[data-testid=nav-voice]')
await stubOpen(app, [path.join(fx, 'voice1.wav'), path.join(fx, 'voice2.wav')])
await page.click('[data-testid=import-voice]')
await page.waitForFunction(() => document.querySelectorAll('[data-testid=voice-select] option').length >= 2 * 3)
await page.locator('[data-testid=voice-select]').nth(0).selectOption({ index: 1 })
await page.locator('[data-testid=voice-select]').nth(1).selectOption({ index: 2 })
await page.locator('[data-testid=fit-voice]').first().click()
await page.screenshot({ path: path.join(shots, '04-voice.png') })
ok('6. озвучка импортирована и привязана')

// 7. music + sfx
await page.click('[data-testid=nav-sound]')
await stubOpen(app, [path.join(fx, 'music.mp3'), path.join(fx, 'boom.wav')])
await page.click('[data-testid=import-audio]')
await page.waitForFunction(() => document.querySelectorAll('[data-testid=audio-asset]').length === 4)
const names = await page.locator('[data-testid=audio-asset]').allInnerTexts()
const mi = names.findIndex((n: string) => /MP3/.test(n)); const bi = names.findIndex((n: string) => /^boom/m.test(n))
await page.locator('[data-testid=add-music]').nth(mi).click()
await page.locator('[data-testid=add-sfx]').nth(bi).click()
await page.waitForSelector('[data-testid=clip-music]'); await page.waitForSelector('[data-testid=clip-sfx]')
await page.screenshot({ path: path.join(shots, '05-sound-mixer.png') })
assert.equal(await page.locator('[data-testid=mixer-strip]').count(), 2)
// select the music clip on the timeline → clip properties (mixer panel) on the right
await page.click('[data-testid=clip-music]')
await page.waitForSelector('[data-testid=props-clip]')
await page.locator('[data-testid=clip-volume]').fill('0.5')
// context menu on a timeline scene
await page.locator('[data-testid=tl-scene]').nth(1).click({ button: 'right' })
await page.waitForSelector('[data-testid=context-menu]')
await page.keyboard.press('Escape')
ok('7. музыка и SFX на шкале')

// ---- sync: Sound Studio mixer ↔ properties ↔ timeline ----
await page.click('[data-testid=clip-music]')
await page.waitForSelector('[data-testid=props-clip]')
await page.locator('[data-testid=clip-volume]').fill('0.8')
await page.waitForFunction(() => [...document.querySelectorAll('[data-testid=mixer-strip]')].some((e) => e.textContent!.includes('80%')))
const fadeSliders = page.locator('[data-testid=props-clip] input[type=range]')
await fadeSliders.nth(1).fill('3') // Fade in 3 s
await page.waitForFunction(() => [...document.querySelectorAll('[data-testid=mixer-strip]')].some((e) => e.textContent!.includes('3.0')))
assert.ok(await page.locator('[data-testid=clip-music] svg path').count() >= 1, 'fade ramp drawn on the timeline')
// SFX placement: anchored to the selected scene; dragging it to scene 1 re-anchors
const sfxBox = (await page.locator('[data-testid=clip-sfx]').boundingBox())!
const scene1Box = (await page.locator('[data-testid=tl-scene]').nth(0).boundingBox())!
await page.mouse.move(sfxBox.x + 10, sfxBox.y + sfxBox.height / 2)
await page.mouse.down()
await page.mouse.move(scene1Box.x + 30, sfxBox.y + sfxBox.height / 2, { steps: 8 })
await page.mouse.up()
await page.waitForSelector('[data-testid=props-clip]')
assert.ok((await page.textContent('[data-testid=props-clip]'))!.includes('От начала сцены 1'), 'SFX re-anchored to scene 1')
ok('7b. громкость/fade синхронны в микшере, свойствах и на шкале; SFX перетаскивается и привязывается к сцене')

// ---- sync: Scene Studio duration → timeline width + preview total ----
await page.click('[data-testid=nav-scenes]')
await page.locator('[data-testid=scene-card]').nth(1).click()
const w0 = (await page.locator('[data-testid=tl-scene]').nth(1).boundingBox())!.width
const total0 = await page.textContent('[data-testid=timecode]')
const durInput = page.locator('[data-testid=scene-detail] input.input.tabular').first()
await durInput.fill('8'); await durInput.press('Enter')
await page.waitForFunction((t: string | null) => document.querySelector('[data-testid=timecode]')!.textContent !== t, total0)
const w1 = (await page.locator('[data-testid=tl-scene]').nth(1).boundingBox())!.width
assert.ok(w1 > w0 * 1.6, `timeline block grew ${w0} → ${w1}`)
assert.equal(await page.inputValue('[data-testid=prop-duration]'), '8')
await durInput.fill('4'); await durInput.press('Enter')
// clicking a timeline scene moves the preview to its start and selects it everywhere
await page.locator('[data-testid=tl-scene]').nth(2).click()
assert.ok((await page.textContent('[data-testid=props-scene]'))!.includes('Сцена 3 из 3'))
assert.ok((await page.textContent('[data-testid=timecode]'))!.startsWith('00:06:'), await page.textContent('[data-testid=timecode]') ?? '')
assert.equal(await page.getAttribute('[data-testid=scene-card] >> nth=2', 'aria-selected'), 'true')
ok('7c. Scene Studio ↔ Timeline ↔ Preview ↔ Properties синхронизированы')

// ---- every screen opens and shows its header ----
for (const [nav, title] of [['script', 'Script Studio'], ['scenes', 'Scene Studio'], ['visual', 'Visual Studio'], ['voice', 'Voice Studio'], ['sound', 'Sound Studio'], ['export', 'Export Studio'], ['settings', 'Настройки']]) {
  await page.click(`[data-testid=nav-${nav}]`)
  await page.waitForSelector(`h1:has-text("${title}")`)
}
await page.click('[data-testid=nav-dashboard]')
await page.waitForSelector('[data-testid=start-screen]')
await page.click('[data-testid=nav-sound]')
ok('7d. навигация: все 8 экранов открываются')

// 8. preview: play and watch the timecode advance
// instrument media playback (test-only) to prove preview audio really plays
await page.evaluate(() => {
  const w = window as any; w.__media = []
  const orig = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) { if (!w.__media.includes(this)) w.__media.push(this); return orig.call(this) }
})
await page.keyboard.press('Home')
await page.click('[data-testid=play]')
await page.waitForTimeout(1500)
const audioState = await page.evaluate(() => (window as any).__media.filter((e: HTMLMediaElement) => e instanceof HTMLAudioElement)
  .map((e: HTMLAudioElement) => ({ src: e.currentSrc.slice(0, 40), t: e.currentTime, err: e.error?.code ?? null, paused: e.paused })))
console.log('   audio elements:', JSON.stringify(audioState))
assert.ok(audioState.some((a: any) => a.src.startsWith('rvmedia://') && a.t > 0.5 && a.err === null && !a.paused), 'voice/music actually play in preview')
const tc = await page.textContent('[data-testid=timecode]')
await page.click('[data-testid=play]')
assert.ok(!tc!.startsWith('00:00:00'), 'timecode advanced: ' + tc)
await page.click('[data-testid=tl-scene] >> nth=0')
await page.screenshot({ path: path.join(shots, '06-editor.png') })
// keyboard: shortcuts dialog
await page.keyboard.press('?')
await page.waitForSelector('[role=dialog][aria-label="Горячие клавиши"]')
await page.screenshot({ path: path.join(shots, '07-shortcuts.png') })
await page.keyboard.press('Escape')
ok('8. предпросмотр воспроизводится: ' + tc)

// 9. export (real ffmpeg)
await page.click('[data-testid=nav-export]')
await app.evaluate(({ dialog }: any, f: string) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }) }, out)
await page.getByRole('tab', { name: 'Черновик' }).click()
await page.click('[data-testid=export-start]')
await page.waitForFunction(() => /Видео сохранено|Ошибка/.test(document.querySelector('[data-testid=export-status]')?.textContent ?? ''), null, { timeout: 120000 })
await page.screenshot({ path: path.join(shots, '08-export.png') })
const st = await page.textContent('[data-testid=export-status]')
assert.ok(st!.includes('Видео сохранено'), st ?? '')
const info = await probe(out)
assert.equal(info.width, 960); assert.equal(info.height, 540); assert.ok(info.hasAudio)
ok(`9. MP4 экспортирован (${info.width}x${info.height}, ${info.duration.toFixed(1)} с) ${fs.statSync(out).size} байт`)

// full-quality 1080p export too
await page.getByRole('tab', { name: 'Стандарт' }).click()
const out2 = path.join(work, 'result1080.mp4')
await app.evaluate(({ dialog }: any, f: string) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }) }, out2)
await page.click('[data-testid=export-start]')
await page.waitForFunction(() => /Видео сохранено|Ошибка/.test(document.querySelector('[data-testid=export-status]')?.textContent ?? ''), null, { timeout: 180000 })
const i2 = await probe(out2)
assert.equal(i2.width, 1920); assert.equal(i2.height, 1080)
ok(`9b. 1920x1080 экспорт: ${i2.duration.toFixed(1)} с`)

// 10. restart and continue
const scenesBefore = await (async () => { await page.click('[data-testid=nav-scenes]'); return page.locator('[data-testid=scene-card]').count() })()
await page.waitForFunction(() => document.querySelector('[data-testid=save-state]')?.getAttribute('data-state') === 'saved')
// close guard: edit and close immediately (before the 500 ms autosave) — nothing may be lost
await page.fill('[data-testid=project-title]', 'E2E Horror ✓')
await app.close()
;({ app, page } = await launch())
await page.waitForSelector('[data-testid=project-card]')
await page.locator('[data-testid=project-card]', { hasText: 'E2E Horror ✓' }).click()
assert.equal(await page.inputValue('[data-testid=project-title]'), 'E2E Horror ✓')
await page.waitForSelector('[data-testid=scene-card]')
assert.equal(await page.locator('[data-testid=scene-card]').count(), scenesBefore)
assert.equal(await page.locator('[data-testid=tl-scene]').count(), 3)
assert.equal(await page.locator('[data-testid=clip-music]').count(), 1)
assert.equal(await page.locator('[data-testid=clip-sfx]').count(), 1)
// media still loads after restart (custom protocol)
const loaded = await page.evaluate(async () => {
  const imgs = [...document.querySelectorAll('[data-testid=scene-card] img')] as HTMLImageElement[]
  await Promise.all(imgs.map((i) => i.decode().catch(() => {})))
  return imgs.length > 0 && imgs.every((i) => i.naturalWidth > 0)
})
assert.ok(loaded, 'images load via rvmedia:// after restart')
await page.screenshot({ path: path.join(shots, '09-after-restart.png') })
// different window sizes: no horizontal overflow of the app shell
for (const [w, h] of [[1100, 700], [1920, 1080], [1366, 768]]) {
  // real OS window resize (not viewport emulation)
  await app.evaluate(({ BrowserWindow }: any, [ww, hh]: number[]) => { const b = BrowserWindow.getAllWindows()[0]; b.setMinimumSize(800, 600); b.setContentSize(ww, hh) }, [w, h])
  await page.waitForFunction(([ww]: number[]) => window.innerWidth === ww, [w])
  await page.waitForTimeout(200)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth || document.body.scrollWidth > window.innerWidth)
  assert.equal(overflow, false, `horizontal overflow at ${w}x${h}`)
  await page.screenshot({ path: path.join(shots, `10-size-${w}x${h}.png`) })
}
await app.evaluate(({ BrowserWindow }: any) => BrowserWindow.getAllWindows()[0].setContentSize(1500, 920))
ok('10. после перезапуска проект, сцены, медиа и аудиоклипы на месте')

// vertical export
await page.click('[data-testid=nav-export]')
await page.click('[data-testid="format-9:16"]')
const out3 = path.join(work, 'vertical.mp4')
await app.evaluate(({ dialog }: any, f: string) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }) }, out3)
await page.click('[data-testid=export-start]')
await page.waitForFunction(() => /Видео сохранено|Ошибка/.test(document.querySelector('[data-testid=export-status]')?.textContent ?? ''), null, { timeout: 180000 })
const i3 = await probe(out3)
assert.equal(i3.width, 1080); assert.equal(i3.height, 1920)
ok('11. вертикальный 1080x1920 экспорт')

// 13. auto-assembly from a folder with a niche profile, captions in preview and in the MP4
const ab = path.join(work, 'Факты о космосе'); fs.mkdirSync(ab)
makePng(path.join(ab, '01.png')); makeWav(path.join(ab, '01.wav'), 2)
makeMp4(path.join(ab, '02.mp4'), 2); makeWav(path.join(ab, '02.wav'), 1.5, 330)
makePng(path.join(ab, '03.png')); makeMp3(path.join(ab, 'music.mp3'), 3)
fs.writeFileSync(path.join(ab, 'script.txt'), 'Луна каждый год удаляется от Земли.\n\nНа Венере день длиннее года.\n\nСолнце в миллион раз больше Земли.')
await page.click('[data-testid=nav-dashboard]')
await page.click('[data-testid=start-autobuild]')
await page.waitForSelector('[data-testid=autobuild]')
await page.screenshot({ path: path.join(shots, '11-autobuild-empty.png') })
await stubOpen(app, [ab])
await page.click('[data-testid=ab-pick]')
await page.waitForSelector('[data-testid=ab-summary]')
assert.equal(await page.textContent('[data-testid=ab-scene-count]'), '3 сцен')
assert.equal(await page.inputValue('[data-testid=ab-name]'), 'Факты о космосе')
await page.click('[data-testid=ab-profile-facts]')
assert.equal(await page.getAttribute('[data-testid="ab-format-9:16"]', 'aria-selected'), 'true')
await page.screenshot({ path: path.join(shots, '12-autobuild-scanned.png') })
await page.click('[data-testid=ab-build]')
await page.waitForSelector('[data-testid=autobuild]', { state: 'detached' })
await page.waitForFunction(() => document.querySelectorAll('[data-testid=scene-card]').length === 3)
assert.equal(await page.inputValue('[data-testid=project-title]'), 'Факты о космосе')
assert.equal(await page.locator('[data-testid=tl-scene]').count(), 3)
assert.equal(await page.locator('[data-testid=clip-music]').count(), 1)
// review: preview shows the first caption in the profile's font (uppercase, 3 words)
await page.waitForSelector('[data-testid=caption]')
const cap = await page.evaluate(async () => {
  await document.fonts.ready
  const el = document.querySelector('[data-testid=caption]') as HTMLElement
  return { text: el.textContent, font: document.fonts.check("800 24px 'RV Caption Inter'") }
})
assert.equal(cap.text, 'ЛУНА КАЖДЫЙ ГОД')
assert.ok(cap.font, 'caption font loaded')
await page.screenshot({ path: path.join(shots, '13-autobuild-review.png') })
ok('13. автосборка из папки: 3 сцены, музыка, субтитры в предпросмотре')
await page.click('[data-testid=nav-export]')
assert.ok(await page.isChecked('[data-testid=subs-enabled]'))
assert.ok(Number((await page.textContent('[data-testid=subs-count]'))!.split(' ')[0]) >= 3)
await page.getByRole('tab', { name: 'Черновик' }).click()
const out4 = path.join(work, 'autobuild.mp4')
await app.evaluate(({ dialog }: any, f: string) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }) }, out4)
await page.click('[data-testid=export-start]')
await page.waitForFunction(() => /Видео сохранено|Ошибка/.test(document.querySelector('[data-testid=export-status]')?.textContent ?? ''), null, { timeout: 120000 })
assert.ok((await page.textContent('[data-testid=export-status]'))!.includes('Видео сохранено'))
await page.screenshot({ path: path.join(shots, '14-autobuild-export.png') })
const i4 = await probe(out4)
assert.equal(i4.width, 540); assert.equal(i4.height, 960); assert.ok(i4.hasAudio)
ok(`13b. ролик из автосборки экспортирован с субтитрами: ${i4.width}x${i4.height}, ${i4.duration.toFixed(1)} с`)

assert.deepEqual(errors, [], 'console must be clean')
ok('12. консоль без ошибок и предупреждений')
await app.close()
console.log('\nE2E OK. Файлы:', work)
