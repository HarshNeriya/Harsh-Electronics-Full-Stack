import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { FiChevronLeft, FiChevronRight, FiStar } from "react-icons/fi";

import { useStore } from "../context/StoreContext";
import { categoryName } from "../data/catalog";
import { whatsapp } from "../data/business";
import { productPhotoUrl } from "../services/productPhoto";
import PageTitle from "../components/PageTitle";
import Media from "../components/Media";
import ProductCard, { Price } from "../components/ProductCard";
import ProductActions from "../components/ProductActions";
import { NotFound } from "./Support";
import { FeedbackList } from "../components/ItemFeedback";
import { backendEnabled } from "../services/backend";
function Detail({ product: p }) {
  const { products } = useStore();
  const [slide, setSlide] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const slideCount = p.image === 4 ? 1 : 2;
  const image = slide === 0 ? p.image : 4;
  const photo = productPhotoUrl(p.id, p.photoVersion) || p.imageUrl;

  useEffect(() => {
    if (
      hovered || focused || zoomed || slideCount < 2 ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) return;
    const timer = window.setTimeout(() => {
      setSlide((current) => (current + 1) % slideCount);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [hovered, focused, zoomed, slide, slideCount]);

  function selectSlide(index) {
    setSlide((index + slideCount) % slideCount);
    setZoomed(false);
  }
  return (
    <div className="wrap">
      <PageTitle title={p.name} />
      <div className="detail">
        <section
          className="product-gallery"
          aria-label="Product image gallery"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onFocus={() => setFocused(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
          }}
        >
          <button
            type="button"
            className={zoomed ? "zoom is-zoomed" : "zoom"}
            aria-label={zoomed ? "Zoom out of product image" : "Zoom in on product image"}
            onClick={() => setZoomed((current) => !current)}
          >
            <Media
              key={slide}
              tile={image}
              src={slide === 0 ? photo : undefined}
              alt={slide === 0 ? p.name : "TV reference illustration"}
              eager
            />
          </button>
          {slideCount > 1 && (
            <div className="gallery-controls">
              <button className="icon-button" aria-label="Previous image" onClick={() => selectSlide(slide - 1)}>
                <FiChevronLeft />
              </button>
              <span>{slide + 1} / {slideCount}</span>
              <button className="icon-button" aria-label="Next image" onClick={() => selectSlide(slide + 1)}>
                <FiChevronRight />
              </button>
            </div>
          )}
          <div className="thumbnails">
            {[p.image, 4]
              .filter((x, i, a) => a.indexOf(x) === i)
              .map((tile, index) => (
                <button
                  key={tile}
                  aria-label={
                    tile === p.image
                      ? "Show product illustration"
                      : "Show TV reference illustration"
                  }
                  aria-pressed={image === tile}
                  onClick={() => selectSlide(index)}
                >
                  <Media
                    tile={tile}
                    src={
                      tile === p.image
                        ? photo
                        : undefined
                    }
                  />
                </button>
              ))}
          </div>
          {(!photo || slide !== 0) && (
            <small>Illustrative product photography</small>
          )}
        </section>
        <div className="detail-copy">
          <span className="eyebrow">{categoryName(p.category)}</span>
          <h2>{p.name}</h2>
          {typeof p.rating === "number" && (
            <p className="rating">
              <FiStar /> {p.rating.toFixed(1)} · Sample rating
            </p>
          )}
          <Price product={p} />
          <p className={p.stock ? "stock" : "stock out"}>
            {p.stock
              ? "In stock in demo catalog"
              : "Out of stock in demo catalog"}
          </p>
          <p>{p.description}</p>
          <dl>
            <div>
              <dt>Brand</dt>
              <dd>{p.brand}</dd>
            </div>
            <div>
              <dt>Compatible model</dt>
              <dd>{p.model}</dd>
            </div>
            <div>
              <dt>Part number</dt>
              <dd>{p.part}</dd>
            </div>
            <div>
              <dt>SKU</dt>
              <dd>{p.id.toUpperCase()}</dd>
            </div>
            {p.size && (
              <div>
                <dt>Screen size</dt>
                <dd>{p.size} inches</dd>
              </div>
            )}
          </dl>
          <ProductActions product={p} />
          <a
            href={whatsapp(
              "Please confirm compatibility and availability for " +
                p.name +
                " (" +
                p.part +
                ").",
            )}
            target="_blank"
            rel="noreferrer"
          >
            Ask about compatibility on WhatsApp
          </a>
        </div>
      </div>
      <div className="detail-notes">
        <article>
          <h2>Delivery</h2>
          <p>
            Confirm availability, shipping charges and delivery timing with the
            shop.
          </p>
        </article>
        <article>
          <h2>Warranty and returns</h2>
          <p>
            Ask the shop for the terms that apply to this part before ordering.
          </p>
        </article>
        <article>
          {backendEnabled ? <FeedbackList key={p.id} reviews productId={p.id} /> : <p>Sample catalog rating</p>}
        </article>
      </div>
      <section className="section">
        <div className="section-title">
          <h2>Related products</h2>
        </div>
        <div className="products">
          {products
            .filter((x) => x.id !== p.id && x.category === p.category)
            .slice(0, 5)
            .map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
        </div>
      </section>
    </div>
  );
}
export default function ProductDetails() {
  const { id } = useParams();
  const { products, catalogLoading, catalogError, refreshCatalog } = useStore();
  const product = products.find((p) => p.id === id);
  if (product) return <Detail key={id} product={product} />;
  if (catalogLoading)
    return (
      <div className="wrap" role="status">
        Loading product…
      </div>
    );
  if (catalogError)
    return (
      <div className="wrap">
        <p role="alert">{catalogError}</p>
        <button className="button primary" onClick={refreshCatalog}>
          Retry catalog
        </button>
      </div>
    );
  return <NotFound />;
}
