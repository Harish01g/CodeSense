import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import ThemeToggle from "../components/ThemeToggle";
import { ErrorBanner, NoticeBanner } from "../components/StatusStates";
import {
  getUtf8ByteLength,
  MAX_PASSWORD_UTF8_BYTES,
  MIN_PASSWORD_LENGTH,
  validateEmail,
  validatePassword,
} from "../utils/formatters";

export default function AuthPage({ defaultMode = "login" }) {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    isAuthenticated,
    login,
    register,
    sessionNotice,
    clearSessionNotice,
  } = useAuth();

  const [mode, setMode] = useState(defaultMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const fromLocation = location.state?.from;
  const redirectTarget = fromLocation
    ? `${fromLocation.pathname || "/"}${fromLocation.search || ""}`
    : "/";

  useEffect(() => {
    setMode(defaultMode);
  }, [defaultMode]);

  useEffect(() => {
    if (isAuthenticated) {
      navigate(redirectTarget, { replace: true });
    }
  }, [isAuthenticated, navigate, redirectTarget]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setFieldErrors({});
    setSubmitError(null);
    navigate(nextMode === "register" ? "/register" : "/login", {
      replace: true,
      state: location.state,
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const isRegister = mode === "register";
    const nextErrors = {};

    const emailError = validateEmail(email);
    if (emailError) nextErrors.email = emailError;

    const passwordError = validatePassword(password, {
      isRegistration: isRegister,
    });
    if (passwordError) nextErrors.password = passwordError;

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitError(null);
    setSubmitting(true);

    try {
      if (isRegister) {
        await register({ email: email.trim().toLowerCase(), password });
      } else {
        await login({ email: email.trim().toLowerCase(), password });
      }
      navigate(redirectTarget, { replace: true });
    } catch (error) {
      if (error?.details && typeof error.details === "object") {
        setFieldErrors(error.details);
      }
      setSubmitError({
        message: error?.message || "Authentication failed.",
        code: error?.code,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const passwordBytes = getUtf8ByteLength(password);

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-theme-toggle"><ThemeToggle /></div>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <span className="brand-mark" aria-hidden="true">
            <ShieldCheck size={20} />
          </span>
          <div>
            <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 700 }}>
              CodeSense
            </h1>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--text-secondary)" }}>
              AI-powered code review & test generation
            </p>
          </div>
        </div>

        <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={`auth-tab ${mode === "login" ? "active" : ""}`}
            onClick={() => switchMode("login")}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            className={`auth-tab ${mode === "register" ? "active" : ""}`}
            onClick={() => switchMode("register")}
          >
            Create account
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "16px" }}>
          {sessionNotice && (
            <NoticeBanner
              variant="info"
              message={sessionNotice}
              onDismiss={clearSessionNotice}
            />
          )}
          {submitError && (
            <ErrorBanner
              message={submitError.message}
              code={submitError.code}
              onDismiss={() => setSubmitError(null)}
            />
          )}
        </div>

        <form onSubmit={handleSubmit} noValidate style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div className="form-field">
            <label htmlFor="auth-email" className="form-label">
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              className="input"
              placeholder="developer@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? "auth-email-error" : undefined}
              required
            />
            {fieldErrors.email && (
              <span id="auth-email-error" className="form-error" role="alert">
                {fieldErrors.email}
              </span>
            )}
          </div>

          <div className="form-field">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label htmlFor="auth-password" className="form-label">
                Password
              </label>
              {mode === "register" && (
                <span className="form-hint mono">
                  {password.length}/{MIN_PASSWORD_LENGTH}+ chars · {passwordBytes}/{MAX_PASSWORD_UTF8_BYTES}B
                </span>
              )}
            </div>
            <div style={{ position: "relative" }}>
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                className="input"
                style={{ paddingRight: "42px" }}
                placeholder={
                  mode === "register"
                    ? "At least 12 characters"
                    : "Enter your password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={
                  fieldErrors.password
                    ? "auth-password-error"
                    : mode === "register"
                      ? "auth-password-hint"
                      : undefined
                }
                required
              />
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                style={{
                  position: "absolute",
                  right: "4px",
                  top: "50%",
                  transform: "translateY(-50%)",
                }}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {mode === "register" && !fieldErrors.password && (
              <span id="auth-password-hint" className="form-hint">
                Must be 12–72 UTF-8 bytes.
              </span>
            )}
            {fieldErrors.password && (
              <span id="auth-password-error" className="form-error" role="alert">
                {fieldErrors.password}
              </span>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting}
            style={{ width: "100%", padding: "11px 16px" }}
          >
            {submitting && <Loader2 size={16} className="spin" aria-hidden="true" />}
            {mode === "register"
              ? submitting
                ? "Creating account..."
                : "Create account"
              : submitting
                ? "Signing in..."
                : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
