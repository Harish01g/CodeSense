import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Activity,
  ArrowLeft,
  Check,
  Code2,
  Copy,
  Download,
  FileCode2,
  FlaskConical,
  FolderGit2,
  Info,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { repositoriesApi, reviewsApi } from "../services/api";
import { downloadReport } from "../utils/reportExport";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  SeverityBadge,
  StatusBadge,
} from "../components/StatusStates";
import {
  countBySeverity,
  formatDateTime,
  SEVERITY_ORDER,
} from "../utils/formatters";

function CopyButton({ text, label = "Copy" }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable.
    }
  };

  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      onClick={handleCopy}
      aria-label={label}
    >
      {copied ? (
        <>
          <Check size={13} aria-hidden="true" />
          Copied
        </>
      ) : (
        <>
          <Copy size={13} aria-hidden="true" />
          {label}
        </>
      )}
    </button>
  );
}

export default function ReviewReportPage() {
  const { id } = useParams();

  const [review, setReview] = useState(null);
  const [repository, setRepository] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [activeTab, setActiveTab] = useState("findings");
  const [severityFilter, setSeverityFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");

  const loadReport = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const data = await reviewsApi.getById(id, signal);
        setReview(data);
        if (data?.repositoryId) {
          try {
            const repo = await repositoriesApi.getById(
              data.repositoryId,
              signal
            );
            setRepository(repo);
          } catch {
            setRepository(null);
          }
        } else {
          setRepository(null);
        }
      } catch (err) {
        if (err?.name !== "AbortError") {
          setError({
            message: err?.message || "Could not load review report.",
            code: err?.code,
          });
        }
      } finally {
        setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadReport(controller.signal);
    return () => controller.abort();
  }, [loadReport]);

  const issues = useMemo(() => review?.issues ?? [], [review]);
  const complexity = useMemo(() => review?.complexity ?? [], [review]);
  const testCases = useMemo(() => review?.testCases ?? [], [review]);

  const severityCounts = useMemo(() => countBySeverity(issues), [issues]);

  const filteredIssues = useMemo(() => {
    return issues.filter((item) => {
      const sevMatch =
        severityFilter === "ALL" ||
        String(item.severity).toUpperCase() === severityFilter;
      const typeMatch =
        typeFilter === "ALL" ||
        String(item.type).toUpperCase() === typeFilter;
      return sevMatch && typeMatch;
    });
  }, [issues, severityFilter, typeFilter]);

  if (loading) {
    return (
      <div>
        <div style={{ marginBottom: "18px" }}>
          <Link to="/" className="btn btn-ghost btn-sm">
            <ArrowLeft size={14} aria-hidden="true" />
            Back to Dashboard
          </Link>
        </div>
        <div className="card">
          <LoadingState label="Loading review report..." rows={5} />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <div style={{ marginBottom: "18px" }}>
          <Link to="/" className="btn btn-ghost btn-sm">
            <ArrowLeft size={14} aria-hidden="true" />
            Back to Dashboard
          </Link>
        </div>
        <ErrorBanner
          message={error.message}
          code={error.code}
          onRetry={() => loadReport()}
        />
      </div>
    );
  }

  if (!review) return null;

  return (
    <div>
      <div style={{ marginBottom: "14px" }}>
        <Link to="/" className="btn btn-ghost btn-sm">
          <ArrowLeft size={14} aria-hidden="true" />
          Back to Dashboard
        </Link>
      </div>

      <div className="page-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "6px" }}>
            <StatusBadge status={review.status} />
            <span className="badge badge-neutral mono">{review.language}</span>
            {review.filesAnalyzed > 0 && (
              <span className="badge badge-neutral">
                {review.filesAnalyzed}{" "}
                {review.filesAnalyzed === 1 ? "file" : "files"} analyzed
              </span>
            )}
            {repository && (
              <a
                href={repository.url}
                target="_blank"
                rel="noreferrer"
                className="badge badge-neutral mono"
                style={{ color: "var(--accent-primary)" }}
              >
                <FolderGit2 size={11} aria-hidden="true" />
                {repository.fullName}
              </a>
            )}
          </div>
          <h1 className="page-title">Review Report</h1>
          <p className="page-subtitle mono" style={{ fontSize: "12px" }}>
            ID: {review.reviewId} · Created {formatDateTime(review.createdAt)}
          </p>
        </div>

        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={() => downloadReport(review, repository)}>
            <Download size={15} aria-hidden="true" /> Download report
          </button>
          <Link to="/review" className="btn btn-secondary">
            <Code2 size={15} aria-hidden="true" />
            Review More Code
          </Link>
        </div>
      </div>

      {/* Summary & Severity Overview */}
      <div className="card" style={{ marginBottom: "20px" }}>
        <h2 className="card-title" style={{ marginBottom: "10px" }}>
          Summary
        </h2>
        <p style={{ margin: "0 0 18px", color: "var(--text-primary)", fontSize: "14px" }}>
          {review.summary || "No summary provided."}
        </p>

        <div className="stats-grid" style={{ marginBottom: 0 }}>
          {SEVERITY_ORDER.map((sev) => (
            <div key={sev} className="stat-card" style={{ background: "var(--bg-surface-elevated)" }}>
              <div className="stat-label">
                <SeverityBadge severity={sev} />
              </div>
              <div className="stat-value">{severityCounts[sev]}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Report Sections */}
      <div className="card">
        <div className="tab-bar" role="tablist" aria-label="Review report sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "findings"}
            className={`tab-btn ${activeTab === "findings" ? "active" : ""}`}
            onClick={() => setActiveTab("findings")}
          >
            <ShieldAlert size={15} aria-hidden="true" />
            Findings ({issues.length})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "complexity"}
            className={`tab-btn ${activeTab === "complexity" ? "active" : ""}`}
            onClick={() => setActiveTab("complexity")}
          >
            <Activity size={15} aria-hidden="true" />
            Complexity ({complexity.length})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "tests"}
            className={`tab-btn ${activeTab === "tests" ? "active" : ""}`}
            onClick={() => setActiveTab("tests")}
          >
            <FlaskConical size={15} aria-hidden="true" />
            Suggested Tests ({testCases.length})
          </button>
        </div>

        {/* Findings Tab */}
        {activeTab === "findings" && (
          <section aria-label="Code review findings">
            {issues.length > 0 && (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "10px",
                  marginBottom: "16px",
                }}
              >
                <select
                  className="select"
                  style={{ width: "auto", padding: "6px 10px", fontSize: "12px" }}
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value)}
                  aria-label="Filter findings by severity"
                >
                  <option value="ALL">All severities</option>
                  {SEVERITY_ORDER.map((sev) => (
                    <option key={sev} value={sev}>
                      {sev} ({severityCounts[sev]})
                    </option>
                  ))}
                </select>

                <select
                  className="select"
                  style={{ width: "auto", padding: "6px 10px", fontSize: "12px" }}
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  aria-label="Filter findings by type"
                >
                  <option value="ALL">All categories</option>
                  <option value="BUG">BUG</option>
                  <option value="SECURITY">SECURITY</option>
                  <option value="QUALITY">QUALITY</option>
                </select>
              </div>
            )}

            {issues.length === 0 ? (
              <EmptyState
                icon={ShieldAlert}
                title="No issues detected"
                description={
                  review.status === "FAILED"
                    ? "Analysis did not complete, so no findings were produced."
                    : "CodeSense did not report any bugs, security vulnerabilities, or quality problems."
                }
              />
            ) : filteredIssues.length === 0 ? (
              <EmptyState
                icon={ShieldAlert}
                title="No findings match the active filters"
                description="Reset severity or category filters to inspect all findings."
                action={
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setSeverityFilter("ALL");
                      setTypeFilter("ALL");
                    }}
                  >
                    Clear filters
                  </button>
                }
              />
            ) : (
              <div className="item-list">
                {filteredIssues.map((issue, index) => (
                  <article key={index} className="list-item" style={{ gap: "12px" }}>
                    <div className="list-item-top">
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <SeverityBadge severity={issue.severity} />
                        <span className="badge badge-neutral">{issue.type}</span>
                        {issue.filePath && (
                          <span className="badge badge-neutral mono">
                            <FileCode2 size={11} aria-hidden="true" />
                            {issue.filePath}
                          </span>
                        )}
                        <span className="mono" style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                          {issue.line != null ? `Line ${issue.line}` : "File / general"}
                        </span>
                      </div>
                    </div>

                    <p style={{ margin: 0, fontSize: "14px", color: "var(--text-primary)" }}>
                      {issue.description}
                    </p>

                    {issue.suggestion && (
                      <div
                        style={{
                          padding: "12px",
                          borderRadius: "var(--radius-sm)",
                          background: "var(--bg-code)",
                          border: "1px solid rgba(56, 189, 248, 0.24)",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            marginBottom: "6px",
                          }}
                        >
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "6px",
                              fontSize: "12px",
                              fontWeight: 600,
                              color: "var(--accent-primary)",
                            }}
                          >
                            <Wrench size={13} aria-hidden="true" />
                            Suggested Fix
                          </span>
                          <CopyButton text={issue.suggestion} label="Copy suggestion" />
                        </div>
                        <p
                          style={{
                            margin: 0,
                            fontSize: "13px",
                            color: "var(--text-primary)",
                            whiteSpace: "pre-wrap",
                          }}
                        >
                          {issue.suggestion}
                        </p>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Complexity Tab */}
        {activeTab === "complexity" && (
          <section aria-label="Complexity metrics">
            <div className="alert alert-info" style={{ marginBottom: "16px" }}>
              <div className="alert-content">
                <Info size={17} style={{ flexShrink: 0, marginTop: "1px" }} aria-hidden="true" />
                <span>
                  Complexity is an approximate branch-count estimate per file, with non-empty, non-comment lines counted as lines of code.
                </span>
              </div>
            </div>

            {complexity.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="No complexity metrics recorded"
                description="Complexity metrics are generated for completed analyses."
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>File</th>
                      <th>Lines of Code</th>
                      <th>Cyclomatic Score</th>
                      <th>Level</th>
                    </tr>
                  </thead>
                  <tbody>
                    {complexity.map((metric, idx) => {
                      const level = String(metric.level || "LOW").toUpperCase();
                      const widthPct = Math.min(
                        100,
                        Math.max(10, Math.round((metric.cyclomaticComplexity / 15) * 100))
                      );
                      const fillColor =
                        level === "HIGH"
                          ? "var(--sev-critical)"
                          : level === "MEDIUM"
                            ? "var(--sev-medium)"
                            : "var(--status-success)";
                      return (
                        <tr key={idx}>
                          <td className="mono">
                            {metric.filePath || "(submitted code)"}
                          </td>
                          <td className="mono">{metric.linesOfCode}</td>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                              <span className="mono">{metric.cyclomaticComplexity}</span>
                              <div className="complexity-meter" aria-hidden="true">
                                <div
                                  className="complexity-fill"
                                  style={{
                                    width: `${widthPct}%`,
                                    background: fillColor,
                                  }}
                                />
                              </div>
                            </div>
                          </td>
                          <td>
                            <SeverityBadge severity={level} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Test Suggestions Tab */}
        {activeTab === "tests" && (
          <section aria-label="Generated test suggestions">
            <div className="alert alert-info" style={{ marginBottom: "16px" }}>
              <div className="alert-content">
                <Info size={17} style={{ flexShrink: 0, marginTop: "1px" }} aria-hidden="true" />
                <span>
                  Suggested tests are Gemini-generated examples to guide coverage and are not executed automatically.
                </span>
              </div>
            </div>

            {testCases.length === 0 ? (
              <EmptyState
                icon={FlaskConical}
                title="No test suggestions generated"
                description="Gemini did not produce unit-test suggestions for this submission."
              />
            ) : (
              <div className="item-list">
                {testCases.map((testItem, idx) => (
                  <article key={idx} className="list-item" style={{ gap: "10px" }}>
                    <div className="list-item-top">
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <span className="badge badge-neutral mono">
                          {testItem.framework}
                        </span>
                        {testItem.filePath && (
                          <span className="badge badge-neutral mono">
                            <FileCode2 size={11} aria-hidden="true" />
                            {testItem.filePath}
                          </span>
                        )}
                      </div>
                      <CopyButton text={testItem.code} label="Copy test code" />
                    </div>

                    <p style={{ margin: 0, fontSize: "13.5px", color: "var(--text-primary)" }}>
                      {testItem.purpose}
                    </p>

                    <pre className="code-block">
                      <code>{testItem.code}</code>
                    </pre>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
