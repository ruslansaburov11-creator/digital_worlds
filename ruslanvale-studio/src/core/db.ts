import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import type { Project, ProjectSummary } from '../shared/types'
import { normalizeProject } from '../shared/model'

/**
 * Local SQLite storage (node:sqlite — built into Node/Electron, no native modules to compile).
 * - projects: one JSON document per project (+ indexed summary columns)
 * - settings: key/value
 * - secrets: ONLY ciphertext produced by the OS keychain (Electron safeStorage). Never plaintext.
 */
export class Database {
  private db: DatabaseSync
  readonly projectsDir: string

  constructor(public readonly dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true })
    this.projectsDir = path.join(dataDir, 'projects')
    fs.mkdirSync(this.projectsDir, { recursive: true })
    this.db = new DatabaseSync(path.join(dataDir, 'studio.sqlite'))
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, video_type TEXT NOT NULL, format TEXT NOT NULL,
        scene_count INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
        data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS secrets (provider TEXT PRIMARY KEY, ciphertext BLOB NOT NULL, updated_at INTEGER NOT NULL);
    `)
  }

  projectDir(id: string): string {
    if (!/^[a-z0-9]+$/i.test(id)) throw new Error('Invalid project id')
    return path.join(this.projectsDir, id)
  }

  saveProject(p: Project): void {
    p.updatedAt = Date.now()
    fs.mkdirSync(path.join(this.projectDir(p.id), 'assets'), { recursive: true })
    this.db
      .prepare(
        `INSERT INTO projects (id,name,video_type,format,scene_count,created_at,updated_at,data)
         VALUES (?,?,?,?,?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET name=excluded.name, video_type=excluded.video_type, format=excluded.format,
           scene_count=excluded.scene_count, updated_at=excluded.updated_at, data=excluded.data`
      )
      .run(p.id, p.name, p.videoType, p.format, p.scenes.length, p.createdAt, p.updatedAt, JSON.stringify(p))
  }

  getProject(id: string): Project | null {
    const row = this.db.prepare('SELECT data FROM projects WHERE id = ?').get(id) as { data: string } | undefined
    return row ? normalizeProject(JSON.parse(row.data)) : null
  }

  listProjects(): ProjectSummary[] {
    const rows = this.db
      .prepare('SELECT id,name,video_type,format,scene_count,created_at,updated_at FROM projects ORDER BY updated_at DESC')
      .all() as any[]
    return rows.map((r) => ({
      id: r.id, name: r.name, videoType: r.video_type, format: r.format,
      sceneCount: r.scene_count, createdAt: r.created_at, updatedAt: r.updated_at
    }))
  }

  /** Deletes the project row AND its media folder. Callers must have confirmed with the user. */
  deleteProject(id: string): void {
    this.db.prepare('DELETE FROM projects WHERE id = ?').run(id)
    fs.rmSync(this.projectDir(id), { recursive: true, force: true })
  }

  getSetting(key: string): string | null {
    const r = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
    return r?.value ?? null
  }
  setSetting(key: string, value: string): void {
    this.db.prepare('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, value)
  }

  setSecretCiphertext(provider: string, ciphertext: Uint8Array): void {
    this.db
      .prepare('INSERT INTO secrets (provider,ciphertext,updated_at) VALUES (?,?,?) ON CONFLICT(provider) DO UPDATE SET ciphertext=excluded.ciphertext, updated_at=excluded.updated_at')
      .run(provider, ciphertext, Date.now())
  }
  getSecretCiphertext(provider: string): Uint8Array | null {
    const r = this.db.prepare('SELECT ciphertext FROM secrets WHERE provider = ?').get(provider) as { ciphertext: Uint8Array } | undefined
    return r?.ciphertext ?? null
  }
  deleteSecret(provider: string): void {
    this.db.prepare('DELETE FROM secrets WHERE provider = ?').run(provider)
  }
  listSecretProviders(): string[] {
    return (this.db.prepare('SELECT provider FROM secrets').all() as { provider: string }[]).map((r) => r.provider)
  }

  close(): void {
    this.db.close()
  }
}
