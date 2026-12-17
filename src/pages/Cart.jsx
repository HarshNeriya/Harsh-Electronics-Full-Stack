import { productPhotoUrl } from "../services/productPhoto";
import { Link } from "react-router-dom";
import { FiMinus, FiPlus, FiShoppingBag, FiTrash2 } from "react-icons/fi";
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
    items, count, total, coupons, coupon, setCoupon, notify,
    catalogLoading, catalogError, refreshCatalog,
  } = useStore();
  function apply(e) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("coupon"))
      .trim()
      .toUpperCase();
    if (coupons.some((item) => item.code === code)) {
      setCoupon(code);
      notify("Coupon applied.");
    } else notify("That coupon code is unavailable.");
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
            <form className="coupon" onSubmit={apply}>
              <label>
                {backendEnabled ? "Coupon code" : "Demo coupon"}
                <input name="coupon" placeholder="HARSH10" required />
              </label>
              <button className="button outline">Apply</button>
            </form>
            {coupon && (
              <button className="text-button" onClick={() => setCoupon("")}>
                Remove {coupon}
              </button>
            )}
            <Link className="button primary" to="/checkout/">
              {backendEnabled
                ? "Continue to checkout"
                : "Continue to demo checkout"}
            </Link>
            <a
              className="button green"
              href={whatsapp(orderMessage(items, total))}
              target="_blank"
              rel="noreferrer"
            >
              Ask to order on WhatsApp
            </a>
          </Summary>
        </div>
      ) : (
        <EmptyCart />
      )}
    </div>
  );
}
