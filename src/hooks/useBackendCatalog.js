import { useCallback, useEffect, useState } from "react";
import { backend, backendEnabled, apiError } from "../services/backend";

export function useBackendCatalog() {
  const [catalog, setCatalog] = useState({ products: [], coupons: [] });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(backendEnabled);
  const load = useCallback(async () => {
    if (!backendEnabled) return;
    setLoading(true);
    try {
      const { data } = await backend.get("/catalog");
      setCatalog(data);
      setError("");
      return true;
    } catch (failure) {
      setError(apiError(failure));
      return false;
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { catalog, setCatalog, error, loading, load };
}
