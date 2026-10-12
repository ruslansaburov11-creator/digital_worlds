// Telegram <-> account link (server: functions/telegram-api). The browser only forwards Telegram's signed launch string; the
// server verifies it and decides. Telegram never signs anybody in and never opens access.
import { callApi } from "./api";

export interface TelegramStatus { configured: boolean; linked: boolean; username: string | null; linked_at: string | null }

export const telegramStatus = () => callApi<TelegramStatus>("telegram-api", "GET", "/status");
export const linkTelegram = (initData: string) => callApi<{ linked: boolean; username: string | null }>("telegram-api", "POST", "/link", { initData });
export const unlinkTelegram = () => callApi<{ unlinked: boolean }>("telegram-api", "POST", "/unlink", {});
