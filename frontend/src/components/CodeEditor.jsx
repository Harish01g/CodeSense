import { useMemo, useRef } from "react";
import { Check, Copy, Eraser, Sparkles } from "lucide-react";
import { useState } from "react";
import { MAX_CODE_LENGTH } from "../utils/formatters";

export default function CodeEditor({
  code,
  onChange,
  language,
  onLoadSample,
  hasSample = false,
  disabled = false,
  errorId,
}) {
  const textareaRef = useRef(null);
  const gutterRef = useRef(null);
  const [copied, setCopied] = useState(false);

  const lineCount = useMemo(() => {
    if (!code) return 1;
    return code.split("\n").length;
  }, [code]);

  const lineNumbers = useMemo(() => {
    return Array.from({ length: lineCount }, (_, idx) => idx + 1).join("\n");
  }, [lineCount]);

  const handleScroll = () => {
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === "Tab" && !event.shiftKey) {
      event.preventDefault();
      const el = event.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const updated = `${code.slice(0, start)}  ${code.slice(end)}`;
      onChange(updated);
      window.requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + 2;
          textareaRef.current.selectionEnd = start + 2;
        }
      });
    }
  };

  const handleCopy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  };

  const overLimit = code.length > MAX_CODE_LENGTH;

  return (
    <div className="editor-shell">
      <div className="editor-toolbar">
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span className="badge badge-neutral mono">
            {language || "plaintext"}
          </span>
          <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
            {lineCount} {lineCount === 1 ? "line" : "lines"}
          </span>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          {hasSample && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onLoadSample}
              disabled={disabled}
            >
              <Sparkles size={14} aria-hidden="true" />
              Load sample
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={handleCopy}
            disabled={!code || disabled}
          >
            {copied ? (
              <>
                <Check size={14} aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy size={14} aria-hidden="true" />
                Copy
              </>
            )}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onChange("")}
            disabled={!code || disabled}
          >
            <Eraser size={14} aria-hidden="true" />
            Clear
          </button>
        </div>
      </div>

      <div className="editor-body">
        <div
          ref={gutterRef}
          className="editor-gutter"
          aria-hidden="true"
          style={{ whiteSpace: "pre" }}
        >
          {lineNumbers}
        </div>
        <textarea
          ref={textareaRef}
          id="code-editor-input"
          className="editor-textarea"
          value={code}
          onChange={(e) => onChange(e.target.value)}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          aria-label="Source code to review"
          aria-invalid={overLimit}
          aria-describedby={errorId}
          placeholder="// Paste or write your source code here for AI bug, security, complexity, and test analysis..."
        />
      </div>

      <div className="editor-footer">
        <span>Tip: Press Tab to indent by 2 spaces.</span>
        <span
          className="mono"
          style={{
            color: overLimit ? "var(--sev-critical)" : "var(--text-secondary)",
          }}
        >
          {code.length.toLocaleString()} / {MAX_CODE_LENGTH.toLocaleString()} chars
        </span>
      </div>
    </div>
  );
}
