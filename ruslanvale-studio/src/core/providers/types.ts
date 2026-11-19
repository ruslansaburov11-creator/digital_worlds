/**
 * Provider architecture (Stage 1: interfaces + registry only).
 *
 * NO provider below is implemented yet — every entry is marked `planned` and the UI shows it as such.
 * Rules for future adapters:
 *  - official public APIs only (no scraping / unofficial endpoints without explicit approval)
 *  - user's own key from the OS keychain (BYOK); the key never goes to the renderer
 *  - every paid call must go through `confirmPaid()` and show the estimate to the user first
 */
export type ProviderKind = 'llm' | 'image' | 'video' | 'voice'
export type ProviderStatus = 'planned' | 'available'

export interface CostEstimate {
  currency: 'USD' | 'credits'
  amount: number
  note?: string
}

export interface ProviderInfo {
  id: string
  name: string
  kind: ProviderKind[]
  status: ProviderStatus
  keyLabel: string
  docsUrl: string
  description: string
}

export interface PaidActionGuard {
  /** Must resolve true only after the user explicitly approved this exact estimate. */
  confirmPaid(provider: string, action: string, estimate: CostEstimate | null): Promise<boolean>
}

export interface LlmProvider {
  info: ProviderInfo
  estimate(prompt: string): CostEstimate | null
  /** Splits/rewrites a script into scenes. */
  generateScenes(script: string, guard: PaidActionGuard): Promise<{ title: string; narration: string; visualPrompt: string }[]>
}

export interface MediaProvider {
  info: ProviderInfo
  estimate(prompt: string, kind: 'image' | 'video'): CostEstimate | null
  /** Returns a local file path of the generated media. */
  generate(prompt: string, kind: 'image' | 'video', guard: PaidActionGuard): Promise<string>
}

export interface VoiceProvider {
  info: ProviderInfo
  estimate(text: string): CostEstimate | null
  synthesize(text: string, voiceId: string, guard: PaidActionGuard): Promise<string>
}
