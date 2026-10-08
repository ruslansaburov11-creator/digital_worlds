import { siteConfig } from "../data/siteConfig";

export interface LeadData {
  email: string;
  resourceId: string;
  source?: string;
  campaign?: string;
  keyword?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
}

const LEADS_KEY = "dw_leads";

// No backend exists yet, so a lead is always kept locally as a fallback record,
// and additionally forwarded to a webhook (Zapier / Make / Google Sheets, etc.)
// once `siteConfig.leadWebhookUrl` is filled in with a real endpoint.
export async function saveLead(data: LeadData): Promise<void> {
  try {
    const existing = JSON.parse(localStorage.getItem(LEADS_KEY) ?? "[]");
    existing.push({ ...data, savedAt: new Date().toISOString() });
    localStorage.setItem(LEADS_KEY, JSON.stringify(existing));
  } catch {
    // Private-browsing / storage-disabled — nothing more we can do locally.
  }

  const endpoint: string = siteConfig.leadWebhookUrl;
  if (!endpoint || endpoint === "PASTE_LEAD_WEBHOOK_URL_HERE") return;

  try {
    // text/plain avoids a CORS preflight (OPTIONS) request — Google Apps Script web
    // apps don't handle that reliably. The body is still JSON; Apps Script reads it
    // as a raw string via e.postData.contents and JSON.parses it on its side.
    await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(data),
    });
  } catch {
    // Webhook delivery is best-effort; the local copy above is the fallback record.
  }
}
