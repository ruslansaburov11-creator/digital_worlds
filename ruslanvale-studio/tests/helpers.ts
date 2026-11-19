import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { resolveBinaries } from '../src/core/ffmpeg'

export function tmpDir(prefix = 'rv-test-'): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function ff(args: string[]) {
  const r = spawnSync(resolveBinaries().ffmpeg, ['-v', 'error', '-y', ...args], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error('fixture failed: ' + r.stderr)
}

export function makePng(file: string, color = 'red', w = 1280, h = 720) {
  ff(['-f', 'lavfi', '-i', `testsrc2=s=${w}x${h}:d=1`, '-frames:v', '1', '-vf', `colorchannelmixer=rr=1`, file])
  void color
}
export function makeMp4(file: string, seconds = 2, w = 640, h = 360) {
  ff(['-f', 'lavfi', '-i', `testsrc=s=${w}x${h}:r=30:d=${seconds}`, '-f', 'lavfi', '-i', `sine=f=300:d=${seconds}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', file])
}
export function makeWav(file: string, seconds = 2, freq = 440) {
  ff(['-f', 'lavfi', '-i', `sine=f=${freq}:d=${seconds}`, '-ar', '44100', '-ac', '1', file])
}
export function makeMp3(file: string, seconds = 2, freq = 220) {
  ff(['-f', 'lavfi', '-i', `sine=f=${freq}:d=${seconds}`, '-c:a', 'libmp3lame', file])
}
