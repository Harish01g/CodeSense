const assert = require("node:assert/strict");
const test = require("node:test");
const pool = require("../config/db");
const router = require("../routes/repositories");

const USER_ID = "d6e6e2ba-f0d4-490d-b9c5-9a0b2d4f2141";
const REPOSITORY_ID = "9aa7c4ef-1c89-4e12-aec2-b9981ad87a4e";
const originalQuery = pool.query;
const originalFetch = globalThis.fetch;
test.after(() => {
    pool.query = originalQuery;
    globalThis.fetch = originalFetch;
});

function repositoryRow(overrides = {}) {
    return {
        id: REPOSITORY_ID,
        github_repository_id: 1296269,
        owner: "octocat",
        name: "Hello-World",
        full_name: "octocat/Hello-World",
        html_url: "https://github.com/octocat/Hello-World",
        default_branch: "main",
        description: "A public test repository",
        is_private: false,
        created_at: "2026-12-23T17:30:16.573Z",
        updated_at: "2026-12-23T17:30:16.573Z",
        ...overrides
    };
}

function findHandler(method, path) {
    const layer = router.stack.find((item) => item.route?.path === path && item.route.methods[method]);
    assert.ok(layer, `Expected ${method.toUpperCase()} ${path} route`);
    return layer.route.stack.at(-1).handle;
}

async function callRoute(method, path, request) {
    const response = {
        statusCode: 200,
        body: undefined,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
    let nextError;
    await findHandler(method, path)(request, response, (error) => { nextError = error; });
    if (nextError) throw nextError;
    return response;
}

test("POST / rejects non-GitHub URLs before making requests", async () => {
    let queryCount = 0;
    let fetchCount = 0;
    pool.query = async () => { queryCount += 1; throw new Error("Database should not be called"); };
    globalThis.fetch = async () => { fetchCount += 1; throw new Error("GitHub should not be called"); };
    const response = await callRoute("post", "/", { body: { url: "https://example.com/alice/repo" }, user: { id: USER_ID } });
    assert.equal(response.statusCode, 400);
    assert.equal(response.body.error.code, "INVALID_GITHUB_URL");
    assert.equal(queryCount, 0);
    assert.equal(fetchCount, 0);
});

test("POST / fetches public repository details and saves them for the user", async () => {
    const remote = {
        id: 1296269,
        owner: { login: "octocat" },
        name: "Hello-World",
        full_name: "octocat/Hello-World",
        html_url: "https://github.com/octocat/Hello-World",
        private: false,
        default_branch: "main",
        description: "A public test repository"
    };
    globalThis.fetch = async (url, options) => {
        assert.equal(url, "https://api.github.com/repos/octocat/Hello-World");
        assert.equal(options.headers["user-agent"], "CodeSense/0.1");
        return { ok: true, status: 200, json: async () => remote };
    };
    pool.query = async (sql, params) => {
        assert.match(sql, /INSERT INTO repositories/);
        assert.equal(params[1], USER_ID);
        assert.match(sql, /is_private/);
        assert.equal(params[3], "octocat");
        assert.equal(params[9], false);
        return { rows: [repositoryRow()], rowCount: 1 };
    };
    const response = await callRoute("post", "/", {
        body: { url: "https://github.com/octocat/Hello-World.git" },
        user: { id: USER_ID }
    });
    assert.equal(response.statusCode, 201);
    assert.equal(response.body.fullName, "octocat/Hello-World");
    assert.equal(response.body.defaultBranch, "main");
    assert.equal(response.body.isPrivate, false);
});

test("POST / reports GitHub repository not found", async () => {
    let queryCount = 0;
    globalThis.fetch = async () => ({ ok: false, status: 404 });
    pool.query = async () => { queryCount += 1; return { rows: [], rowCount: 0 }; };
    const response = await callRoute("post", "/", {
        body: { url: "https://github.com/octocat/missing" }, user: { id: USER_ID }
    });
    assert.equal(response.statusCode, 404);
    assert.equal(response.body.error.code, "REPOSITORY_NOT_FOUND");
    assert.equal(queryCount, 1);
});

test("GET / lists only the authenticated user's saved repositories", async () => {
    pool.query = async (_sql, params) => {
        assert.deepEqual(params, [USER_ID, 20, 0]);
        return { rows: [repositoryRow()], rowCount: 1 };
    };
    const response = await callRoute("get", "/", { query: {}, user: { id: USER_ID } });
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.repositories.length, 1);
    assert.equal(response.body.repositories[0].fullName, "octocat/Hello-World");
});

test("GET /:id returns 404 when the repository is not owned by the user", async () => {
    pool.query = async (_sql, params) => {
        assert.deepEqual(params, [REPOSITORY_ID, USER_ID]);
        return { rows: [], rowCount: 0 };
    };
    const response = await callRoute("get", "/:id", { params: { id: REPOSITORY_ID }, user: { id: USER_ID } });
    assert.equal(response.statusCode, 404);
    assert.equal(response.body.error.code, "REPOSITORY_NOT_FOUND");
});
test("POST / adds a private repository after authenticating with the connected GitHub token", async () => {
    const originalKey = process.env.GITHUB_TOKEN_ENCRYPTION_KEY;
    process.env.GITHUB_TOKEN_ENCRYPTION_KEY = "22".repeat(32);
    const { encryptToken } = require("../lib/githubTokenCrypto");
    const encrypted = encryptToken("private-test-token");
    let fetchCount = 0;
    globalThis.fetch = async (_url, options) => {
        fetchCount += 1;
        if (fetchCount === 1) return { ok: false, status: 404 };
        assert.equal(options.headers.authorization, "Bearer private-test-token");
        return { ok: true, status: 200, json: async () => ({
            id: 78, owner: { login: "student" }, name: "private-repo", full_name: "student/private-repo",
            html_url: "https://github.com/student/private-repo", private: true, default_branch: "main", description: null
        }) };
    };
    pool.query = async (sql, params) => {
        if (sql.includes("github_accounts")) return { rows: [{ token_ciphertext: encrypted.ciphertext, token_iv: encrypted.iv, token_tag: encrypted.tag }], rowCount: 1 };
        assert.match(sql, /is_private/);
        assert.equal(params[9], true);
        return { rows: [repositoryRow({ is_private: true, full_name: "student/private-repo" })], rowCount: 1 };
    };
    try {
        const response = await callRoute("post", "/", { body: { url: "https://github.com/student/private-repo" }, user: { id: USER_ID } });
        assert.equal(response.statusCode, 201);
        assert.equal(response.body.isPrivate, true);
        assert.equal(fetchCount, 2);
    } finally {
        if (originalKey === undefined) delete process.env.GITHUB_TOKEN_ENCRYPTION_KEY;
        else process.env.GITHUB_TOKEN_ENCRYPTION_KEY = originalKey;
    }
});