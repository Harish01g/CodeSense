import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  FolderGit2,
  GitBranch,
  Loader2,
  Lock,
  Unplug,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { githubApi } from "../services/api";
import {
  ErrorBanner,
  LoadingState,
  NoticeBanner,
} from "../components/StatusStates";
import { formatDateTime } from "../utils/formatters";

export default function GitHubSettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    githubConnection,
    setGithubConnection,
    refreshGithubConnection,
  } = useAuth();

  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    const githubParam = searchParams.get("github");
    const errorParam = searchParams.get("error");

    if (githubParam === "connected") {
      setNotice("GitHub account connected successfully.");
      const next = new URLSearchParams(searchParams);
      next.delete("github");
      setSearchParams(next, { replace: true });
    } else if (errorParam) {
      setError({ message: errorParam });
      const next = new URLSearchParams(searchParams);
      next.delete("error");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const controller = new AbortController();
    refreshGithubConnection(controller.signal);
    return () => controller.abort();
  }, [refreshGithubConnection]);

  const handleConnect = async () => {
    setError(null);
    setNotice(null);
    setConnecting(true);
    try {
      const data = await githubApi.startOAuth();
      if (!data?.authorizationUrl) {
        throw new Error("Backend did not return a GitHub authorization URL.");
      }
      window.location.assign(data.authorizationUrl);
    } catch (err) {
      setError({
        message: err?.message || "Could not start GitHub OAuth flow.",
        code: err?.code,
      });
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    setError(null);
    setNotice(null);
    setDisconnecting(true);
    try {
      await githubApi.disconnect();
      setGithubConnection({
        loading: false,
        connected: false,
        account: null,
      });
      setNotice(
        "GitHub account disconnected. Your saved repositories and review history remain intact."
      );
    } catch (err) {
      setError({
        message: err?.message || "Failed to disconnect GitHub account.",
        code: err?.code,
      });
    } finally {
      setDisconnecting(false);
    }
  };

  const { loading, connected, account } = githubConnection;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">GitHub Connection</h1>
          <p className="page-subtitle">
            Connect your GitHub account via OAuth to save and analyze private repositories.
          </p>
        </div>
        <Link to="/repositories" className="btn btn-secondary">
          <FolderGit2 size={16} aria-hidden="true" />
          Go to Repositories
        </Link>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "16px", maxWidth: "760px" }}>
        {notice && (
          <NoticeBanner
            variant="success"
            message={notice}
            onDismiss={() => setNotice(null)}
          />
        )}
        {error && (
          <ErrorBanner
            message={error.message}
            code={error.code}
            onDismiss={() => setError(null)}
          />
        )}

        <section className="card" aria-labelledby="github-status-heading">
          <div className="card-header">
            <h2 id="github-status-heading" className="card-title">
              <GitBranch size={18} aria-hidden="true" />
              OAuth Integration Status
            </h2>
            <span
              className={`badge ${
                connected ? "badge-completed" : "badge-neutral"
              }`}
            >
              {connected ? "Connected" : "Not Connected"}
            </span>
          </div>

          {loading ? (
            <LoadingState label="Checking GitHub connection..." compact />
          ) : connected && account ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                  padding: "14px",
                  borderRadius: "var(--radius-md)",
                  background: "var(--bg-surface-elevated)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <CheckCircle2
                    size={22}
                    style={{ color: "var(--status-success)" }}
                    aria-hidden="true"
                  />
                  <div>
                    <div className="mono" style={{ fontWeight: 700, fontSize: "15px" }}>
                      @{account.username}
                    </div>
                    <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                      GitHub ID: <span className="mono">{account.githubUserId}</span> · Connected{" "}
                      {formatDateTime(account.connectedAt)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={handleDisconnect}
                  disabled={disconnecting}
                >
                  {disconnecting ? (
                    <>
                      <Loader2 size={15} className="spin" aria-hidden="true" />
                      Disconnecting...
                    </>
                  ) : (
                    <>
                      <Unplug size={15} aria-hidden="true" />
                      Disconnect GitHub
                    </>
                  )}
                </button>
              </div>

              <p style={{ margin: 0, fontSize: "13px", color: "var(--text-secondary)" }}>
                Your GitHub OAuth token is encrypted and stored on the CodeSense backend. Disconnecting removes the stored access token while preserving your saved repositories and review history.
              </p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "13.5px" }}>
                Public GitHub repositories can be reviewed without connecting GitHub. Connect your GitHub account to grant <code className="mono">repo</code> access for private repositories.
              </p>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "12px 14px",
                  borderRadius: "var(--radius-md)",
                  background: "var(--bg-surface-elevated)",
                  border: "1px solid var(--border-subtle)",
                  fontSize: "13px",
                  color: "var(--text-secondary)",
                }}
              >
                <Lock size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
                <span>
                  Tokens are never exposed to the browser; authorization uses single-use 10-minute state verification on the backend.
                </span>
              </div>

              <div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleConnect}
                  disabled={connecting}
                >
                  {connecting ? (
                    <>
                      <Loader2 size={16} className="spin" aria-hidden="true" />
                      Redirecting to GitHub...
                    </>
                  ) : (
                    <>
                      <GitBranch size={16} aria-hidden="true" />
                      Connect GitHub Account
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
