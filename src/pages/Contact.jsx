import { Link } from "react-router-dom";
import { FiMapPin, FiPhone, FiTool } from "react-icons/fi";
import { FaWhatsapp } from "react-icons/fa";
import PageTitle from "../components/PageTitle";
import { business, phoneLabel, whatsapp } from "../data/business";
export default function Contact() {
  return (
    <div className="wrap">
      <PageTitle
        title="Contact Us"
        description="Ask about TV repairs, spare part compatibility or an order."
      />
      <div className="contact-grid">
        <section className="panel">
          <FiPhone />
          <h2>Call or WhatsApp</h2>
          <p>{phoneLabel}</p>
          <div className="actions">
            <a
              className="button green"
              href={whatsapp()}
              target="_blank"
              rel="noreferrer"
            >
              <FaWhatsapp /> Chat on WhatsApp
            </a>
            <a className="button outline" href={"tel:+" + business.phone}>
              Call {phoneLabel}
            </a>
          </div>
          {business.email && (
            <a href={"mailto:" + business.email}>{business.email}</a>
          )}
        </section>
        <section className="panel">
          <FiMapPin />
          <h2>Visit our shop</h2>
          <address>{business.address}</address>
          {business.hours && <p>{business.hours}</p>}
          <div className="actions">
            <a
              className="button primary"
              href={business.directions}
              target="_blank"
              rel="noreferrer"
            >
              Get directions
            </a>
            <a
              className="button outline"
              href={business.maps}
              target="_blank"
              rel="noreferrer"
            >
              View on Google Maps
            </a>
          </div>
        </section>
        <section className="panel">
          <FiTool />
          <h2>TV repair and accessories</h2>
          <p>
            Share your TV brand, model and what is happening. For parts, have
            the board number ready.
          </p>
          <div className="actions">
            <Link className="button primary" to="/book-repair/">
              Book a repair
            </Link>
            <Link className="button outline" to="/shop/">
              Shop accessories
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
