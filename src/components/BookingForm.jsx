import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { types, sizes, services } from "../data/catalog";
import { useStore } from "../context/StoreContext";
import { newReference, repairMessage } from "../services/demoApi";
import { whatsapp } from "../data/business";
import { backend, backendEnabled, apiError } from "../services/backend";
const issues = [
  "No power",
  "Sound but no picture",
  "Lines or flickering",
  "No sound",
  "Input or connectivity issue",
  "Other",
];
export default function BookingForm() {
  const [params] = useSearchParams();
  const { setBookings, brandRows } = useStore();
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState("");
  const dialog = useRef(null);
  const [sending, setSending] = useState(false);
  const requestId = useRef(null);
  const today = new Date();
  today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
  const minDate = today.toISOString().slice(0, 10);
  async function submit(e) {
    e.preventDefault();
    if (sending) return;
    const data = new FormData(e.currentTarget);
    const image = data.get("image");
    const hasPhoto = !!image?.size;
    if (
      hasPhoto &&
      (!image.type.startsWith("image/") || image.size > 5 * 1024 * 1024)
    ) {
      setError("Choose an image under 5 MB.");
      return;
    }
    const fields = Object.fromEntries(
      [...data]
        .filter(([key]) => key !== "image")
        .map(([key, value]) => [key, value.trim()]),
    );
    if (!fields.name || !fields.model || !fields.address) {
      setError("Enter your name, TV model and address.");
      return;
    }
    setSending(true);
    setError("");
    try {
      let booking;
      if (backendEnabled) {
        // Reuse the ID if a retry follows an uncertain network response.
        requestId.current ??= crypto.randomUUID();
        ({ data: booking } = await backend.post("/repairs", {
          ...fields,
          requestId: requestId.current,
          hasPhoto,
        }));
      } else {
        booking = {
          id: newReference("REPAIR"),
          name: fields.name,
          brand: fields.brand,
          model: fields.model,
          date: fields.date,
          status: "Demo request prepared",
          problem: fields.problem,
        };
        setBookings((old) => [booking, ...old]);
      }
      requestId.current = null;
      const message = repairMessage(fields, hasPhoto);
      setResult({
        id: booking.id,
        message: backendEnabled
          ? message + "\nReference: " + booking.id
          : message,
        hasPhoto,
      });
      dialog.current.showModal();
    } catch (failure) {
      setError(apiError(failure));
    } finally {
      setSending(false);
    }
  }
  return (
    <>
      <form className="panel form-grid" onSubmit={submit}>
        {params.get("service") &&
          services.some(([name]) => name === params.get("service")) && (
            <p className="full">
              Requested service: <strong>{params.get("service")}</strong>
            </p>
          )}
        <label>
          Full name
          <input name="name" required autoComplete="name" maxLength="80" />
        </label>
        <label>
          Mobile number
          <input
            name="phone"
            type="tel"
            required
            pattern="\+?[0-9]{7,15}"
            autoComplete="tel"
            title="Enter 7 to 15 digits, optionally starting with +."
          />
        </label>
        <label>
          Email address (optional)
          <input name="email" type="email" autoComplete="email" />
        </label>
        <label>
          TV brand
          <select name="brand" required defaultValue="">
            <option value="" disabled>
              Select brand
            </option>
            {[...brandRows.map((brand) => brand.name), "Other"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          TV model number
          <input name="model" required maxLength="70" />
        </label>
        <label>
          TV type
          <select name="type" required defaultValue="">
            <option value="" disabled>
              Select type
            </option>
            {[...types, "Not sure"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Screen size
          <select name="size" required defaultValue="">
            <option value="" disabled>
              Select size
            </option>
            {sizes.map((x) => (
              <option key={x}>{x} inches</option>
            ))}
            <option>Other / not sure</option>
          </select>
        </label>
        <label>
          TV problem
          <select name="problem" required defaultValue="">
            <option value="" disabled>
              Select problem
            </option>
            {issues.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label className="full">
          Problem description
          <textarea name="details" rows="3" maxLength="500" />
        </label>
        <label className="full">
          TV photo (optional)
          <input
            type="file"
            name="image"
            accept="image/*"
            onChange={(e) => setPhoto(e.target.files[0]?.name || "")}
          />
          <small>
            {photo
              ? photo + " selected. Attach it in your WhatsApp chat."
              : "Choose an image up to 5 MB to attach later in WhatsApp."}
          </small>
        </label>
        <label className="full">
          Complete address
          <textarea
            name="address"
            rows="3"
            required
            autoComplete="street-address"
            maxLength="300"
          />
        </label>
        <label>
          Preferred service date
          <input name="date" type="date" min={minDate} required />
        </label>
        {error && (
          <p role="alert" className="full error">
            {error}
          </p>
        )}
        <button className="button primary full" disabled={sending}>
          {sending
            ? "Saving…"
            : backendEnabled
              ? "Submit repair request"
              : "Prepare repair booking"}
        </button>
      </form>
      <dialog
        ref={dialog}
        className="dialog panel"
        aria-labelledby="booking-dialog"
      >
        <div className="dialog-heading">
          <h2 id="booking-dialog">
            {backendEnabled
              ? "Repair request saved"
              : "Repair request prepared"}
          </h2>
          <button
            className="icon-button"
            aria-label="Close confirmation"
            onClick={() => dialog.current.close()}
          >
            ×
          </button>
        </div>
        {result && (
          <>
            <p>
              Reference <strong>{result.id}</strong>.{" "}
              {backendEnabled
                ? "The shop can now review your request. You can follow up on WhatsApp."
                : "Send the request to the shop on WhatsApp to confirm your booking."}
            </p>
            {result.hasPhoto && <p>Attach your photo in the WhatsApp chat.</p>}
            <a
              className="button green"
              href={whatsapp(result.message)}
              target="_blank"
              rel="noreferrer"
            >
              Open repair request in WhatsApp
            </a>
          </>
        )}
      </dialog>
    </>
  );
}
