import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  FiHeart,
  FiMoon,
  FiSearch,
  FiShoppingBag,
  FiSun,
  FiTv,
  FiUser,
} from "react-icons/fi";
import { useStore } from "../context/StoreContext";
import { normalizeIdentifier, searchProducts } from "../data/productSearch";
import { money } from "../data/catalog";
import Navbar from "./Navbar";
import Media from "./Media";

export function Logo() {
  return (
    <Link to="/" className="logo">
      <span className="logo-icon">
        <FiTv aria-hidden="true" />
      </span>
      <span>
        Harsh <strong>Electronics</strong>
        <small>TV PARTS &amp; REPAIR</small>
      </span>
    </Link>
  );
}

export default function Header() {
  const {
    products,
    categoryRows,
    wishlist,
    count,
    catalogLoading,
    catalogError,
  } = useStore();
  const [darkMode, setDarkMode] = useState(
    () =>
      localStorage.getItem("he-theme") === "dark" ||
      (localStorage.getItem("he-theme") === null &&
        window.matchMedia("(prefers-color-scheme: dark)").matches),
  );
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(-1);
  const navigate = useNavigate();
  const term = query.trim();
  const lookup = normalizeIdentifier(term);
  function matchLabel(product) {
    if (!lookup) return null;
    for (const field of ["part", "model"]) {
      const code = normalizeIdentifier(product[field]);
      if (code && (lookup === code || lookup === normalizeIdentifier(product.brand) + code))
        return field === "part" ? "Exact part match" : "Exact TV model";
    }
    return null;
  }
  const matches =
    focused && term
      ? searchProducts(
          products.filter((p) => !category || p.category === category),
          term,
          (p) => categoryRows.find((row) => row.id === p.category)?.name,
        ).slice(0, 5)
      : [];
  const expanded = Boolean(focused && term);
  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? "dark" : "light";
  }, [darkMode]);
  function toggleTheme() {
    localStorage.setItem("he-theme", darkMode ? "light" : "dark");
    setDarkMode(!darkMode);
  }
  function select(product) {
    setFocused(false);
    setActive(-1);
    navigate("/product/" + product.id + "/");
  }
  function search(event) {
    event.preventDefault();
    if (expanded && matches[active]) {
      select(matches[active]);
      return;
    }
    setFocused(false);
    const params = new URLSearchParams();
    if (term) params.set("q", term);
    if (category) params.set("category", category);
    navigate("/search/?" + params);
  }
  function handleKeys(event) {
    if (event.key === "Escape") {
      setFocused(false);
      setActive(-1);
    }
    if (["ArrowDown", "ArrowUp"].includes(event.key) && term) {
      event.preventDefault();
      setFocused(true);
      // Wrap through suggestions so keyboard navigation never gets stuck.
      if (matches.length)
        setActive((index) =>
          event.key === "ArrowDown"
            ? (index + 1) % matches.length
            : index < 0
              ? matches.length - 1
              : (index - 1 + matches.length) % matches.length,
        );
    }
  }
  return (
    <header className="sticky-header">
      <div className="wrap header-row">
        <Logo />
        <div
          className="search-wrap"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              setFocused(false);
              setActive(-1);
            }
          }}
        >
          <form className="site-search" onSubmit={search} role="search">
            <select
              aria-label="Search category"
              value={category}
              onChange={(event) => {
                setCategory(event.target.value);
                setActive(-1);
              }}
            >
              <option value="">All categories</option>
              {categoryRows.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
            <input
              role="combobox"
              aria-label="Search products"
              aria-expanded={expanded}
              aria-autocomplete="list"
              aria-controls={expanded ? "product-suggestions" : undefined}
              aria-activedescendant={
                expanded && matches[active]
                  ? "product-suggestion-" + active
                  : undefined
              }
              placeholder="Model, part or SKU"
              value={query}
              onFocus={() => setFocused(true)}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(-1);
                setFocused(true);
              }}
              onKeyDown={handleKeys}
            />
            <button aria-label="Search">
              <FiSearch />
            </button>
          </form>
          {expanded && (
            <div className="suggestions">
              <ul
                id="product-suggestions"
                role="listbox"
                aria-label="Product suggestions"
              >
                {matches.map((product, index) => (
                  <li
                    key={product.id}
                    id={"product-suggestion-" + index}
                    role="option"
                    aria-selected={index === active}
                  >
                    <button
                      type="button"
                      tabIndex={-1}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => select(product)}
                    >
                      <Media tile={product.image} src={product.imageUrl} />
                      <span>
                        {matchLabel(product) && <span className="match-badge">{matchLabel(product)}</span>}
                        {product.name}
                        <small>
                          {product.part} · {product.model}
                        </small>
                      </span>
                      <strong>{money(product.price)}</strong>
                    </button>
                  </li>
                ))}
              </ul>
              {!matches.length && (
                <p role="status">
                  {catalogLoading
                    ? "Searching the catalog…"
                    : catalogError ||
                      "No matching products. Try a TV model or part number."}
                </p>
              )}
            </div>
          )}
        </div>
        <div className="header-actions">
          <button
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={
              darkMode ? "Switch to light mode" : "Switch to dark mode"
            }
          >
            {darkMode ? <FiSun /> : <FiMoon />}
          </button>
          <Link to="/account/" aria-label="My account">
            <FiUser />
            <span>Account</span>
          </Link>
          <Link
            to="/wishlist/"
            aria-label={"Wishlist, " + wishlist.length + " items"}
          >
            <FiHeart />
            <span>Wishlist</span>
            <b>{wishlist.length}</b>
          </Link>
          <Link
            to="/cart/"
            aria-label={"Cart, " + count + " items"}
          >
            <FiShoppingBag />
            <span>Cart</span>
            <b key={count}>{count}</b>
          </Link>
        </div>
      </div>
      <Navbar />
    </header>
  );
}
