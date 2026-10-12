// Single source of the operator's details used by all legal texts (offer, privacy policy, consent).
export const OPERATOR = {
  name: "Вихляев Руслан Артемович",
  status: "самозанятый (плательщик налога на профессиональный доход, НПД)",
  inn: "236601858783",
  email: "ruslansaburov11@icloud.com",
  telegram: "@Yungtus",
  telegramUrl: "https://t.me/Yungtus",
  place: "г. Краснодар, Россия",
  site: "https://ruslanvale.com",
  app: "https://app.ruslanvale.com",
} as const;

/** Edition date shown on every legal page; bump it when a text changes. */
export const LEGAL_VERSION = "2026-10-09";
export const LEGAL_DATE_LABEL = "9 октября 2026 г.";

/** The catalogue as sold (the checkout always charges the server catalogue; this list is the public description of it). */
export const OFFER_PRODUCTS: Array<{ name: string; modules: string; price: number }> = [
  { name: "Трекер привычек", modules: "модуль «Привычки»", price: 990 },
  { name: "Трекер задач", modules: "модуль «Задачи»", price: 990 },
  { name: "Сегодня", modules: "модуль «Сегодня»", price: 790 },
  { name: "Недельный планер", modules: "модуль «Неделя»", price: 990 },
  { name: "Финансовый трекер", modules: "модуль «Финансы»", price: 1190 },
  { name: "Аналитика", modules: "модуль «Аналитика»", price: 1290 },
  { name: "Full Life Dashboard", modules: "все 6 модулей", price: 3490 },
];
