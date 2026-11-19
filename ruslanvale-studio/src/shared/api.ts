import type { ExportProgress, MediaAsset, MediaKind, Project, ProjectSummary, VideoType, FrameFormat } from './types'
import type { ProviderInfo } from '../core/providers/types'

export interface SystemInfo {
  version: string
  ffmpeg: string
  platform: string
  dataDir: string
  encryptionAvailable: boolean
}

export interface StudioApi {
  platform: string
  projects: {
    list(): Promise<ProjectSummary[]>
    create(name: string, type: VideoType, format?: FrameFormat): Promise<Project>
    open(id: string): Promise<Project | null>
    save(p: Project): Promise<void>
    remove(id: string): Promise<boolean> // shows a native confirmation dialog first
    reveal(id: string): Promise<void>
  }
  media: {
    pick(projectId: string, kind: MediaKind, multiple: boolean): Promise<{ assets: MediaAsset[]; errors: string[] }>
    importPaths(projectId: string, paths: string[], kind?: MediaKind): Promise<{ assets: MediaAsset[]; errors: string[] }>
    pathFor(file: File): string
    waveform(projectId: string, rel: string): Promise<number[]>
    url(projectId: string, rel: string): string
  }
  script: {
    pickFile(): Promise<{ name: string; text: string } | null>
  }
  exporter: {
    start(p: Project): Promise<ExportProgress>
    cancel(): Promise<void>
    reveal(file: string): Promise<void>
    onProgress(cb: (p: ExportProgress) => void): () => void
  }
  secrets: {
    status(): Promise<Record<string, boolean>>
    set(provider: string, key: string): Promise<{ ok: boolean; error?: string }>
    remove(provider: string): Promise<void>
  }
  providers: { list(): Promise<ProviderInfo[]> }
  system: { info(): Promise<SystemInfo> }
  app: {
    /** Main process asks the renderer to save before the window closes. */
    onBeforeClose(cb: () => void): () => void
    closeReady(saved: boolean): Promise<void>
  }
}

declare global {
  interface Window {
    studio: StudioApi
  }
}
