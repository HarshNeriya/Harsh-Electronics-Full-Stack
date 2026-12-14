import { backendEnabled } from "../services/backend";
import BookingForm from "../components/BookingForm";
import PageTitle from "../components/PageTitle";
import { Link } from "react-router-dom";
export default function BookRepair() {
  return (
    <div className="wrap">
      <PageTitle
        title="Book a TV repair"
        description={
          backendEnabled
            ? "Send your TV details to the shop for review."
            : "Share your TV details, then send the prepared request to Harsh Electronics on WhatsApp."
        }
      />
      <div className="two-column repair-layout">
        <BookingForm />
        <aside className="panel">
          <h2>Before you book</h2>
          <p>
            Find the model number on the TV’s back label. A photo of the screen
            or the label can help the shop assess the issue.
          </p>
          <p>Service timing and pricing are confirmed by the shop.</p>
          <Link className="button outline" to="/contact/">
            Contact the shop
          </Link>
        </aside>
      </div>
    </div>
  );
}
