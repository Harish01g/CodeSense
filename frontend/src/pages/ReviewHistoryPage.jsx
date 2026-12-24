import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { History, Search } from "lucide-react";
import { reviewsApi } from "../services/api";
import { EmptyState, ErrorBanner, LoadingState, StatusBadge } from "../components/StatusStates";
import { formatDateTime } from "../utils/formatters";

const PAGE_SIZE = 20;

export default function ReviewHistoryPage() {
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [offset, setOffset] = useState(0);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    reviewsApi.list({ limit: PAGE_SIZE, offset, q: query, status, signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setReviews(data.reviews || []); })
      .catch((err) => { if (err.name !== "AbortError" && !controller.signal.aborted) setError(err); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [offset, query, status, attempt]);

  function search(event) {
    event.preventDefault();
    setOffset(0);
    setQuery(draft.trim());
  }

  return (
    <div>
      <div className="page-header">
        <div><h1 className="page-title">Review history</h1><p className="page-subtitle">Find and reopen your previous code reviews.</p></div>
        <Link to="/review" className="btn btn-primary">New review</Link>
      </div>
      <section className="card">
        <form className="history-filters" onSubmit={search}>
          <div className="form-field">
            <label className="form-label" htmlFor="history-search">Search summary or language</label>
            <input id="history-search" className="input" value={draft} maxLength={100} onChange={(event) => setDraft(event.target.value)} placeholder="Search reviews" />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="history-status">Status</label>
            <select id="history-status" className="select" value={status} onChange={(event) => { setStatus(event.target.value); setOffset(0); }}>
              <option value="">All statuses</option>
              <option value="COMPLETED">Completed</option>
              <option value="PENDING">Pending</option>
              <option value="FAILED">Failed</option>
            </select>
          </div>
          <button className="btn btn-secondary" type="submit"><Search size={15} aria-hidden="true" /> Search</button>
          {(query || status) && <button className="btn btn-ghost" type="button" onClick={() => { setDraft(""); setQuery(""); setStatus(""); setOffset(0); }}>Clear filters</button>}
        </form>
        {loading ? <LoadingState label="Loading review history..." /> : error ?
          <ErrorBanner message={error.message} code={error.code} onRetry={() => setAttempt((n) => n + 1)} /> :
          reviews.length === 0 ? <EmptyState icon={History} title="No reviews found" description="Try changing the filters or start a new review." /> :
          <div className="item-list">
            {reviews.map((review) => <article className="list-item" key={review.reviewId}>
              <div className="list-item-top">
                <div className="history-meta"><StatusBadge status={review.status} /><span className="badge badge-neutral mono">{review.language}</span></div>
                <Link to={`/reviews/${encodeURIComponent(review.reviewId)}`} className="btn btn-secondary btn-sm">Open report</Link>
              </div>
              <p className="history-summary">{review.summary || "No summary available."}</p>
              <div className="list-item-meta">{formatDateTime(review.createdAt)} · {review.issuesFound} findings</div>
            </article>)}
          </div>}
        {!loading && !error && <div className="pagination">
          <button className="btn btn-secondary btn-sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>Previous</button>
          <span>Page {offset / PAGE_SIZE + 1}</span>
          <button className="btn btn-secondary btn-sm" disabled={reviews.length < PAGE_SIZE} onClick={() => setOffset(offset + PAGE_SIZE)}>Next</button>
        </div>}
      </section>
    </div>
  );
}
