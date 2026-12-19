import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../context/StoreContext";
import { newReference, orderMessage } from "../services/demoApi";
import { whatsapp } from "../data/business";
import { money } from "../data/catalog";
import { backend, backendEnabled, apiError } from "../services/backend";
import { openRazorpay, paymentRequestId } from "../services/razorpay";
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
    customerSession,
    refreshCatalog,
  } = useStore();
  const [done, setDone] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [gateway, setGateway] = useState(null);
  const [method, setMethod] = useState(backendEnabled ? "Cash on Delivery" : "UPI");
  const [pendingRef, setPendingRef] = useState("");
  const requestId = useRef(null);

  useEffect(() => {
    if (!backendEnabled) return;
    const controller = new AbortController();
    backend.get("/payments/config", { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setGateway(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setGateway({ online: false });
      });
    return () => controller.abort();
  }, []);

  async function submit(e) {
    e.preventDefault();
    if (!items.length || sending || !account) return;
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
        const details = {
          ...fields,
          coupon,
          items: items.map(({ product, quantity }) => ({
            id: product.id,
            quantity,
          })),
        };
        if (fields.payment === "Razorpay") {
          const attempt = await paymentRequestId(details, account?.id);
          ({ data: order } = await backend.post("/orders", { ...details, requestId: attempt.id }));
          setPendingRef(order.id);
          if (order.checkout) {
            const proof = await openRazorpay(order.checkout, fields);
            ({ data: order } = await backend.post("/payments/razorpay/verify", {
              ...proof,
              requestId: attempt.id,
            }));
          }
          if (order.paymentStatus !== "paid") {
            setError("Payment is awaiting confirmation. Check the order status before trying again.");
            return;
          }
          if (order.refundedAmount >= order.total) {
            attempt.forget();
            setError("This payment was refunded. Submit again to start a new checkout.");
            return;
          }
          attempt.forget();
          setPendingRef("");
        } else {
          requestId.current ??= crypto.randomUUID();
          ({ data: order } = await backend.post("/orders", { ...details, requestId: requestId.current }));
        }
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
      setError(failure.isAxiosError ? apiError(failure) : failure.message);
      if (failure.response?.status === 409) {
        requestId.current = null;
        void refreshCatalog();
      }
    } finally {
      setSending(false);
    }
  }
  if (!done && !account) {
    return (
      <div className="wrap">
        <PageTitle title="Checkout" />
        {customerSession.loading ? <p role="status">Checking your account…</p> : (
          <div className="panel confirmation">
            <h2>Sign in to place your order</h2>
            <p>Your cart will be here when you return.</p>
            <Link className="button primary" to="/login/?next=checkout">Sign in</Link>{" "}
            <Link className="button outline" to="/register/?next=checkout">Create account</Link>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="wrap">
      <PageTitle
        title="Checkout"
        description={
          backendEnabled
            ? "Enter your delivery details and choose a payment method."
            : "Demonstration checkout. No payment is processed and no order is sent to the shop."
        }
      />
      {done ? (
        <div className="panel confirmation">
          <h2>
            {done.paymentStatus === "paid"
              ? done.paymentTestMode ? "Test payment verified" : "Payment received"
              : backendEnabled ? "Order request saved" : "Demo order created"}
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
              <legend>{backendEnabled ? "Payment method" : "Demo payment method"}</legend>
              {(backendEnabled
                ? gateway?.online ? ["Razorpay", "Cash on Delivery"] : ["Cash on Delivery"]
                : ["UPI", "Card", "Cash on Delivery"]
              ).map((option) => (
                <label className="check" key={option}>
                  <input
                    type="radio"
                    name="payment"
                    value={option}
                    checked={method === option}
                    onChange={() => setMethod(option)}
                    disabled={sending}
                    required
                  />
                  {option === "Razorpay"
                    ? "Pay online with Razorpay" + (gateway.testMode ? " (test mode)" : "")
                    : option}
                </label>
              ))}
            </fieldset>
            {error && (
              <p className="error full" role="alert">
                {error}
              </p>
            )}
            {pendingRef && !done && (
              <Link className="text-button full" to={"/track-order/?id=" + encodeURIComponent(pendingRef)}>
                Check payment order {pendingRef}
              </Link>
            )}
            <button className="button primary full" disabled={sending || (backendEnabled && !gateway)}>
              {sending
                ? method === "Razorpay" ? "Waiting for payment…" : "Saving…"
                : backendEnabled
                  ? method === "Razorpay" ? "Continue to Razorpay" : "Submit order request"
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
            <p>{method === "Razorpay"
              ? "Razorpay shows the amount charged now. The shop confirms delivery arrangements separately."
              : "The shop confirms delivery charges and final pricing for real orders."}</p>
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
