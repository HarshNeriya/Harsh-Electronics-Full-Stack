import { useEffect, useState } from "react";
import { FiAward, FiCalendar, FiEdit2, FiTag, FiTrash2 } from "react-icons/fi";
import { useStore } from "../context/StoreContext";
import { apiError, backend } from "../services/backend";

const ist = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
});
const inputTime = (value) => value
  ? new Date(Date.parse(value) + 330 * 60_000).toISOString().slice(0, 16)
  : "";

export default function AdminOffers({ onExpired }) {
  const { refreshCatalog, products } = useStore();
  const [rows, setRows] = useState(null);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [formVersion, setFormVersion] = useState(0);
  const [loadVersion, setLoadVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    backend.get("/admin/offers", { signal: controller.signal })
      .then(({ data }) => setRows(data))
      .catch((failure) => {
        if (controller.signal.aborted) return;
        if (failure.response?.status === 401) onExpired();
        else setError(apiError(failure));
      });
    return () => controller.abort();
  }, [onExpired, loadVersion]);

  function select(offer) {
    setEditing(offer);
    setFormVersion((version) => version + 1);
    setError("");
    setSaved("");
  }

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const code = editing?.code ?? fields.get("code").trim().toUpperCase();
    if (!editing && rows.some((offer) => offer.code === code)) {
      setError("This code already exists. Choose Edit to update it.");
      return;
    }
    const startsAt = new Date(fields.get("startsAt") + ":00+05:30");
    const endsAt = new Date(fields.get("endsAt") + ":00+05:30");
    if (!(endsAt > startsAt)) {
      setError("End time must be after the start time.");
      return;
    }
    setError("");
    setSaved("");
    setBusy(true);
    try {
      const { data } = await backend.put("/admin/offers/" + encodeURIComponent(code), {
        title: fields.get("title"),
        description: fields.get("description"),
        percent: Number(fields.get("percent")),
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        enabled: fields.has("enabled"),
        drawEnabled: fields.has("drawEnabled"),
        bogoProductId: fields.get("bogoProductId"),
        prize: fields.get("prize"),
      });
      setRows((previous) => [data, ...previous.filter((offer) => offer.code !== code)]
        .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt)));
      select(null);
      setSaved(`${code} saved.`);
      await refreshCatalog();
    } catch (failure) {
      if (failure.response?.status === 401) onExpired();
      else setError(apiError(failure));
    } finally {
      setBusy(false);
    }
  }

  async function selectWinner(code) {
    setError("");
    setSaved("");
    setBusy(true);
    try {
      const { data: winner } = await backend.post(`/admin/offers/${code}/draw`, {});
      setRows((previous) => previous.map((offer) =>
        offer.code === code ? { ...offer, winner } : offer));
      if (editing?.code === code) select(null);
      setSaved(`Winner selected for ${code}.`);
    } catch (failure) {
      if (failure.response?.status === 401) onExpired();
      else setError(apiError(failure));
    } finally {
      setBusy(false);
    }
  }

  async function deleteOffer(offer) {
    if (!window.confirm(`Delete ${offer.title} (${offer.code})? It will be removed from the storefront and the admin list.`)) return;
    setError("");
    setSaved("");
    setBusy(true);
    try {
      await backend.delete("/admin/offers/" + encodeURIComponent(offer.code));
      setRows((previous) => previous.filter(({ code }) => code !== offer.code));
      if (editing?.code === offer.code) select(null);
      setSaved(`${offer.code} deleted.`);
      await refreshCatalog();
    } catch (failure) {
      if (failure.response?.status === 401) onExpired();
      else setError(apiError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-offers">
      <div className="section-title"><h2><FiTag /> Offers</h2></div>
      <p>Schedule percentage discounts for the storefront. Times are in India Standard Time (IST).</p>
      {error && <p className="error" role="alert">{error}</p>}
      {saved && <p role="status">{saved}</p>}
      {!rows ? error ? (
        <button className="button outline" onClick={() => {
          setError("");
          setLoadVersion((version) => version + 1);
        }}>Retry</button>
      ) : <p role="status">Loading offers…</p> : (
        <>
          <form key={formVersion} onSubmit={submit}>
            <h3>{editing ? `Edit ${editing.code}` : "Create an offer"}</h3>
            <fieldset disabled={busy}>
              <label>Coupon code<input name="code" defaultValue={editing?.code} placeholder="WEEKEND15"
                readOnly={Boolean(editing)} required pattern="[A-Za-z0-9][A-Za-z0-9\-]{2,29}" maxLength={30} /></label>
              <label>Discount (%)<input name="percent" type="number" min="0" max="90" defaultValue={editing?.percent ?? 0} required /><small>Use 0 for a prize-only giveaway.</small></label>
              <label className="offer-admin-wide">Buy 1 Get 1 product<select name="bogoProductId" defaultValue={editing?.bogoProductId || ""}>
                <option value="">Use percentage discount</option>
                {products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.id}</option>)}
              </select></label>
              <label className="offer-admin-wide">Lucky winner gift<input name="prize" maxLength={100} defaultValue={editing?.prize} placeholder="LED/LCD accessory kit" /></label>
              <label className="offer-admin-wide">Offer title<input name="title" defaultValue={editing?.title} maxLength={80} required /></label>
              <label className="offer-admin-wide">Description<textarea name="description" defaultValue={editing?.description} maxLength={220} required /></label>
              <label>Starts at (IST)<input name="startsAt" type="datetime-local" defaultValue={inputTime(editing?.startsAt)} required /></label>
              <label>Ends at (IST)<input name="endsAt" type="datetime-local" defaultValue={inputTime(editing?.endsAt)} required /></label>
              <label className="check"><input name="enabled" type="checkbox" defaultChecked={editing?.enabled ?? false} /> Publish on storefront</label>
              <label className="check"><input name="drawEnabled" type="checkbox" defaultChecked={editing?.drawEnabled ?? false} /> Enable admin winner draw</label>
              <small className="offer-admin-wide">Each signed-in customer gets one entry after using the code on a verified live Razorpay payment. Cancelled and refunded orders are excluded.</small>
              <div className="offer-admin-actions">
                {editing && <button type="button" className="button outline" onClick={() => select(null)}>Cancel</button>}
                <button className="button primary">{busy ? "Saving…" : "Save offer"}</button>
              </div>
            </fieldset>
          </form>
          <h3>Scheduled offers</h3>
          {rows.length ? (
            <ul className="admin-offer-list">
              {rows.map((offer) => (
                <li key={offer.code}>
                  <div>
                    <strong>{offer.title}</strong>
                    <small>{offer.code} · {offer.bogoProductId ? "Buy 1 Get 1 Free" : offer.percent ? `${offer.percent}% off` : "Prize-only giveaway"} · {offer.enabled ? "Published" : "Draft"}</small>
                    {offer.prize && <small><FiAward /> {offer.prize}</small>}
                    <small><FiCalendar /> {ist.format(new Date(offer.startsAt))} to {ist.format(new Date(offer.endsAt))} IST</small>
                    {offer.winner ? (
                      <small><FiAward /> {offer.winner.name} · Order {offer.winner.orderId} · {offer.winner.entrantCount} eligible customers</small>
                    ) : offer.drawEnabled && <small>Winner draw available after the offer ends.</small>}
                  </div>
                  <div className="offer-admin-actions">
                    {!offer.winner && (
                      <button className="button outline" type="button" disabled={busy} onClick={() => select(offer)}><FiEdit2 /> Edit</button>
                    )}
                    <button className="button outline" type="button" disabled={busy}
                      aria-label={`Delete ${offer.code}`} onClick={() => deleteOffer(offer)}><FiTrash2 /> Delete</button>
                    {!offer.winner && offer.drawEnabled && Date.parse(offer.endsAt) <= Date.now() && (
                      <button className="button primary" type="button" disabled={busy}
                        onClick={() => selectWinner(offer.code)}><FiAward /> Select random winner</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : <p>No scheduled offers yet.</p>}
        </>
      )}
    </div>
  );
}
