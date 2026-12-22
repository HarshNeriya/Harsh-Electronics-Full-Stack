import { useEffect, useState } from "react";
import { FiCornerUpLeft, FiShield, FiStar, FiCheckCircle, FiCamera, FiX } from "react-icons/fi";
import { backend, apiBaseUrl, apiError } from "../services/backend";
import { readProductPhoto } from "../services/productPhoto";

const actions = [
  ["Return", "Request return", FiCornerUpLeft],
  ["Warranty", "Claim warranty", FiShield],
  ["Review", "Rate & review", FiStar],
];

export function ItemActions({ orderId, productId, entries, onSaved }) {
  const [kind, select] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function openAction(type) {
    select(kind === type ? "" : type);
    setPhoto(null);
    setPreview("");
    setError("");
  }
  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const body = { kind, orderId, productId, detail: fields.get("detail") };
      if (kind === "Review") {
        body.rating = Number(fields.get("rating"));
        if (photo) body.photo = await readProductPhoto(photo);
      }
      const { data } = await backend.post("/customer/item-feedback", body);
      onSaved(data);
      openAction("");
    } catch (failure) {
      setError(failure.isAxiosError ? apiError(failure) : failure.message);
    } finally {
      setBusy(false);
    }
  }
  return <div className="item-tools">
    <div className="item-buttons">
      {actions.map(([type, label, Icon]) => {
        const saved = entries.find(entry => entry.kind === type);
        return saved ? <span key={type} role="status" data-status={saved.status}>
          <Icon aria-hidden="true" />
          {type === "Review" ? saved.rating + " ★ Reviewed" : type + " · " + saved.status}
        </span> : <button type="button" key={type} disabled={busy} aria-expanded={kind === type}
          onClick={() => openAction(type)}>
          <Icon aria-hidden="true" /> {label}
        </button>;
      })}
    </div>
    {kind && <form key={kind} className="item-editor" onSubmit={submit}>
      {kind === "Review" && <fieldset className="item-stars">
        <legend>Rate this product</legend>
        {[1,2,3,4,5].map(value => <label key={value}>
          <input type="radio" name="rating" value={value} required aria-label={value + " stars"} />
          <FiStar aria-hidden="true" />
        </label>)}
      </fieldset>}
      <label>{kind === "Review" ? "Your public review" : "Reason for " + kind.toLowerCase() + " request"}
        <textarea name="detail" required maxLength={800} rows={3} />
      </label>
      {kind === "Review" && (photo ? (
        <div className="review-preview">
          {preview && <img src={preview} alt="Selected review photo" />}
          <span>{photo.name}</span>
          <button type="button" className="icon-button" aria-label="Remove photo" disabled={busy}
            onClick={() => { setPhoto(null); setPreview(""); setError(""); }}><FiX /></button>
        </div>
      ) : (
        <label className="review-upload">
          <FiCamera aria-hidden="true" />
          <span>Add a public photo <small>Optional · JPG, PNG or WebP up to 2 MB</small></span>
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
            onChange={event => setPhoto(event.target.files[0] || null)} />
        </label>
      ))}
      {error && <p role="alert" className="error">{error}</p>}
      <div className="editor-actions">
        <button type="button" className="text-button" disabled={busy} onClick={() => openAction("")}>Cancel</button>
        <button className="button primary" disabled={busy}>{busy ? "Saving…" : kind === "Review" ? "Publish review" : "Submit request"}</button>
      </div>
    </form>}
  </div>;
}

export function FeedbackList({ productId, reviews = false }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setRows(null);
    setError("");
    const path = productId ? "/products/" + encodeURIComponent(productId) + "/reviews" : "/admin/item-feedback";
    backend.get(path, { signal: controller.signal })
      .then(({ data }) => setRows(data.filter(row => productId || (row.kind === "Review") === reviews)))
      .catch(err => { if (!controller.signal.aborted) setError(apiError(err)); });
    return () => controller.abort();
  }, [productId, reviews]);
  async function decide(id, status) {
    setBusy(true);
    setError("");
    try {
      await backend.patch("/admin/item-feedback/" + id, { status });
      setRows(old => old.map(row => row._id === id ? { ...row, status } : row));
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  }
  return <div className="feedback-list">
    <h2>{reviews ? "Verified reviews" : "Returns & warranty"}</h2>
    {error && <p role="alert" className="error">{error}</p>}
    {!rows && !error && <p>Loading…</p>}
    {rows?.length === 0 && <p>{reviews ? "No verified reviews yet." : "No requests yet."}</p>}
    {rows?.map(row => <div className="feedback-entry" key={row._id}>
      {!productId && <><strong>{row.productName}</strong><small>{row.orderId}</small></>}
      {reviews ? <div className="verified-score"><b>{row.rating} ★</b> <FiCheckCircle /> Verified purchase</div>
        : <strong>{row.kind} · {row.status}</strong>}
      <small>{new Date(row.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}</small>
      <p>{row.detail}</p>
      {row.hasPhoto && <a href={apiBaseUrl + "/reviews/" + row._id + "/photo"} target="_blank" rel="noreferrer">
        <img loading="lazy" alt="Customer product photo" src={apiBaseUrl + "/reviews/" + row._id + "/photo"} />
      </a>}
      {row.status === "Pending" && <div className="actions">
        <button className="button primary" disabled={busy} onClick={() => decide(row._id, "Approved")}>Approve</button>
        <button className="button outline" disabled={busy} onClick={() => decide(row._id, "Declined")}>Decline</button>
      </div>}
      {row.status === "Approved" && <button className="button primary" disabled={busy}
        onClick={() => decide(row._id, "Completed")}>Mark completed</button>}
    </div>)}
  </div>;
}
