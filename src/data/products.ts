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
    description: "Формируй привычки, отмечай дни и следи за серией без перегруженных таблиц.",
    price: 990,
    currency: "₽",
    visual: "habits",
    live: true,
  },
  {
    id: "task-tracker",
    label: "TASKS",
    title: "Трекер задач",
    description: "Собери задачи в одном месте, расставь приоритеты и доводи их до готового результата.",
    price: 990,
    currency: "₽",
    visual: "tasks",
    live: true,
  },
  {
    id: "today",
    label: "TODAY",
    title: "Сегодня",
    description: "Только задачи и события, которые действительно важны сегодня.",
    price: 790,
    currency: "₽",
    visual: "today",
    live: true,
  },
  {
    id: "weekly-planner",
    label: "WEEK",
    title: "Недельный планер",
    description: "Вся неделя перед глазами: планы, нагрузка и баланс между днями.",
    price: 990,
    currency: "₽",
    visual: "week",
    live: true,
  },
  {
    id: "finance-tracker",
    label: "FINANCE",
    title: "Финансовый трекер",
    description: "Доходы, расходы и баланс — чтобы всегда понимать, куда уходят деньги.",
    price: 1190,
    currency: "₽",
    visual: "finance",
    live: true,
  },
  {
    id: "analytics",
    label: "ANALYTICS",
    title: "Аналитика",
    description: "Общая картина прогресса по всем модулям и изменениям со временем.",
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
  description: "Все 6 модулей в одной системе: привычки, задачи, день, неделя, финансы и аналитика.",
  price: 3490,
  originalPrice: modulesTotal,
  currency: "₽",
  visual: "full",
  featured: true,
  badge: "ПОЛНАЯ СИСТЕМА",
  includes: modules.map((m) => m.label),
  live: true,
};

export const products: Product[] = [...modules, full];
