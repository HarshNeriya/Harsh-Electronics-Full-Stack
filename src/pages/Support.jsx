import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FiArrowRight, FiFileText, FiLock, FiLogOut, FiPackage, FiSearch, FiShield, FiUser } from "react-icons/fi";
import { FiCheck, FiClipboard, FiTruck, FiHome } from "react-icons/fi";
import { useStore } from "../context/StoreContext";
import { money } from "../data/catalog";
import { whatsapp } from "../data/business";
import { backend, backendEnabled, apiError } from "../services/backend";
import PageTitle from "../components/PageTitle";
import { ItemActions } from "../components/ItemFeedback";
import Media from "../components/Media";

const orderDate = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "Asia/Kolkata",
});

function AccountEmailStatus({ verified }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function resend() {
    setBusy(true);
    setError("");
    try {
      const { data } = await backend.post("/customer/verification-email", {});
      setMessage(data.message);
    } catch (failure) {
      setError(apiError(failure));
    } finally {
      setBusy(false);
    }
  }
  if (verified) return <p className="account-status">Email verified</p>;
  return (
    <div>
      <p>Email verification pending</p>
      <button type="button" className="button outline" onClick={resend} disabled={busy}>
        {busy ? "Sending…" : "Send verification link"}
      </button>
      {message && <p role="status">{message}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

function AccountSecurity({ onSignOut }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (fields.get("newPassword") !== fields.get("confirmPassword")) {
      setError("New passwords do not match.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      await backend.post("/customer/password", {
        currentPassword: fields.get("currentPassword"),
        newPassword: fields.get("newPassword"),
      });
      form.reset();
      setMessage("Password changed. Sign in again on all devices.");
      await onSignOut();
    } catch (failure) {
      setError(apiError(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="account-security">
      <h2><FiShield /> Account security</h2>
      <p>Changing your password signs out all devices.</p>
      {error && <p role="alert" className="error">{error}</p>}
      {message && <p role="status">{message}</p>}
      <form className="form-grid" onSubmit={submit}>
        <label>Current password<input name="currentPassword" type={show ? "text" : "password"} autoComplete="current-password" required /></label>
        <label>New password<input name="newPassword" type={show ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        <label>Confirm new password<input name="confirmPassword" type={show ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        <label className="check"><input type="checkbox" checked={show} onChange={event => setShow(event.target.checked)} /> Show passwords</label>
        <button className="button primary" disabled={busy}><FiLock /> {busy ? "Saving…" : "Change password"}</button>
      </form>
    </section>
  );
}

function OrderedProduct({ product, quantity }) {
  const { products } = useStore();
  const live = products.find(item => item.id === product.id);
  const content = <>
    {live ? <Media tile={live.image} src={live.imageUrl} /> : <FiPackage aria-hidden="true" />}
    <span>
      <strong>{product.name}</strong>
      <small>{product.part && product.part + " · "}Qty {quantity}</small>
    </span>
  </>;
  return live
    ? <Link className="ordered-product" to={"/product/" + live.id + "/"}>{content}</Link>
    : <div className="ordered-product">{content}</div>;
}

function CustomerOrders() {
  const [feedback, setFeedback] = useState([]);
  const [orders, setOrders] = useState(null);
  const [wins, setWins] = useState([]);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    backend
      .get("/customer/orders", { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          setOrders(data.orders);
          setFeedback(data.feedback || []);
          setWins(data.wins || []);
        }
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
  if (!orders.length) return <AccountEmptyOrders />;
  return (
    <>
    {wins.map((win) => <p className="account-gift-notice" role="status" key={win.code}>
      🎁 You won {win.prize} in {win.code}. Contact Harsh Electronics to collect your prize.
    </p>)}
    <ul className="customer-orders" aria-label="Your orders">
      {orders.map((order) => (
        <li key={order.id}>
          <div className="account-order-detail">
            <div className="purchase-heading">
              <div>
                <span className="account-status">{order.status}</span>
                <small>{orderDate.format(new Date(order.date))}</small>
                <strong>{money(order.total)}</strong>
              </div>
              <Link to={"/track-order/?id=" + encodeURIComponent(order.id)}>
                Order {order.id} <FiArrowRight aria-hidden="true" />
              </Link>
            </div>
            <ul>
              {order.items.map(({ product, quantity }) => (
                <li key={product.id}>
                  <OrderedProduct product={product} quantity={quantity} />
                  {order.status === "Delivered" && !order.paymentTestMode && (
                    <ItemActions orderId={order.id} productId={product.id}
                      entries={feedback.filter(entry => entry.orderId === order.id && entry.productId === product.id)}
                      onSaved={entry => setFeedback(old => [...old, entry])} />
                  )}
                </li>
              ))}
            </ul>
            <div className="account-order-progress">
            <ol className="order-timeline" aria-label="Order updates">
              {(order.statusHistory || []).map((event, index) => (
                <li key={event.status + index}>
                  <FiCheck aria-hidden="true" />
                  <strong>{event.status}</strong>
                  <small>{orderDate.format(new Date(event.date))}</small>
                </li>
              ))}
            </ol>
            {["Confirmed", "Shipped", "Delivered"].includes(order.status) && !order.paymentTestMode && (
              <div className="account-order-actions">
                <Link className="button primary account-invoice-link" to={"/invoice/" + encodeURIComponent(order.id)}>
                  <FiFileText aria-hidden="true" />
                  <span>View sales invoice</span>
                </Link>
              </div>
            )}
            </div>
          </div>
        </li>
      ))}
    </ul>
    </>
  );
}

function AccountEmptyOrders() {
  return (
    <div className="account-empty">
      <FiPackage aria-hidden="true" />
      <h3>No orders yet</h3>
      <p>Orders you place while signed in will appear here.</p>
      <Link className="button outline" to="/shop/">Browse products</Link>
    </div>
  );
}

export function Account({ history = false }) {
  const { account, setAccount, orders, customerSession } = useStore();
  const [security, setSecurity] = useState(() => new URLSearchParams(window.location.search).get("security") === "1");
  const historyOrders = account && !backendEnabled
    ? orders.filter((order) => order.email === account.email)
    : [];
  const signOut = () =>
    backendEnabled ? customerSession.update("logout") : setAccount(null);
  const destination = history ? "?next=orders" : "";

  return (
    <div className="wrap account-page">
      <PageTitle title={history ? "Order history" : "My account"} />
      {backendEnabled && customerSession.error && (
        <p role="alert" className="error">{customerSession.error}</p>
      )}
      {account ? (
        <div className="account-layout">
          <aside className="panel account-profile" aria-label="Customer profile">
            <span className="account-icon" aria-hidden="true"><FiUser /></span>
            {backendEnabled && <span className="account-session-badge"><FiShield aria-hidden="true" /> Signed in</span>}
            <h2>{account.name}</h2>
            <p>{account.email}</p>
            {backendEnabled && <AccountEmailStatus verified={account.emailVerified} />}
            {!backendEnabled && <small>Demo profile</small>}
            <nav aria-label="Account navigation">
              <Link to="/account/" onClick={() => setSecurity(false)} aria-current={!history && !security ? "page" : undefined}>
                <FiUser /> Overview
              </Link>
              <Link to="/orders/" aria-current={history ? "page" : undefined}>
                <FiPackage /> Order history
              </Link>
              {backendEnabled && <button type="button" aria-pressed={security && !history} onClick={() => {
                if (history) window.location.assign("/account/?security=1");
                else setSecurity(!security);
              }}><FiShield /> Security</button>}
              <button type="button" onClick={signOut} disabled={customerSession.loading}>
                <FiLogOut /> {customerSession.loading ? "Signing out…" : "Sign out"}
              </button>
            </nav>
          </aside>
          <section className="panel account-content">
            {(!security || history) && <h2>{history ? "Your orders" : "Account overview"}</h2>}
            {security && !history && backendEnabled ? <AccountSecurity onSignOut={signOut} /> :
            history ? (
              backendEnabled ? (
                <CustomerOrders key={account.id} />
              ) : historyOrders.length ? (
                <ul className="records customer-orders" aria-label="Your demo orders">
                  {historyOrders.map((order) => (
                    <li key={order.id}>
                      <Link to={"/track-order/?id=" + encodeURIComponent(order.id)}>
                        Order {order.id}
                      </Link>
                      <strong>{money(order.total)}</strong>
                    </li>
                  ))}
                </ul>
              ) : <AccountEmptyOrders />
            ) : (
              <div className="account-shortcuts">
                <Link to="/orders/">
                  <FiPackage /> <span><strong>Order history</strong><small>View orders and their status</small></span> <FiArrowRight />
                </Link>
                <Link to="/track-order/">
                  <FiSearch /> <span><strong>Track an order</strong><small>Look up an order by reference</small></span> <FiArrowRight />
                </Link>
              </div>
            )}
          </section>
        </div>
      ) : (
        <section className="panel account-guest">
          <span className="account-icon" aria-hidden="true"><FiUser /></span>
          {backendEnabled && customerSession.loading ? (
            <p role="status">Checking your session…</p>
          ) : (
            <>
              <h2>{backendEnabled ? "Welcome to Harsh Electronics" : "Your demo profile"}</h2>
              <p>{backendEnabled
                ? "Sign in to view your orders and check their status."
                : "Open a profile to try the account and order history on this device."}</p>
              <div className="actions">
                <Link className="button primary" to={"/login/" + destination}>
                  {backendEnabled ? "Sign in" : "Open demo profile"}
                </Link>
                <Link className="button outline" to={"/register/" + destination}>
                  {backendEnabled ? "Create account" : "Create demo profile"}
                </Link>
              </div>
              <Link className="text-button" to="/track-order/">
                <FiSearch /> Track an order by reference
              </Link>
            </>
          )}
        </section>
      )}
    </div>
  );
}

const shippingSteps = [
  { status: "Order requested", label: "Order placed", icon: FiClipboard, detail: "Your order request has been received." },
  { status: "Confirmed", label: "Confirmed", icon: FiPackage, detail: "Your order is being prepared for dispatch." },
  { status: "Shipped", label: "Shipped", icon: FiTruck, detail: "Your order has been dispatched." },
  { status: "Delivered", label: "Delivered", icon: FiHome, detail: "Your order is marked as delivered." },
];

function ShipmentTimeline({ order }) {
  const current = shippingSteps.findIndex((step) => step.status === order.status);
  return (
    <section className="panel shipment-result" aria-labelledby="shipment-title">
      <header className="shipment-header">
        <div>
          <h2 id="shipment-title">Shipment progress</h2>
          <p className="shipment-reference">{order.id}</p>
        </div>
        <strong className="shipment-status">{order.status}</strong>
      </header>
      {order.shipment && (
        <div className="shipment-courier">
          <div><strong>{order.shipment.courier}</strong><p>AWB {order.shipment.awb}</p></div>
          <a className="button outline" href={order.shipment.trackingUrl} target="_blank" rel="noopener noreferrer">
            Track with courier <FiArrowRight aria-hidden="true" />
          </a>
        </div>
      )}
      {current >= 0 && (
        <>
          <p className="shipment-detail">{shippingSteps[current].detail}</p>
          <ol className="shipment-steps" aria-label="Shipping milestones">
            {shippingSteps.map(({ status, label, icon: Icon }, index) => (
              <li key={status} data-stage={index < current ? "done" : index === current ? "current" : "pending"}
                aria-current={index === current ? "step" : undefined}>
                <span className="shipment-icon" aria-hidden="true">{index < current ? <FiCheck /> : <Icon />}</span>
                <div className="shipment-step-copy">
                  <strong>{label}</strong>
                  <small>{index < current ? "Complete" : index === current ? "Current status" : "Pending"}</small>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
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
    <div className="wrap tracking-page">
      <div className="tracking-hero">
      <PageTitle
        title="Track order"
        description={
          backendEnabled
            ? "Look up the current status using your order reference."
            : "Look up a demo order created in this browser."
        }
      />
      <div className="panel tracking-search">
        <form
          className="tracking-form"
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
          <button className="button primary"><FiSearch aria-hidden="true" /> Track order</button>
        </form>
        {id && !order && (
          <p role="status">
            {backendEnabled ? error || "Checking order…" : "No demo order matches that reference."}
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
          Get order help
        </a>
      </div>
      </div>
      {order && <ShipmentTimeline key={order.id + order.status} order={order} />}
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
