import { useState } from "react";
import { useParams } from "react-router-dom";
import { FiMaximize2, FiStar } from "react-icons/fi";

import { useStore } from "../context/StoreContext";
import { categoryName } from "../data/catalog";
import { whatsapp } from "../data/business";
import { productPhotoUrl } from "../services/productPhoto";
import PageTitle from "../components/PageTitle";
import Media from "../components/Media";
import ProductCard, { Price } from "../components/ProductCard";
import ProductActions from "../components/ProductActions";
import { NotFound } from "./Support";
function Detail({ product: p }) {
  const { products } = useStore();
  const [image, setImage] = useState(p.image);
  const [zoom, setZoom] = useState(false);
  return (
    <div className="wrap">
      <PageTitle title={p.name} />
      <div className="detail">
        <div>
          <button
            className={"zoom " + (zoom ? "is-zoomed" : "")}
            onClick={() => setZoom((current) => !current)}
            aria-label={zoom ? "Zoom out" : "Zoom in"}
          >
            <Media
              tile={image}
              src={
                image === p.image
                  ? productPhotoUrl(p.id, p.photoVersion) || p.imageUrl
                  : undefined
              }
              alt={p.name}
            />
            <FiMaximize2 />
          </button>
          <div className="thumbnails">
            {[p.image, 4]
              .filter((x, i, a) => a.indexOf(x) === i)
              .map((tile) => (
                <button
                  key={tile}
                  aria-label={
                    tile === p.image
                      ? "Show product illustration"
                      : "Show TV reference illustration"
                  }
                  aria-pressed={image === tile}
                  onClick={() => {
                    setImage(tile);
                    setZoom(false);
                  }}
                >
                  <Media
                    tile={tile}
                    src={
                      tile === p.image
                        ? productPhotoUrl(p.id, p.photoVersion) || p.imageUrl
                        : undefined
                    }
                  />
                </button>
              ))}
          </div>
          {(!(productPhotoUrl(p.id, p.photoVersion) || p.imageUrl) ||
            image !== p.image) && (
            <small>Illustrative product photography</small>
          )}
        </div>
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
          <h2>Customer reviews</h2>
          <p>
            This product has a sample catalog rating. Verified product reviews
            are pending.
          </p>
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
