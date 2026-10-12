// Free materials (lead magnets), served at /free/:slug. This file is the single place to add one:
// append an entry to `freeMaterials` and its page exists — no other code changes.
//
// Digital Map is just one of them (a standalone lead magnet), not the name of the whole library.

import { appUrl } from "../lib/surface";

export type MaterialContent =
  /**
   * a file served from this site (public/materials/...) or, later, a Supabase Storage URL.
   * `preview: "pdf"` adds the "Открыть / Скачать" buttons and an inline viewer on desktop browsers.
   */
  | { kind: "file"; url: string; fileLabel: string; preview?: "pdf"; downloadName?: string }
  /** content shown on the page itself */
  | { kind: "web"; sections: { title: string; text: string }[] };

export interface RelatedProduct {
  label: string;
  description?: string;
  href: string;
}

export interface FreeMaterial {
  /** the URL part: /free/<slug> */
  slug: string;
  title: string;
  /** one line, shown right under the title */
  shortDescription: string;
  /** a few lines, shown before the material is received */
  description: string;
  /** button text (default "Получить бесплатно") */
  cta?: string;
  content: MaterialContent;
  /** the next step shown after the material; Life Dashboard when omitted */
  relatedProduct?: RelatedProduct;
}

// Life Dashboard lives on its own address (app.ruslanvale.com): signed-out visitors are sent to its login.
export const lifeDashboardNextStep: RelatedProduct = {
  label: "Life Dashboard",
  description: "Личный кабинет: привычки, задачи, планирование и финансы",
  href: appUrl("/"),
};

export const freeMaterials: FreeMaterial[] = [
  {
    slug: "digital-map",
    title: "Digital Map",
    shortDescription: "Карта цифровых инструментов и AI-сервисов, которые ускоряют работу.",
    description:
      "Без лишнего шума и сложных настроек: какие инструменты реально нужны и как они связаны между собой.",
    content: {
      kind: "file",
      url: "/materials/digital-map.pdf",
      fileLabel: "Открыть Digital Map (PDF)",
      preview: "pdf",
      downloadName: "Digital-Map.pdf",
    },
  },
];

export function findMaterial(slug: string): FreeMaterial | undefined {
  return freeMaterials.find((m) => m.slug === slug);
}
