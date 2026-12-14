import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";
import { catalog, categories, brands } from "../data/catalog";
import { useStoredState } from "../hooks/useStoredState";
import { useBackendCatalog } from "../hooks/useBackendCatalog";
import { useCustomerSession } from "../hooks/useCustomerSession";
import { backendEnabled } from "../services/backend";

const Store = createContext(null);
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
  const coupons = backendEnabled ? remote.catalog.coupons : demoCoupons;
  const [coupon, setCoupon] = useStoredState("he-active-coupon", "");
  const [cartOpen, setCartOpen] = useState(false);
  const [quick, setQuick] = useState(null);
  const [toast, setToast] = useState("");
  const timer = useRef(null);
  const notify = useCallback((message) => {
    setToast(message);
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
  const discount = Math.round(
    (subtotal * (coupons.find((item) => item.code === coupon)?.percent || 0)) /
      100,
  );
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
  function add(product, quantity = 1, { open = true } = {}) {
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
    if (open) {
      setQuick(null);
      setCartOpen(true);
    }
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
        cartOpen,
        setCartOpen,
        quick,
        setQuick,
        toast,
        notify,
        coupons,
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
