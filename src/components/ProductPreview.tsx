import { useEffect, useState } from "react";
import type { ProductVisual } from "../data/products";
import { useReducedMotion } from "../hooks/useReducedMotion";

// "Посмотреть внутри": a read-only look at the real Life Dashboard screen of a module. These are optimized photographs of the real
// app (dark theme, demo account, no personal data) saved as small WebP files: no app code, no requests, no Auth, nothing to click.
// The files are only requested after the visitor shows interest in a card (hover / focus / touch).
// Re-create them with tests/e2e/capture-previews.mjs when the app's look changes.
const ALT: Record<string, string> = {
  habits: "Экран «Привычки» в Life Dashboard: сетка привычек по неделям, цветные отметки и прогресс",
  tasks: "Экран «Задачи» в Life Dashboard: список задач со статусами, приоритетами и дедлайнами",
  today: "Экран «Сегодня» в Life Dashboard: день, привычки и задачи на сегодня",
  week: "Экран «Неделя» в Life Dashboard: семь дней с распределёнными задачами",
  finance: "Экран «Финансы» в Life Dashboard: доходы, расходы, бюджет и расходы по категориям",
  analytics: "Экран «Аналитика» в Life Dashboard: показатели, графики и тренды",
};
// the order of the real navigation of the app
const FULL_ORDER = ["habits", "today", "tasks", "finance", "week", "analytics"] as const;
const FULL_ALT = "Life Dashboard целиком: навигация по шести модулям и их экраны";

const card = (id: string) => ({ src: `/previews/${id}-card.webp`, srcSet: `/previews/${id}-card-600.webp 600w, /previews/${id}-card.webp 1000w`, sizes: "(max-width: 620px) 90vw, 400px" });
const full = (id: string) => ({ src: `/previews/${id}-full.webp`, srcSet: `/previews/${id}-full-700.webp 700w, /previews/${id}-full.webp 1200w`, sizes: "(max-width: 900px) 90vw, 580px" });

export function ProductPreview({ type, wanted, shown }: { type: ProductVisual; wanted: boolean; shown: boolean }) {
  const reduced = useReducedMotion();
  const isFull = type === "full";
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(1);        // the full set shows the first screen, then pulls in the next ones one by one

  // the FULL composition walks through the real navigation: one screen after another (only while it is on view)
  useEffect(() => {
    if (!isFull || !shown || reduced) return;
    const t = window.setInterval(() => { if (!document.hidden) setIndex((i) => (i + 1) % FULL_ORDER.length); }, 2600);
    return () => window.clearInterval(t);
  }, [isFull, shown, reduced]);
  useEffect(() => { if (isFull && wanted && loaded < FULL_ORDER.length) { const t = window.setTimeout(() => setLoaded((n) => n + 1), 900); return () => window.clearTimeout(t); } }, [isFull, wanted, loaded]);
  const visibleIndex = Math.min(index, loaded - 1);

  if (!wanted) return <div className="pv-preview" aria-hidden="true" />;
  return (
    <div className="pv-preview" aria-hidden={!shown}>
      {isFull ? (
        <>
          {FULL_ORDER.slice(0, loaded).map((id, i) => (
            <img key={id} className={`pv-shot ${i === visibleIndex ? "on" : ""}`} {...full(id)} alt={i === visibleIndex ? FULL_ALT : ""} width={1200} height={600} loading="lazy" decoding="async" draggable={false} />
          ))}
          <div className="pv-dots">
            {FULL_ORDER.map((id, i) => (
              <button key={id} type="button" className={i === visibleIndex ? "on" : ""} tabIndex={shown ? 0 : -1} aria-label={`Экран ${i + 1} из ${FULL_ORDER.length}`} onClick={() => { setLoaded(FULL_ORDER.length); setIndex(i); }} />
            ))}
          </div>
        </>
      ) : (
        <img className="pv-shot on" {...card(type)} alt={ALT[type] ?? ""} width={1000} height={500} loading="lazy" decoding="async" draggable={false} />
      )}
    </div>
  );
}
