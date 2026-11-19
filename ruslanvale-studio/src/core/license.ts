/** Placeholder for the future commercial licence check (no payments in Stage 1). */
export interface LicenseState { tier: 'dev' | 'trial' | 'pro'; valid: boolean; message?: string }
export interface LicenseProvider { check(): Promise<LicenseState> }
export class DevLicense implements LicenseProvider {
  async check(): Promise<LicenseState> {
    return { tier: 'dev', valid: true, message: 'Dev build — лицензирование не подключено' }
  }
}
