import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { FiGrid, FiList, FiX, FiSearch } from "react-icons/fi";
import {
  accessoryCategories,
  brands,
  categories,
  categoryName,
  sizes,
  types,
} from "../data/catalog";
import { useStore } from "../context/StoreContext";
import PageTitle from "../components/PageTitle";
import ProductCard from "../components/ProductCard";
import { matchesIdentifier, searchProducts } from "../data/productSearch";

const keys = {
  q: "Search",
  category: "Category",
  group: "Collection",
  brand: "Brand",
  size: "Screen size",
  type: "TV type",
  model: "TV model",
  part: "Part number",
  max: "Maximum price",
  stock: "Availability",
  rating: "Minimum rating",
  deals: "Deals",
};
const options = {
  category: categories.map((c) => [c.id, c.name]),
  brand: brands.map((x) => [x, x]),
  size: sizes.map((x) => [x, x + " inches"]),
  type: types.map((x) => [x, x]),
  rating: [
    [4, "4 stars and up"],
    [4.5, "4.5 stars and up"],
  ],
};
export default function Shop({ search = false }) {
  const {
    products,
    categoryRows,
    brandRows,
    catalogLoading,
    catalogError,
    refreshCatalog,
  } = useStore();
  const activeOptions = {
    ...options,
    category: categoryRows.map((c) => [c.id, c.name]),
    brand: brandRows.map((c) => [c.name, c.name]),
  };
  const labelFor = (id) =>
    categoryRows.find((c) => c.id === id)?.name || categoryName(id);
  const { category: routeCategory } = useParams();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState("grid");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const category = routeCategory || params.get("category") || "";
  const current = (key) => params.get(key) || "";
  function update(key, value, reset = true) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (reset) next.delete("page");
    setParams(next);
  }
  const result = searchProducts(products, current("q"), (p) =>
    labelFor(p.category),
  ).filter(
    (p) =>
      (!category || p.category === category) &&
      (!current("group") ||
        (current("group") === "accessories") ===
          accessoryCategories.includes(p.category)) &&
      (!current("brand") || p.brand === current("brand")) &&
      (!current("type") || p.type === current("type")) &&
      (!current("size") || p.size === Number(current("size"))) &&
      (!current("model") || matchesIdentifier(p.model, current("model"))) &&
      (!current("part") || matchesIdentifier(p.part, current("part"))) &&
      (!current("max") || p.price <= Number(current("max"))) &&
      (!current("stock") || p.stock > 0) &&
      (!current("rating") || p.rating >= Number(current("rating"))) &&
      (!current("deals") || p.price < p.original),
  );
  const sort = current("sort");
  if (sort === "price-low") result.sort((a, b) => a.price - b.price);
  if (sort === "price-high") result.sort((a, b) => b.price - a.price);
  if (sort === "rating")
    result.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  const perPage = 15;
  const pages = Math.max(1, Math.ceil(result.length / perPage));
  const page = Math.min(
    pages,
    Math.max(1, Math.floor(Number(current("page")) || 1)),
  );
  const title = routeCategory
    ? labelFor(routeCategory)
    : search
      ? "Search results"
      : current("deals")
        ? "Special deals"
        : current("group") === "accessories"
          ? "TV accessories"
          : current("group") === "parts"
            ? "TV spare parts"
            : "Shop TV parts and accessories";
  return (
    <div className="wrap">
      <PageTitle
        title={title}
        description="Sample catalog, prices and ratings. Confirm compatibility and stock before ordering."
      />
      <div className="shop-layout">
        <aside className="filters" aria-label="Product filters">
          <button
            className="button outline mobile-filter-toggle"
            aria-expanded={filtersOpen}
            aria-controls="catalog-filters"
            onClick={() => setFiltersOpen((value) => !value)}
          >
            {filtersOpen ? "Hide filters" : "Show filters"}
          </button>
          <div
            id="catalog-filters"
            className={"catalog-filters " + (filtersOpen ? "filters-open" : "")}
          >
            <div className="section-title">
              <h2>Filters</h2>
              <Link to="/shop/">Clear all</Link>
            </div>
            {Object.entries(activeOptions)
              .filter(([key]) => !routeCategory || key !== "category")
              .map(([key, choices]) => (
                <label key={key}>
                  {keys[key]}
                  <select
                    value={current(key)}
                    onChange={(e) => update(key, e.target.value)}
                  >
                    <option value="">All</option>
                    {choices.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            {["model", "part", "max"].map((key) => (
              <label key={key}>
                {keys[key]}
                <input
                  type={key === "max" ? "number" : "text"}
                  min={key === "max" ? 0 : undefined}
                  value={current(key)}
                  onChange={(e) => update(key, e.target.value)}
                />
              </label>
            ))}
            <label className="check">
              <input
                type="checkbox"
                checked={!!current("stock")}
                onChange={(e) => update("stock", e.target.checked ? "1" : "")}
              />{" "}
              In stock only
            </label>
          </div>
        </aside>
        <section aria-label="Products">
          <div className="shop-toolbar">
            <strong>
              {result.length} {result.length === 1 ? "product" : "products"}
            </strong>
            <div>
              <label>
                Sort by{" "}
                <select
                  value={sort}
                  onChange={(e) => update("sort", e.target.value)}
                >
                  <option value="">Recommended</option>
                  <option value="price-low">Price low to high</option>
                  <option value="price-high">Price high to low</option>
                  <option value="rating">Rating</option>
                </select>
              </label>
              <button
                className="icon-button"
                aria-label="Grid view"
                aria-pressed={view === "grid"}
                onClick={() => setView("grid")}
              >
                <FiGrid />
              </button>
              <button
                className="icon-button"
                aria-label="List view"
                aria-pressed={view === "list"}
                onClick={() => setView("list")}
              >
                <FiList />
              </button>
            </div>
          </div>
          <div className="chips">
            {routeCategory && (
              <Link className="chip" to={"/shop/?" + params.toString()}>
                {labelFor(routeCategory)} <FiX />
              </Link>
            )}
            {Object.entries(keys)
              .filter(([key]) => current(key))
              .map(([key, label]) => (
                <button key={key} onClick={() => update(key, "")}>
                  {label}:{" "}
                  {key === "category"
                    ? labelFor(current(key))
                    : ["stock", "deals"].includes(key)
                      ? "Yes"
                      : current(key)}{" "}
                  <FiX />
                </button>
              ))}
          </div>
          {catalogError ? (
            <div className="empty">
              <p role="alert">{catalogError}</p>
              <button className="button primary" onClick={refreshCatalog}>
                Retry catalog
              </button>
            </div>
          ) : catalogLoading && !products.length ? (
            <p role="status">Loading the catalog…</p>
          ) : result.length ? (
            <div
              className={
                "products shop-products " + (view === "list" ? "list-view" : "")
              }
            >
              {result
                .slice((page - 1) * perPage, page * perPage)
                .map((product, index) => (
                  <ProductCard key={product.id} product={product} eager={index < 4} />
                ))}
            </div>
          ) : (
            <div className="empty">
              <FiSearch />
              <h2>No products match these filters</h2>
              <Link className="button primary" to="/shop/">
                Clear filters
              </Link>
            </div>
          )}
          {pages > 1 && (
            <nav className="pagination" aria-label="Product pages">
              {Array.from({ length: pages }, (_, i) => (
                <button
                  key={i}
                  aria-current={page === i + 1 ? "page" : undefined}
                  onClick={() => {
                    update("page", String(i + 1), false);
                    window.scrollTo(0, 0);
                  }}
                >
                  {i + 1}
                </button>
              ))}
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}
