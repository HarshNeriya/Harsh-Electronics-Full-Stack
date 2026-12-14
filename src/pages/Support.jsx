import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useStore } from "../context/StoreContext";
import { money } from "../data/catalog";
import { whatsapp } from "../data/business";
import { backend, backendEnabled, apiError } from "../services/backend";
import PageTitle from "../components/PageTitle";

const orderDate = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "Asia/Kolkata",
});

function CustomerOrders() {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    backend
      .get("/customer/orders", { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setOrders(data.orders);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(apiError(failure));
      });
    return () => controller.abort();
  }, [attempt]);
  if (error)
    return (
      <div>
        <p className="error" role="alert">
          {error}
        </p>
        <button
          className="button outline"
          onClick={() => {
            setError("");
            setAttempt((value) => value + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  if (!orders) return <p role="status">Loading order history…</p>;
  if (!orders.length) return <p>No orders placed while signed in yet.</p>;
  return (
    <ul className="records customer-orders" aria-label="Your orders">
      {orders.map((order) => (
        <li key={order.id}>
          <div>
            <Link
              className="text-button"
              to={"/track-order/?id=" + encodeURIComponent(order.id)}
            >
              {order.id}
            </Link>
            <p>
              {orderDate.format(new Date(order.date))} · {order.status}
            </p>
            <ul>
              {order.items.map(({ product, quantity }) => (
                <li key={product.id}>
                  {product.name} × {quantity}
                </li>
              ))}
            </ul>
          </div>
          <strong>{money(order.total)}</strong>
        </li>
      ))}
    </ul>
  );
}

export function Account({ history = false }) {
  const { account, setAccount, orders, customerSession } = useStore();
  const historyOrders = account
    ? orders.filter((order) => order.email === account.email)
    : [];
  const signOut = () =>
    backendEnabled ? customerSession.update("logout") : setAccount(null);
  return (
    <div className="wrap">
      <PageTitle
        title={history ? "Order history" : "My account"}
        description={
          backendEnabled ? undefined : "Demo account stored in this browser."
        }
      />
      <div className="panel narrow">
        {backendEnabled && customerSession.error && (
          <p role="alert" className="error">
            {customerSession.error}
          </p>
        )}
        {account ? (
          <>
            <h2>{account.name}</h2>
            <p>{account.email}</p>
            {history &&
              (backendEnabled ? (
                <CustomerOrders key={account.id} />
              ) : historyOrders.length ? (
                <ul className="records">
                  {historyOrders.map((order) => (
                    <li key={order.id}>
                      <Link to={"/track-order/?id=" + order.id}>
                        {order.id}
                      </Link>
                      <span>{money(order.total)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No demo orders for this email yet.</p>
              ))}
            <div className="actions">
              {!history && (
                <Link className="button primary" to="/orders/">
                  Order history
                </Link>
              )}
              {backendEnabled && (
                <Link className="button outline" to="/track-order/">
                  Track an order by reference
                </Link>
              )}
              <button
                className="button outline"
                onClick={signOut}
                disabled={customerSession.loading}
              >
                Sign out
              </button>
            </div>
          </>
        ) : backendEnabled && customerSession.loading ? (
          <p role="status">Checking your session…</p>
        ) : (
          <div className="actions">
            <Link className="button primary" to="/login/">
              {backendEnabled ? "Sign in" : "Open a demo profile"}
            </Link>
            {backendEnabled && (
              <Link className="button outline" to="/register/">
                Create an account
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
export function TrackOrder() {
  const [params, setParams] = useSearchParams();
  const [input, setInput] = useState(params.get("id") || "");
  const { orders } = useStore();
  const id = params.get("id");
  const [remote, setRemote] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!backendEnabled || !id) return;
    const request = new AbortController();
    setRemote(null);
    setError("");
    backend
      .get("/orders/" + encodeURIComponent(id), { signal: request.signal })
      .then(({ data }) => setRemote(data))
      .catch((failure) => {
        if (failure.code !== "ERR_CANCELED") setError(apiError(failure));
      });
    return () => request.abort();
  }, [id]);
  const order = backendEnabled ? remote : orders.find((x) => x.id === id);
  return (
    <div className="wrap">
      <PageTitle
        title="Track order"
        description={
          backendEnabled
            ? "Look up the current status using your order reference."
            : "Look up a demo order created in this browser."
        }
      />
      <div className="panel narrow">
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            setParams({ id: input.trim().toUpperCase() });
          }}
        >
          <label className="full">
            Order reference
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              required
              placeholder="HE-XXXXXXXX"
            />
          </label>
          <button className="button primary full">Track order</button>
        </form>
        {id && (
          <p role="status">
            {order
              ? order.id +
                " · " +
                order.status +
                (backendEnabled ? "" : " · " + money(order.total))
              : backendEnabled
                ? error || "Checking order…"
                : "No demo order matches that reference."}
          </p>
        )}
        <a
          className="button green"
          href={whatsapp(
            "Hello Harsh Electronics, I would like an update on my order.",
          )}
          target="_blank"
          rel="noreferrer"
        >
          Ask about a real order
        </a>
      </div>
    </div>
  );
}
const policies = {
  privacy: [
    "Privacy policy",
    "This storefront demo stores cart, wishlist and demo records in your browser. When you choose to send a repair or order request in WhatsApp, your message is shared there. Contact the shop directly for current business privacy terms.",
  ],
  returns: [
    "Return policy",
    "Check the model and part number before ordering. Ask Harsh Electronics to confirm the applicable returns and warranty terms for your item in writing before purchase.",
  ],
  terms: [
    "Terms & conditions",
    "Product listings, prices, ratings and availability shown here are demonstration data. A real order requires confirmation from Harsh Electronics. Demo checkout does not send an order or process a payment.",
  ],
};
export function Policy({ kind }) {
  const [title, demoCopy] = policies[kind];
  const stored = {
    privacy:
      "The store saves customer names, email addresses, password hashes, session records, and order and repair request details. Your browser stores cart and wishlist selections and a sign-in cookie. Follow-up messages you send on WhatsApp are shared there.",
    terms:
      "Product listings include sample information. Submitting a request sends it to Harsh Electronics for review. The shop confirms availability, pricing, service dates and payment separately.",
  };
  const copy = backendEnabled ? stored[kind] || demoCopy : demoCopy;
  return (
    <div className="wrap">
      <PageTitle title={title} />
      <section className="panel narrow">
        <p>{copy}</p>
        <Link className="button outline" to="/contact/">
          Contact us
        </Link>
      </section>
    </div>
  );
}
export function NotFound() {
  return (
    <div className="wrap">
      <PageTitle
        title="Page not found"
        description="This page or product could not be found."
      />
      <div className="empty">
        <Link className="button primary" to="/">
          Return home
        </Link>
      </div>
    </div>
  );
}
