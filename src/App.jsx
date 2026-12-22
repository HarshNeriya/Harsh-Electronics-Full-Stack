import { lazy, Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import TopHeader from "./components/TopHeader";
import Header from "./components/Header";
import Footer from "./components/Footer";
import StoreOverlays from "./components/StoreOverlays";
import Cart from "./pages/Cart";
import { Account, TrackOrder, Policy, NotFound } from "./pages/Support";
const Shop = lazy(() => import("./pages/Shop"));
const ProductDetails = lazy(() => import("./pages/ProductDetails"));
const Home = lazy(() => import("./pages/Home"));
const Checkout = lazy(() => import("./pages/Checkout"));
const Wishlist = lazy(() => import("./pages/Wishlist"));
const Services = lazy(() => import("./pages/Services"));
const BookRepair = lazy(() => import("./pages/BookRepair"));
const About = lazy(() => import("./pages/About"));
const Contact = lazy(() => import("./pages/Contact"));
const Login = lazy(() => import("./pages/Login"));
const Admin = lazy(() => import("./admin/AdminGate"));
const SalesInvoice = lazy(() => import("./pages/SalesInvoice"));
import { useStore } from "./context/StoreContext";
const pageNames = {
  shop: "Shop",
  search: "Search results",
  cart: "Cart",
  checkout: "Checkout",
  wishlist: "Wishlist",
  services: "Repair services",
  "book-repair": "Book repair",
  about: "About us",
  contact: "Contact us",
  login: "Login",
  register: "Register",
  account: "My account",
  orders: "Order history",
  "track-order": "Track order",
  privacy: "Privacy policy",
  returns: "Return policy",
  terms: "Terms",
  admin: "Admin dashboard",
  product: "Product details",
  invoice: "Sales invoice",
  category: "Category",
};
export default function App() {
  const { catalogError, catalogLoading, refreshCatalog } = useStore();
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const key = pathname.split("/")[1];
    document.title =
      (pageNames[key] || "TV Parts & Repair") + " | Harsh Electronics";
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <TopHeader />
      <Header />
      <main id="main">
        {catalogLoading && (
          <p className="wrap" role="status">
            Loading store inventory…
          </p>
        )}
        {catalogError && (
          <div className="wrap panel" role="alert">
            {catalogError}{" "}
            <button className="text-button" onClick={refreshCatalog}>
              Retry inventory
            </button>
          </div>
        )}
        <Suspense
          fallback={
            <div
              className="wrap skeletons"
              role="status"
              aria-label="Loading page"
            >
              <div />
              <div />
              <div />
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/shop" element={<Shop />} />
            <Route path="/search" element={<Shop search />} />
            <Route path="/category/:category" element={<Shop />} />
            <Route path="/product/:id" element={<ProductDetails />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/wishlist" element={<Wishlist />} />
            <Route path="/services" element={<Services />} />
            <Route path="/book-repair" element={<BookRepair />} />
            <Route path="/about" element={<About />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/login" element={<Login />} />
            <Route
              path="/register"
              element={<Login key="register" register />}
            />
            <Route path="/account" element={<Account />} />
            <Route path="/orders" element={<Account history />} />
            <Route path="/invoice/:id" element={<SalesInvoice />} />
            <Route path="/track-order" element={<TrackOrder />} />
            <Route path="/privacy" element={<Policy kind="privacy" />} />
            <Route path="/returns" element={<Policy kind="returns" />} />
            <Route path="/terms" element={<Policy kind="terms" />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      <StoreOverlays />
    </>
  );
}
