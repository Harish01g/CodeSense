const express = require("express");
const { randomUUID } = require("node:crypto");
const pool = require("../config/db");
const { decryptToken } = require("../lib/githubTokenCrypto");

const router = express.Router();

function parseGitHubRepositoryUrl(value) {
    if (typeof value !== "string" || value.length > 300) return null;
    let url;
    try { url = new URL(value); } catch { return null; }
    if (url.protocol !== "https:" || url.hostname !== "github.com" || url.username || url.password || url.search || url.hash) return null;
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length !== 2) return null;
    const owner = parts[0];
    const name = parts[1].replace(/\.git$/i, "");
    if (!/^[A-Za-z0-9-]{1,39}$/.test(owner) || !/^[A-Za-z0-9._-]{1,100}$/.test(name) || name === "." || name === "..") return null;
    return { owner, name };
}

function publicRepository(row) {
    return {
        repositoryId: row.id,
        githubRepositoryId: row.github_repository_id,
        owner: row.owner,
        name: row.name,
        fullName: row.full_name,
        url: row.html_url,
        defaultBranch: row.default_branch,
        description: row.description,
        isPrivate: row.is_private ?? false,
        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
}

router.post("/", async (req, res, next) => {
    const parsed = parseGitHubRepositoryUrl(req.body?.url);
    if (!parsed) {
        return res.status(400).json({
            error: {
                code: "INVALID_GITHUB_URL",
                message: "Provide a public repository URL like https://github.com/owner/repository."
            }
        });
    }

    let response;
    let accessToken = null;
    const requestUrl = `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.name)}`;
    const headers = {
        accept: "application/vnd.github+json",
        "user-agent": "CodeSense/0.1",
        "x-github-api-version": "2022-11-28"
    };
    const controller = new AbortController();
    let timeout = setTimeout(() => controller.abort(), 10_000);
    try {
        response = await fetch(requestUrl, { headers, signal: controller.signal });
        if (response.status === 404) {
            const accountResult = await pool.query(
                "SELECT token_ciphertext, token_iv, token_tag FROM github_accounts WHERE user_id = $1",
                [req.user.id]
            );
            if (accountResult.rows[0]) {
                accessToken = decryptToken(accountResult.rows[0]);
                response = await fetch(requestUrl, {
                    headers: { ...headers, authorization: `Bearer ${accessToken}` },
                    signal: controller.signal
                });
            }
        }
    } catch (error) {
        clearTimeout(timeout);
        const timedOut = error.name === "AbortError";
        if (!(error instanceof Error)) return next(error);
        return res.status(timedOut ? 504 : 502).json({
            error: {
                code: timedOut ? "GITHUB_TIMEOUT" : "GITHUB_UNAVAILABLE",
                message: timedOut ? "GitHub did not respond in time." : "Could not reach GitHub. Try again later."
            }
        });
    } finally {
        clearTimeout(timeout);
    }

    if (response.status === 404) {
        return res.status(404).json({ error: { code: "REPOSITORY_NOT_FOUND", message: "Repository was not found or is not accessible to the connected GitHub account." } });
    }
    if (response.status === 403 || response.status === 429) {
        return res.status(503).json({ error: { code: "GITHUB_RATE_LIMIT", message: "GitHub is limiting requests. Try again later." } });
    }
    if (!response.ok) {
        return res.status(502).json({ error: { code: "GITHUB_API_ERROR", message: "GitHub could not return repository details." } });
    }

    try {
        const remote = await response.json();
        if (!Number.isSafeInteger(remote.id) || !remote.owner?.login || !remote.name || !remote.default_branch || (remote.private && !accessToken)) {
            return res.status(400).json({ error: { code: "UNSUPPORTED_REPOSITORY", message: "Only public GitHub repositories with a default branch are supported." } });
        }
        const result = await pool.query(
            `INSERT INTO repositories (id, user_id, github_repository_id, owner, name, full_name, html_url, default_branch, description, is_private)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
             ON CONFLICT (user_id, github_repository_id)
             DO UPDATE SET owner = EXCLUDED.owner, name = EXCLUDED.name, full_name = EXCLUDED.full_name,
                           html_url = EXCLUDED.html_url, default_branch = EXCLUDED.default_branch,
                           description = EXCLUDED.description, is_private = EXCLUDED.is_private, updated_at = NOW()
             RETURNING id, github_repository_id, owner, name, full_name, html_url, default_branch, description, is_private, created_at, updated_at`,
            [randomUUID(), req.user.id, remote.id, remote.owner.login, remote.name, remote.full_name, remote.html_url, remote.default_branch, remote.description, remote.private]
        );
        return res.status(201).json(publicRepository(result.rows[0]));
    } catch (error) {
        return next(error);
    }
});

router.get("/", async (req, res, next) => {
    const limitValue = req.query.limit ?? "20";
    const offsetValue = req.query.offset ?? "0";
    if (!/^\d+$/.test(String(limitValue)) || !/^\d+$/.test(String(offsetValue))) {
        return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "limit and offset must be whole numbers." } });
    }
    const limit = Number(limitValue);
    const offset = Number(offsetValue);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100 || !Number.isInteger(offset) || offset < 0) {
        return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "limit must be 1–100 and offset must be 0 or greater." } });
    }
    try {
        const result = await pool.query(
            `SELECT id, github_repository_id, owner, name, full_name, html_url, default_branch, description, is_private, created_at, updated_at
             FROM repositories WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
            [req.user.id, limit, offset]
        );
        return res.json({ repositories: result.rows.map(publicRepository), limit, offset });
    } catch (error) {
        return next(error);
    }
});

router.get("/:id", async (req, res, next) => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.params.id)) {
        return res.status(400).json({ error: { code: "INVALID_REPOSITORY_ID", message: "Repository ID must be a UUID." } });
    }
    try {
        const result = await pool.query(
            `SELECT id, github_repository_id, owner, name, full_name, html_url, default_branch, description, is_private, created_at, updated_at
             FROM repositories WHERE id = $1 AND user_id = $2`,
            [req.params.id, req.user.id]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ error: { code: "REPOSITORY_NOT_FOUND", message: "Repository was not found." } });
        }
        return res.json(publicRepository(result.rows[0]));
    } catch (error) {
        return next(error);
    }
});

module.exports = router;