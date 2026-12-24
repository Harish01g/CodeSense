const express = require("express");
const { createHash, randomBytes } = require("node:crypto");
const { decryptToken, encryptToken, isTokenEncryptionConfigured } = require("../lib/githubTokenCrypto");

function createGitHubOAuthRouter({ pool, requireAuth, fetchImpl = globalThis.fetch }) {
    const router = express.Router();
    const config = () => ({
        clientId: process.env.GITHUB_CLIENT_ID,
        clientSecret: process.env.GITHUB_CLIENT_SECRET,
        redirectUri: process.env.GITHUB_REDIRECT_URI
    });
    const providerRequest = async (url, options) => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10_000);
        try { return await fetchImpl(url, { ...options, signal: controller.signal }); }
        finally { clearTimeout(timeout); }
    };
    const ready = () => {
        const value = config();
        return Boolean(value.clientId && value.clientSecret && value.redirectUri && isTokenEncryptionConfigured());
    };

    router.get("/oauth/start", requireAuth, async (req, res, next) => {
        if (!ready()) return res.status(503).json({ error: { code: "GITHUB_OAUTH_NOT_CONFIGURED", message: "GitHub OAuth is not configured on the backend." } });
        const state = randomBytes(32).toString("base64url");
        const stateHash = createHash("sha256").update(state).digest("hex");
        try {
            await pool.query("DELETE FROM github_oauth_states WHERE expires_at <= NOW()");
            await pool.query(
                "INSERT INTO github_oauth_states (state_hash, user_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL '10 minutes')",
                [stateHash, req.user.id]
            );
            const value = config();
            const authorize = new URL("https://github.com/login/oauth/authorize");
            authorize.searchParams.set("client_id", value.clientId);
            authorize.searchParams.set("redirect_uri", value.redirectUri);
            authorize.searchParams.set("scope", "repo");
            authorize.searchParams.set("state", state);
            const authorizationUrl = authorize.toString();
            const acceptsJson = typeof req.accepts === "function" ? req.accepts("json") : /application\/json/i.test(req.headers?.accept || "");
            if (acceptsJson) return res.json({ authorizationUrl });
            return res.redirect(302, authorizationUrl);
        } catch (error) {
            return next(error);
        }
    });

    router.get("/oauth/callback", async (req, res, next) => {
        if (!ready()) return res.status(503).json({ error: { code: "GITHUB_OAUTH_NOT_CONFIGURED", message: "GitHub OAuth is not configured on the backend." } });
        const { code, state, error: providerError } = req.query;
        if (providerError) return res.status(400).json({ error: { code: "GITHUB_OAUTH_DENIED", message: "GitHub authorization was cancelled or denied." } });
        if (typeof code !== "string" || code.length < 1 || code.length > 512 || typeof state !== "string" || state.length > 128) {
            return res.status(400).json({ error: { code: "INVALID_OAUTH_CALLBACK", message: "GitHub returned an invalid authorization callback." } });
        }
        const stateHash = createHash("sha256").update(state).digest("hex");
        try {
            const claimed = await pool.query(
                "DELETE FROM github_oauth_states WHERE state_hash = $1 AND expires_at > NOW() RETURNING user_id",
                [stateHash]
            );
            const userId = claimed.rows[0]?.user_id;
            if (!userId) return res.status(400).json({ error: { code: "OAUTH_STATE_INVALID", message: "GitHub authorization expired or was already used. Start again." } });

            const value = config();
            const tokenResponse = await providerRequest("https://github.com/login/oauth/access_token", {
                method: "POST",
                headers: { accept: "application/json", "content-type": "application/json", "user-agent": "CodeSense/0.1" },
                body: JSON.stringify({ client_id: value.clientId, client_secret: value.clientSecret, code, redirect_uri: value.redirectUri, state })
            });
            if (!tokenResponse.ok) return res.status(502).json({ error: { code: "GITHUB_OAUTH_EXCHANGE_FAILED", message: "GitHub could not complete authorization." } });
            const tokenResult = await tokenResponse.json();
            if (typeof tokenResult.access_token !== "string" || !tokenResult.access_token || tokenResult.error) {
                return res.status(502).json({ error: { code: "GITHUB_OAUTH_EXCHANGE_FAILED", message: "GitHub did not return an access token." } });
            }
            const profileResponse = await providerRequest("https://api.github.com/user", {
                headers: { accept: "application/vnd.github+json", authorization: `Bearer ${tokenResult.access_token}`, "user-agent": "CodeSense/0.1", "x-github-api-version": "2022-11-28" }
            });
            if (!profileResponse.ok) return res.status(502).json({ error: { code: "GITHUB_PROFILE_FAILED", message: "GitHub account details could not be loaded." } });
            const profile = await profileResponse.json();
            if (!Number.isSafeInteger(profile.id) || typeof profile.login !== "string") {
                return res.status(502).json({ error: { code: "GITHUB_PROFILE_INVALID", message: "GitHub returned invalid account details." } });
            }
            const encrypted = encryptToken(tokenResult.access_token);
            await pool.query(
                `INSERT INTO github_accounts (user_id, github_user_id, username, token_ciphertext, token_iv, token_tag, connected_at, updated_at)
                 VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())
                 ON CONFLICT (user_id) DO UPDATE SET github_user_id = EXCLUDED.github_user_id, username = EXCLUDED.username,
                     token_ciphertext = EXCLUDED.token_ciphertext, token_iv = EXCLUDED.token_iv, token_tag = EXCLUDED.token_tag, updated_at = NOW()`,
                [userId, profile.id, profile.login, encrypted.ciphertext, encrypted.iv, encrypted.tag]
            );
            const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
            const target = new URL("/settings/github", frontendUrl);
            target.searchParams.set("github", "connected");
            return res.redirect(303, target.toString());
        } catch (error) {
            return next(error);
        }
    });

    router.get("/connection", requireAuth, async (req, res, next) => {
        try {
            const result = await pool.query(
                "SELECT github_user_id, username, connected_at FROM github_accounts WHERE user_id = $1",
                [req.user.id]
            );
            const account = result.rows[0];
            return res.json({ connected: Boolean(account), account: account ? { githubUserId: account.github_user_id, username: account.username, connectedAt: account.connected_at } : null });
        } catch (error) {
            return next(error);
        }
    });

    router.delete("/connection", requireAuth, async (req, res, next) => {
        try {
            await pool.query("DELETE FROM github_accounts WHERE user_id = $1", [req.user.id]);
            return res.json({ connected: false });
        } catch (error) {
            return next(error);
        }
    });

    return router;
}

module.exports = createGitHubOAuthRouter;
