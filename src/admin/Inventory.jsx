import { useEffect, useState } from "react";
import { FiAlertTriangle, FiBox, FiClock, FiPlus, FiRefreshCw, FiSearch } from "react-icons/fi";
import { searchProducts } from "../data/productSearch";
import { apiError, backend } from "../services/backend";
import { useStore } from "../context/StoreContext";
import "./Inventory.css";

const thresholdOf = row => row.lowStockThreshold ?? 2;
const isLow = row => row.stock <= thresholdOf(row);
const signed = value => value > 0 ? "+" + value : String(value);
const receivedDate = value => new Date(value).toLocaleDateString("en-IN", {
  dateStyle: "medium", timeZone: "UTC",
});
const shopToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date());

function StockDetails({ row, onSaved }) {
  const [history, setHistory] = useState(null);
  const [historyError, setHistoryError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const url = "/admin/inventory/" + encodeURIComponent(row.id);

  useEffect(() => {
    const controller = new AbortController();
    setHistoryError("");
    backend.get(url + "/history", { signal: controller.signal })
      .then(({ data }) => setHistory(data))
      .catch(err => { if (!controller.signal.aborted) setHistoryError(apiError(err)); });
    return () => controller.abort();
  }, [url, revision]);

  async function save(event, action) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError("");
    try {
      if (action === "add") {
        await backend.post(url + "/stock", {
          quantity: Number(fields.get("quantity")),
          reason: fields.get("reason"),
          receivedOn: fields.get("receivedOn"),
        });
        form.reset();
      } else {
        await backend.patch(url + "/threshold", { threshold: Number(fields.get("threshold")) });
      }
      setRevision(value => value + 1);
      await onSaved();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  }

  return <div className="inventory-details">
    <form onSubmit={event => save(event, "add")}>
      <h3>Add stock</h3>
      <label>Quantity <input name="quantity" type="number" min="1" max="100000" required /></label>
      <label>Arrival date <input name="receivedOn" type="date" defaultValue={shopToday()} max={shopToday()} required /></label>
      <label>Reason or supplier reference <input name="reason" maxLength="160" required /></label>
      <button type="submit" className="button primary" disabled={busy}><FiPlus /> Add stock</button>
    </form>
    <form onSubmit={event => save(event, "threshold")}>
      <h3>Low-stock alert</h3>
      <label>Alert at this quantity or below <input name="threshold" type="number" min="0" max="100000" defaultValue={thresholdOf(row)} required /></label>
      <button type="submit" className="button outline" disabled={busy}>Save threshold</button>
    </form>
    {error && <p role="alert" className="error">{error}</p>}
    <div className="inventory-log">
      <h3><FiClock /> Stock history</h3>
      {historyError ? <p role="alert">{historyError}</p> : !history ? <p role="status">Loading movements…</p>
        : !history.length ? <p>No movements recorded for this SKU yet.</p>
        : <ul>{history.map((entry, index) => <li key={entry.at + index}>
          <div><strong>{entry.type}</strong>
            {entry.type === "Stock added" && <small>{entry.receivedOn ? "Received " + receivedDate(entry.receivedOn) : "Arrival date not recorded"}</small>}
            <small>Logged {new Date(entry.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</small>
            {(entry.reason || entry.orderId) && <small>{entry.reason || entry.orderId}</small>}
          </div>
          <span>{signed(entry.availableChange)} available · {signed(entry.reservedChange)} reserved</span>
        </li>)}</ul>}
    </div>
  </div>;
}

export default function Inventory() {
  const [rows, setRows] = useState(null);
  const [issue, setIssue] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(null);
  const { refreshCatalog } = useStore();

  async function load(signal) {
    setIssue("");
    try {
      const { data } = await backend.get("/admin/inventory", { signal });
      setRows(data);
    } catch (err) {
      if (!signal?.aborted) setIssue(apiError(err));
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, []);

  const list = rows || [];
  const low = list.filter(isLow);
  const visible = searchProducts(filter === "low" ? low : list, query);

  return <div className="inventory-dashboard">
    <header className="inventory-heading">
      <div><h2>Stock management</h2><p>Track available units, reservations and stock movements.</p></div>
      <button type="button" className="button outline" onClick={() => load()}><FiRefreshCw /> Refresh</button>
    </header>
    {rows && <div className="inventory-metrics">
      <div><FiBox /><strong>{list.reduce((sum, row) => sum + row.stock, 0)}</strong><span>Available units</span></div>
      <div><FiClock /><strong>{list.reduce((sum, row) => sum + (row.reserved ?? 0), 0)}</strong><span>Reserved units</span></div>
      <button type="button" aria-pressed={filter === "low"} onClick={() => setFilter(filter === "low" ? "all" : "low")}><FiAlertTriangle /><strong>{low.length}</strong><span>Low-stock SKUs</span></button>
    </div>}
    <div className="inventory-toolbar">
      <label><FiSearch aria-hidden="true" /><input aria-label="Search inventory by SKU, model or product" placeholder="Search SKU, TV model or product" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <select aria-label="Stock filter" value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="all">All stock</option><option value="low">Low stock only</option>
      </select>
    </div>
    {notice && <p role="status">{notice}</p>}
    {issue && <p role="alert" className="error">{issue}</p>}
    {!rows && !issue && <p role="status">Loading inventory…</p>}
    {rows && !visible.length && <p>No matching products.</p>}
    <div className="inventory-list">
      {visible.map(row => <article key={row.id}>
        <div className="inventory-row">
          <div><h3>{row.name}</h3><small>{[row.part, row.model, row.part !== row.id && row.id].filter(Boolean).join(" · ")}</small>
            <div><small>{row.lastReceivedOn ? "Last received " + receivedDate(row.lastReceivedOn) : "Arrival date not recorded"}</small></div>
            {isLow(row) && <span className="inventory-alert">{row.stock === 0 ? "Out of stock" : "Low stock"} · alert at {thresholdOf(row)}</span>}
          </div>
          <dl><div><dt>Available</dt><dd>{row.stock}</dd></div><div><dt>Reserved</dt><dd>{row.reserved ?? 0}</dd></div></dl>
          <button type="button" className="button outline" aria-expanded={selected === row.id}
            onClick={() => { setNotice(""); setSelected(selected === row.id ? null : row.id); }}>
            {selected === row.id ? "Close" : "Manage stock"}
          </button>
        </div>
        {selected === row.id && <StockDetails row={row} onSaved={async () => {
          setNotice("Inventory updated for " + row.name + ".");
          await Promise.all([load(), refreshCatalog()]);
        }} />}
      </article>)}
    </div>
  </div>;
}
