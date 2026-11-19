import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { Database } from '../src/core/db'
import { newProject, newScene } from '../src/shared/model'
import { importMedia } from '../src/core/media'
import { tmpDir, makePng, makeWav } from './helpers'

test('projects persist across "app restart" (reopen DB)', async () => {
  const dir = tmpDir()
  let db = new Database(dir)
  const p = newProject('Тест', 'horror')
  p.scenes.push(newScene({ narration: 'Привет', duration: 3 }))
  p.script = 'Привет'
  const src = tmpDir()
  makePng(path.join(src, 'a.png'))
  const asset = await importMedia(db.projectDir(p.id), path.join(src, 'a.png'), 'image')
  p.assets.push(asset)
  p.scenes[0].mediaAssetId = asset.id
  db.saveProject(p)
  db.close()

  db = new Database(dir) // simulate restart
  const list = db.listProjects()
  assert.equal(list.length, 1)
  assert.equal(list[0].sceneCount, 1)
  const loaded = db.getProject(p.id)!
  assert.equal(loaded.name, 'Тест')
  assert.equal(loaded.scenes[0].narration, 'Привет')
  assert.ok(fs.existsSync(path.join(db.projectDir(p.id), loaded.assets[0].file)))
  db.deleteProject(p.id)
  assert.equal(db.listProjects().length, 0)
  assert.ok(!fs.existsSync(db.projectDir(p.id)))
  db.close()
})

test('import rejects wrong type and path traversal ids', async () => {
  const db = new Database(tmpDir())
  const src = tmpDir()
  makeWav(path.join(src, 'v.wav'))
  await assert.rejects(importMedia(db.projectDir('abc'), path.join(src, 'v.wav'), 'image'))
  await assert.rejects(importMedia(db.projectDir('abc'), path.join(src, 'nope.txt')))
  assert.throws(() => db.projectDir('../evil'))
  db.close()
})

test('secrets table only stores ciphertext bytes', () => {
  const db = new Database(tmpDir())
  db.setSecretCiphertext('openai', new Uint8Array([1, 2, 3]))
  assert.deepEqual([...db.getSecretCiphertext('openai')!], [1, 2, 3])
  assert.deepEqual(db.listSecretProviders(), ['openai'])
  db.deleteSecret('openai')
  assert.equal(db.getSecretCiphertext('openai'), null)
  db.close()
})
