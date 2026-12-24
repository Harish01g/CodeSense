const assert = require("node:assert/strict");
const test = require("node:test");
const pool = require("../config/db");
const router = require("../routes/reviews");

const REVIEW_ID = "2f7e3b68-9c4c-43e4-8590-87406e15c41a";
const USER_ID = "d6e6e2ba-f0d4-490d-b9c5-9a0b2d4f2141";
const originalQuery = pool.query;
const originalFetch = globalThis.fetch;

test.after(() => {
    pool.query = originalQuery;
    globalThis.fetch = originalFetch;
});

function reviewRow(overrides = {}) {
    return {
        id: REVIEW_ID,
        language: "javascript",
        status: "PENDING",
        issues: [],
        summary: "Review is queued for analysis.",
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

test("POST / validates input without calling the database", async () => {
    let queryCount = 0;
    pool.query = async () => { queryCount += 1; throw new Error("Database should not be called"); };
    const response = await callRoute("post", "/", { body: { language: " ", code: "" } });
    assert.equal(response.statusCode, 400);
    assert.equal(response.body.error.code, "VALIDATION_ERROR");
    assert.equal(queryCount, 0);
});

test("POST / stores completed Gemini findings", async () => {
    const findings = [{ type: "BUG", severity: "HIGH", line: 3, description: "Possible issue", suggestion: "Check the value." }];
    let queryCount = 0;
    pool.query = async (sql) => {
        queryCount += 1;
        if (queryCount === 1) {
            assert.match(sql, /INSERT INTO reviews/);
            return { rows: [reviewRow()], rowCount: 1 };
        }
        assert.match(sql, /status = 'COMPLETED'/);
        return { rows: [reviewRow({ status: "COMPLETED", issues: findings, summary: "One issue found." })], rowCount: 1 };
    };
    globalThis.fetch = async (url, options) => {
        assert.match(url, /\/analyze$/);
        assert.equal(JSON.parse(options.body).language, "javascript");
        return { ok: true, json: async () => ({ status: "COMPLETED", issues: findings, summary: "One issue found." }) };
    };
    const response = await callRoute("post", "/", { body: { language: "JavaScript", code: "let value = 1;" }, user: { id: USER_ID } });
    assert.equal(response.statusCode, 201);
    assert.equal(response.body.status, "COMPLETED");
    assert.equal(response.body.issuesFound, 1);
    assert.equal(queryCount, 2);
});

test("POST / marks a review failed when the AI service is unavailable", async () => {
    const queries = [];
    pool.query = async (sql) => {
        queries.push(sql);
        return { rows: [reviewRow(queries.length === 2 ? { status: "FAILED" } : {})], rowCount: 1 };
    };
    globalThis.fetch = async () => { throw new Error("service unavailable"); };
    const response = await callRoute("post", "/", { body: { language: "javascript", code: "const x = 1;" }, user: { id: USER_ID } });
    assert.equal(response.statusCode, 502);
    assert.equal(response.body.error.code, "ANALYSIS_FAILED");
    assert.equal(response.body.error.details.reviewId, REVIEW_ID);
    assert.match(queries[1], /status = 'FAILED'/);
});

test("GET / returns paginated review history", async () => {
    pool.query = async (_sql, params) => {
        assert.deepEqual(params, [USER_ID, 10, 5]);
        return { rows: [reviewRow({ status: "COMPLETED" })], rowCount: 1 };
    };
    const response = await callRoute("get", "/", { query: { limit: "10", offset: "5" }, user: { id: USER_ID } });
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.reviews.length, 1);
    assert.equal(response.body.limit, 10);
});

test("GET /:id returns 404 for an unknown review", async () => {
    let queryCount = 0;
    pool.query = async () => { queryCount += 1; return { rows: [], rowCount: 0 }; };
    const response = await callRoute("get", "/:id", { params: { id: REVIEW_ID }, user: { id: USER_ID } });
    assert.equal(response.statusCode, 404);
    assert.equal(response.body.error.code, "REVIEW_NOT_FOUND");
    assert.equal(queryCount, 1);
});