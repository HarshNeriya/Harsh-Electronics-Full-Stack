import { Link } from 'react-router-dom';
import { FiCreditCard, FiMapPin } from 'react-icons/fi';
import { FaWhatsapp } from 'react-icons/fa';
import { Logo } from './Header';
import { backendEnabled } from '../services/backend';
import { business, phoneLabel, whatsapp } from '../data/business';

// Links are grouped so the footer layout stays consistent and easy to update.
const footerGroups = [
  {
    title: 'Quick links',
    links: [
      ['Home', '/'],
      ['Shop', '/shop/'],
      ['About us', '/about/'],
      ['Contact us', '/contact/'],
    ],
  },
  {
    title: 'Product categories',
    links: [
      ['Motherboards', '/category/led-boards/'],
      ['Backlights', '/category/backlights/'],
      ['Remotes', '/category/remotes/'],
      ['Power boards', '/category/power/'],
      ['Accessories', '/shop/?group=accessories'],
    ],
  },
  {
    title: 'Customer support',
    links: [
      ['Track order', '/track-order/'],
      ['FAQs', '/#faq'],
      ['Return policy', '/returns/'],
      ['Privacy policy', '/privacy/'],
      ['Terms & conditions', '/terms/'],
    ],
  },
];

export default function Footer() {
  const currentYear = new Date().getFullYear();
  const paymentMessage = backendEnabled
    ? 'Ask the shop to confirm payment options'
    : 'Demo checkout supports UPI, card and cash on delivery';

  return (
    <footer className="footer">
      <div className="wrap footer-grid">
        {/* Brand and direct WhatsApp contact */}
        <section>
          <Logo />
          <p>Expert TV repair, spare parts and accessories in Jodhpur.</p>
          {/* <a
            className="footer-social"
            href={whatsapp()}
            target="_blank"
            rel="noreferrer"
            aria-label="WhatsApp Harsh Electronics"
          >
            <FaWhatsapp />
          </a> */}
        </section>

        {/* Navigation groups */}
        {footerGroups.map(({ title, links }) => (
          <section key={title}>
            <h2>{title}</h2>
            {links.map(([label, to]) => (
              <Link key={label} to={to}>
                {label}
              </Link>
            ))}
          </section>
        ))}

        {/* Store address and contact details */}
        <section>
          <h2>Contact</h2>
          <address>{business.address}</address>
          <a href={'tel:+' + business.phone}>{phoneLabel}</a>
          <a href={business.maps} target="_blank" rel="noreferrer">
            <FiMapPin /> View on Google Maps
          </a>
          {business.email && (
            <a href={'mailto:' + business.email}>{business.email}</a>
          )}
          {business.hours && <p>{business.hours}</p>}
        </section>
      </div>

      {/* Copyright and payment information */}
      <div className="wrap footer-bottom">
        <span>© {currentYear} Harsh Electronics</span>
        <span>
          <FiCreditCard /> {paymentMessage}
        </span>
      </div>
    </footer>
  );
}
