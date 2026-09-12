export type ProductVisual = "planner" | "habits" | "tasks" | "finance" | "bundle";

export interface Product {
  id: string;
  title: string;
  description: string;
  price: number;
  originalPrice?: number;
  currency: string;
  paymentUrl: string;
  visual: ProductVisual;
  featured?: boolean;
  badge?: string;
}

// Replace `paymentUrl` with real checkout links when ready.
export const products: Product[] = [
  {
    id: "weekly-planner",
    title: "Недельный планер",
    description:
      "Задачи, цели и баланс между работой и личным — на одной странице, по дням недели.",
    price: 1200,
    currency: "₽",
    paymentUrl: "PASTE_PAYMENT_LINK_HERE",
    visual: "planner",
  },
  {
    id: "habit-tracker",
    title: "Трекер привычек",
    description: "Прогресс без давления — наглядно за неделю и месяц, без перегруза.",
    price: 1300,
    currency: "₽",
    paymentUrl: "PASTE_PAYMENT_LINK_HERE",
    visual: "habits",
  },
  {
    id: "task-tracker",
    title: "Трекер задач",
    description: "Приоритеты и статусы — меньше хаоса, больше сделанного.",
    price: 1100,
    currency: "₽",
    paymentUrl: "PASTE_PAYMENT_LINK_HERE",
    visual: "tasks",
  },
  {
    id: "finance-tracker",
    title: "Финансовый трекер",
    description: "План и факт по категориям, баланс по дням — ясность в деньгах.",
    price: 1400,
    currency: "₽",
    paymentUrl: "PASTE_PAYMENT_LINK_HERE",
    visual: "finance",
  },
  {
    id: "complete-bundle",
    title: "Все 4 вместе",
    description: "Недельный планер, привычки, задачи и финансы одним комплектом.",
    price: 2490,
    originalPrice: 5000,
    currency: "₽",
    paymentUrl: "PASTE_PAYMENT_LINK_HERE",
    visual: "bundle",
    featured: true,
    badge: "BEST VALUE",
  },
];
