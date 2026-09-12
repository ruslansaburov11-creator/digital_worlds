import { siteConfig } from "../data/siteConfig";
import { products } from "../data/products";
import { ProductCard } from "./ProductCard";
import { ScrollReveal } from "./ScrollReveal";
import "./Products.css";

export function Products() {
  const singles = products.filter((p) => !p.featured);
  const bundle = products.find((p) => p.featured);

  return (
    <section id="products" className="section products-section">
      <div className="container products-container">
        <ScrollReveal className="section-heading">
          <span className="eyebrow">{siteConfig.products.eyebrow}</span>
          <h2>
            Инструменты для порядка,
            <br />
            фокуса и <span className="accent">контроля</span>
          </h2>
          <p>{siteConfig.products.description}</p>
        </ScrollReveal>

        <div className="products-grid">
          {singles.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>

        {bundle && (
          <div className="products-bundle-row">
            <ProductCard product={bundle} />
          </div>
        )}
      </div>
    </section>
  );
}
