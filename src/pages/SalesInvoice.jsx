import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { FiArrowLeft, FiPrinter } from "react-icons/fi";
import { backend, apiError } from "../services/backend";
import { money } from "../data/catalog";

const invoiceDate = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "Asia/Kolkata",
});

export default function SalesInvoice() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const admin = params.get("admin") === "1";
  const [invoice, setInvoice] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setInvoice(null);
    setError("");
    const path = (admin ? "/admin/orders/" : "/customer/orders/") + encodeURIComponent(id) + "/invoice";
    backend.get(path, { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setInvoice(data); })
      .catch(failure => { if (!controller.signal.aborted) setError(apiError(failure)); });
    return () => controller.abort();
  }, [id, admin]);

  return (
    <div className="wrap invoice-page">
      <div className="invoice-toolbar">
        <Link className="button outline" to={admin ? "/admin/" : "/orders/"}>
          <FiArrowLeft aria-hidden="true" /> Back to orders
        </Link>
        {invoice && <button className="button primary" onClick={() => window.print()}>
          <FiPrinter aria-hidden="true" /> Print / Save PDF
        </button>}
      </div>
      {error ? <p role="alert" className="error">{error}</p> : !invoice ? <p role="status">Loading invoice…</p> : (
        <article className="invoice-sheet panel">
          <header className="invoice-heading">
            <div className="invoice-brand">
              <img src="/favicon.svg" alt="" width="44" height="44" />
              <div><strong>{invoice.seller.name}</strong><p>{invoice.seller.address}</p></div>
            </div>
            <div className="invoice-title">
              <h1>Sales Invoice</h1>
              <p className="invoice-reference">{invoice.number}</p>
            </div>
          </header>
          <div className="invoice-parties">
            <section aria-labelledby="invoice-buyer">
              <h2 id="invoice-buyer">Bill to</h2>
              <strong>{invoice.buyer.name}</strong>
              <p>{invoice.buyer.address}</p>
              <p>{invoice.buyer.email}</p>
            </section>
            <dl className="invoice-meta">
              <div><dt>Issued on</dt><dd>{invoiceDate.format(new Date(invoice.issuedAt))}</dd></div>
              <div><dt>Order reference</dt><dd className="invoice-reference">{invoice.orderId}</dd></div>
            </dl>
          </div>
          <div className="invoice-table-wrap"><table className="invoice-table">
            <thead><tr><th scope="col">Item</th><th scope="col">Qty</th><th scope="col">Unit price</th><th scope="col">Amount</th></tr></thead>
            <tbody>{invoice.items.map((item, index) => <tr key={index}>
              <td><strong>{item.name}</strong><small>{item.part}</small></td><td>{item.quantity}</td>
              <td>{money(item.price)}</td><td>{money(item.price * item.quantity)}</td>
            </tr>)}</tbody>
          </table></div>
          <div className="invoice-summary">
            <section className="invoice-payment">
              <h2>Payment</h2>
              <strong>{invoice.paymentMethod}</strong>
              <p>{invoice.paymentAtIssue} at issue</p>
            </section>
            <dl className="invoice-totals">
              <div><dt>Subtotal</dt><dd>{money(invoice.subtotal)}</dd></div>
              {invoice.discount > 0 && <div><dt>Discount</dt><dd>−{money(invoice.discount)}</dd></div>}
              <div className="invoice-total"><dt>Order total</dt><dd>{money(invoice.total)}</dd></div>
            </dl>
          </div>
          <footer>GST was not charged on this invoice.</footer>
        </article>
      )}
    </div>
  );
}
