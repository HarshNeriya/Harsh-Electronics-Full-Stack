import { useCallback, useEffect, useRef, useState } from "react";
import { backend, backendEnabled, apiError } from "../services/backend";
import { useStore } from "../context/StoreContext";

export default function useAdminRecords(onExpired) {
  const store = useStore();
  const { products, notify, refreshCatalog, updateRemoteProducts } = store;
  const [records, setRecords] = useState({ orders: [], bookings: [] });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(backendEnabled);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const onError = useCallback(
    (failure) => {
      if (failure.response?.status === 401) onExpired?.();
      else {
        setError(apiError(failure));
        notify(apiError(failure));
      }
    },
    [onExpired, notify],
  );

  useEffect(() => {
    if (!backendEnabled) return;
    const controller = new AbortController();
    backend
      .get("/admin/records", { signal: controller.signal })
      .then(({ data }) => {
        setRecords(data);
        setError("");
      })
      .catch((failure) => {
        if (failure.code !== "ERR_CANCELED") onError(failure);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [onError]);

  async function run(task) {
    if (saving.current) return false;
    saving.current = true;
    setBusy(true);
    try {
      await task();
      setError("");
      notify("Changes saved.");
      return true;
    } catch (failure) {
      onError(failure);
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  async function persistProduct(change, expectedStock) {
    return run(async () => {
      const next = change(products);
      const removed = products.find(
        (current) => !next.some((product) => product.id === current.id),
      );
      const changed = next.find(
        (product) =>
          product !== products.find((current) => current.id === product.id),
      );
      if (removed) {
        await backend.delete(
          "/admin/products/" + encodeURIComponent(removed.id),
        );
        if (!(await refreshCatalog())) {
          updateRemoteProducts((current) =>
            current.filter((product) => product.id !== removed.id),
          );
        }
      } else if (changed) {
        const previous = products.find((product) => product.id === changed.id);
        const { data: saved } = await backend.put(
          "/admin/products/" + encodeURIComponent(changed.id),
          {
            ...changed,
            expectedStock: expectedStock ?? previous?.stock,
          },
        );
        if (!(await refreshCatalog())) {
          updateRemoteProducts((current) =>
            current.some((product) => product.id === saved.id)
              ? current.map((product) =>
                  product.id === saved.id ? saved : product,
                )
              : [saved, ...current],
          );
        }
      }
    });
  }

  function persistSetting(kind, rows, change) {
    return run(async () => {
      const next = change(rows);
      const removed = rows.find(
        (row) => !next.some((item) => item.id === row.id),
      );
      const changed = next.find(
        (row) => row !== rows.find((item) => item.id === row.id),
      );
      const path = "/admin/catalog/" + kind + "/";
      if (removed) await backend.delete(path + encodeURIComponent(removed.id));
      else if (changed)
        await backend.put(path + encodeURIComponent(changed.id), changed);
      await refreshCatalog();
    });
  }

  function persistStatus(key, path, change) {
    return run(async () => {
      const changed = change(records[key]).find(
        (record) =>
          record !== records[key].find((current) => current.id === record.id),
      );
      if (!changed) return;
      await backend.patch("/admin/" + path + "/" + changed.id, {
        status: changed.status,
      });
      setRecords((current) => ({
        ...current,
        [key]: current[key].map((record) =>
          record.id === changed.id ? changed : record,
        ),
      }));
      if (key === "orders") await refreshCatalog();
    });
  }
  if (!backendEnabled)
    return { ...store, error: "", loading: false, busy: false };
  return {
    ...store,
    orders: records.orders,
    bookings: records.bookings,
    loading,
    error,
    busy,
    setProducts: persistProduct,
    setCategories: (change) =>
      persistSetting("categories", store.categoryRows, change),
    setBrands: (change) => persistSetting("brands", store.brandRows, change),
    setBanners: (change) => persistSetting("banners", store.banners, change),
    setOrders: (change) => persistStatus("orders", "orders", change),
    saveShipment: (id, fields) => run(async () => {
      const path = "/admin/orders/" + encodeURIComponent(id) + "/shipment";
      let shipment;
      if (fields) {
        ({ data: shipment } = await backend.put(path, fields));
      } else {
        await backend.delete(path);
      }
      setRecords((current) => ({
        ...current,
        orders: current.orders.map((order) => order.id === id ? { ...order, shipment } : order),
      }));
    }),
    setBookings: (change) => persistStatus("bookings", "repairs", change),
  };
}
