const assert = require("node:assert/strict");
const test = require("node:test");
const pool = require("../config/db");
const createHandler = require("../routes/repositoryReviews");

const USER_ID = "d6e6e2ba-f0d4-490d-b9c5-9a0b2d4f2141";
const REPOSITORY_ID = "9aa7c4ef-1c89-4e12-aec2-b9981ad87a4e";
const REVIEW_ID = "2f7e3b68-9c4c-43e4-8590-87406e15c41a";
const originalQuery = pool.query;
const originalFetch = globalThis.fetch;
test.after(() => {
    pool.query = originalQuery;
    globalThis.fetch = originalFetch;
});

function makeResponse(status, payload) {
    return {
        status,
        ok: status >= 200 && status < 300,
        async json() { return payload; },
        async text() { return payload; }
    };
}

async function callHandler(req) {
    const res = {
        statusCode: 200,
        body: undefined,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
    let nextError;
    await createHandler({ pool })(req, res, (error) => { nextError = error; });
    if (nextError) throw nextError;
    return res;
}

test("repository review reads bounded source files and stores Gemini findings", async () => {
    const calls = [];
    pool.query = async (sql, params) => {
        calls.push({ sql, params });
        if (calls.length === 1) return { rows: [{ id: REPOSITORY_ID, owner: "octocat", name: "Hello-World", default_branch: "master" }], rowCount: 1 };
        if (calls.length === 2) {
            assert.match(sql, /INSERT INTO reviews/);
            assert.equal(params[1], USER_ID);
            assert.equal(params[2], REPOSITORY_ID);
            assert.equal(params[3], 1);
            assert.match(params[4], /### FILE: src\/add\.js/);
            return { rows: [{ id: REVIEW_ID }], rowCount: 1 };
        }
        assert.match(sql, /status = 'COMPLETED'/);
        return { rows: [{
            id: REVIEW_ID,
            repository_id: REPOSITORY_ID,
            files_analyzed: 1,
            language: "mixed",
            status: "COMPLETED",
            issues: [{ type: "BUG", severity: "LOW", line: 2, filePath: "src/add.js", description: "Potential issue", suggestion: "Check input." }],
            summary: "One file reviewed.",
            complexity: [{ filePath: "src/add.js", linesOfCode: 1, cyclomaticComplexity: 1, level: "LOW" }],
            test_cases: [{ framework: "node:test", purpose: "Add values", code: "assert.equal(add(1, 2), 3);", filePath: "src/add.js" }],
            testCases: [{ framework: "node:test", purpose: "Add values", code: "assert.equal(add(1, 2), 3);", filePath: "src/add.js" }],
            created_at: "2026-12-23T19:00:00.000Z",
            updated_at: "2026-12-23T19:00:05.000Z"
        }], rowCount: 1 };
    };
    globalThis.fetch = async (url, options) => {
        if (url.includes("/git/trees/")) {
            return makeResponse(200, { truncated: false, tree: [{ type: "blob", mode: "100644", path: "src/add.js", size: 28 }] });
        }
        if (url.startsWith("https://raw.githubusercontent.com/")) {
            assert.equal(options.headers.accept, "text/plain");
            return makeResponse(200, "function add(a,b) { return a+b; }");
        }
        if (url.endsWith("/analyze")) {
            const body = JSON.parse(options.body);
            assert.equal(body.language, "mixed");
            assert.equal(body.files[0].path, "src/add.js");
            assert.match(body.files[0].code, /function add/);
            return makeResponse(200, {
                status: "COMPLETED",
                issues: [{ type: "BUG", severity: "LOW", line: 2, filePath: "src/add.js", description: "Potential issue", suggestion: "Check input." }],
                summary: "One file reviewed."
            });
        }
        assert.fail(`Unexpected URL ${url}`);
    };

    const response = await callHandler({ params: { repositoryId: REPOSITORY_ID }, user: { id: USER_ID } });
    assert.equal(response.statusCode, 201);
    assert.equal(response.body.repositoryId, REPOSITORY_ID);
    assert.equal(response.body.filesAnalyzed, 1);
    assert.equal(response.body.issues[0].filePath, "src/add.js");
    assert.equal(response.body.complexity[0].level, "LOW");
    assert.equal(response.body.testCases[0].framework, "node:test");
});

test("repository review rejects missing repositories", async () => {
    pool.query = async () => ({ rows: [], rowCount: 0 });
    let fetchCalled = false;
    globalThis.fetch = async () => { fetchCalled = true; throw new Error("Should not call GitHub"); };
    const response = await callHandler({ params: { repositoryId: REPOSITORY_ID }, user: { id: USER_ID } });
    assert.equal(response.statusCode, 404);
    assert.equal(response.body.error.code, "REPOSITORY_NOT_FOUND");
    assert.equal(fetchCalled, false);
});
test("private repository review sends the encrypted GitHub token only to GitHub", async () => {
    const originalKey = process.env.GITHUB_TOKEN_ENCRYPTION_KEY;
    process.env.GITHUB_TOKEN_ENCRYPTION_KEY = "33".repeat(32);
    const { encryptToken } = require("../lib/githubTokenCrypto");
    const encrypted = encryptToken("private-review-token");
    const calls = [];
    pool.query = async (sql, params) => {
        calls.push({ sql, params });
        if (calls.length === 1) return { rows: [{ id: REPOSITORY_ID, owner: "student", name: "private-repo", default_branch: "main", is_private: true }], rowCount: 1 };
        if (sql.includes("github_accounts")) return { rows: [{ token_ciphertext: encrypted.ciphertext, token_iv: encrypted.iv, token_tag: encrypted.tag }], rowCount: 1 };
        if (sql.includes("INSERT INTO reviews")) return { rows: [{ id: REVIEW_ID }], rowCount: 1 };
        assert.match(sql, /status = 'COMPLETED'/);
        return { rows: [{
            id: REVIEW_ID, repository_id: REPOSITORY_ID, files_analyzed: 1, language: "mixed", status: "COMPLETED",
            issues: [], summary: "Private source reviewed.", complexity: [], test_cases: [],
            created_at: "2026-12-23T19:00:00.000Z", updated_at: "2026-12-23T19:00:05.000Z"
        }], rowCount: 1 };
    };
    globalThis.fetch = async (url, options) => {
        if (url.includes("/git/trees/")) {
            assert.equal(options.headers.authorization, "Bearer private-review-token");
            return makeResponse(200, { truncated: false, tree: [{ type: "blob", mode: "100644", path: "src/private.js", size: 12 }] });
        }
        if (url.startsWith("https://raw.githubusercontent.com/")) {
            assert.equal(options.headers.authorization, "Bearer private-review-token");
            return makeResponse(200, "const x = 1;");
        }
        if (url.endsWith("/analyze")) {
            assert.equal(options.headers.authorization, undefined);
            return makeResponse(200, { status: "COMPLETED", issues: [], summary: "Private source reviewed.", complexity: [], testCases: [] });
        }
        assert.fail(`Unexpected URL ${url}`);
    };
    try {
        const response = await callHandler({ params: { repositoryId: REPOSITORY_ID }, user: { id: USER_ID } });
        assert.equal(response.statusCode, 201);
        assert.equal(response.body.summary, "Private source reviewed.");
    } finally {
        if (originalKey === undefined) delete process.env.GITHUB_TOKEN_ENCRYPTION_KEY;
        else process.env.GITHUB_TOKEN_ENCRYPTION_KEY = originalKey;
    }
});
