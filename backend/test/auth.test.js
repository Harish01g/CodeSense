const assert = require("node:assert/strict");
const test = require("node:test");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const createAuthRouter = require("../routes/auth");
const createRequireAuth = require("../middleware/auth");

const SECRET = "test-only-secret-with-at-least-32-characters";
const USER_ID = "d6e6e2ba-f0d4-490d-b9c5-9a0b2d4f2141";
const originalSecret = process.env.JWT_SECRET;
process.env.JWT_SECRET = SECRET;
test.after(() => {
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
});

function findHandler(router, method, path) {
    const layer = router.stack.find((item) => item.route?.path === path && item.route.methods[method]);
    assert.ok(layer, `Expected ${method.toUpperCase()} ${path} route`);
    return layer.route.stack.at(-1).handle;
}

async function callRoute(router, method, path, body) {
    const response = {
        statusCode: 200,
        body: undefined,
        status(code) { this.statusCode = code; return this; },
        json(value) { this.body = value; return this; }
    };
    let nextError;
    await findHandler(router, method, path)({ body }, response, (error) => { nextError = error; });
    if (nextError) throw nextError;
    return response;
}

function makeClient(queryImpl) {
    const calls = [];
    return {
        calls,
        async query(sql, params) {
            calls.push({ sql, params });
            return queryImpl(sql, params, calls.length);
        },
        release() {}
    };
}

test("POST /register creates an account and returns a signed token", async () => {
    const client = makeClient(async (sql, params) => {
        if (sql.includes("INSERT INTO users")) {
            assert.equal(params[1], "student@example.com");
            assert.notEqual(params[2], "correct horse battery staple");
            assert.equal(await bcrypt.compare("correct horse battery staple", params[2]), true);
            return { rows: [{ id: USER_ID, email: params[1], created_at: "2026-12-23T12:00:00.000Z" }], rowCount: 1 };
        }
        return { rows: [], rowCount: 1 };
    });
    const pool = { connect: async () => client };
    const response = await callRoute(createAuthRouter({ pool }), "post", "/register", {
        email: " Student@Example.com ",
        password: "correct horse battery staple"
    });
    assert.equal(response.statusCode, 201);
    assert.equal(response.body.user.email, "student@example.com");
    const payload = jwt.verify(response.body.token, SECRET, { algorithms: ["HS256"], issuer: "codesense" });
    assert.equal(payload.sub, USER_ID);
    assert.ok(client.calls.some((call) => call.sql.includes("user_id = $1 WHERE user_id IS NULL")));
});

test("POST /register returns 409 for a duplicate email", async () => {
    const client = makeClient(async (sql) => {
        if (sql.includes("INSERT INTO users")) throw Object.assign(new Error("duplicate"), { code: "23505" });
        return { rows: [], rowCount: 0 };
    });
    const response = await callRoute(createAuthRouter({ pool: { connect: async () => client } }), "post", "/register", {
        email: "student@example.com",
        password: "correct horse battery staple"
    });
    assert.equal(response.statusCode, 409);
    assert.equal(response.body.error.code, "EMAIL_IN_USE");
});

test("POST /login rejects an incorrect password", async () => {
    const passwordHash = await bcrypt.hash("correct horse battery staple", 4);
    const pool = { query: async () => ({ rows: [{ id: USER_ID, email: "student@example.com", password_hash: passwordHash }], rowCount: 1 }) };
    const response = await callRoute(createAuthRouter({ pool }), "post", "/login", {
        email: "student@example.com",
        password: "not the password"
    });
    assert.equal(response.statusCode, 401);
    assert.equal(response.body.error.code, "INVALID_CREDENTIALS");
});

test("auth middleware rejects missing and invalid tokens", () => {
    const middleware = createRequireAuth();
    const makeResponse = () => ({
        statusCode: 200,
        body: undefined,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    });
    const missingResponse = makeResponse();
    middleware({ headers: {} }, missingResponse, () => assert.fail("next should not run"));
    assert.equal(missingResponse.statusCode, 401);
    const invalidResponse = makeResponse();
    middleware({ headers: { authorization: "Bearer invalid" } }, invalidResponse, () => assert.fail("next should not run"));
    assert.equal(invalidResponse.statusCode, 401);
});

test("auth middleware attaches the verified user", () => {
    const token = jwt.sign({ email: "student@example.com" }, SECRET, {
        algorithm: "HS256", subject: USER_ID, issuer: "codesense", expiresIn: "1m"
    });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = { status() { return this; }, json() { return this; } };
    let calledNext = false;
    createRequireAuth()(req, res, () => { calledNext = true; });
    assert.equal(calledNext, true);
    assert.deepEqual(req.user, { id: USER_ID, email: "student@example.com" });
});