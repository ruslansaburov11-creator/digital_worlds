// Free materials library (lead magnets), served at /free (catalogue) and /free/:slug (one material).
// This file is the single place to add one: append an entry to `freeMaterials` and its page exists — no other code changes.
// Every material also answers on its number: /free/001 → the same page as /free/motion-design.
//
// Digital Map is just one of them (a standalone lead magnet), not the name of the whole library.

import { appUrl } from "../lib/surface";
import prompt001 from "./materials/001-motion-design.md?raw";

export type MaterialCategory = "prompts" | "checklists" | "guides" | "templates" | "workflows" | "skills";

export const categories: { id: MaterialCategory; label: string }[] = [
  { id: "prompts", label: "Промпты" },
  { id: "checklists", label: "Чек-листы" },
  { id: "guides", label: "Гайды" },
  { id: "templates", label: "Шаблоны" },
  { id: "workflows", label: "Workflows" },
  { id: "skills", label: "AI Skills" },
];

export const categoryLabel = (id: MaterialCategory) => categories.find((c) => c.id === id)?.label ?? id;

export type MaterialContent =
  /**
   * a file served from this site (public/materials/...) or, later, a Supabase Storage URL.
   * `preview: "pdf"` adds the "Открыть / Скачать" buttons and an inline viewer on desktop browsers.
   */
  | { kind: "file"; url: string; fileLabel: string; preview?: "pdf"; downloadName?: string }
  /** content shown on the page itself */
  | { kind: "web"; sections: { title: string; text: string }[] }
  /** a prompt: shown in full with a Copy button and a download as a text file */
  | { kind: "prompt"; text: string; downloadName: string };

export interface RelatedProduct {
  label: string;
  description?: string;
  href: string;
}

export interface FreeMaterial {
  /** the URL part: /free/<slug> */
  slug: string;
  /** three-digit number, also a short link: /free/<id> */
  id: string;
  category: MaterialCategory;
  title: string;
  /** one line, shown right under the title and on the catalogue card */
  shortDescription: string;
  /** a few lines about what it is and what you get */
  description: string;
  /** square image in public/materials/covers/ */
  cover?: string;
  /** what you need to use it */
  tools?: string[];
  /** step-by-step how to use it */
  howTo?: string[];
  /** button text when the material is behind a "receive" tap (files); prompts are shown at once */
  cta?: string;
  content: MaterialContent;
  /** extra files to download */
  downloads?: { label: string; url: string; downloadName?: string }[];
  /** the Reel the material comes from (or the profile until the Reel is published) */
  reelUrl?: string;
  /** Instagram / ManyChat keyword that sends this material */
  keyword?: string;
  /** slugs of other materials to recommend */
  related?: string[];
  /** the next step shown after the material; Life Dashboard when omitted */
  relatedProduct?: RelatedProduct;
  /** ISO date, newest first in the catalogue */
  publishedAt: string;
}

// Life Dashboard lives on its own address (app.ruslanvale.com): signed-out visitors are sent to its login.
export const lifeDashboardNextStep: RelatedProduct = {
  label: "Life Dashboard",
  description: "Личный кабинет: привычки, задачи, планирование и финансы",
  href: appUrl("/"),
};

export const instagramUrl = "https://www.instagram.com/ruslanvale/";

export const freeMaterials: FreeMaterial[] = [
  {
    slug: "motion-design",
    id: "001",
    category: "prompts",
    title: "Motion Design без After Effects",
    shortDescription: "Промпт, которым сделан REEL #001: 3D-текст, неон, частицы, морфинг и синхрон с голосом — только кодом.",
    description:
      "Вставляешь промпт в Claude Code — и он собирает вертикальный ролик 1080×1920 на Remotion и Three.js: объёмная кириллица, движение камеры, пост-эффекты, звуковая волна от твоего голоса и финал с призывом. Без After Effects, шаблонов и платных API.",
    cover: "/materials/covers/001-motion-design.jpg",
    tools: [
      "Claude Code (нужна подписка Claude)",
      "Node.js 20+ — бесплатно, nodejs.org",
      "FFmpeg — бесплатно",
      "Python 3 — для таймингов голоса через faster-whisper, бесплатно",
      "Озвучка: свой голос на телефон или любой сервис синтеза речи",
    ],
    howTo: [
      "Установи Node.js и FFmpeg, создай пустую папку и открой её в Claude Code.",
      "Скопируй промпт кнопкой ниже и замени всё, что в [квадратных скобках]: свой текст озвучки, цвет, слово для финала.",
      "Вставь промпт в Claude Code. Сначала он сделает тест на 8–12 секунд и остановится — посмотри и скажи, что поправить.",
      "Положи файл озвучки в папку проекта и напиши «собирай полный ролик» — анимация сама привяжется к словам.",
      "Попроси проверить кадры на обрезку и пересвет и отрендерить MP4. Готовый файл — сразу в Reels.",
    ],
    content: { kind: "prompt", text: prompt001, downloadName: "001-motion-design-prompt.md" },
    reelUrl: instagramUrl,
    keyword: "КОД",
    related: ["digital-map"],
    publishedAt: "2026-12-11",
  },
  {
    slug: "digital-map",
    id: "000",
    category: "guides",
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
    keyword: "КАРТА",
    related: ["motion-design"],
    publishedAt: "2026-10-01",
  },
];

/** by slug, or by number (/free/001) */
export function findMaterial(slugOrId: string): FreeMaterial | undefined {
  const k = slugOrId.toLowerCase();
  return freeMaterials.find((m) => m.slug === k || m.id === k);
}

/** related materials first, then the newest others; never the material itself */
export function recommendFor(material: FreeMaterial, limit = 3): FreeMaterial[] {
  const picked = (material.related ?? [])
    .map((s) => findMaterial(s))
    .filter((m): m is FreeMaterial => m !== undefined && m.slug !== material.slug);
  const rest = [...freeMaterials]
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .filter((m) => m.slug !== material.slug && !picked.includes(m));
  return [...picked, ...rest].slice(0, limit);
}
