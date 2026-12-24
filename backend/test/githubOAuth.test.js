const assert = require("node:assert/strict");
const test = require("node:test");
const { createHash } = require("node:crypto");
const createGitHubOAuthRouter = require("../routes/githubOAuth");
const { decryptToken } = require("../lib/githubTokenCrypto");

const USER_ID = "d6e6e2ba-f0d4-490d-b9c5-9a0b2d4f2141";
const ENV_NAMES = ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "GITHUB_REDIRECT_URI", "GITHUB_TOKEN_ENCRYPTION_KEY", "FRONTEND_URL"];
const savedEnv = Object.fromEntries(ENV_NAMES.map((name) => [name, process.env[name]]));
process.env.GITHUB_CLIENT_ID = "test-client-id";
process.env.GITHUB_CLIENT_SECRET = "test-client-secret";
process.env.GITHUB_REDIRECT_URI = "http://localhost:5000/api/github/oauth/callback";
process.env.GITHUB_TOKEN_ENCRYPTION_KEY = "11".repeat(32);
process.env.FRONTEND_URL = "http://localhost:5173";

test.after(() => {
    for (const name of ENV_NAMES) {
        if (savedEnv[name] === undefined) delete process.env[name];
        else process.env[name] = savedEnv[name];
    }
});

function makeResponse() {
    return {
        statusCode: 200,
        body: undefined,
        location: undefined,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
        redirect(code, location) { this.statusCode = code; this.location = location; return this; }
    };
}

function getHandler(router, method, path) {
    const route = router.stack.find((layer) => layer.route?.path === path && layer.route.methods[method]);
    assert.ok(route, `Expected ${method.toUpperCase()} ${path}`);
    return route.route.stack.at(-1).handle;
}

async function call(router, method, path, request) {
    const res = makeResponse();
    let error;
    await getHandler(router, method, path)(request, res, (value) => { error = value; });
    if (error) throw error;
    return res;
}

test("GitHub OAuth uses one-time state and encrypts the stored access token", async () => {
    let stateHash;
    let storedToken;
    const pool = {
        async query(sql, params) {
            if (sql.startsWith("DELETE FROM github_oauth_states WHERE expires_at")) return { rows: [], rowCount: 0 };
            if (sql.startsWith("INSERT INTO github_oauth_states")) {
                stateHash = params[0];
                assert.equal(params[1], USER_ID);
                return { rows: [], rowCount: 1 };
            }
            if (sql.startsWith("DELETE FROM github_oauth_states WHERE state_hash")) {
                assert.equal(params[0], stateHash);
                return { rows: [{ user_id: USER_ID }], rowCount: 1 };
            }
            if (sql.includes("INSERT INTO github_accounts")) {
                storedToken = { token_ciphertext: params[3], token_iv: params[4], token_tag: params[5] };
                assert.notEqual(storedToken.token_ciphertext, "fake-access-token");
                return { rows: [], rowCount: 1 };
            }
            throw new Error(`Unexpected SQL: ${sql}`);
        }
    };
    const fetchImpl = async (url) => {
        if (url === "https://github.com/login/oauth/access_token") {
            return { ok: true, json: async () => ({ access_token: "fake-access-token" }) };
        }
        assert.equal(url, "https://api.github.com/user");
        return { ok: true, json: async () => ({ id: 42, login: "codesense-test" }) };
    };
    const router = createGitHubOAuthRouter({ pool, requireAuth: (_req, _res, next) => next(), fetchImpl });
    const start = await call(router, "get", "/oauth/start", { user: { id: USER_ID }, accepts: () => false });
    assert.equal(start.statusCode, 302);
    const authorization = new URL(start.location);
    assert.equal(authorization.hostname, "github.com");
    assert.equal(authorization.searchParams.get("scope"), "repo");
    const state = authorization.searchParams.get("state");
    assert.equal(stateHash, createHash("sha256").update(state).digest("hex"));

    const callback = await call(router, "get", "/oauth/callback", { query: { code: "test-code", state } });
    assert.equal(callback.statusCode, 303);
    assert.match(callback.location, /github=connected/);
    assert.equal(decryptToken(storedToken), "fake-access-token");
    assert.equal(callback.location.includes("fake-access-token"), false);
});

test("GitHub OAuth rejects an invalid callback state", async () => {
    const router = createGitHubOAuthRouter({
        pool: { query: async () => ({ rows: [], rowCount: 0 }) },
        requireAuth: (_req, _res, next) => next(),
        fetchImpl: async () => { throw new Error("Provider must not be called"); }
    });
    const response = await call(router, "get", "/oauth/callback", { query: { code: "fake-code", state: "not-valid" } });
    assert.equal(response.statusCode, 400);
    assert.equal(response.body.error.code, "OAUTH_STATE_INVALID");
});

test("GitHub OAuth start returns an authorization URL to JSON clients", async () => {
    const router = createGitHubOAuthRouter({
        pool: { query: async () => ({ rows: [], rowCount: 0 }) },
        requireAuth: (_req, _res, next) => next(),
        fetchImpl: globalThis.fetch
    });
    const response = await call(router, "get", "/oauth/start", {
        user: { id: USER_ID },
        accepts: (type) => type === "json"
    });
    assert.equal(response.statusCode, 200);
    assert.equal(new URL(response.body.authorizationUrl).hostname, "github.com");
});