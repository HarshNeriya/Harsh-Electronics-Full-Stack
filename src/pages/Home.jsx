import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import {
  FiArrowUpRight,
  FiCheckCircle,
  FiGrid,
  FiSearch,
  FiTool,
} from "react-icons/fi";
import HeroSlider from "../components/HeroSlider";
import StoreOffers from "../components/StoreOffers";
import Categories from "../components/Categories";
import PartFinder from "../components/PartFinder";
import FeaturedProducts from "../components/FeaturedProducts";
import RepairServices from "../components/RepairServices";
import BrandSlider from "../components/BrandSlider";
import FAQ from "../components/FAQ";
import Media from "../components/Media";
import { useStoredState } from "../hooks/useStoredState";
import { useStore } from "../context/StoreContext";
const routes = [
  [
    FiGrid,
    "Shop TV parts",
    "Boards, backlights and accessories",
    "/shop/?group=parts",
  ],
  [
    FiSearch,
    "Check compatibility",
    "Search by TV model or part number",
    "/#part-finder",
  ],
  [
    FiTool,
    "Book a repair",
    "LED, LCD and Smart TV service in Jodhpur",
    "/book-repair/",
  ],
];
const reasons = [
  "Experienced TV technicians",
  "Quality tested spare parts",
  "Affordable repair options",
  "Transparent pricing",
  "Reliable customer support",
  "Multiple TV brands",
  "Convenient online booking",
];
export function Workshop() {
  return (
    <section className="workshop">
      <Media tile={0} alt="Television repair technician working at a bench" />
      <div>
        <h2>Why choose Harsh Electronics?</h2>
        <ul>
          {reasons.map((reason) => (
            <li key={reason}>
              <FiCheckCircle />
              {reason}
            </li>
          ))}
        </ul>
        <Link className="button primary" to="/services/">
          Explore TV repair
        </Link>
      </div>
    </section>
  );
}
function Newsletter() {
  const [, setEmails] = useStoredState("he-newsletter", []);
  const { notify } = useStore();
  return (
    <section className="newsletter">
      <div>
        <h2>Stay Updated with Harsh Electronics</h2>
        <p>Get updates about spare parts, accessories and special offers.</p>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const email = new FormData(e.currentTarget)
            .get("email")
            .trim()
            .toLowerCase();
          setEmails((old) => (old.includes(email) ? old : [...old, email]));
          e.currentTarget.reset();
          notify("Email saved on this device for the newsletter demo.");
        }}
      >
        <label className="sr-only" htmlFor="newsletter-email">
          Email address
        </label>
        <input
          id="newsletter-email"
          name="email"
          type="email"
          required
          placeholder="Email address"
        />
        <button className="button orange">Subscribe</button>
        <small>Demo subscription stored in this browser.</small>
      </form>
    </section>
  );
}
export default function Home() {
  const { hash } = useLocation();
  const { catalogLoading } = useStore();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, catalogLoading]);
  return (
    <div className="wrap home">
      <HeroSlider />
      <Categories />
      <StoreOffers />
      <nav className="store-paths" aria-label="Shop and repair shortcuts">
        {routes.map(([Icon, title, copy, to]) => (
          <Link key={to} to={to}>
            <span className="store-path-icon">
              <Icon aria-hidden="true" />
            </span>
            <span>
              <strong>{title}</strong>
              <small>{copy}</small>
            </span>
            <FiArrowUpRight aria-hidden="true" />
          </Link>
        ))}
      </nav>
      <PartFinder />
      <div id="shop">
        <FeaturedProducts />
      </div>
      <div id="repair">
        <RepairServices />
      </div>
      <BrandSlider />
      <Workshop />
      <FeaturedProducts deals />
      <FAQ />
      <Newsletter />
    </div>
  );
}
