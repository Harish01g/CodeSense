import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Code2,
  ExternalLink,
  FileCode2,
  FolderGit2,
  GitBranch,
  History,
  Loader2,
  Lock,
  Play,
  Plus,
  Unlock,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { repositoriesApi, reviewsApi } from "../services/api";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from "../components/StatusStates";
import {
  formatDateTime,
  formatRelativeTime,
  isValidGitHubRepoUrl,
} from "../utils/formatters";

const PAGE_LIMIT = 10;

export default function DashboardPage() {
  const navigate = useNavigate();
  const { githubConnection } = useAuth();

  const [reviews, setReviews] = useState([]);
  const [reviewsOffset, setReviewsOffset] = useState(0);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState(null);
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [repositories, setRepositories] = useState([]);
  const [reposLoading, setReposLoading] = useState(true);
  const [reposError, setReposError] = useState(null);

  const [repoUrl, setRepoUrl] = useState("");
  const [addingRepo, setAddingRepo] = useState(false);
  const [repoFormError, setRepoFormError] = useState(null);
  const [startingRepoId, setStartingRepoId] = useState(null);
  const [actionError, setActionError] = useState(null);

  const fetchReviews = useCallback(async (offset = 0, signal) => {
    setReviewsLoading(true);
    setReviewsError(null);
    try {
      const data = await reviewsApi.list({
        limit: PAGE_LIMIT,
        offset,
        signal,
      });
      setReviews(Array.isArray(data?.reviews) ? data.reviews : []);
    } catch (error) {
      if (error?.name !== "AbortError") {
        setReviewsError({
          message: error?.message || "Failed to load review history.",
          code: error?.code,
        });
      }
    } finally {
      setReviewsLoading(false);
    }
  }, []);

  const fetchRepositories = useCallback(async (signal) => {
    setReposLoading(true);
    setReposError(null);
    try {
      const data = await repositoriesApi.list({ limit: 20, offset: 0, signal });
      setRepositories(
        Array.isArray(data?.repositories) ? data.repositories : []
      );
    } catch (error) {
      if (error?.name !== "AbortError") {
        setReposError({
          message: error?.message || "Failed to load repositories.",
          code: error?.code,
        });
      }
    } finally {
      setReposLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchReviews(reviewsOffset, controller.signal);
    return () => controller.abort();
  }, [fetchReviews, reviewsOffset]);

  useEffect(() => {
    const controller = new AbortController();
    fetchRepositories(controller.signal);
    return () => controller.abort();
  }, [fetchRepositories]);

  const repoMap = useMemo(() => {
    const map = new Map();
    for (const repo of repositories) {
      map.set(repo.repositoryId, repo);
    }
    return map;
  }, [repositories]);

  const filteredReviews = useMemo(() => {
    if (statusFilter === "ALL") return reviews;
    return reviews.filter(
      (item) => String(item.status).toUpperCase() === statusFilter
    );
  }, [reviews, statusFilter]);

  const totalIssuesInPage = useMemo(() => {
    return reviews.reduce((sum, item) => sum + (item.issuesFound || 0), 0);
  }, [reviews]);

  const handleQuickAddRepo = async (event) => {
    event.preventDefault();
    const trimmed = repoUrl.trim();
    if (!isValidGitHubRepoUrl(trimmed)) {
      setRepoFormError(
        "Enter a valid GitHub URL like https://github.com/owner/repository."
      );
      return;
    }

    setRepoFormError(null);
    setActionError(null);
    setAddingRepo(true);

    try {
      const saved = await repositoriesApi.add(trimmed);
      setRepoUrl("");
      setRepositories((prev) => [
        saved,
        ...prev.filter((r) => r.repositoryId !== saved.repositoryId),
      ]);
    } catch (error) {
      setRepoFormError(error?.message || "Could not add repository.");
    } finally {
      setAddingRepo(false);
    }
  };

  const handleStartRepoReview = async (repository) => {
    setStartingRepoId(repository.repositoryId);
    setActionError(null);
    try {
      const created = await repositoriesApi.startReview(repository.repositoryId);
      navigate(`/reviews/${created.reviewId}`);
    } catch (error) {
      setActionError({
        message: error?.message || "Repository review could not be started.",
        code: error?.code,
        reviewId: error?.details?.reviewId,
      });
      if (error?.details?.reviewId) {
        fetchReviews(reviewsOffset);
      }
    } finally {
      setStartingRepoId(null);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Developer Dashboard</h1>
          <p className="page-subtitle">
            Track AI code reviews, inspect findings, and launch repository analyses.
          </p>
        </div>
        <div className="header-actions">
          <Link to="/repositories" className="btn btn-secondary">
            <FolderGit2 size={16} aria-hidden="true" />
            Manage Repositories
          </Link>
          <Link to="/review" className="btn btn-primary">
            <Code2 size={16} aria-hidden="true" />
            New Code Review
          </Link>
        </div>
      </div>

      {actionError && (
        <div style={{ marginBottom: "18px" }}>
          <ErrorBanner
            message={actionError.message}
            code={actionError.code}
            reviewId={actionError.reviewId}
            onDismiss={() => setActionError(null)}
          />
        </div>
      )}

      <section className="stats-grid" aria-label="Workspace summary">
        <div className="stat-card">
          <div className="stat-label">
            <span>Loaded Reviews</span>
            <History size={15} aria-hidden="true" />
          </div>
          <div className="stat-value">
            {reviewsLoading ? "—" : reviews.length}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            <span>Issues Detected</span>
            <AlertTriangle size={15} aria-hidden="true" />
          </div>
          <div className="stat-value">
            {reviewsLoading ? "—" : totalIssuesInPage}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            <span>Saved Repositories</span>
            <FolderGit2 size={15} aria-hidden="true" />
          </div>
          <div className="stat-value">
            {reposLoading ? "—" : repositories.length}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            <span>GitHub OAuth</span>
            <GitBranch size={15} aria-hidden="true" />
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
            <span style={{ fontSize: "15px", fontWeight: 600 }}>
              {githubConnection.connected
                ? `@${githubConnection.account?.username || "connected"}`
                : "Not connected"}
            </span>
            <Link to="/settings/github" style={{ fontSize: "12px", fontWeight: 600 }}>
              {githubConnection.connected ? "Settings" : "Connect"}
            </Link>
          </div>
        </div>
      </section>

      <div className="dashboard-grid">
        {/* Review History */}
        <section className="card" aria-labelledby="review-history-heading">
          <div className="card-header">
            <h2 id="review-history-heading" className="card-title">
              <History size={17} aria-hidden="true" />
              Review History
            </h2>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <label htmlFor="review-status-filter" className="skip-link">
                Filter reviews by status
              </label>
              <select
                id="review-status-filter"
                className="select"
                style={{ width: "auto", padding: "6px 10px", fontSize: "12px" }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter reviews by status"
              >
                <option value="ALL">All statuses</option>
                <option value="COMPLETED">Completed</option>
                <option value="FAILED">Failed</option>
                <option value="PENDING">Pending</option>
              </select>
            </div>
          </div>

          {reviewsLoading ? (
            <LoadingState label="Loading review history..." rows={4} />
          ) : reviewsError ? (
            <ErrorBanner
              message={reviewsError.message}
              code={reviewsError.code}
              onRetry={() => fetchReviews(reviewsOffset)}
            />
          ) : filteredReviews.length === 0 ? (
            <EmptyState
              icon={FileCode2}
              title={
                reviews.length === 0
                  ? "No reviews yet"
                  : "No reviews match this status"
              }
              description={
                reviews.length === 0
                  ? "Submit code directly in the editor or run an analysis on a GitHub repository."
                  : "Try switching the status filter or submit a new review."
              }
              action={
                reviews.length === 0 && (
                  <Link to="/review" className="btn btn-primary btn-sm">
                    <Code2 size={14} aria-hidden="true" />
                    Submit Code
                  </Link>
                )
              }
            />
          ) : (
            <>
              <div className="item-list">
                {filteredReviews.map((review) => {
                  const linkedRepo = review.repositoryId
                    ? repoMap.get(review.repositoryId)
                    : null;
                  return (
                    <Link
                      key={review.reviewId}
                      to={`/reviews/${review.reviewId}`}
                      className="list-item list-item-clickable"
                      style={{ color: "inherit", textDecoration: "none" }}
                    >
                      <div className="list-item-top">
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                          <StatusBadge status={review.status} />
                          <span className="badge badge-neutral mono">
                            {review.language}
                          </span>
                          <span style={{ fontWeight: 600, fontSize: "13px" }}>
                            {linkedRepo
                              ? linkedRepo.fullName
                              : review.repositoryId
                                ? "GitHub Repository"
                                : "Direct Code Submission"}
                          </span>
                        </div>
                        <span
                          className="mono"
                          style={{ fontSize: "12px", color: "var(--text-secondary)" }}
                        >
                          {review.issuesFound}{" "}
                          {review.issuesFound === 1 ? "issue" : "issues"}
                        </span>
                      </div>

                      <p
                        style={{
                          margin: 0,
                          fontSize: "13px",
                          color: "var(--text-secondary)",
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                      >
                        {review.summary}
                      </p>

                      <div className="list-item-meta">
                        {review.filesAnalyzed > 0 && (
                          <span>
                            {review.filesAnalyzed}{" "}
                            {review.filesAnalyzed === 1 ? "file" : "files"} analyzed
                          </span>
                        )}
                        <span title={formatDateTime(review.createdAt)}>
                          {formatRelativeTime(review.createdAt)}
                        </span>
                        <span
                          style={{
                            marginLeft: "auto",
                            color: "var(--accent-primary)",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            fontWeight: 600,
                          }}
                        >
                          View report
                          <ArrowRight size={13} aria-hidden="true" />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>

              {(reviewsOffset > 0 || reviews.length === PAGE_LIMIT) && (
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
                    disabled={reviewsOffset === 0}
                    onClick={() =>
                      setReviewsOffset((prev) => Math.max(0, prev - PAGE_LIMIT))
                    }
                  >
                    Previous
                  </button>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    Showing {reviewsOffset + 1}–{reviewsOffset + reviews.length}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={reviews.length < PAGE_LIMIT}
                    onClick={() => setReviewsOffset((prev) => prev + PAGE_LIMIT)}
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {/* Repository List */}
        <section className="card" aria-labelledby="repositories-heading">
          <div className="card-header">
            <h2 id="repositories-heading" className="card-title">
              <FolderGit2 size={17} aria-hidden="true" />
              GitHub Repositories
            </h2>
            <Link to="/repositories" style={{ fontSize: "12px", fontWeight: 600 }}>
              View all
            </Link>
          </div>

          <form
            onSubmit={handleQuickAddRepo}
            style={{ marginBottom: "16px" }}
            noValidate
          >
            <label htmlFor="quick-repo-url" className="skip-link">
              GitHub repository URL
            </label>
            <div className="input-inline-row">
              <input
                id="quick-repo-url"
                type="url"
                className="input"
                placeholder="https://github.com/owner/repository"
                value={repoUrl}
                onChange={(e) => {
                  setRepoUrl(e.target.value);
                  if (repoFormError) setRepoFormError(null);
                }}
                aria-invalid={Boolean(repoFormError)}
                aria-describedby={repoFormError ? "quick-repo-error" : undefined}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={addingRepo}
              >
                {addingRepo ? (
                  <Loader2 size={15} className="spin" aria-hidden="true" />
                ) : (
                  <Plus size={15} aria-hidden="true" />
                )}
                {addingRepo ? "Adding..." : "Add"}
              </button>
            </div>
            {repoFormError && (
              <p
                id="quick-repo-error"
                className="form-error"
                role="alert"
                style={{ margin: "6px 0 0" }}
              >
                {repoFormError}
              </p>
            )}
          </form>

          {reposLoading ? (
            <LoadingState label="Loading repositories..." rows={3} />
          ) : reposError ? (
            <ErrorBanner
              message={reposError.message}
              code={reposError.code}
              onRetry={() => fetchRepositories()}
            />
          ) : repositories.length === 0 ? (
            <EmptyState
              icon={FolderGit2}
              title="No repositories saved"
              description="Add a public GitHub URL above, or connect GitHub OAuth to analyze private repositories."
            />
          ) : (
            <div className="item-list">
              {repositories.map((repo) => {
                const isStarting = startingRepoId === repo.repositoryId;
                return (
                  <div key={repo.repositoryId} className="list-item">
                    <div className="list-item-top">
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                        <span
                          className="mono"
                          style={{
                            fontWeight: 600,
                            fontSize: "13px",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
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
                      </div>

                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={Boolean(startingRepoId)}
                        onClick={() => handleStartRepoReview(repo)}
                      >
                        {isStarting ? (
                          <>
                            <Loader2 size={13} className="spin" aria-hidden="true" />
                            Reviewing...
                          </>
                        ) : (
                          <>
                            <Play size={13} aria-hidden="true" />
                            Start review
                          </>
                        )}
                      </button>
                    </div>

                    {repo.description && (
                      <p
                        style={{
                          margin: 0,
                          fontSize: "12.5px",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {repo.description}
                      </p>
                    )}

                    <div className="list-item-meta">
                      <span className="mono">branch: {repo.defaultBranch}</span>
                      <a
                        href={repo.url}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                        }}
                      >
                        GitHub
                        <ExternalLink size={11} aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
