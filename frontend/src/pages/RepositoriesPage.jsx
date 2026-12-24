import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ExternalLink,
  FolderGit2,
  GitBranch,
  Loader2,
  Lock,
  Play,
  Plus,
  Search,
  Unlock,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { repositoriesApi } from "../services/api";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  NoticeBanner,
} from "../components/StatusStates";
import { formatDateTime, isValidGitHubRepoUrl } from "../utils/formatters";

const PAGE_LIMIT = 20;

export default function RepositoriesPage() {
  const navigate = useNavigate();
  const { githubConnection } = useAuth();

  const [repositories, setRepositories] = useState([]);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [urlInput, setUrlInput] = useState("");
  const [urlError, setUrlError] = useState(null);
  const [adding, setAdding] = useState(false);
  const [successNotice, setSuccessNotice] = useState(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [reviewingId, setReviewingId] = useState(null);
  const [actionError, setActionError] = useState(null);

  const loadRepositories = useCallback(async (nextOffset = 0, signal) => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await repositoriesApi.list({
        limit: PAGE_LIMIT,
        offset: nextOffset,
        signal,
      });
      setRepositories(
        Array.isArray(data?.repositories) ? data.repositories : []
      );
    } catch (error) {
      if (error?.name !== "AbortError") {
        setLoadError({
          message: error?.message || "Failed to fetch repositories.",
          code: error?.code,
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadRepositories(offset, controller.signal);
    return () => controller.abort();
  }, [loadRepositories, offset]);

  const filteredRepositories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return repositories;
    return repositories.filter(
      (repo) =>
        repo.fullName?.toLowerCase().includes(q) ||
        repo.description?.toLowerCase().includes(q)
    );
  }, [repositories, searchQuery]);

  const handleAddRepository = async (event) => {
    event.preventDefault();
    const trimmed = urlInput.trim();
    if (!isValidGitHubRepoUrl(trimmed)) {
      setUrlError(
        "Provide a valid GitHub repository URL such as https://github.com/octocat/Hello-World."
      );
      return;
    }

    setUrlError(null);
    setActionError(null);
    setSuccessNotice(null);
    setAdding(true);

    try {
      const saved = await repositoriesApi.add(trimmed);
      setUrlInput("");
      setRepositories((prev) => [
        saved,
        ...prev.filter((item) => item.repositoryId !== saved.repositoryId),
      ]);
      setSuccessNotice(`Saved ${saved.fullName} (${saved.isPrivate ? "Private" : "Public"}).`);
    } catch (error) {
      setUrlError(error?.message || "Could not save repository.");
    } finally {
      setAdding(false);
    }
  };

  const handleStartReview = async (repo) => {
    setReviewingId(repo.repositoryId);
    setActionError(null);
    try {
      const review = await repositoriesApi.startReview(repo.repositoryId);
      navigate(`/reviews/${review.reviewId}`);
    } catch (error) {
      setActionError({
        message: error?.message || "Could not complete repository review.",
        code: error?.code,
        reviewId: error?.details?.reviewId,
      });
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">GitHub Repositories</h1>
          <p className="page-subtitle">
            Register GitHub repositories and run AI reviews across up to 10 source files on the default branch.
          </p>
        </div>
        <Link to="/settings/github" className="btn btn-secondary">
          <GitBranch size={16} aria-hidden="true" />
          {githubConnection.connected
            ? `GitHub: @${githubConnection.account?.username}`
            : "Connect GitHub OAuth"}
        </Link>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginBottom: "20px" }}>
        {successNotice && (
          <NoticeBanner
            variant="success"
            message={successNotice}
            onDismiss={() => setSuccessNotice(null)}
          />
        )}
        {actionError && (
          <ErrorBanner
            message={actionError.message}
            code={actionError.code}
            reviewId={actionError.reviewId}
            onDismiss={() => setActionError(null)}
          />
        )}
      </div>

      <section className="card" style={{ marginBottom: "20px" }} aria-labelledby="add-repo-heading">
        <h2 id="add-repo-heading" className="card-title" style={{ marginBottom: "12px" }}>
          <Plus size={17} aria-hidden="true" />
          Add GitHub Repository
        </h2>
        <form onSubmit={handleAddRepository} noValidate>
          <div className="form-field">
            <label htmlFor="repo-url-input" className="form-label">
              Repository HTTPS URL
            </label>
            <div className="input-inline-row">
              <input
                id="repo-url-input"
                type="url"
                className="input"
                placeholder="https://github.com/owner/repository"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  if (urlError) setUrlError(null);
                }}
                aria-invalid={Boolean(urlError)}
                aria-describedby={urlError ? "repo-url-error" : "repo-url-hint"}
                disabled={adding}
              />
              <button type="submit" className="btn btn-primary" disabled={adding}>
                {adding ? (
                  <>
                    <Loader2 size={15} className="spin" aria-hidden="true" />
                    Adding...
                  </>
                ) : (
                  <>
                    <Plus size={15} aria-hidden="true" />
                    Add Repository
                  </>
                )}
              </button>
            </div>
            {urlError ? (
              <span id="repo-url-error" className="form-error" role="alert">
                {urlError}
              </span>
            ) : (
              <span id="repo-url-hint" className="form-hint">
                Public repositories work immediately. Private repositories require{" "}
                <Link to="/settings/github">connecting your GitHub account</Link>.
              </span>
            )}
          </div>
        </form>
      </section>

      <section className="card" aria-labelledby="saved-repos-heading">
        <div className="card-header">
          <h2 id="saved-repos-heading" className="card-title">
            <FolderGit2 size={17} aria-hidden="true" />
            Saved Repositories
          </h2>
          <div style={{ position: "relative", minWidth: "220px" }}>
            <Search
              size={14}
              aria-hidden="true"
              style={{
                position: "absolute",
                left: "10px",
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)",
              }}
            />
            <input
              type="search"
              className="input"
              style={{ paddingLeft: "30px", paddingTop: "7px", paddingBottom: "7px" }}
              placeholder="Filter repositories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Filter repositories"
            />
          </div>
        </div>

        {reviewingId && (
          <div className="alert alert-info" role="status" style={{ marginBottom: "14px" }}>
            <div className="alert-content">
              <Loader2 size={18} className="spin" aria-hidden="true" />
              <span>
                Collecting up to 10 supported source files (15,000 chars/file, 90,000 total) and running Gemini analysis...
              </span>
            </div>
          </div>
        )}

        {loading ? (
          <LoadingState label="Loading saved repositories..." rows={4} />
        ) : loadError ? (
          <ErrorBanner
            message={loadError.message}
            code={loadError.code}
            onRetry={() => loadRepositories(offset)}
          />
        ) : filteredRepositories.length === 0 ? (
          <EmptyState
            icon={FolderGit2}
            title={
              repositories.length === 0
                ? "No repositories added yet"
                : "No matching repositories"
            }
            description={
              repositories.length === 0
                ? "Paste a GitHub repository URL above to start reviewing source files."
                : "Try clearing your search filter."
            }
          />
        ) : (
          <>
            <div className="item-list">
              {filteredRepositories.map((repo) => {
                const isReviewing = reviewingId === repo.repositoryId;
                return (
                  <div key={repo.repositoryId} className="list-item">
                    <div className="list-item-top">
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <span className="mono" style={{ fontWeight: 600, fontSize: "14px" }}>
                          {repo.fullName}
                        </span>
                        <span className="badge badge-neutral">
                          {repo.isPrivate ? (
                            <>
                              <Lock size={10} aria-hidden="true" />
                              Private
                            </>
                          ) : (
                            <>
                              <Unlock size={10} aria-hidden="true" />
                              Public
                            </>
                          )}
                        </span>
                        <span className="badge badge-neutral mono">
                          {repo.defaultBranch}
                        </span>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <a
                          href={repo.url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-ghost btn-sm"
                        >
                          Open on GitHub
                          <ExternalLink size={13} aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={Boolean(reviewingId)}
                          onClick={() => handleStartReview(repo)}
                        >
                          {isReviewing ? (
                            <>
                              <Loader2 size={14} className="spin" aria-hidden="true" />
                              Reviewing...
                            </>
                          ) : (
                            <>
                              <Play size={14} aria-hidden="true" />
                              Start Review
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {repo.description && (
                      <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "13px" }}>
                        {repo.description}
                      </p>
                    )}

                    <div className="list-item-meta">
                      <span>Added {formatDateTime(repo.createdAt)}</span>
                      <span>Updated {formatDateTime(repo.updatedAt)}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {(offset > 0 || repositories.length === PAGE_LIMIT) && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: "16px",
                  paddingTop: "12px",
                  borderTop: "1px solid var(--border-subtle)",
                }}
              >
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={offset === 0}
                  onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_LIMIT))}
                >
                  Previous
                </button>
                <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                  Offset {offset}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={repositories.length < PAGE_LIMIT}
                  onClick={() => setOffset((prev) => prev + PAGE_LIMIT)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
