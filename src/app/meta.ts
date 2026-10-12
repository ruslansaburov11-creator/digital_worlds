// Module registry of the app: the original Habit Flow titles / descriptions / benefits (AccessService.gs), mapped to routes and products.
export interface ModuleMeta { id: string; route: string; title: string; icon: string; description: string; benefits: string[]; product: string }

export const MODULES: ModuleMeta[] = [
  { id: "HABITS", route: "/habits", title: "Привычки", icon: "✓", product: "habit-tracker", description: "Формируйте привычки и отслеживайте серии.", benefits: ["Ежедневные отметки", "Серии и статистика", "Гибкие цели по месяцам"] },
  { id: "TODAY", route: "/today", title: "Сегодня", icon: "☀️", product: "today", description: "Всё важное на сегодня в одном месте.", benefits: ["Задачи и привычки на сегодня", "Просроченное — сразу на виду", "Быстрый ежедневный обзор"] },
  { id: "TASKS", route: "/tasks", title: "Задачи", icon: "📋", product: "task-tracker", description: "Планируйте задачи, приоритеты и дедлайны.", benefits: ["Статусы и приоритеты", "Дедлайны и просрочки", "Фильтры, поиск, сортировка"] },
  { id: "FINANCE", route: "/finance", title: "Финансы", icon: "💰", product: "finance-tracker", description: "Контролируйте доходы, расходы, бюджет и остаток в одном dashboard.", benefits: ["Доходы и расходы по категориям", "Месячный бюджет и план/факт", "Баланс и история операций"] },
  { id: "WEEK", route: "/week", title: "Неделя", icon: "🗓️", product: "weekly-planner", description: "Планируйте неделю и держите фокус.", benefits: ["Недельный план по дням", "Нагрузка и прогресс недели", "Фокус недели и перенос задач"] },
  { id: "ANALYTICS", route: "/analytics", title: "Аналитика", icon: "📊", product: "analytics", description: "Единая аналитика по привычкам, задачам и финансам: тренды, сравнение периодов, лучшие дни.", benefits: ["KPI и графики по привычкам, задачам и финансам", "Сравнение периодов (неделя/месяц/год)", "Лучшие дни и регулярность привычек"] },
];
export const FULL_PRODUCT = "full-life-dashboard";
export const META_BY_ID: Record<string, ModuleMeta> = Object.fromEntries(MODULES.map((m) => [m.id, m]));
