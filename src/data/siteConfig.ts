// Central config — edit values here to update copy across the whole site.
export const siteConfig = {
  name: "RUSLAN VALE",
  shortName: "RV",
  handle: "@digital_worlds_architect",
  telegramUrl: "https://t.me/DigitalWorldsru",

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
  },

  products: {
    eyebrow: "DIGITAL PRODUCTS",
    title: "Инструменты для порядка,\nфокуса и контроля.",
    description: "Инструменты для порядка, фокуса и контроля.",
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
      "Entrepreneur. Рассказываю про AI-инструменты простым языком: контент, автоматизация и digital-бизнес — без лишнего шума.",
    image: "/images/character.png",
  },

  telegram: {
    eyebrow: "TELEGRAM",
    title: "Больше идей — в Telegram",
    description:
      "Разбираю цифровые инструменты, AI, создание продуктов, работу с контентом и развитие digital-проектов.",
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
