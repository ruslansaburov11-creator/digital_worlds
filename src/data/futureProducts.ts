// Future directions: shown publicly with their prices, status "Скоро", no payment until a real launch.
// To launch one: add its slug/payment flow like the Life Dashboard modules and flip `live`.
export type FutureIcon = "guide" | "mini" | "course" | "community";

export interface FutureProduct {
  id: string;
  title: string;
  description: string;
  icon: FutureIcon;
  price: string; // formatted, e.g. "2 990"
  period?: string; // e.g. "/мес"
  live: false;
}

export const education: FutureProduct[] = [
  {
    id: "ai-guides",
    title: "AI-гайды",
    description: "Практические инструкции по работе с AI: от задачи до готового результата.",
    icon: "guide",
    price: "990",
    live: false,
  },
  {
    id: "mini-courses",
    title: "Мини-курсы",
    description: "Короткие уроки на один навык, которые можно применить в тот же день.",
    icon: "mini",
    price: "2 990",
    live: false,
  },
  {
    id: "full-courses",
    title: "Полноценные курсы",
    description: "Система обучения от основ до результата: модули, практика и проекты.",
    icon: "course",
    price: "12 900",
    live: false,
  },
];

export const community: FutureProduct = {
  id: "community",
  title: "Закрытое комьюнити",
  description: "Пространство для тех, кто создаёт: разборы, эксперименты и общение внутри команды.",
  icon: "community",
  price: "1 490",
  period: "/мес",
  live: false,
};
