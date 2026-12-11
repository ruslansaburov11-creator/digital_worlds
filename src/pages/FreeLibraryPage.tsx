import { useEffect, useState } from "react";
import { categories, categoryLabel, freeMaterials } from "../data/freeMaterials";
import type { MaterialCategory } from "../data/freeMaterials";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import "./FreeResourcePage.css";

// /free — the library of free materials, newest first, filtered by category (?c=prompts keeps the filter in the link).
export function FreeLibraryPage() {
  const initial = (() => {
    try {
      const c = new URL(window.location.href).searchParams.get("c");
      return categories.some((x) => x.id === c) ? (c as MaterialCategory) : null;
    } catch {
      return null;
    }
  })();
  const [cat, setCat] = useState<MaterialCategory | null>(initial);

  useEffect(() => {
    document.title = "Бесплатные материалы · RUSLAN VALE";
  }, []);

  function pick(c: MaterialCategory | null) {
    setCat(c);
    const u = new URL(window.location.href);
    if (c) u.searchParams.set("c", c);
    else u.searchParams.delete("c");
    window.history.replaceState(null, "", u.pathname + u.search);
  }

  const list = [...freeMaterials].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).filter((m) => !cat || m.category === cat);
  const count = (c: MaterialCategory) => freeMaterials.filter((m) => m.category === c).length;

  return (
    <>
      <Navbar />
      <main className="section free-resource-main material-main">
        <div className="container material-container library">
          <header className="library-head">
            <span className="eyebrow">БЕСПЛАТНО</span>
            <h1>Библиотека материалов</h1>
            <p className="resource-lead">Промпты, гайды, шаблоны и workflows из моих Reels. Без регистрации — открыл и пользуешься.</p>
          </header>

          <nav className="library-filter" aria-label="Категории">
            <button className={`library-chip${cat === null ? " is-active" : ""}`} onClick={() => pick(null)}>
              Все <span>{freeMaterials.length}</span>
            </button>
            {categories.map((c) => (
              <button key={c.id} className={`library-chip${cat === c.id ? " is-active" : ""}`} onClick={() => pick(c.id)} disabled={count(c.id) === 0}>
                {c.label} <span>{count(c.id)}</span>
              </button>
            ))}
          </nav>

          {list.length === 0 ? (
            <p className="resource-description library-empty">В этой категории скоро появятся материалы.</p>
          ) : (
            <div className="material-grid library-grid">
              {list.map((m) => (
                <a key={m.slug} href={`/free/${m.slug}`} className="material-card">
                  {m.cover ? <img src={m.cover} alt="" loading="lazy" /> : <span className="material-card-placeholder">#{m.id}</span>}
                  <span className="material-card-meta">
                    #{m.id} · {categoryLabel(m.category)}
                  </span>
                  <span className="material-card-title">{m.title}</span>
                  <span className="material-card-desc">{m.shortDescription}</span>
                </a>
              ))}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
