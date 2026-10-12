import { supabase } from "../../lib/supabase";

// Reads / writes of the account-level notification settings and the profile time zone. Plain table access as the signed-in
// user: row-level security means every call can only ever touch the caller's own rows.
export interface NotifySettings {
  morning_enabled: boolean; morning_time: string;
  evening_enabled: boolean; evening_time: string;
  weekly_enabled: boolean; weekly_day: number; weekly_time: string;
  quiet_enabled: boolean; quiet_start: string; quiet_end: string;
}

export const DEFAULT_SETTINGS: NotifySettings = {
  morning_enabled: false, morning_time: "08:00",
  evening_enabled: false, evening_time: "21:00",
  weekly_enabled: false, weekly_day: 7, weekly_time: "18:00",
  quiet_enabled: false, quiet_start: "22:00", quiet_end: "08:00",
};
const COLS = Object.keys(DEFAULT_SETTINGS).join(",");
const hhmm = (t: string) => t.slice(0, 5);

export async function loadSettings(): Promise<NotifySettings> {
  if (!supabase) return DEFAULT_SETTINGS;
  const { data, error } = await supabase.from("notification_settings").select(COLS).maybeSingle();
  if (error) throw new Error("Не удалось загрузить настройки уведомлений.");
  if (!data) return DEFAULT_SETTINGS;
  const d = data as unknown as NotifySettings;
  return { ...d, morning_time: hhmm(d.morning_time), evening_time: hhmm(d.evening_time), weekly_time: hhmm(d.weekly_time), quiet_start: hhmm(d.quiet_start), quiet_end: hhmm(d.quiet_end) };
}

export async function saveSettings(next: NotifySettings): Promise<void> {
  if (!supabase) throw new Error("Сервис временно недоступен.");
  const existing = await supabase.from("notification_settings").select("user_id").maybeSingle();
  const res = existing.data
    ? await supabase.from("notification_settings").update(next).eq("user_id", existing.data.user_id)
    : await supabase.from("notification_settings").insert(next);
  if (res.error) throw new Error("Не удалось сохранить настройки.");
}

export const browserTimezone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; }
};

export function timezoneList(): string[] {
  try {
    const l = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone");
    if (l && l.length) return l.includes("UTC") ? l : ["UTC", ...l];
  } catch { /* fall back */ }
  return ["UTC", "Europe/Moscow", "Europe/Kaliningrad", "Europe/Samara", "Asia/Yekaterinburg", "Asia/Omsk", "Asia/Novosibirsk", "Asia/Krasnoyarsk", "Asia/Irkutsk", "Asia/Yakutsk", "Asia/Vladivostok", "Asia/Magadan", "Asia/Kamchatka", "Europe/Kyiv", "Europe/Minsk", "Asia/Almaty", "Asia/Tbilisi", "Asia/Yerevan", "Asia/Baku", "Europe/London", "Europe/Berlin", "America/New_York"];
}

export async function loadTimezone(userId: string): Promise<string> {
  if (!supabase) return "UTC";
  const { data } = await supabase.from("profiles").select("timezone").eq("auth_subject", userId).maybeSingle();
  return (data as { timezone?: string } | null)?.timezone ?? "UTC";
}

export async function saveTimezone(userId: string, tz: string): Promise<void> {
  if (!supabase) throw new Error("Сервис временно недоступен.");
  const { error } = await supabase.from("profiles").update({ timezone: tz }).eq("auth_subject", userId);
  if (error) throw new Error("Не удалось сохранить часовой пояс.");
}
