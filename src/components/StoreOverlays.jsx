import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { FiArrowUp, FiHeart, FiHome, FiShoppingBag, FiX } from "react-icons/fi";
import { FaWhatsapp } from "react-icons/fa";

import { useStore } from "../context/StoreContext";
import { whatsapp } from "../data/business";
import { money } from "../data/catalog";
import { CartItems, EmptyCart } from "../pages/Cart";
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
  const { cartOpen, setCartOpen, quick, setQuick, toast, count, total } =
    useStore();
  const cart = useDialog(cartOpen);
  const modal = useDialog(!!quick);
  return (
    <>
      <dialog
        ref={cart}
        className="drawer"
        aria-labelledby="drawer-title"
        onClose={() => setCartOpen(false)}
        onClick={(e) => {
          if (e.currentTarget === e.target) setCartOpen(false);
        }}
      >
        <section>
          <div className="dialog-heading">
            <h2 id="drawer-title">Your cart</h2>
            <button
              className="icon-button"
              aria-label="Close cart"
              onClick={() => setCartOpen(false)}
            >
              <FiX />
            </button>
          </div>
          {count ? (
            <>
              <CartItems />
              <p className="subtotal">
                Estimated total <strong>{money(total)}</strong>
              </p>
              <div className="actions drawer-checkout">
                <Link
                  className="button outline"
                  to="/cart/"
                  onClick={() => setCartOpen(false)}
                >
                  View cart
                </Link>
                <Link
                  className="button primary"
                  to="/checkout/"
                  onClick={() => setCartOpen(false)}
                >
                  Checkout
                </Link>
              </div>
            </>
          ) : (
            <EmptyCart close={() => setCartOpen(false)} />
          )}
        </section>
      </dialog>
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
        <Link to="/">
          <FiHome />
          Home
        </Link>
        <Link to="/shop/">
          <FiShoppingBag />
          Shop
        </Link>
        <Link to="/wishlist/">
          <FiHeart />
          Wishlist
        </Link>
        <button onClick={() => setCartOpen(true)}>
          <FiShoppingBag />
          Cart ({count})
        </button>
      </nav>
      <div className={toast ? "toast visible" : "toast"} role="status">
        {toast}
      </div>
    </>
  );
}
