import { useEffect, useRef, useState } from "react";
import { backend, backendEnabled, apiError } from "../services/backend";

export function useCustomerSession() {
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(backendEnabled);
  const [error, setError] = useState("");
  const activeRequest = useRef(null);
  const updating = useRef(false);

  useEffect(() => {
    if (!backendEnabled) return;
    async function restore() {
      // Focus events can overlap with an in-flight restore or a sign-in action.
      if (updating.current || activeRequest.current) return;
      const controller = new AbortController();
      activeRequest.current = controller;
      try {
        const { data } = await backend.get("/customer/session", {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setAccount(data.account);
          setError("");
        }
      } catch (failure) {
        if (!controller.signal.aborted) setError(apiError(failure));
      } finally {
        if (activeRequest.current === controller) {
          activeRequest.current = null;
          setLoading(false);
        }
      }
    }
    void restore();
    window.addEventListener("focus", restore);
    return () => {
      window.removeEventListener("focus", restore);
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, []);

  async function update(action, fields) {
    if (updating.current) return false;
    updating.current = true;
    activeRequest.current?.abort();
    activeRequest.current = null;
    setLoading(true);
    setError("");
    try {
      if (action === "logout") {
        await backend.delete("/customer/session");
        setAccount(null);
      } else {
        const path =
          action === "register" ? "/customer/register" : "/customer/session";
        const { data } = await backend.post(path, fields);
        setAccount(data.account);
      }
      return true;
    } catch (failure) {
      setError(apiError(failure));
      return false;
    } finally {
      updating.current = false;
      setLoading(false);
    }
  }
  return { account, loading, error, update };
}
