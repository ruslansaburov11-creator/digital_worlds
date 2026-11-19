import { create } from 'zustand'
import type { AudioClip, Camera, Project } from '../shared/types'
import { clipStart, findAsset, sceneStarts, totalDuration } from '../shared/model'
import { useStore } from './store'

interface PlayState {
  time: number
  playing: boolean
  seek(t: number): void
  toggle(): void
  pause(): void
}

export const usePlay = create<PlayState>((set, get) => ({
  time: 0,
  playing: false,
  seek: (t) => {
    const p = useStore.getState().project
    const total = p ? totalDuration(p.scenes) : 0
    set({ time: Math.max(0, Math.min(total, t)) })
    engine.sync(true)
  },
  toggle: () => {
    const p = useStore.getState().project
    if (!p || p.scenes.length === 0) return
    if (get().playing) return get().pause()
    if (get().time >= totalDuration(p.scenes) - 0.05) set({ time: 0 })
    set({ playing: true })
    engine.start()
  },
  pause: () => {
    set({ playing: false })
    engine.stop()
  }
}))

/** Camera interpolation shared by preview (CSS) — mirrors the zoompan expressions in core/export. */
export function cameraAt(c: Camera, progress: number) {
  const k = Math.max(0, Math.min(1, progress))
  const z = c.zoomStart + (c.zoomEnd - c.zoomStart) * k
  const fx = c.fxStart + (c.fxEnd - c.fxStart) * k
  const fy = c.fyStart + (c.fyEnd - c.fyStart) * k
  return { z, left: (1 - 1 / z) * fx, top: (1 - 1 / z) * fy } // left/top as fraction of the frame
}

/** Volume envelope for a clip at local time (seconds from clip start). */
export function envelope(c: Pick<AudioClip, 'volume' | 'fadeIn' | 'fadeOut' | 'duration'>, local: number): number {
  let v = c.volume
  if (c.fadeIn > 0 && local < c.fadeIn) v *= Math.max(0, local / c.fadeIn)
  const rem = c.duration - local
  if (c.fadeOut > 0 && rem < c.fadeOut) v *= Math.max(0, rem / c.fadeOut)
  return v
}

interface Voice { el: HTMLAudioElement; gain: GainNode | null }

class Engine {
  private raf = 0
  private last = 0
  private ctx: AudioContext | null = null
  private voices = new Map<string, Voice>() // key: `${kind}:${id}`
  /** Registered by the Preview component so we can keep <video> in sync. */
  video: HTMLVideoElement | null = null
  videoSceneStart = 0
  videoAssetDuration = 0

  private audioCtx() {
    if (!this.ctx) this.ctx = new AudioContext()
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    return this.ctx
  }

  private voice(key: string, url: string): Voice {
    let v = this.voices.get(key)
    if (!v || v.el.dataset.url !== url) {
      v?.el.pause()
      const el = new Audio()
      el.crossOrigin = 'anonymous'
      el.preload = 'auto'
      el.src = url
      el.dataset.url = url
      let gain: GainNode | null = null
      try {
        const ctx = this.audioCtx()
        gain = ctx.createGain()
        ctx.createMediaElementSource(el).connect(gain).connect(ctx.destination)
      } catch { gain = null }
      v = { el, gain }
      this.voices.set(key, v)
    }
    return v
  }

  private setVol(v: Voice, vol: number) {
    if (v.gain) { v.gain.gain.value = Math.max(0, vol); v.el.volume = 1 }
    else v.el.volume = Math.max(0, Math.min(1, vol))
  }

  /** Align every audio/video element to the current playhead. */
  sync(force = false) {
    const project = useStore.getState().project
    const { time, playing } = usePlay.getState()
    if (!project) return
    const starts = sceneStarts(project.scenes)
    const active = new Set<string>()
    const want = (key: string, url: string, start: number, dur: number, trim: number, vol: (local: number) => number) => {
      const local = time - start
      if (local < 0 || local >= dur) return
      active.add(key)
      const v = this.voice(key, url)
      this.setVol(v, vol(local))
      const target = trim + local
      if (!playing) { v.el.pause(); if (force) v.el.currentTime = target; return }
      if (v.el.paused || force || Math.abs(v.el.currentTime - target) > 0.3) {
        if (Math.abs(v.el.currentTime - target) > 0.15) v.el.currentTime = target
        void v.el.play().catch(() => {})
      }
    }
    project.scenes.forEach((s, i) => {
      const a = findAsset(project, s.voiceAssetId)
      if (a) want(`voice:${s.id}`, window.studio.media.url(project.id, a.file), starts[i], Math.min(s.duration, a.duration), 0, () => s.voiceVolume)
    })
    for (const c of project.audioClips) {
      const a = findAsset(project, c.assetId)
      if (!a) continue
      const st = clipStart(c, project.scenes)
      want(`clip:${c.id}`, window.studio.media.url(project.id, a.file), st, c.duration, c.trimStart, (l) => envelope(c, l))
    }
    for (const [k, v] of this.voices) if (!active.has(k) && !v.el.paused) v.el.pause()

    // video element
    if (this.video) {
      const el = this.video
      const local = time - this.videoSceneStart
      const d = this.videoAssetDuration || el.duration || 1
      const target = d > 0 ? local % d : 0
      if (!playing) { el.pause(); if (Math.abs(el.currentTime - target) > 0.05) el.currentTime = target }
      else if (el.paused || force || Math.abs(el.currentTime - target) > 0.35) {
        if (Math.abs(el.currentTime - target) > 0.2) el.currentTime = target
        void el.play().catch(() => {})
      }
    }
  }

  start() {
    this.last = performance.now()
    this.sync(true)
    cancelAnimationFrame(this.raf)
    const tick = (now: number) => {
      const project = useStore.getState().project
      const st = usePlay.getState()
      if (!st.playing || !project) return
      const dt = (now - this.last) / 1000
      this.last = now
      const total = totalDuration(project.scenes)
      const t = st.time + dt
      if (t >= total) {
        usePlay.setState({ time: total, playing: false })
        this.stop()
        return
      }
      usePlay.setState({ time: t })
      this.sync()
      this.raf = requestAnimationFrame(tick)
    }
    this.raf = requestAnimationFrame(tick)
  }

  stop() {
    cancelAnimationFrame(this.raf)
    for (const v of this.voices.values()) v.el.pause()
    this.video?.pause()
  }

  /** Audition a single file (Voice/Sound studios) independent of the timeline. */
  private audition: HTMLAudioElement | null = null
  playFile(url: string, volume = 1) {
    this.stopFile()
    const el = new Audio(url)
    el.volume = Math.min(1, volume)
    this.audition = el
    void el.play().catch(() => {})
    return el
  }
  stopFile() {
    this.audition?.pause()
    this.audition = null
  }
}

export const engine = new Engine()

export function currentProject(): Project | null {
  return useStore.getState().project
}
