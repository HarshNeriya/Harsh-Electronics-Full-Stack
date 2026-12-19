import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { catalog, categories, brands } from "../data/catalog";
import { offerDiscount } from "../data/offerDiscount";
import { useStoredState } from "../hooks/useStoredState";
import { useBackendCatalog } from "../hooks/useBackendCatalog";
import { useCustomerSession } from "../hooks/useCustomerSession";
import { backendEnabled } from "../services/backend";

const Store = createContext(null);
const noOffers = [];
export const useStore = () => useContext(Store);
export function StoreProvider({ children }) {
  const [demoProducts, setProducts] = useStoredState("he-products", catalog);
  const remote = useBackendCatalog();
  const products = backendEnabled ? remote.catalog.products : demoProducts;
  function updateRemoteProducts(update) {
    remote.setCatalog((current) => ({
      ...current,
      products: update(current.products),
    }));
  }
  const [demoCategories, setCategories] = useStoredState(
    "he-admin-categories",
    categories,
  );
  const [demoBrands, setBrands] = useStoredState(
    "he-admin-brands",
    brands.map((name) => ({ id: name, name })),
  );
  const [demoBanners, setBanners] = useStoredState("he-admin-banners", []);
  const categoryRows = backendEnabled
    ? (remote.catalog.categories ?? categories)
    : demoCategories;
  const brandRows = backendEnabled
    ? (remote.catalog.brands ?? demoBrands)
    : demoBrands;
  const banners = backendEnabled ? (remote.catalog.banners ?? []) : demoBanners;
  const [basket, setBasket] = useStoredState("harsh-electronics-cart", {});
  const [wishlist, setWishlist] = useStoredState("he-wishlist", []);
  const [orders, setOrders] = useStoredState("he-orders", []);
  const [bookings, setBookings] = useStoredState("he-bookings", []);
  const [demoAccount, setAccount] = useStoredState("he-current-profile", null);
  const customerSession = useCustomerSession();
  const account = backendEnabled ? customerSession.account : demoAccount;
  const [demoCoupons, setCoupons] = useStoredState("he-coupons", [
    { code: "HARSH10", percent: 10 },
  ]);
  const offers = remote.catalog.offers ?? noOffers;
  const [offerTime, setOfferTime] = useState(Date.now);
  useEffect(() => {
    const now = Date.now();
    const next = Math.min(...offers.flatMap(({ startsAt, endsAt }) =>
      [Date.parse(startsAt), Date.parse(endsAt)].filter((time) => time > now),
    ));
    const timeout = Number.isFinite(next)
      ? setTimeout(() => setOfferTime(Date.now()), Math.min(next - now, 2_147_483_647))
      : undefined;
    return () => clearTimeout(timeout);
  }, [offers, offerTime]);
  const now = Date.now();
  const coupons = backendEnabled
    ? [...offers.filter(({ startsAt, endsAt }) =>
      Date.parse(startsAt) <= now && Date.parse(endsAt) > now), ...remote.catalog.coupons]
    : demoCoupons;
  const [coupon, setCoupon] = useStoredState("he-active-coupon", "");
  const [quick, setQuick] = useState(null);
  const [toast, setToast] = useState("");
  const [starBurst, setStarBurst] = useState(0);
  const timer = useRef(null);
  const notify = useCallback((message, celebrate = false) => {
    setToast(message);
    setStarBurst((previous) => celebrate ? (previous || Date.now()) + 1 : 0);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 3200);
  }, []);
  const items = products
    .map((product) => ({
      product,
      // Keep stale cart quantities within the latest available stock.
      quantity: Math.min(
        product.stock,
        Math.floor(Number(basket[product.id]) || 0),
      ),
    }))
    .filter((item) => item.quantity > 0);
  const subtotal = items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0,
  );
  const discount = offerDiscount(coupons.find((item) => item.code === coupon), items, subtotal);
  const total = subtotal - discount;
  function change(product, update) {
    setBasket((current) => {
      const old = Number(current[product.id]) || 0;
      const quantity = Math.max(
        0,
        Math.min(
          product.stock,
          typeof update === "function" ? update(old) : update,
        ),
      );
      const next = { ...current };
      if (quantity) next[product.id] = quantity;
      else delete next[product.id];
      return next;
    });
  }
  function add(product, quantity = 1) {
    if (!product.stock) return;
    const remaining = Math.max(
      0,
      product.stock - (Number(basket[product.id]) || 0),
    );
    if (remaining) change(product, (old) => old + quantity);
    notify(
      remaining
        ? product.name + " added to cart."
        : "All available units are already in your cart.",
    );
  }
  function toggleWish(id) {
    setWishlist((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }
  return (
    <Store.Provider
      value={{
        products,
        setProducts,
        updateRemoteProducts,
        catalogLoading: remote.loading,
        catalogError: remote.error,
        refreshCatalog: remote.load,
        categoryRows,
        setCategories,
        brandRows,
        setBrands,
        banners,
        setBanners,
        items,
        subtotal,
        discount,
        total,
        count: items.reduce((sum, item) => sum + item.quantity, 0),
        change,
        add,
        wishlist,
        toggleWish,
        orders,
        setOrders,
        bookings,
        setBookings,
        account,
        setAccount,
        customerSession,
        quick,
        setQuick,
        toast,
        starBurst,
        notify,
        coupons,
        offers,
        setCoupons,
        coupon,
        setCoupon,
        clearCart: () => {
          setBasket({});
          setCoupon("");
        },
      }}
    >
      {children}
    </Store.Provider>
  );
}
