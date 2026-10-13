// One switch for the whole payment UI. While it is off (Public Beta) the site shows products and prices, but no button leads
// to a payment: every "Buy" becomes a calm "Beta · продажи скоро". The payment architecture itself (checkout, webhook, entitlements)
// is untouched. Turn it on by setting VITE_SALES_ENABLED=true in the hosting environment and redeploying.
export const SALES_ENABLED = import.meta.env.VITE_SALES_ENABLED === "true";
export const SALES_SOON_LABEL = "Beta · продажи скоро";
export const TELEGRAM_BUY_EXTERNAL_MESSAGE = "Оплата откроется в браузере. После оплаты вернитесь в Telegram и войдите в тот же аккаунт: доступ появится там.";
export const SALES_SOON_MESSAGE = "Сейчас идёт Beta-тест. Продажи откроются совсем скоро.";
