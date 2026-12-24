import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Code2, Loader2, Play } from "lucide-react";
import CodeEditor from "../components/CodeEditor";
import { ErrorBanner } from "../components/StatusStates";
import { reviewsApi } from "../services/api";
import {
  LANGUAGE_OPTIONS,
  MAX_CODE_LENGTH,
  MAX_LANGUAGE_LENGTH,
  SAMPLE_SNIPPETS,
} from "../utils/formatters";

export default function CodeReviewPage() {
  const navigate = useNavigate();

  const [language, setLanguage] = useState("javascript");
  const [customLanguage, setCustomLanguage] = useState("");
  const [code, setCode] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const effectiveLanguage =
    language === "__custom__" ? customLanguage.trim() : language;

  const sampleAvailable = Boolean(SAMPLE_SNIPPETS[effectiveLanguage]);

  const handleLoadSample = () => {
    const snippet = SAMPLE_SNIPPETS[effectiveLanguage];
    if (snippet) {
      setCode(snippet);
      setFieldErrors((prev) => ({ ...prev, code: undefined }));
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};

    if (!effectiveLanguage || effectiveLanguage.length > MAX_LANGUAGE_LENGTH) {
      nextErrors.language = `Provide a language name between 1 and ${MAX_LANGUAGE_LENGTH} characters.`;
    }
    if (!code.trim()) {
      nextErrors.code = "Provide non-empty source code to analyze.";
    } else if (code.length > MAX_CODE_LENGTH) {
      nextErrors.code = `Source code must be ${MAX_CODE_LENGTH.toLocaleString()} characters or fewer.`;
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitError(null);
    setSubmitting(true);

    try {
      const created = await reviewsApi.submit({
        language: effectiveLanguage.toLowerCase(),
        code,
      });
      navigate(`/reviews/${created.reviewId}`);
    } catch (error) {
      if (error?.details && typeof error.details === "object") {
        setFieldErrors(error.details);
      }
      setSubmitError({
        message: error?.message || "Code review failed.",
        code: error?.code,
        reviewId: error?.details?.reviewId,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Direct Code Review</h1>
          <p className="page-subtitle">
            Submit a source snippet for AI bug detection, security checks, complexity estimation, and test suggestions.
          </p>
        </div>
      </div>

      {submitError && (
        <div style={{ marginBottom: "18px" }}>
          <ErrorBanner
            message={submitError.message}
            code={submitError.code}
            reviewId={submitError.reviewId}
            onDismiss={() => setSubmitError(null)}
          />
        </div>
      )}

      <form onSubmit={handleSubmit} className="card" noValidate style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              language === "__custom__" ? "minmax(200px, 240px) minmax(200px, 280px) 1fr" : "minmax(220px, 260px) 1fr",
            gap: "14px",
            alignItems: "end",
          }}
        >
          <div className="form-field">
            <label htmlFor="review-language" className="form-label">
              Language
            </label>
            <select
              id="review-language"
              className="select"
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value);
                setFieldErrors((prev) => ({ ...prev, language: undefined }));
              }}
              disabled={submitting}
            >
              {LANGUAGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
              <option value="__custom__">Other language...</option>
            </select>
          </div>

          {language === "__custom__" && (
            <div className="form-field">
              <label htmlFor="custom-language" className="form-label">
                Custom language name
              </label>
              <input
                id="custom-language"
                type="text"
                className="input"
                maxLength={MAX_LANGUAGE_LENGTH}
                placeholder="e.g. scala, elixir, dart"
                value={customLanguage}
                onChange={(e) => setCustomLanguage(e.target.value)}
                disabled={submitting}
              />
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="spin" aria-hidden="true" />
                  Analyzing with Gemini...
                </>
              ) : (
                <>
                  <Play size={16} aria-hidden="true" />
                  Run Code Review
                </>
              )}
            </button>
          </div>
        </div>

        {fieldErrors.language && (
          <p className="form-error" role="alert" style={{ margin: 0 }}>
            {fieldErrors.language}
          </p>
        )}

        <div className="form-field">
          <label htmlFor="code-editor-input" className="form-label" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <Code2 size={15} aria-hidden="true" />
            Source Code
          </label>
          <CodeEditor
            code={code}
            onChange={(next) => {
              setCode(next);
              if (fieldErrors.code) {
                setFieldErrors((prev) => ({ ...prev, code: undefined }));
              }
            }}
            language={effectiveLanguage}
            hasSample={sampleAvailable}
            onLoadSample={handleLoadSample}
            disabled={submitting}
            errorId={fieldErrors.code ? "code-editor-error" : undefined}
          />
          {fieldErrors.code && (
            <span id="code-editor-error" className="form-error" role="alert">
              {fieldErrors.code}
            </span>
          )}
        </div>

        {submitting && (
          <div className="alert alert-info" role="status">
            <div className="alert-content">
              <Loader2 size={18} className="spin" aria-hidden="true" />
              <span>
                Saving review and running Gemini analysis. Larger snippets can take up to a minute.
              </span>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
