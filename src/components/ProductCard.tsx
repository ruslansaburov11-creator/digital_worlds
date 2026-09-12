import type { Product } from "../data/products";
import { ProductVisual } from "./ProductVisual";
import { ScrollReveal } from "./ScrollReveal";
import { useTiltGlow } from "../hooks/useTiltGlow";
import "./ProductCard.css";

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const { ref, onPointerMove, onPointerLeave } = useTiltGlow<HTMLDivElement>();

  return (
    <ScrollReveal className="product-card-reveal">
      <div
        ref={ref}
        className={`product-card ${product.featured ? "featured" : ""}`}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
      >
        {product.badge && <span className="product-badge">{product.badge}</span>}

        <ProductVisual type={product.visual} />

        <div className="product-card-body">
          <h3>{product.title}</h3>
          <p>{product.description}</p>
        </div>

        <div className="product-card-footer">
          <div className="product-price">
            {product.originalPrice && (
              <span className="product-price-original">
                {product.originalPrice.toLocaleString("ru-RU")} {product.currency}
              </span>
            )}
            <div className="product-price-current">
              <span className="product-price-value">{product.price.toLocaleString("ru-RU")}</span>
              <span className="product-price-currency">{product.currency}</span>
            </div>
          </div>
          <a
            href={product.paymentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`btn ${product.featured ? "btn-primary" : ""}`}
          >
            {product.featured ? "Купить комплект" : "Купить"}
          </a>
        </div>
      </div>
    </ScrollReveal>
  );
}
