const { randomUUID } = require("node:crypto");
const { decryptToken } = require("../lib/githubTokenCrypto");

const MAX_FILES = 10;
const MAX_FILE_CHARS = 15_000;
const MAX_TOTAL_CHARS = 90_000;
const SOURCE_EXTENSIONS = new Set([".c", ".cpp", ".cs", ".go", ".h", ".java", ".js", ".jsx", ".kt", ".php", ".py", ".rb", ".rs", ".sql", ".swift", ".ts", ".tsx"]);
const SKIP_DIRS = new Set([".git", ".venv", "build", "dist", "node_modules", "target", "vendor"]);

function isSourceFile(entry) {
    if (entry.type !== "blob" || entry.mode === "120000" || !Number.isSafeInteger(entry.size) || entry.size < 0 || entry.size > MAX_FILE_CHARS) return false;
    const parts = entry.path.split("/");
    if (parts.some((part) => SKIP_DIRS.has(part.toLowerCase()))) return false;
    const file = parts.at(-1).toLowerCase();
    if (file.endsWith(".min.js")) return false;
    const dot = file.lastIndexOf(".");
    return dot > 0 && SOURCE_EXTENSIONS.has(file.slice(dot));
}

function publicReview(row) {
    return {
        reviewId: row.id,
        repositoryId: row.repository_id,
        filesAnalyzed: row.files_analyzed,
        complexity: row.complexity ?? [],
        testCases: row.test_cases ?? [],
        language: row.language,
        status: row.status,
        issuesFound: row.issues.length,
        issues: row.issues,
        summary: row.summary,
        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
}

async function remoteGet(url, accept, accessToken) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
        return await fetch(url, {
            headers: { accept, "user-agent": "CodeSense/0.1", "x-github-api-version": "2022-11-28", ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}) },
            signal: controller.signal
        });
    } finally {
        clearTimeout(timer);
    }
}

function githubFailure(res, error) {
    if (error.name === "AbortError") return res.status(504).json({ error: { code: "GITHUB_TIMEOUT", message: "GitHub did not respond in time." } });
    if (error.status === 404) return res.status(404).json({ error: { code: "REPOSITORY_NOT_FOUND", message: "Repository branch or source was not found." } });
    if (error.status === 403 || error.status === 429) return res.status(503).json({ error: { code: "GITHUB_RATE_LIMIT", message: "GitHub is limiting requests. Try again later." } });
    return res.status(502).json({ error: { code: "GITHUB_UNAVAILABLE", message: "Could not retrieve source files from GitHub." } });
}

function createRepositoryReviewHandler({ pool }) {
    return async (req, res, next) => {
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.params.repositoryId)) {
            return res.status(400).json({ error: { code: "INVALID_REPOSITORY_ID", message: "Repository ID must be a UUID." } });
        }
        try {
            const repositoryResult = await pool.query(
                "SELECT id, owner, name, default_branch, is_private FROM repositories WHERE id = $1 AND user_id = $2",
                [req.params.repositoryId, req.user.id]
            );
            const repository = repositoryResult.rows[0];
            if (!repository) return res.status(404).json({ error: { code: "REPOSITORY_NOT_FOUND", message: "Repository was not found." } });

            let accessToken = null;
            if (repository.is_private) {
                const accountResult = await pool.query(
                    "SELECT token_ciphertext, token_iv, token_tag FROM github_accounts WHERE user_id = $1",
                    [req.user.id]
                );
                if (!accountResult.rows[0]) return res.status(403).json({ error: { code: "GITHUB_NOT_CONNECTED", message: "Connect GitHub before reviewing a private repository." } });
                try { accessToken = decryptToken(accountResult.rows[0]); }
                catch { return res.status(503).json({ error: { code: "GITHUB_TOKEN_UNAVAILABLE", message: "GitHub access is unavailable. Reconnect GitHub and try again." } }); }
            }
            const base = `https://api.github.com/repos/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}`;
            const branchPath = repository.default_branch.split("/").map(encodeURIComponent).join("/");
            let tree;
            try {
                const response = await remoteGet(`${base}/git/trees/${branchPath}?recursive=1`, "application/vnd.github+json", accessToken);
                if (!response.ok) {
                    const error = new Error("GitHub tree request failed");
                    error.status = response.status;
                    throw error;
                }
                tree = await response.json();
            } catch (error) {
                return githubFailure(res, error);
            }
            if (tree.truncated) return res.status(413).json({ error: { code: "REPOSITORY_TOO_LARGE", message: "GitHub returned a truncated repository tree." } });

            const candidates = (tree.tree || []).filter(isSourceFile).slice(0, MAX_FILES);
            const files = [];
            let totalChars = 0;
            for (const entry of candidates) {
                try {
                    const path = entry.path.split("/").map(encodeURIComponent).join("/");
                    const branch = branchPath;
                    const response = await remoteGet(`https://raw.githubusercontent.com/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}/${branch}/${path}`, "text/plain", accessToken);
                    if (response.status === 404) continue;
                    if (!response.ok) {
                        const error = new Error("GitHub source request failed");
                        error.status = response.status;
                        throw error;
                    }
                    const code = await response.text();
                    if (code.length > MAX_FILE_CHARS || totalChars + code.length > MAX_TOTAL_CHARS) continue;
                    files.push({ path: entry.path, code });
                    totalChars += code.length;
                } catch (error) {
                    return githubFailure(res, error);
                }
            }
            if (files.length === 0) return res.status(422).json({ error: { code: "NO_SOURCE_FILES", message: "No supported, size-limited source files were found." } });

            const source = files.map((file) => `### FILE: ${file.path}\n${file.code}`).join("\n\n");
            if (source.length > 100_000) return res.status(413).json({ error: { code: "SOURCE_TOO_LARGE", message: "Selected source files exceed the analysis size limit." } });
            const inserted = await pool.query(
                `INSERT INTO reviews (id, user_id, repository_id, files_analyzed, language, code, status, issues, summary)
                 VALUES ($1, $2, $3, $4, 'mixed', $5, 'PENDING', '[]'::jsonb, 'Repository review is running.')
                 RETURNING id, repository_id, files_analyzed, language, status, issues, summary, complexity, test_cases, created_at, updated_at`,
                [randomUUID(), req.user.id, repository.id, files.length, source]
            );
            const reviewId = inserted.rows[0].id;
            let analysis;
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 70_000);
            try {
                const response = await fetch(`${process.env.AI_ENGINE_URL || "http://127.0.0.1:8000"}/analyze`, {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ language: "mixed", files }),
                    signal: controller.signal
                });
                if (!response.ok) throw new Error(`AI engine returned HTTP ${response.status}`);
                analysis = await response.json();
                if (analysis.status !== "COMPLETED" || !Array.isArray(analysis.issues) || typeof analysis.summary !== "string") throw new Error("Invalid AI response");
            } catch (error) {
                await pool.query(
                    "UPDATE reviews SET status = 'FAILED', summary = $2, updated_at = NOW() WHERE id = $1 AND user_id = $3",
                    [reviewId, "Repository analysis could not be completed. Please try again later.", req.user.id]
                );
                console.error("Repository analysis failed:", error.name || "Error");
                return res.status(502).json({ error: { code: "ANALYSIS_FAILED", message: "Repository was saved, but analysis could not be completed.", details: { reviewId } } });
            } finally {
                clearTimeout(timer);
            }

            const completed = await pool.query(
                `UPDATE reviews SET status = 'COMPLETED', issues = $2::jsonb, summary = $3, complexity = $4::jsonb, test_cases = $5::jsonb, updated_at = NOW()
                 WHERE id = $1 AND user_id = $6
                 RETURNING id, repository_id, files_analyzed, language, status, issues, summary, complexity, test_cases, created_at, updated_at`,
                [reviewId, JSON.stringify(analysis.issues), analysis.summary, JSON.stringify(analysis.complexity || []), JSON.stringify(analysis.testCases || []), req.user.id]
            );
            return res.status(201).json(publicReview(completed.rows[0]));
        } catch (error) {
            return next(error);
        }
    };
}

module.exports = createRepositoryReviewHandler;