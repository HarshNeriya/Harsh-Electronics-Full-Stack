import { Link, useNavigate } from "react-router-dom";
import { FiEye, FiHeart, FiMinus, FiPlus, FiShoppingBag, FiStar } from "react-icons/fi";

import { money } from "../data/catalog";
import { useStore } from "../context/StoreContext";
import { productPhotoUrl } from "../services/productPhoto";
import Media from "./Media";
export function Price({ product: p }) {
  return (
    <div className="price">
      <strong>{money(p.price)}</strong>
      {p.original > p.price && <del>{money(p.original)}</del>}
    </div>
  );
}
export default function ProductCard({ product: p }) {
  const { wishlist, toggleWish, setQuick, items, change, add } = useStore();
  const navigate = useNavigate();
  const quantity =
    items.find(({ product }) => product.id === p.id)?.quantity ?? 0;
  const wished = wishlist.includes(p.id);
  const off = Math.round(100 * (1 - p.price / p.original));
  return (
    <article className="product-card">
      <div className="product-picture">
        <Link to={"/product/" + p.id + "/"} aria-label={p.name}>
          <Media
            tile={p.image}
            src={productPhotoUrl(p.id, p.photoVersion) || p.imageUrl}
          />
        </Link>
        {off > 0 && <span className="sale">{off}% off</span>}
        <button
          className={"wish " + (wished ? "marked" : "")}
          aria-pressed={wished}
          aria-label={"Save " + p.name + " to wishlist"}
          onClick={() => toggleWish(p.id)}
        >
          <FiHeart />
        </button>
      </div>
      <div className="product-info">
        <div className="product-brand">
          {p.brand}
          {typeof p.rating === "number" && (
            <span title="Sample rating">
              <FiStar /> {p.rating.toFixed(1)}
            </span>
          )}
        </div>
        <h3>
          <Link to={"/product/" + p.id + "/"}>{p.name}</Link>
        </h3>
        <p>{p.model}</p>
        <small>{p.part}</small>
        <Price product={p} />
        <span className={"stock " + (!p.stock ? "out" : "")}>
          {p.stock ? "In stock" : "Out of stock"}
        </span>
        <div className="product-actions">
          {quantity > 0 ? (
            <div
              className="card-quantity"
              role="group"
              aria-label={`Cart quantity for ${p.name}`}
            >
              <button
                type="button"
                aria-label={`Remove one ${p.name}`}
                onClick={() => change(p, (old) => old - 1)}
              >
                <FiMinus />
              </button>
              <output aria-label="Quantity">
                <FiShoppingBag aria-hidden="true" /> {quantity} in cart
              </output>
              <button
                type="button"
                aria-label={`Add one ${p.name}`}
                disabled={quantity >= p.stock}
                onClick={() => change(p, (old) => old + 1)}
              >
                <FiPlus />
              </button>
            </div>
          ) : (
            <button
              className="button primary"
              disabled={!p.stock}
              onClick={() => add(p)}
            >
              Add to cart
            </button>
          )}
          <button
            className="icon-button"
            aria-label={"Quick view " + p.name}
            onClick={() => setQuick(p)}
          >
            <FiEye />
          </button>
        </div>
        <button
          className="text-button buy"
          disabled={!p.stock}
          onClick={() => {
            add(p);
            navigate("/checkout/");
          }}
        >
          Buy now
        </button>
      </div>
    </article>
  );
}
