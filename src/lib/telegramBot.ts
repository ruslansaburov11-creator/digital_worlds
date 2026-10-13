// The Telegram bot is an extra entrance to the same Life Dashboard. The start payload is the product id (slug) of the website, the bot
// opens the matching module of the existing app as a Mini App.
export const BOT_USERNAME = "RuslanLifeDashboardBot";
const SLUG = /^[a-z0-9-]{1,40}$/;

/** https://t.me/RuslanLifeDashboardBot?start=<product-slug> */
export function botLink(slug?: string): string {
  const base = `https://t.me/${BOT_USERNAME}`;
  return slug && SLUG.test(slug) ? `${base}?start=${slug}` : base;
}
