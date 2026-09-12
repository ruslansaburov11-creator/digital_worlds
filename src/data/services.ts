export type ServiceStatus = "AVAILABLE" | "SOON";
export type ServiceVisualType = "radar" | "network" | "devices" | "layers";

export interface Service {
  id: string;
  title: string;
  shortDescription: string;
  visual: ServiceVisualType;
  status: ServiceStatus;
  cta: string;
}

export const services: Service[] = [
  {
    id: "digital-strategy",
    title: "Digital Strategy",
    shortDescription: "Позиционирование, план действий и приоритеты для роста в цифровой среде.",
    visual: "radar",
    status: "AVAILABLE",
    cta: "Обсудить",
  },
  {
    id: "content-ai",
    title: "Content & AI",
    shortDescription: "Контент-системы и AI-инструменты, которые ускоряют производство и качество.",
    visual: "network",
    status: "AVAILABLE",
    cta: "Обсудить",
  },
  {
    id: "web-digital",
    title: "Web / Digital",
    shortDescription: "Сайты, лендинги и цифровые интерфейсы с акцентом на результат и эстетику.",
    visual: "devices",
    status: "AVAILABLE",
    cta: "Обсудить",
  },
  {
    id: "product-development",
    title: "Product Development",
    shortDescription: "От идеи до готового цифрового продукта — структура, дизайн, реализация.",
    visual: "layers",
    status: "AVAILABLE",
    cta: "Обсудить",
  },
];
