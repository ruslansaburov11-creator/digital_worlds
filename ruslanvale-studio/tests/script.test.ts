import test from 'node:test'
import assert from 'node:assert/strict'
import { splitScript, estimateDuration, countWords } from '../src/core/script'

test('splits by blank lines', () => {
  const s = splitScript('Первая сцена. Тут текст.\n\nВторая сцена про лес.\n\nТретья.')
  assert.equal(s.length, 3)
  assert.equal(s[0].narration, 'Первая сцена. Тут текст.')
  assert.equal(s[1].title, 'Сцена 2')
})

test('explicit headings create scenes with titles', () => {
  const s = splitScript('Сцена 1: Лес\nТёмный лес.\nСцена 2: Дом\nСтарый дом.\nОкна горят.')
  assert.equal(s.length, 2)
  assert.equal(s[0].title, 'Лес')
  assert.equal(s[1].narration, 'Старый дом. Окна горят.')
})

test('long paragraph splits on sentences', () => {
  const sentence = 'Это предложение состоит ровно из восьми слов.' // 7-8 words
  const text = Array(20).fill(sentence).join(' ')
  const s = splitScript(text, { maxWords: 30 })
  assert.ok(s.length >= 4, `got ${s.length}`)
  for (const sc of s) assert.ok(countWords(sc.narration) <= 38)
})

test('empty input -> no scenes; duration has a minimum', () => {
  assert.equal(splitScript('  \n ').length, 0)
  assert.equal(estimateDuration('Да.'), 2)
  assert.equal(estimateDuration(Array(140).fill('слово').join(' ')), 60)
})
