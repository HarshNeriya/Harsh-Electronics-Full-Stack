import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../context/StoreContext";
import { newReference, orderMessage } from "../services/demoApi";
import { whatsapp } from "../data/business";
import { money } from "../data/catalog";
import { backend, backendEnabled, apiError } from "../services/backend";
import PageTitle from "../components/PageTitle";
import { EmptyCart, Summary } from "./Cart";
export default function Checkout() {
  const {
    items,
    total,
    coupon,
    setOrders,
    clearCart,
    account,
    refreshCatalog,
  } = useStore();
  const [done, setDone] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(null);
  async function submit(e) {
    e.preventDefault();
    if (!items.length || sending) return;
    const { city, state, pincode, ...fields } = Object.fromEntries(
      new FormData(e.currentTarget),
    );
    fields.address = [
      fields.address.trim(),
      city.trim(),
      state.trim(),
      pincode,
    ].join(", ");
    setSending(true);
    setError("");
    try {
      let order;
      if (backendEnabled) {
        requestId.current ??= crypto.randomUUID();
        ({ data: order } = await backend.post("/orders", {
          ...fields,
          coupon,
          requestId: requestId.current,
          items: items.map(({ product, quantity }) => ({
            id: product.id,
            quantity,
          })),
        }));
      } else {
        order = {
          id: newReference("HE"),
          name: fields.name.trim(),
          email: fields.email.trim().toLowerCase(),
          payment: fields.payment,
          items,
          total,
          status: "Demo order placed",
          date: new Date().toISOString(),
        };
        setOrders((old) => [order, ...old]);
      }
      requestId.current = null;
      setDone(order);
      clearCart();
    } catch (failure) {
      setError(apiError(failure));
      if (failure.response?.status === 409) {
        requestId.current = null;
        void refreshCatalog();
      }
    } finally {
      setSending(false);
    }
  }
  return (
    <div className="wrap">
      <PageTitle
        title="Checkout"
        description={
          backendEnabled
            ? "Submit an order request. The shop confirms stock, delivery and payment separately."
            : "Demonstration checkout. No payment is processed and no order is sent to the shop."
        }
      />
      {done ? (
        <div className="panel confirmation">
          <h2>
            {backendEnabled ? "Order request saved" : "Demo order created"}
          </h2>
          <p>
            Your reference is <strong>{done.id}</strong>.
          </p>
          <Link className="button primary" to={"/track-order/?id=" + done.id}>
            {backendEnabled ? "Track order" : "Track demo order"}
          </Link>
          <a
            className="button green"
            href={whatsapp(orderMessage(done.items, done.total))}
            target="_blank"
            rel="noreferrer"
          >
            Ask the shop to confirm an order
          </a>
        </div>
      ) : items.length ? (
        <div className="two-column">
          <form className="panel form-grid" onSubmit={submit}>
            <h2 className="full">Delivery details</h2>
            <label>
              Full name
              <input
                name="name"
                required
                autoComplete="name"
                defaultValue={account?.name}
              />
            </label>
            <label>
              Mobile number
              <input
                name="phone"
                type="tel"
                required
                pattern="\+?[0-9]{7,15}"
                autoComplete="tel"
              />
            </label>
            <label className="full">
              Email address
              <input
                type="email"
                name="email"
                required
                autoComplete="email"
                defaultValue={account?.email}
              />
            </label>
            <label className="full">
              Delivery address
              <textarea
                name="address"
                rows="3"
                required
                autoComplete="street-address"
                maxLength="350"
              />
            </label>
            <label>
              City
              <input
                name="city"
                required
                maxLength="55"
                autoComplete="address-level2"
              />
            </label>
            <label>
              State or union territory
              <input
                name="state"
                required
                maxLength="55"
                autoComplete="address-level1"
              />
            </label>
            <label>
              PIN code
              <input
                name="pincode"
                inputMode="numeric"
                pattern="[1-9][0-9]{5}"
                maxLength="6"
                autoComplete="postal-code"
                required
              />
            </label>
            <fieldset className="full">
              <legend>
                {backendEnabled
                  ? "Preferred payment method"
                  : "Demo payment method"}
              </legend>
              {["UPI", "Card", "Cash on Delivery"].map((method, i) => (
                <label className="check" key={method}>
                  <input
                    type="radio"
                    name="payment"
                    value={method}
                    defaultChecked={!i}
                    required
                  />
                  {method}
                </label>
              ))}
            </fieldset>
            {error && (
              <p className="error full" role="alert">
                {error}
              </p>
            )}
            <button className="button primary full" disabled={sending}>
              {sending
                ? "Saving…"
                : backendEnabled
                  ? "Submit order request"
                  : "Place demo order"}
            </button>
          </form>
          <Summary>
            <ul className="checkout-items" aria-label="Items in your order">
              {items.map(({ product, quantity }) => (
                <li key={product.id}>
                  <span>
                    {product.name}
                    <small>Qty {quantity}</small>
                  </span>
                  <strong>{money(product.price * quantity)}</strong>
                </li>
              ))}
            </ul>
            <p>
              Delivery charges and final pricing are confirmed with the shop for
              real orders.
            </p>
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
