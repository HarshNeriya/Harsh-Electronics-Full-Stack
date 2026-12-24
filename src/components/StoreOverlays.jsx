import { useEffect, useRef } from "react";
import { Link, NavLink } from "react-router-dom";
import { FiArrowUp, FiHeart, FiHome, FiShoppingBag, FiShoppingCart, FiX } from "react-icons/fi";
import { FaWhatsapp } from "react-icons/fa";

import { useStore } from "../context/StoreContext";
import { whatsapp } from "../data/business";
import Media from "./Media";
import ProductActions from "./ProductActions";
import { Price } from "./ProductCard";
import { productPhotoUrl } from "../services/productPhoto";
function useDialog(open) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return ref;
}
export default function StoreOverlays() {
  const { quick, setQuick, toast, count, starBurst } =
    useStore();
  const modal = useDialog(!!quick);
  return (
    <>
      <dialog
        ref={modal}
        className="dialog panel"
        onClose={() => setQuick(null)}
        aria-labelledby="quick-title"
      >
        {quick && (
          <>
            <div className="dialog-heading">
              <h2 id="quick-title">{quick.name}</h2>
              <button
                className="icon-button"
                aria-label="Close quick view"
                onClick={() => setQuick(null)}
              >
                <FiX />
              </button>
            </div>
            <Media
              tile={quick.image}
              src={
                productPhotoUrl(quick.id, quick.photoVersion) || quick.imageUrl
              }
              alt={quick.name}
            />
            <p>
              {quick.brand} · {quick.model} · {quick.part}
            </p>
            <Price product={quick} />
            <ProductActions
              key={quick.id}
              product={quick}
              afterAction={() => setQuick(null)}
            />
            <Link
              to={"/product/" + quick.id + "/"}
              onClick={() => setQuick(null)}
            >
              View product details
            </Link>
          </>
        )}
      </dialog>
      <div className="float">
        <a
          href={whatsapp()}
          target="_blank"
          rel="noreferrer"
          aria-label="WhatsApp support"
        >
          <FaWhatsapp />
        </a>
        <button
          aria-label="Back to top"
          onClick={() =>
            window.scrollTo({
              top: 0,
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
                .matches
                ? "instant"
                : "smooth",
            })
          }
        >
          <FiArrowUp />
        </button>
      </div>
      <nav className="mobile-bottom" aria-label="Mobile shortcuts">
        <NavLink to="/" end>
          <span className="mobile-shortcut-icon" aria-hidden="true"><FiHome /></span>
          <span>Home</span>
        </NavLink>
        <NavLink to="/shop/">
          <span className="mobile-shortcut-icon" aria-hidden="true"><FiShoppingBag /></span>
          <span>Shop</span>
        </NavLink>
        <NavLink to="/wishlist/">
          <span className="mobile-shortcut-icon" aria-hidden="true"><FiHeart /></span>
          <span>Wishlist</span>
        </NavLink>
        <NavLink to="/cart/" aria-label={`Cart, ${count} ${count === 1 ? "item" : "items"}`}>
          <span className="mobile-shortcut-icon" aria-hidden="true">
            <FiShoppingCart />
            {count > 0 && <span className="mobile-cart-count">{count > 99 ? "99+" : count}</span>}
          </span>
          <span>Cart</span>
        </NavLink>
      </nav>
      <div className={toast ? "toast visible" : "toast"} role="status">
        {toast && starBurst > 0 && (
          <span key={starBurst} className="offer-fireworks" aria-hidden="true">
            {[0, 1, 2].map((burst) => (
              <span className="offer-firework" key={burst}>
                {Array.from({ length: 12 }, (_, index) => (
                  <i key={index} style={{ "--spark-angle": `${index * 30}deg` }} />
                ))}
              </span>
            ))}
          </span>
        )}
        {toast}
      </div>
    </>
  );
}
