import { useState } from "react";
import { productPhotoUrl } from "../services/productPhoto";
import { Link } from "react-router-dom";
import { FiCheckCircle, FiMinus, FiPlus, FiShoppingBag, FiTag, FiTrash2 } from "react-icons/fi";
import { useStore } from "../context/StoreContext";
import { money } from "../data/catalog";
import { whatsapp } from "../data/business";
import { backendEnabled } from "../services/backend";
import { orderMessage } from "../services/demoApi";
import Media from "../components/Media";
import PageTitle from "../components/PageTitle";
function CartItems() {
  const { items, change } = useStore();
  return (
    <ul className="cart-lines">
      {items.map(({ product: p, quantity }) => (
        <li key={p.id}>
          <Media
            tile={p.image}
            src={productPhotoUrl(p.id, p.photoVersion) || p.imageUrl}
          />
          <div>
            <Link className="cart-product-link" to={"/product/" + p.id + "/"}>
              {p.name}
            </Link>
            <p>{money(p.price)} each</p>
          </div>
          <div className="quantity">
            <button
              aria-label={"Decrease " + p.name}
              onClick={() => change(p, quantity - 1)}
            >
              <FiMinus />
            </button>
            <output aria-label="Quantity">{quantity}</output>
            <button
              disabled={quantity >= p.stock}
              aria-label={"Increase " + p.name}
              onClick={() => change(p, quantity + 1)}
            >
              <FiPlus />
            </button>
          </div>
          <strong>{money(p.price * quantity)}</strong>
          <button
            className="icon-button"
            aria-label={"Remove " + p.name}
            onClick={() => change(p, 0)}
          >
            <FiTrash2 />
          </button>
        </li>
      ))}
    </ul>
  );
}
export function Summary({ children }) {
  const { subtotal, discount, total } = useStore();
  return (
    <section className="panel summary">
      <h2>Order summary</h2>
      <dl>
        <div>
          <dt>Subtotal</dt>
          <dd>{money(subtotal)}</dd>
        </div>
        <div>
          <dt>Discount</dt>
          <dd>−{money(discount)}</dd>
        </div>
        <div>
          <dt>Estimated total</dt>
          <dd>
            <strong>{money(total)}</strong>
          </dd>
        </div>
      </dl>
      {children}
    </section>
  );
}
export function EmptyCart() {
  return (
    <div className="empty">
      <FiShoppingBag />
      <h2>Your cart is empty</h2>
      <Link className="button primary" to="/shop/">
        Browse products
      </Link>
    </div>
  );
}
export default function Cart() {
  const {
    items, count, total, discount, coupons, coupon, setCoupon,
    catalogLoading, catalogError, refreshCatalog, notify, account,
  } = useStore();
  const [couponError, setCouponError] = useState("");
  const applied = coupons.find((offer) => offer.code === coupon);
  const featured = coupons[0];

  function apply(value) {
    const code = value.trim().toUpperCase();
    if (!coupons.some((offer) => offer.code === code)) {
      setCouponError("That coupon code is unavailable.");
      return;
    }
    setCouponError("");
    setCoupon(code);
    notify(`${code} applied to your cart.`, true);
  }
  return (
    <div className="wrap cart-page">
      <PageTitle title="Shopping cart" />
      {catalogLoading && !items.length ? (
        <p role="status">Loading your cart…</p>
      ) : catalogError && !items.length ? (
        <div className="empty">
          <p role="alert">We couldn’t load your cart. Please try again.</p>
          <button className="button primary" onClick={refreshCatalog}>Retry</button>
        </div>
      ) : items.length ? (
        <div className="cart-layout">
          <section className="panel cart-products" aria-label="Cart items">
            <div className="cart-products-heading">
              <h2>{count} {count === 1 ? "item" : "items"}</h2>
              <Link className="text-button" to="/shop/">Continue shopping</Link>
            </div>
            <CartItems />
          </section>
          <Summary>
            <section className="cart-coupon" aria-labelledby="cart-coupon-title">
              <h3 id="cart-coupon-title"><FiTag aria-hidden="true" /> {backendEnabled ? "Coupon code" : "Demo coupon"}</h3>
              {applied ? (
                <div className="coupon-ticket coupon-applied">
                  <div role="status">
                    <strong><FiCheckCircle aria-hidden="true" /> {applied.code} applied</strong>
                    <small>{applied.bogoProductId && !discount ? "Add two units of the eligible product to redeem." : applied.prize && !applied.percent && !applied.bogoProductId ? "Entry qualifies after an eligible signed-in payment." : `You save ${money(discount)}`}</small>
                  </div>
                  <button type="button" className="text-button" onClick={() => setCoupon("")}>Remove</button>
                </div>
              ) : (
                <>
                  {coupon && !catalogLoading && (
                    <p className="error" role="status">
                      {coupon} is unavailable. Choose another code or{" "}
                      <button type="button" className="text-button" onClick={() => setCoupon("")}>remove it</button>.
                    </p>
                  )}
                  {featured && (
                    <div className="coupon-ticket">
                      <div><strong>{featured.code}</strong><small>{featured.bogoProductId ? "Buy 1 Get 1 Free" : featured.percent ? `${featured.percent}% off your cart` : "Giveaway entry code"}</small></div>
                      <button type="button" className="text-button" onClick={() => apply(featured.code)}>Use code</button>
                    </div>
                  )}
                  <form className="coupon-entry" onSubmit={(event) => {
                    event.preventDefault();
                    apply(String(new FormData(event.currentTarget).get("coupon")));
                  }}>
                    <input name="coupon" aria-label="Enter coupon code" placeholder="Enter code" autoComplete="off"
                      required maxLength={30} aria-invalid={Boolean(couponError)}
                      aria-describedby={couponError ? "cart-coupon-error" : undefined}
                      onChange={() => setCouponError("")} />
                    <button className="button outline">Apply</button>
                  </form>
                  {couponError && <p id="cart-coupon-error" className="error" role="alert">{couponError}</p>}
                </>
              )}
            </section>
            <Link className="button primary" to="/checkout/">
              {backendEnabled
                ? "Continue to checkout"
                : "Continue to demo checkout"}
            </Link>
            {account ? <a
              className="button green"
              href={whatsapp(orderMessage(items, total))}
              target="_blank"
              rel="noreferrer"
            >
              Ask to order on WhatsApp
            </a> : <Link className="button green" to="/login/?next=checkout">Sign in to order on WhatsApp</Link>}
          </Summary>
        </div>
      ) : (
        <EmptyCart />
      )}
    </div>
  );
}
