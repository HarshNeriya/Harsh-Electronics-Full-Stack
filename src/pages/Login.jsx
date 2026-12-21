import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useStoredState } from "../hooks/useStoredState";
import { useStore } from "../context/StoreContext";
import PageTitle from "../components/PageTitle";
import { apiError, backend, backendEnabled } from "../services/backend";

export default function Login({ register = false }) {
  const [params] = useSearchParams();
  const [emailLink] = useState(() => new URLSearchParams(window.location.hash.slice(1)));
  const resetToken = emailLink.get("reset");
  const verifyToken = emailLink.get("verify");
  useEffect(() => {
    if (resetToken || verifyToken) {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
  }, [resetToken, verifyToken]);
  if (backendEnabled && !register && (resetToken || verifyToken || params.has("forgot"))) {
    return <AccountEmailForm token={resetToken || verifyToken} mode={resetToken ? "reset" : verifyToken ? "verify" : "forgot"} />;
  }
  const next = params.get("next");
  const destination = next === "orders" ? "/orders/" : next === "checkout" ? "/checkout/" : "/account/";
  const query = next === "orders" || next === "checkout" ? `?next=${next}` : "";
  return backendEnabled ? (
    <CustomerLogin key={String(register)} register={register} destination={destination} query={query} />
  ) : (
    <DemoLogin key={String(register)} register={register} destination={destination} query={query} />
  );
}

function AccountEmailForm({ token, mode }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const reset = mode === "reset";
  const verify = mode === "verify";
  const title = reset ? "Choose a new password" : verify ? "Verify email address" : "Forgot password";

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setError("");
    if (reset && fields.get("password") !== fields.get("confirmation")) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      if (reset) {
        await backend.post("/customer/reset-password", { token, password: fields.get("password") });
        setMessage("Password updated. Sign in with your new password.");
      } else if (verify) {
        await backend.post("/customer/verify-email", { token });
        setMessage("Your email address is verified.");
      } else {
        const { data } = await backend.post("/customer/forgot-password", { email: fields.get("email") });
        setMessage(data.message);
      }
    } catch (failure) {
      setError(apiError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="wrap">
      <PageTitle title={title} />
      <form className="panel account-form form-grid" onSubmit={submit}>
        {message ? <p className="full" role="status">{message}</p> : <>
          {reset && <>
            <label className="full">
              New password
              <input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
            </label>
            <label className="full">
              Confirm new password
              <input name="confirmation" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
            </label>
          </>}
          {mode === "forgot" && <label className="full">
            Account email
            <input name="email" type="email" autoComplete="email" maxLength={254} required />
          </label>}
          {error && <p className="error full" role="alert">{error}</p>}
          <button className="button primary full" disabled={busy}>
            {busy ? "Please wait…" : reset ? "Save new password" : verify ? "Verify email" : "Send reset link"}
          </button>
        </>}
        <a className="text-button full" href={verify ? "/account/" : "/login/"}>{verify ? "Go to my account" : "Back to sign in"}</a>
        {reset && error && <a className="text-button full" href="/login/?forgot=1">Request a new link</a>}
      </form>
    </div>
  );
}

function CustomerLogin({ register, destination, query }) {
  const [showPassword, setShowPassword] = useState(false);
  const { account, customerSession } = useStore();
  const { loading, error, update } = customerSession;
  if (account) return <Navigate to={destination} replace />;
  function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    void update(register ? "register" : "login", fields);
  }
  return (
    <div className="wrap">
      <PageTitle
        title={register ? "Create a customer account" : "Customer sign-in"}
      />
      <form className="panel account-form form-grid" onSubmit={submit}>
        {register && (
          <label className="full">
            Name
            <input name="name" required maxLength={80} autoComplete="name" />
          </label>
        )}
        <label className="full">
          Email address
          <input
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="username"
          />
        </label>
        <div className="full">
          <label>
            Password
            <input
              name="password"
              type={showPassword ? "text" : "password"}
              required
              minLength={register ? 12 : undefined}
              maxLength={128}
              autoComplete={register ? "new-password" : "current-password"}
              aria-describedby={register ? "customer-password-hint" : undefined}
            />
          </label>
          <button type="button" className="text-button" onClick={() => setShowPassword((visible) => !visible)}>
            {showPassword ? "Hide password" : "Show password"}
          </button>
          {register && (
            <small id="customer-password-hint">
              Use at least 12 characters.
            </small>
          )}
        </div>
        {error && (
          <p role="alert" className="error full">
            {error}
          </p>
        )}
        <button className="button primary full" disabled={loading}>
          {loading ? "Please wait…" : register ? "Create account" : "Sign in"}
        </button>
        <Link className="full text-button" to={(register ? "/login/" : "/register/") + query}>
          {register
            ? "Already have an account? Sign in"
            : "Create a customer account"}
        </Link>
        {!register && <Link className="full text-button" to="/login/?forgot=1">Forgot password?</Link>}
      </form>
    </div>
  );
}

function DemoLogin({ register, destination, query }) {
  const [profiles, setProfiles] = useStoredState("he-demo-profiles", []);
  const [error, setError] = useState("");
  const { setAccount } = useStore();
  const navigate = useNavigate();
  function submit(e) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const email = String(fields.get("email")).trim().toLowerCase();
    const existing = profiles.find((p) => p.email === email);
    if (register) {
      const name = String(fields.get("name")).trim();
      if (!name || existing) {
        setError(
          existing
            ? "An example profile already uses this email."
            : "Enter a name for your demo profile.",
        );
        return;
      }
      const profile = { name, email };
      setProfiles((old) => [...old, profile]);
      setAccount(profile);
    } else {
      if (!existing) {
        setError("Create a demo profile in this browser first.");
        return;
      }
      setAccount(existing);
    }
    navigate(destination, { replace: true });
  }
  return (
    <div className="wrap">
      <PageTitle
        title={register ? "Create an account" : "My account login"}
        description="Browser-only profile demo. Use example details. No password or real authentication is required."
      />
      <form className="panel account-form form-grid" onSubmit={submit}>
        {register && (
          <label className="full">
            Name
            <input name="name" required maxLength="80" />
          </label>
        )}
        <label className="full">
          Email address
          <input name="email" type="email" required />
        </label>
        {error && (
          <p role="alert" className="error full">
            {error}
          </p>
        )}
        <button className="button primary full">
          {register ? "Create demo profile" : "Open demo profile"}
        </button>
        <Link className="full text-button" to={(register ? "/login/" : "/register/") + query}>
          {register ? "Already have a demo profile?" : "Create a demo profile"}
        </Link>
      </form>
    </div>
  );
}
