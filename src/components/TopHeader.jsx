import { Link } from "react-router-dom";
import { FiPhone } from "react-icons/fi";
import { business, phoneLabel, whatsapp } from "../data/business";
export default function TopHeader() {
  return (
    <div className="top">
      <div className="wrap top-row">
        <span>Welcome to Harsh Electronics</span>
        <div>
          <a href={"tel:+" + business.phone}>
            <FiPhone />
            {phoneLabel}
          </a>
          {business.email && (
            <a href={"mailto:" + business.email}>{business.email}</a>
          )}
          <a href={whatsapp()} target="_blank" rel="noreferrer">
            WhatsApp support
          </a>
        </div>
        <div>
          <Link to="/track-order/">Track order</Link>
          <Link to="/contact/">Help &amp; support</Link>
        </div>
      </div>
    </div>
  );
}
