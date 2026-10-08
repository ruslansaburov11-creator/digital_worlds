import { useState } from "react";
import { findMaterial, lifeDashboardNextStep } from "../data/freeMaterials";
import type { MaterialContent } from "../data/freeMaterials";
import { claimMaterial } from "../lib/claimMaterial";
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

function MaterialView({ content }: { content: MaterialContent }) {
  if (content.kind === "file") {
    if (content.preview !== "pdf") {
      return (
        <>
          <p className="resource-ready">Материал готов.</p>
          <a href={content.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
            {content.fileLabel}
          </a>
        </>
      );
    }
    return (
      <>
        <p className="resource-ready">Материал готов.</p>
        <div className="resource-actions">
          <a href={content.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
            Открыть PDF
          </a>
          <a href={content.url} download={content.downloadName} className="btn">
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

// /free/:slug — the person lands on the material they came for, taps "Получить бесплатно", sees the
// material right here, and gets a relevant next step below. No sign-up, no password.
// Where they came from (utm_source / source / campaign / content / ref) is saved on arrival by the
// existing first-touch attribution (src/lib/attribution.ts, called in App.tsx).
export function FreeResourcePage({ slug }: { slug: string }) {
  const material = findMaterial(slug);
  const [content, setContent] = useState<MaterialContent | null>(null);
  const [busy, setBusy] = useState(false);

  async function receive() {
    if (!material) return;
    setBusy(true);
    setContent(await claimMaterial(material));
    setBusy(false);
  }

  const next = material?.relatedProduct ?? lifeDashboardNextStep;

  return (
    <>
      <Navbar />
      <main className="section free-resource-main">
        <div className="container">
          {!material ? (
            <div className="resource-card">
              <span className="eyebrow">БЕСПЛАТНО</span>
              <h1>Материал не найден</h1>
              <p className="resource-lead">Похоже, ссылка устарела или неверна. Свежие материалы — в Telegram.</p>
              <a href="/" className="btn btn-primary">
                На главную
              </a>
            </div>
          ) : (
            <>
              <div className="resource-card">
                <span className="eyebrow">БЕСПЛАТНО</span>
                <h1>{material.title}</h1>
                <p className="resource-lead">{material.shortDescription}</p>
                {!content ? (
                  <>
                    <p className="resource-description">{material.description}</p>
                    <button className="btn btn-primary" onClick={receive} disabled={busy}>
                      {busy ? "Секунду…" : (material.cta ?? "Получить бесплатно")}
                    </button>
                    <p className="resource-hint">Без регистрации и пароля.</p>
                  </>
                ) : (
                  <MaterialView content={content} />
                )}
              </div>

              {content && (
                <>
                  <a href={next.href} className="resource-next-step">
                    <span className="resource-next-step-label">Следующий шаг →</span>
                    <span className="resource-next-step-title">{next.label}</span>
                    {next.description && <span className="resource-next-step-desc">{next.description}</span>}
                  </a>
                  <a
                    href={siteConfig.telegramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="resource-telegram"
                  >
                    Новые материалы — в Telegram →
                  </a>
                </>
              )}
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
