import { useState } from "react";
import { Link } from "react-router-dom";
import {
  FiActivity,
  FiBox,
  FiShoppingBag,
  FiTool,
  FiUsers,
} from "react-icons/fi";

import { money } from "../data/catalog";
import { searchProducts } from "../data/productSearch";
import Media from "../components/Media";
import { useStore } from "../context/StoreContext";
import { useStoredState } from "../hooks/useStoredState";
import { newReference } from "../services/demoApi";
import PageTitle from "../components/PageTitle";
import useAdminRecords from "./useAdminRecords";
import AdminOffers from "./AdminOffers";
import Inventory from "./Inventory";
import { FeedbackList } from "../components/ItemFeedback";
import { backendEnabled } from "../services/backend";
import { productPhotoUrl, readProductPhoto } from "../services/productPhoto";

const sections = [
  "Overview",
  "Products",
  "Inventory",
  "Categories",
  "Brands",
  "Orders",
  "Repair requests",
  "Banners",
  "Coupons",
  "Reviews",
];
const recordFields = {
  Categories: [["name", "Category name", "text"]],
  Brands: [["name", "Brand name", "text"]],
  Banners: [
    ["name", "Banner title", "text"],
    ["detail", "Banner copy", "text"],
  ],
  Coupons: [
    ["code", "Coupon code", "text"],
    ["percent", "Discount percent", "number"],
  ],
  Reviews: [
    ["name", "Customer name", "text"],
    ["service", "Product or service", "text"],
    ["rating", "Rating (1–5)", "number"],
    ["detail", "Review", "text"],
  ],
};
function Records({ section, rows, setRows, busy }) {
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState("");
  const fields = recordFields[section];
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const entry = Object.fromEntries(
      [...new FormData(form)].map(([key, value]) => [key, value.trim()]),
    );
    if (Object.values(entry).some((value) => !value)) {
      setError("Complete every field.");
      return;
    }
    if (section === "Coupons") {
      entry.code = entry.code.toUpperCase();
      if (rows.some((r) => r.code === entry.code && r !== edit)) {
        setError("That coupon code already exists.");
        return;
      }
    }
    for (const [key, , type] of fields)
      if (type === "number") entry[key] = Number(entry[key]);
    const id = edit?.id || newReference("ROW").toLowerCase();
    const saved = await setRows((old) =>
      edit
        ? old.map((row) => (row.id === id ? { ...row, ...entry, id } : row))
        : [...old, { ...entry, id }],
    );
    if (saved !== false) {
      setEdit(null);
      setError("");
      form.reset();
    }
  }
  return (
    <>
      <h2>{section}</h2>
      <form
        key={edit?.id || edit?.code || "new"}
        className="form-grid"
        onSubmit={submit}
      >
        {fields.map(([key, label, type]) => (
          <label key={key}>
            {label}
            <input
              name={key}
              type={type}
              defaultValue={edit?.[key]}
              required
              min={type === "number" ? 1 : undefined}
              max={key === "rating" ? 5 : key === "percent" ? 100 : undefined}
            />
          </label>
        ))}
        {error && (
          <p role="alert" className="error full">
            {error}
          </p>
        )}
        <div className="actions full">
          <button className="button primary" disabled={busy}>
            {edit ? "Save changes" : "Add record"}
          </button>
          {edit && (
            <button
              type="button"
              className="button outline"
              onClick={() => setEdit(null)}
            >
              Cancel
            </button>
          )}
        </div>
      </form>
      <ul className="records">
        {rows.map((row) => (
          <li key={row.id || row.code}>
            <span>{fields.map(([key]) => row[key]).join(" · ")}</span>
            <div>
              <button className="text-button" onClick={() => setEdit(row)}>
                Edit
              </button>
              <button
                className="text-button"
                onClick={() => {
                  if (window.confirm("Delete this record?")) {
                    setRows((old) => old.filter((x) => x !== row));
                    if (edit === row) setEdit(null);
                  }
                }}
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
function Products({
  products,
  setProducts,
  inventory,
  categoryRows,
  brandRows,
  busy,
}) {
  const [edit, setEdit] = useState(null);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const [lowStock, setLowStock] = useState(false);
  const [error, setError] = useState("");
  const visible = searchProducts(products, query).filter(
    (product) => !lowStock || product.stock <= 3,
  );
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const file = data.get("productPhoto");
    data.delete("productPhoto");
    const fields = Object.fromEntries(data);
    if (!fields.name.trim() || !fields.part.trim() || !fields.model.trim()) {
      setError("Enter a name, part number and compatible model.");
      return;
    }
    const price = Number(fields.price);
    const entry = {
      featured: true,
      fresh: true,
      bestseller: false,
      ...edit,
      ...fields,
      id: edit?.id || newReference("PART").toLowerCase(),
      price,
      original: Math.max(price, Number(fields.original) || price),
      stock: Number(fields.stock),
      size: Number(fields.size) || null,
      image:
        edit?.image ??
        categoryRows.find((c) => c.id === fields.category)?.image ??
        1,
    };
    if (file?.size) {
      try {
        entry.photoUpload = await readProductPhoto(file);
      } catch (error) {
        setError(error.message);
        return;
      }
    }
    const saved = await setProducts(
      (old) =>
        edit ? old.map((p) => (p.id === edit.id ? entry : p)) : [entry, ...old],
      edit?.stock,
    );
    if (saved !== false) {
      if (!edit) {
        setQuery("");
        setLowStock(false);
      }
      setEdit(null);
      setCreating(false);
      setError("");
      form.reset();
    }
  }
  return (
    <>
      <div className="section-title">
        <h2>{inventory ? "Inventory" : "Products"}</h2>
        {!inventory && (
          <button
            className="button primary"
            disabled={busy}
            onClick={() => {
              setEdit(null);
              setCreating(true);
            }}
          >
            New product
          </button>
        )}
      </div>
      <div className="admin-toolbar">
        <label>
          Search catalog
          <input
            type="search"
            placeholder="Product, brand, SKU or model"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={lowStock}
            onChange={(e) => setLowStock(e.target.checked)}
          />{" "}
          3 or fewer in stock
        </label>
      </div>
      {!inventory && (edit || creating) && (
        <form
          key={edit?.id || "new"}
          className="form-grid admin-product-form"
          onSubmit={submit}
        >
          <h3 className="full">{edit ? "Edit " + edit.name : "New product"}</h3>
          {[
            "name",
            "model",
            "part",
            "type",
            "size",
            "price",
            "original",
            "stock",
          ].map((key) => (
            <label key={key}>
              {
                {
                  name: "Product name",
                  model: "Compatible model",
                  part: "Part number",
                  type: "TV type",
                  size: "Screen inches",
                  price: "Selling price (INR)",
                  original: "Original price (INR)",
                  stock: "Inventory",
                }[key]
              }
              <input
                name={key}
                type={
                  ["size", "price", "original", "stock"].includes(key)
                    ? "number"
                    : "text"
                }
                min="0"
                required={!["type", "size", "original"].includes(key)}
                defaultValue={edit?.[key] ?? (key === "stock" ? 0 : "")}
              />
            </label>
          ))}
          {backendEnabled && (
            <label className="full">
              Upload product photo
              <input
                name="productPhoto"
                type="file"
                accept="image/jpeg,image/png,image/webp"
              />
              <small>
                JPEG, PNG or WebP, up to 2 MB.{" "}
                {edit?.photoVersion
                  ? "Choose a file to replace the current photo."
                  : "Optional."}
              </small>
            </label>
          )}
          <label className="full">
            Product photo (HTTPS URL)
            <input
              name="imageUrl"
              type="url"
              pattern="https://.+"
              defaultValue={edit?.imageUrl}
            />
          </label>
          <label className="full">
            Description
            <textarea
              name="description"
              maxLength="500"
              defaultValue={edit?.description}
            />
          </label>
          <label>
            Brand
            <select name="brand" defaultValue={edit?.brand || "Universal"}>
              {["Universal", ...new Set(brandRows.map((b) => b.name))].map(
                (b) => (
                  <option key={b}>{b}</option>
                ),
              )}
            </select>
          </label>
          <label>
            Category
            <select name="category" defaultValue={edit?.category}>
              {categoryRows.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          {error && (
            <p className="error full" role="alert">
              {error}
            </p>
          )}
          <div className="actions full">
            <button className="button primary" disabled={busy}>
              {edit ? "Save product" : "Add product"}
            </button>
            <button
              type="button"
              className="button outline"
              onClick={() => {
                setEdit(null);
                setCreating(false);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      <p className="admin-result-count" role="status">
        {visible.length} {visible.length === 1 ? "product" : "products"}
      </p>
      <ul className="records admin-records">
        {visible.map((p) => (
          <li key={p.id}>
            <Media
              tile={p.image}
              src={productPhotoUrl(p.id, p.photoVersion) || p.imageUrl}
            />
            <span>
              <strong>{p.name}</strong>
              <small>
                {p.part} · {money(p.price)}
              </small>
              <small className={p.stock ? "stock" : "stock out"}>
                {p.stock} in stock
              </small>
            </span>
            {inventory ? (
              <label className="inventory">
                Stock
                <input
                  aria-label={"Stock for " + p.name}
                  type="number"
                  min="0"
                  step="1"
                  key={p.stock}
                  defaultValue={p.stock}
                  disabled={busy}
                  onBlur={(e) => {
                    const stock = Number(e.target.value);
                    if (
                      e.target.value &&
                      Number.isInteger(stock) &&
                      stock >= 0 &&
                      stock !== p.stock
                    )
                      setProducts((old) =>
                        old.map((x) => (x.id === p.id ? { ...x, stock } : x)),
                      );
                    else e.target.value = p.stock;
                  }}
                />
              </label>
            ) : (
              <div>
                <button
                  className="text-button"
                  onClick={() => {
                    setEdit(p);
                    window.scrollTo({ top: 0 });
                  }}
                >
                  Edit
                </button>
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm("Delete " + p.name + " from the catalog?")
                    ) {
                      setProducts((old) => old.filter((x) => x.id !== p.id));
                      if (edit?.id === p.id) setEdit(null);
                    }
                  }}
                >
                  Delete
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
function ShipmentForm({ order, saveShipment, busy }) {
  return (
    <details className="admin-shipment">
      <summary>{order.shipment ? "Edit courier tracking" : "Add courier tracking"}</summary>
      <form className="form-grid" onSubmit={(event) => {
        event.preventDefault();
        saveShipment(order.id, Object.fromEntries(new FormData(event.currentTarget)));
      }}>
        <label>Courier name<input name="courier" maxLength={80} required defaultValue={order.shipment?.courier} /></label>
        <label>AWB number<input name="awb" maxLength={64} required defaultValue={order.shipment?.awb} /></label>
        <label className="full">Courier tracking link<input name="trackingUrl" type="url" maxLength={2048} required
          placeholder="https://" defaultValue={order.shipment?.trackingUrl} /></label>
        <button className="button primary full" disabled={busy}>Save tracking</button>
        {order.shipment && (
          <button type="button" className="button outline full" disabled={busy}
            onClick={() => saveShipment(order.id, null)}>Remove courier tracking</button>
        )}
      </form>
    </details>
  );
}

function StatusList({ kind, rows, setRows, saveShipment, busy }) {
  const choices =
    kind === "Orders"
      ? [
          backendEnabled ? "Order requested" : "Demo order placed",
          "Confirmed",
          "Shipped",
          "Delivered",
          "Cancelled",
        ]
      : [
          backendEnabled ? "Repair requested" : "Demo request prepared",
          "Contacted",
          "Scheduled",
          "Completed",
          "Cancelled",
        ];
  return (
    <>
      <h2>{kind}</h2>
      {rows.length ? (
        <ul className="records">
          {rows.map((row) => (
            <li key={row.id}>
              <span>
                <strong>{row.id}</strong>
                <small>
                  {row.name} · {row.model || money(row.total)}
                </small>
                {row.items && (
                  <>
                    <small>{row.customerAccount
                      ? `Account: ${row.customerAccount.name} · ${row.customerAccount.email}`
                      : row.customerId ? "Linked customer account" : "Guest order"}</small>
                    <small>{row.appliedOffer
                      ? `Offer: ${row.appliedOffer.title} (${row.appliedOffer.code}) · ${row.appliedOffer.prize && !row.appliedOffer.discount ? "Giveaway entry" : money(row.appliedOffer.discount) + " saved"}`
                      : row.coupon ? `Coupon: ${row.coupon} · ${money(row.discount)} saved` : "No offer applied"}</small>
                  </>
                )}
                {backendEnabled && (
                  <details>
                    <summary>Request details</summary>
                    <small>
                      {row.email} · {row.phone}
                    </small>
                    <small>{row.address}</small>
                    {row.preferredDate && (
                      <small>
                        {row.preferredDate} · {row.problem} · {row.details}
                      </small>
                    )}
                    {row.items?.map((item) => (
                      <small key={item.product.id}>
                        {item.product.name} × {item.quantity}
                      </small>
                    ))}
                    {row.payment === "Razorpay" ? (
                      <small>
                        Razorpay · {row.gatewayPaymentId ? "Payment received" : "Awaiting payment"}
                        {row.paymentTestMode && " · Test mode"}
                        {row.refundedPaise > 0 && ` · Refunded ${money(row.refundedPaise / 100)}`}
                        {row.gatewayPaymentId && ` · ${row.gatewayPaymentId}`}
                      </small>
                    ) : row.payment && <small>Payment preference: {row.payment}</small>}
                    {kind === "Orders" && ["Confirmed", "Shipped", "Delivered"].includes(row.status) && !row.paymentTestMode && (
                      <Link className="text-button" to={"/invoice/" + encodeURIComponent(row.id) + "?admin=1"}>View sales invoice</Link>
                    )}
                  </details>
                )}
                {kind === "Orders" && saveShipment && <ShipmentForm order={row} saveShipment={saveShipment} busy={busy} />}
              </span>
              <label>
                Status
                <select
                  aria-label={"Status for " + row.id}
                  value={row.status}
                  disabled={busy || row.status === "Awaiting payment"}
                  onChange={(e) =>
                    setRows((old) =>
                      old.map((x) =>
                        x.id === row.id ? { ...x, status: e.target.value } : x,
                      ),
                    )
                  }
                >
                  {row.status === "Awaiting payment" && <option>Awaiting payment</option>}
                  {choices.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p>No local demo records yet.</p>
      )}
    </>
  );
}
function Overview({ orders, products, bookings, onSectionChange }) {
  const [showCustomers, setShowCustomers] = useState(false);
  const customers = new Map();
  for (const order of orders) {
    const email = order.email?.trim();
    if (!email) continue;
    const key = email.toLowerCase();
    const customer = customers.get(key) || { name: order.name, email, orders: 0 };
    customer.orders++;
    customers.set(key, customer);
  }
  const lowStock = products
    .filter((product) => product.stock <= (product.lowStockThreshold ?? 2))
    .sort((a, b) => a.stock - b.stock);
  const offerStats = new Map();
  const productStats = new Map();
  const activeOrders = orders.filter(
    (o) => !o.paymentTestMode && !["Cancelled", "Awaiting payment"].includes(o.status),
  );
  const monthKey = new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "2-digit", timeZone: "Asia/Kolkata",
  });
  const monthlyRevenue = new Map();
  let total = 0;
  for (const order of activeOrders) {
    if (order.coupon) {
      const stats = offerStats.get(order.coupon) || { count: 0, savings: 0 };
      stats.count++;
      stats.savings += order.discount || 0;
      offerStats.set(order.coupon, stats);
    }
    const paid = order.payment === "Razorpay"
      ? Boolean(order.gatewayPaymentId)
      : order.status === "Delivered";
    if (!paid) continue;
    const net = Math.max(0, Math.round(Number(order.total) * 100) - (order.refundedPaise || 0));
    if (!Number.isFinite(net) || net === 0) continue;
    total += net;
    const date = new Date(order.date);
    if (order.date && Number.isFinite(date.getTime())) {
      const key = monthKey.format(date);
      monthlyRevenue.set(key, (monthlyRevenue.get(key) || 0) + net);
    }
    for (const { product, quantity } of order.items || []) {
      const stats = productStats.get(product.id) || { name: product.name, quantity: 0 };
      stats.quantity += quantity;
      productStats.set(product.id, stats);
    }
  }
  const counts = [
    [FiActivity, "Net sales revenue", money(total / 100), () => {
      const chart = document.getElementById("admin-monthly-sales");
      chart?.focus();
      chart?.scrollIntoView({ block: "start" });
    }],
    [FiShoppingBag, "Total orders", orders.length, () => onSectionChange("Orders")],
    [FiBox, "Total products", products.length, () => onSectionChange("Products")],
    [FiUsers, "Total customers", customers.size, () => setShowCustomers((open) => !open)],
    [FiTool, "Repair bookings", bookings.length, () => onSectionChange("Repair requests")],
  ];
  const currentMonth = Object.fromEntries(
    monthKey.formatToParts(new Date()).map(({ type, value }) => [type, value]),
  );
  const monthLabel = new Intl.DateTimeFormat("en-IN", {
    month: "short", year: "numeric", timeZone: "Asia/Kolkata",
  });
  const series = Array.from({ length: 6 }, (_, i) => {
    const month = new Date(Date.UTC(Number(currentMonth.year), Number(currentMonth.month) - 6 + i, 1));
    return {
      label: monthLabel.format(month),
      value: (monthlyRevenue.get(monthKey.format(month)) || 0) / 100,
    };
  });
  const max = Math.max(1, ...series.map((day) => day.value));
  return (
    <>
      <div className="metrics">
        {counts.map(([Icon, label, value, onClick]) => (
          <button key={label} type="button" onClick={onClick}
            aria-expanded={label === "Total customers" ? showCustomers : undefined}
            aria-controls={label === "Total customers" ? "admin-order-customers" : undefined}>
            <Icon />
            <span>{label}</span>
            <strong>{value}</strong>
          </button>
        ))}
      </div>
      <section id="admin-order-customers" className="panel admin-order-customers" hidden={!showCustomers}>
        <h2>Customers with orders</h2>
        {customers.size ? (
          <ul className="records">
            {[...customers.values()].map(({ name, email, orders }) => (
              <li key={email.toLowerCase()}>
                <strong>{name || email}</strong>
                {name && <small>{email}</small>}
                <small>{orders} {orders === 1 ? "order" : "orders"}</small>
              </li>
            ))}
          </ul>
        ) : <p>No customers with orders yet.</p>}
      </section>
      <section className="dashboard-insights">
        <article className="panel">
          <h2>Low stock alerts</h2>
          <p>Products at or below their inventory alert threshold.</p>
          {lowStock.length ? <ul>{lowStock.map((product) => (
            <li key={product.id}><span>{product.name}</span><strong>{product.stock} left</strong></li>
          ))}</ul> : <p>All products are above the alert threshold.</p>}
        </article>
        <article className="panel">
          <h2>Best-selling products</h2>
          {productStats.size ? <ul>{[...productStats.entries()].sort((a, b) => b[1].quantity - a[1].quantity).slice(0, 5).map(([id, item]) => (
            <li key={id}><span>{item.name}</span><strong>{item.quantity} units</strong></li>
          ))}</ul> : <p>No completed or paid sales yet.</p>}
        </article>
        <article className="panel">
          <h2>Offer performance</h2>
          {offerStats.size ? <ul>{[...offerStats.entries()].map(([code, stats]) => (
            <li key={code}><span>{code} · {stats.count} orders</span><strong>{money(stats.savings)} saved</strong></li>
          ))}</ul> : <p>No applied offers yet.</p>}
        </article>
      </section>
      <h2 id="admin-monthly-sales" tabIndex={-1}>Monthly sales</h2>
      <p>Net sales by order month (IST), including paid Razorpay orders and delivered cash-on-delivery orders, after refunds.</p>
      <ul className="revenue">
        {series.map((day) => (
          <li key={day.label}>
            <span>{day.label}</span>
            <progress
              max={max}
              value={day.value}
              aria-label={day.label + " net sales"}
            />
            <strong>{money(day.value)}</strong>
          </li>
        ))}
      </ul>
    </>
  );
}
export default function Admin({ onExpired }) {
  const [section, setSection] = useState("Overview");
  const {
    products,
    setProducts,
    orders,
    setOrders,
    saveShipment,
    bookings,
    setBookings,
    coupons,
    setCoupons,
    categoryRows,
    setCategories,
    brandRows,
    setBrands,
    banners,
    setBanners,
    busy,
    error,
    loading,
  } = useAdminRecords(onExpired);
  const [reviews, setReviews] = useStoredState("he-demo-reviews", []);
  const resources = {
    Categories: [categoryRows, setCategories],
    Brands: [brandRows, setBrands],
    Banners: [banners, setBanners],
    Coupons: [coupons, setCoupons],
    Reviews: [reviews, setReviews],
  };
  return (
    <div className="wrap">
      <PageTitle
        title="Admin dashboard"
        description={
          backendEnabled
            ? "Manage the storefront catalog, inventory, orders and repair requests."
            : "Demo workspace. Changes and records are stored in this browser."
        }
      />
      <div className="admin-layout">
        <nav className="panel admin-nav" aria-label="Admin sections">
          {sections
            .filter((name) => !backendEnabled || name !== "Coupons")
            .concat(backendEnabled ? ["Offers", "Returns & warranty"] : [])
            .map((name) => (
              <button
                key={name}
                aria-pressed={section === name}
                onClick={() => setSection(name)}
              >
                {name}
              </button>
            ))}
        </nav>
        <section className="panel admin-main" aria-busy={loading || busy}>
          {loading && <p role="status">Loading saved records…</p>}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {section === "Overview" ? (
            <Overview products={products} orders={orders} bookings={bookings} onSectionChange={setSection} />
          ) : section === "Inventory" && backendEnabled ? (
            <Inventory />
          ) : ["Products", "Inventory"].includes(section) ? (
            <Products
              key={section}
              products={products}
              setProducts={setProducts}
              inventory={section === "Inventory"}
              categoryRows={categoryRows}
              brandRows={brandRows}
              busy={busy}
            />
          ) : backendEnabled && ["Reviews", "Returns & warranty"].includes(section) ? (
            <FeedbackList key={section} reviews={section === "Reviews"} />
          ) : section === "Offers" ? (
            <AdminOffers onExpired={onExpired} />
          ) : section === "Orders" ? (
            <StatusList
              kind={section}
              rows={orders}
              setRows={setOrders}
              saveShipment={saveShipment}
              busy={busy}
            />
          ) : section === "Repair requests" ? (
            <StatusList
              kind={section}
              rows={bookings}
              setRows={setBookings}
              busy={busy}
            />
          ) : (
            <Records
              key={section}
              section={section}
              rows={resources[section][0]}
              setRows={resources[section][1]}
              busy={busy}
            />
          )}
        </section>
      </div>
    </div>
  );
}
