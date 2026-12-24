import { Link } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  Info,
  Loader2,
  RefreshCw,
} from "lucide-react";

export function LoadingState({
  label = "Loading...",
  rows = 3,
  compact = false,
}) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          color: "var(--text-secondary)",
          marginBottom: compact ? "10px" : "14px",
          fontSize: "13px",
        }}
      >
        <Loader2 size={16} className="spin" aria-hidden="true" />
        <span>{label}</span>
      </div>
      {!compact && (
        <div className="item-list">
          {Array.from({ length: rows }).map((_, index) => (
            <div
              key={index}
              className="skeleton"
              style={{ height: "68px", width: "100%" }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}) {
  return (
    <div className="state-box">
      {Icon && (
        <div
          style={{
            width: "40px",
            height: "40px",
            borderRadius: "10px",
            display: "grid",
            placeItems: "center",
            background: "var(--bg-surface-elevated)",
            color: "var(--text-secondary)",
          }}
        >
          <Icon size={20} aria-hidden="true" />
        </div>
      )}
      <h3 className="state-title">{title}</h3>
      {description && <p className="state-description">{description}</p>}
      {action}
    </div>
  );
}

export function ErrorBanner({
  message,
  code,
  reviewId,
  onRetry,
  onDismiss,
}) {
  if (!message) return null;
  return (
    <div className="alert alert-error" role="alert">
      <div className="alert-content">
        <AlertCircle size={18} style={{ flexShrink: 0, marginTop: "1px" }} aria-hidden="true" />
        <div>
          <div style={{ fontWeight: 600 }}>
            {message}
          </div>
          {code && (
            <div
              className="mono"
              style={{ fontSize: "11px", opacity: 0.85, marginTop: "3px" }}
            >
              Error code: {code}
            </div>
          )}
          {reviewId && (
            <div style={{ marginTop: "6px" }}>
              <Link
                to={`/reviews/${reviewId}`}
                style={{ color: "#fecdd3", textDecoration: "underline", fontWeight: 600 }}
              >
                Inspect saved failed review
              </Link>
            </div>
          )}
        </div>
      </div>
      <div style={{ display: "flex", gap: "8px", flexShrink: 0 }}>
        {onRetry && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
            <RefreshCw size={13} aria-hidden="true" />
            Retry
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onDismiss}
            aria-label="Dismiss error"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}

export function NoticeBanner({ variant = "info", message, onDismiss }) {
  if (!message) return null;
  const Icon = variant === "success" ? CheckCircle2 : Info;
  const className =
    variant === "success" ? "alert alert-success" : "alert alert-info";
  return (
    <div className={className} role="status">
      <div className="alert-content">
        <Icon size={18} style={{ flexShrink: 0, marginTop: "1px" }} aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onDismiss}
          aria-label="Dismiss notification"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}

export function StatusBadge({ status }) {
  const normalized = String(status || "PENDING").toUpperCase();
  const variant =
    normalized === "COMPLETED"
      ? "badge-completed"
      : normalized === "FAILED"
        ? "badge-failed"
        : "badge-pending";
  return <span className={`badge ${variant}`}>{normalized}</span>;
}

export function SeverityBadge({ severity }) {
  const normalized = String(severity || "LOW").toUpperCase();
  const variant =
    normalized === "CRITICAL"
      ? "badge-critical"
      : normalized === "HIGH"
        ? "badge-high"
        : normalized === "MEDIUM"
          ? "badge-medium"
          : "badge-low";
  return <span className={`badge ${variant}`}>{normalized}</span>;
}
