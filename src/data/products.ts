// Life Dashboard catalogue shown on the landing page: six modules + the full set.
// All seven products are bought through our own checkout (`live: true`): `id` is the product slug in the database and the
// SERVER decides the real price (the price on the card is only a fallback until the live catalogue answers).

export type ProductVisual = "habits" | "tasks" | "today" | "week" | "finance" | "analytics" | "full";

export interface Product {
  /** product slug in the database for sold products; a stable key for the others */
  id: string;
  /** short module code shown on the card, e.g. HABITS */
  label: string;
  title: string;
  description: string;
  price: number;
  /** sum of the separate modules (set on the full set to show the saving) */
  originalPrice?: number;
  currency: string;
  visual: ProductVisual;
  featured?: boolean;
  badge?: string;
  /** module codes the full set contains */
  includes?: string[];
  /** true = sold through our own checkout; every other product cannot be bought yet */
  live?: boolean;
}

const modules: Product[] = [
  {
    id: "habit-tracker",
    label: "HABITS",
    title: "Трекер привычек",
    description: "Чтобы полезные действия не оставались обещаниями себе. Отмечай выполнение, следи за сериями и регулярностью.",
    price: 990,
    currency: "₽",
    visual: "habits",
    live: true,
  },
  {
    id: "task-tracker",
    label: "TASKS",
    title: "Трекер задач",
    description: "Чтобы ничего не держать в голове. Собери дела, расставь приоритеты и доводи их до результата.",
    price: 990,
    currency: "₽",
    visual: "tasks",
    live: true,
  },
  {
    id: "today",
    label: "TODAY",
    title: "Сегодня",
    description: "Чтобы видеть только то, что действительно важно сегодня, без шума всей недели.",
    price: 790,
    currency: "₽",
    visual: "today",
    live: true,
  },
  {
    id: "weekly-planner",
    label: "WEEK",
    title: "Недельный планер",
    description: "Чтобы распределить нагрузку между днями и понимать неделю целиком.",
    price: 990,
    currency: "₽",
    visual: "week",
    live: true,
  },
  {
    id: "finance-tracker",
    label: "FINANCE",
    title: "Финансовый трекер",
    description: "Чтобы видеть доходы, расходы и баланс и понимать, куда уходят деньги.",
    price: 1190,
    currency: "₽",
    visual: "finance",
    live: true,
  },
  {
    id: "analytics",
    label: "ANALYTICS",
    title: "Аналитика",
    description: "Чтобы видеть не отдельные отметки, а общую картину прогресса и изменения со временем.",
    price: 1290,
    currency: "₽",
    visual: "analytics",
    live: true,
  },
];

const modulesTotal = modules.reduce((sum, m) => sum + m.price, 0);

const full: Product = {
  id: "full-life-dashboard",
  label: "FULL",
  title: "Full Life Dashboard",
  description: "Все 6 модулей в одной системе.",
  price: 3490,
  originalPrice: modulesTotal,
  currency: "₽",
  visual: "full",
  featured: true,
  badge: "РЕКОМЕНДУЕМЫЙ ВАРИАНТ",
  includes: modules.map((m) => m.label),
  live: true,
};

export const products: Product[] = [...modules, full];
