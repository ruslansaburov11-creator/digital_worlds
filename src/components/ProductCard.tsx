import type { Product } from "../data/products";
import { ProductVisual } from "./ProductVisual";
import { ProductPreview } from "./ProductPreview";
import { ScrollReveal } from "./ScrollReveal";
import { useTiltGlow } from "../hooks/useTiltGlow";
import { usePauseOffscreen } from "../hooks/usePauseOffscreen";
import { useEffect, useState } from "react";
import { startPurchase } from "../lib/purchase";
import { botLink } from "../lib/telegramBot";
import { useServerPrices } from "../lib/catalog";
import { SALES_ENABLED, SALES_SOON_LABEL } from "../lib/sales";
import { products } from "../data/products";
import "./ProductCard.css";

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const { ref, onPointerMove, onPointerLeave } = useTiltGlow<HTMLDivElement>();
  usePauseOffscreen(ref);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // "Посмотреть внутри": hover (mouse only) shows the preview, a click on the button pins it; touch uses the button only
  const [wanted, setWanted] = useState(false);     // the visitor showed interest: only now are the preview images requested
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [suppress, setSuppress] = useState(false); // after "Назад" the preview stays closed until the cursor leaves
  const showPreview = pinned || (hover && !suppress);
  useEffect(() => {
    if (!pinned) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setPinned(false); setSuppress(true); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [pinned]);
  const serverPrices = useServerPrices();
  const price = serverPrices[product.id] ?? product.price;
  // the full set shows the sum of the separate modules; with live prices it is the sum of THEIR server prices
  const modulesSum = products.filter((p) => !p.originalPrice).reduce((n, p) => n + (serverPrices[p.id] ?? p.price), 0);
  const originalPrice = product.originalPrice ? modulesSum : undefined;
  const saving = originalPrice ? originalPrice - price : 0;

  return (
    <ScrollReveal className="product-card-reveal">
      <div
        ref={ref}
        id={`product-${product.id}`}
        className={`product-card ${product.featured ? "featured" : ""}`}
        data-preview={showPreview ? "true" : "false"}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onPointerEnter={() => setWanted(true)}
        onFocusCapture={() => setWanted(true)}
      >
        {product.badge && <span className="product-badge">{product.badge}</span>}
        <span className="product-module">{product.label}</span>

        <div
          className="pv-zone"
          onPointerEnter={(e) => { if (e.pointerType === "mouse") setHover(true); }}
          onPointerLeave={(e) => { if (e.pointerType === "mouse") { setHover(false); setSuppress(false); } }}
        >
          <ProductVisual type={product.visual} />
          <ProductPreview type={product.visual} wanted={wanted} shown={showPreview} />
          <button
            type="button"
            className={`pv-peek ${pinned ? "back" : ""}`}
            aria-pressed={pinned}
            aria-label={pinned ? `Вернуть 3D-визуал: ${product.title}` : `Посмотреть внутри: ${product.title}`}
            onPointerDown={() => setWanted(true)}
            onClick={() => {
              setWanted(true);
              if (pinned) { setPinned(false); setHover(false); setSuppress(true); } else { setPinned(true); setSuppress(false); }
            }}
          >
            {pinned ? "← Назад" : "Посмотреть внутри"}
          </button>
        </div>

        <div className="product-card-body">
          <h3>{product.title}</h3>
          <p>{product.description}</p>
          {product.includes && (
            <ul className="product-includes" aria-label="Что входит">
              {product.includes.map((code) => (
                <li key={code}>{code}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="product-card-footer">
          <div className="product-price">
            {originalPrice && (
              <span className="product-price-original">
                {originalPrice.toLocaleString("ru-RU")} {product.currency}
              </span>
            )}
            <div className="product-price-current">
              <span className="product-price-value">{price.toLocaleString("ru-RU")}</span>
              <span className="product-price-currency">{product.currency}</span>
            </div>
            {saving > 0 && (
              <span className="product-price-save">
                Выгода {saving.toLocaleString("ru-RU")} {product.currency}
              </span>
            )}
          </div>
          {product.live && !SALES_ENABLED ? (
            <button className="btn btn-soon" disabled>
              {SALES_SOON_LABEL}
            </button>
          ) : product.live ? (
            <button
              className={`btn ${product.featured ? "btn-primary" : ""}`}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setMessage(null);
                const err = await startPurchase(product.id);
                if (err) { setMessage(err); setBusy(false); }
              }}
            >
              {busy ? "Секунду…" : "Купить"}
            </button>
          ) : (
            <button className="btn btn-soon" disabled>
              Скоро в продаже
            </button>
          )}
        </div>
        {product.live && (
          <a className="product-tg-link" href={botLink(product.id)} target="_blank" rel="noopener noreferrer" aria-label={`Открыть в Telegram: ${product.title}`}>
            Открыть в Telegram
          </a>
        )}
        {message && <p className="product-card-message" role="alert">{message}</p>}
      </div>
    </ScrollReveal>
  );
}
