import { useEffect, useRef, useState } from "react";
import { categoryLabel, findMaterial, lifeDashboardNextStep, recommendFor } from "../data/freeMaterials";
import type { FreeMaterial, MaterialContent } from "../data/freeMaterials";
import { claimMaterial } from "../lib/claimMaterial";
import { trackMaterial } from "../lib/materialAnalytics";
import { siteConfig } from "../data/siteConfig";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import "./FreeResourcePage.css";

// Browsers that can show a PDF inside a page (a real desktop viewer). Phones either show only page 1
// or just download, so there the two buttons are the whole experience.
function canPreviewPdf(): boolean {
  const nav = navigator as Navigator & { pdfViewerEnabled?: boolean };
  return nav.pdfViewerEnabled === true && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // older iOS / insecure context: the hidden textarea route
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

function downloadText(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function PromptView({ material, text, downloadName }: { material: FreeMaterial; text: string; downloadName: string }) {
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");
  const [inView, setInView] = useState(false);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: "0px 0px -40% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  async function copy() {
    const ok = await copyText(text);
    setCopied(ok ? "ok" : "fail");
    if (ok) trackMaterial("copy_prompt", material.slug);
    setTimeout(() => setCopied("idle"), 2500);
  }
  const label = copied === "ok" ? "Скопировано ✓" : copied === "fail" ? "Выдели текст вручную" : "Скопировать промпт";
  return (
    <section ref={ref} className="material-block material-prompt" aria-labelledby="prompt-title">
      <div className="material-prompt-head">
        <h2 id="prompt-title">Промпт</h2>
        <div className="material-prompt-actions">
          <button className="btn btn-primary" onClick={copy}>
            {label}
          </button>
          <button
            className="btn"
            onClick={() => {
              downloadText(text, downloadName);
              trackMaterial("download", material.slug, downloadName);
            }}
          >
            Скачать .md
          </button>
        </div>
      </div>
      <pre className="material-prompt-text" tabIndex={0}>
        {text}
      </pre>
      {/* phones: the Copy button stays under the thumb while the long prompt scrolls */}
      <div className={`material-sticky-copy${inView ? " is-visible" : ""}`}>
        <button className="btn btn-primary" onClick={copy}>
          {label}
        </button>
      </div>
    </section>
  );
}

function MaterialView({ material, content }: { material: FreeMaterial; content: MaterialContent }) {
  if (content.kind === "prompt") return <PromptView material={material} text={content.text} downloadName={content.downloadName} />;
  if (content.kind === "file") {
    const onDownload = () => trackMaterial("download", material.slug, content.url);
    if (content.preview !== "pdf") {
      return (
        <>
          <p className="resource-ready">Материал готов.</p>
          <a href={content.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary" onClick={onDownload}>
            {content.fileLabel}
          </a>
        </>
      );
    }
    return (
      <>
        <p className="resource-ready">Материал готов.</p>
        <div className="resource-actions">
          <a href={content.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary" onClick={onDownload}>
            Открыть PDF
          </a>
          <a href={content.url} download={content.downloadName} className="btn" onClick={onDownload}>
            Скачать PDF
          </a>
        </div>
        {canPreviewPdf() && (
          <object className="resource-pdf" data={`${content.url}#view=FitH`} type="application/pdf" aria-label="PDF">
            <p className="resource-hint">Просмотр недоступен в этом браузере — откройте файл кнопкой выше.</p>
          </object>
        )}
      </>
    );
  }
  return (
    <div className="resource-web">
      {content.sections.map((section) => (
        <section key={section.title} className="resource-section">
          <h2>{section.title}</h2>
          <p>{section.text}</p>
        </section>
      ))}
    </div>
  );
}

// /free/:slug (or /free/<number>) — the person lands on the material they came for and gets it right here,
// with no sign-up and no password. Prompts are shown at once (people come from a ManyChat link for exactly that);
// files keep the "Получить бесплатно" tap. Where they came from is saved by the first-touch attribution (App.tsx)
// and sent with every analytics event (src/lib/materialAnalytics.ts).
export function FreeResourcePage({ slug }: { slug: string }) {
  const material = findMaterial(slug);
  const immediate = material?.content.kind === "prompt";
  const [content, setContent] = useState<MaterialContent | null>(immediate && material ? material.content : null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!material) return;
    document.title = `${material.title} — бесплатно · RUSLAN VALE`;
    trackMaterial("view", material.slug);
    // a number link (/free/001) shows the permanent slug in the address bar, keeping ?source=… for attribution
    if (slug.toLowerCase() !== material.slug) {
      window.history.replaceState(null, "", `/free/${material.slug}${window.location.search}`);
    }
  }, [material, slug]);

  async function receive() {
    if (!material) return;
    setBusy(true);
    setContent(await claimMaterial(material));
    trackMaterial("receive", material.slug);
    setBusy(false);
  }

  if (!material) {
    return (
      <>
        <Navbar />
        <main className="section free-resource-main">
          <div className="container">
            <div className="resource-card">
              <span className="eyebrow">БЕСПЛАТНО</span>
              <h1>Материал не найден</h1>
              <p className="resource-lead">Похоже, ссылка устарела или неверна. Все материалы — в библиотеке.</p>
              <a href="/free" className="btn btn-primary">
                Открыть библиотеку
              </a>
            </div>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  const next = material.relatedProduct ?? lifeDashboardNextStep;
  const more = recommendFor(material);
  const shown = Boolean(content);

  return (
    <>
      <Navbar />
      <main className="section free-resource-main material-main">
        <div className="container material-container">
          <a href="/free" className="material-back">
            ← Все бесплатные материалы
          </a>

          <header className="material-hero">
            {material.cover && <img className="material-cover" src={material.cover} alt="" width={600} height={600} />}
            <div className="material-hero-text">
              <div className="material-tags">
                <span className="eyebrow">БЕСПЛАТНО</span>
                <span className="material-tag">#{material.id}</span>
                <span className="material-tag">{categoryLabel(material.category)}</span>
              </div>
              <h1>{material.title}</h1>
              <p className="resource-lead">{material.shortDescription}</p>
              <p className="resource-description">{material.description}</p>
              {!shown && (
                <>
                  <button className="btn btn-primary" onClick={receive} disabled={busy}>
                    {busy ? "Секунду…" : (material.cta ?? "Получить бесплатно")}
                  </button>
                  <p className="resource-hint">Без регистрации и пароля.</p>
                </>
              )}
            </div>
          </header>

          {material.tools && material.tools.length > 0 && (
            <section className="material-block">
              <h2>Что понадобится</h2>
              <ul className="material-tools">
                {material.tools.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          )}

          {material.howTo && material.howTo.length > 0 && (
            <section className="material-block">
              <h2>Как использовать</h2>
              <ol className="material-steps">
                {material.howTo.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </section>
          )}

          {content &&
            (content.kind === "prompt" ? (
              <MaterialView material={material} content={content} />
            ) : (
              <div className="resource-card">
                <MaterialView material={material} content={content} />
              </div>
            ))}

          {shown && material.downloads && material.downloads.length > 0 && (
            <section className="material-block">
              <h2>Файлы</h2>
              <div className="resource-actions material-left">
                {material.downloads.map((d) => (
                  <a key={d.url} href={d.url} download={d.downloadName} className="btn" onClick={() => trackMaterial("download", material.slug, d.url)}>
                    {d.label}
                  </a>
                ))}
              </div>
            </section>
          )}

          {shown && (
            <div className="material-links">
              {material.reelUrl && (
                <a href={material.reelUrl} target="_blank" rel="noopener noreferrer" className="material-link" onClick={() => trackMaterial("open_reel", material.slug, material.reelUrl)}>
                  <span className="material-link-label">Instagram</span>
                  <span className="material-link-title">Смотреть Reels →</span>
                </a>
              )}
              <a href={siteConfig.telegramUrl} target="_blank" rel="noopener noreferrer" className="material-link" onClick={() => trackMaterial("open_telegram", material.slug, siteConfig.telegramUrl)}>
                <span className="material-link-label">Telegram</span>
                <span className="material-link-title">Новые материалы первыми →</span>
              </a>
            </div>
          )}

          {shown && (
            <a href={next.href} className="resource-next-step" onClick={() => trackMaterial("open_product", material.slug, next.href)}>
              <span className="resource-next-step-label">Следующий шаг →</span>
              <span className="resource-next-step-title">{next.label}</span>
              {next.description && <span className="resource-next-step-desc">{next.description}</span>}
            </a>
          )}

          {more.length > 0 && (
            <section className="material-more">
              <h2>Ещё бесплатно</h2>
              <div className="material-grid">
                {more.map((m) => (
                  <a key={m.slug} href={`/free/${m.slug}`} className="material-card" onClick={() => trackMaterial("open_related", material.slug, m.slug)}>
                    {m.cover ? <img src={m.cover} alt="" loading="lazy" /> : <span className="material-card-placeholder">#{m.id}</span>}
                    <span className="material-card-meta">
                      #{m.id} · {categoryLabel(m.category)}
                    </span>
                    <span className="material-card-title">{m.title}</span>
                  </a>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
