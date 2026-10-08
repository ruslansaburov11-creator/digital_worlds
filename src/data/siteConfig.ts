// Central config — edit values here to update copy across the whole site.
export const siteConfig = {
  name: "RUSLAN VALE",
  shortName: "RV",
  handle: "@digital_worlds_architect",
  telegramUrl: "https://t.me/DigitalWorldsru",
  // Where free-resource email submissions are forwarded (Zapier / Make / Google Sheets webhook, etc.)
  leadWebhookUrl: "https://script.google.com/macros/s/AKfycbw1rT17PQzmxlLVj8f7jzCKvIjkvELJxq0-PRElFDzjKGYZauNr8g8vk6TTQAzSo9Ha/exec",

  nav: [
    { label: "Продукты", href: "#products" },
    { label: "Услуги", href: "#services" },
    { label: "Обо мне", href: "#about" },
    { label: "Telegram", href: "#telegram" },
    { label: "Комьюнити", href: "#community" },
    { label: "Обучение", href: "#education" },
  ],

  hero: {
    eyebrow: "DIGITAL CREATOR / DIGITAL PRODUCTS",
    titleLines: ["BUILD.", "CREATE.", "EVOLVE."],
    description:
      "Цифровые продукты, инструменты и решения, которые помогают превращать идеи в результат.",
    primaryCta: { label: "Смотреть продукты", href: "#products" },
    secondaryCta: { label: "Мои услуги", href: "#services" },
    tertiaryCta: { label: "Telegram", href: "#telegram" },
    // short product anchor shown under the description
    anchor: "Life Dashboard — система для привычек, задач, планирования и финансов.",
  },

  products: {
    eyebrow: "LIFE DASHBOARD",
    title: "Шесть модулей.\nОдна система.",
    description:
      "Привычки, задачи, день, неделя, финансы и аналитика — шесть модулей одной системы. Бери по отдельности или сразу всё.",
  },

  services: {
    eyebrow: "SERVICES",
    title: "Услуги под ваши задачи",
    description: "Стратегия, контент и продукт — то, что реально двигает результат.",
  },

  about: {
    eyebrow: "ABOUT ME",
    title: "Ruslan Vale",
    description:
      "Создаю цифровые продукты и экспериментирую с AI. Показываю инструменты, автоматизацию и digital-бизнес без лишнего шума.",
    image: "/images/character.png",
  },

  telegram: {
    eyebrow: "TELEGRAM",
    title: "Закулисье проектов — в Telegram",
    description:
      "AI, цифровые продукты, эксперименты и то, как я собираю всё это на практике.",
    cta: "Перейти в Telegram →",
  },

  community: {
    eyebrow: "COMMUNITY",
    title: "Пространство для людей,\nкоторые создают.",
    description: "Комьюнити находится в разработке.",
    cta: "Скоро",
  },

  education: {
    eyebrow: "EDUCATION",
    title: "Практические знания\nбез информационного шума.",
    description: "Курсы и обучение находятся в разработке.",
    cta: "Скоро",
  },

  footer: {
    tagline: "Built for the next version.",
  },
} as const;
