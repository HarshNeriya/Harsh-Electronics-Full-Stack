import { useCallback, useEffect, useRef, useState } from "react";
import { backend, backendEnabled, apiError } from "../services/backend";
import PageTitle from "../components/PageTitle";
import Admin from "./Admin";

export default function AdminGate() {
  if (!backendEnabled) return <Admin />;
  return <PrivateAdmin />;
}
function PrivateAdmin() {
  const [signedIn, setSignedIn] = useState(false);
  const [requiresTotp, setRequiresTotp] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const request = useRef(null);
  const changing = useRef(false);
  const expire = useCallback(() => {
    request.current?.abort();
    setSignedIn(false);
    setError("Your admin session ended. Sign in again to continue.");
  }, []);
  useEffect(() => {
    async function checkSession() {
      if (changing.current || request.current) return;
      const controller = new AbortController();
      request.current = controller;
      try {
        const { data } = await backend.get("/session", {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setRequiresTotp(data.requiresTotp);
        if (signedIn && !data.authenticated) expire();
        else if (data.authenticated) {
          setSignedIn(true);
          setError("");
        }
      } catch (failure) {
        if (!controller.signal.aborted) setError(apiError(failure));
      } finally {
        if (request.current === controller) {
          request.current = null;
          setLoading(false);
        }
      }
    }
    void checkSession();
    window.addEventListener("focus", checkSession);
    return () => {
      window.removeEventListener("focus", checkSession);
      request.current?.abort();
      request.current = null;
    };
  }, [signedIn, expire]);
  async function login(event) {
    event.preventDefault();
    if (changing.current || loading) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    changing.current = true;
    request.current?.abort();
    request.current = null;
    setLoading(true);
    setError("");
    try {
      await backend.post("/session", fields);
      setSignedIn(true);
    } catch (failure) {
      setError(apiError(failure));
    } finally {
      changing.current = false;
      setLoading(false);
    }
  }
  async function logout() {
    if (changing.current) return;
    changing.current = true;
    request.current?.abort();
    request.current = null;
    setLoading(true);
    setError("");
    try {
      await backend.delete("/session");
      setSignedIn(false);
    } catch (failure) {
      setError(apiError(failure));
    } finally {
      changing.current = false;
      setLoading(false);
    }
  }
  if (signedIn)
    return (
      <>
        <div className="wrap actions">
          <button
            className="button outline"
            onClick={logout}
            disabled={loading}
          >
            Sign out of admin
          </button>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </div>
        <Admin onExpired={expire} />
      </>
    );
  return (
    <div className="wrap">
      <PageTitle
        title="Admin sign-in"
        description="Use the administrator password configured on the store server."
      />
      <form className="panel narrow form-grid" onSubmit={login}>
        <label className="full">
          Admin password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        {requiresTotp && (
          <label className="full">
            Authenticator code
            <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
          </label>
        )}
        {error && (
          <p role="alert" className="error full">
            {error}
          </p>
        )}
        <button className="button primary full" disabled={loading}>
          {loading ? "Please wait…" : "Sign in to admin"}
        </button>
      </form>
    </div>
  );
}
