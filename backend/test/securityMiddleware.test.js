const assert = require("node:assert/strict");
const test = require("node:test");
const createRateLimiter = require("../middleware/rateLimit");
const createCorsOptions = require("../config/cors");

test("rate limiter blocks repeated requests and resets after the window", () => {
    let time = 0;
    const limit = createRateLimiter({ limit: 2, windowMs: 1000, now: () => time });
    const res = {
        code: 200, headers: {},
        set(name, value) { this.headers[name] = value; return this; },
        status(code) { this.code = code; return this; },
        json(body) { this.body = body; return this; }
    };
    let allowed = 0;
    const run = (ip) => limit({ ip }, res, () => allowed++);
    run("a"); run("a"); run("a");
    assert.equal(allowed, 2);
    assert.equal(res.code, 429);
    assert.equal(res.headers["Retry-After"], "1");
    run("b");
    time = 1000;
    run("a");
    assert.equal(allowed, 4);
});

test("rate limiter bounds memory for new identities", () => {
    const limit = createRateLimiter({ limit: 1, windowMs: 1000, now: () => 0, maxKeys: 1 });
    const res = { set() { return this; }, status(code) { this.code = code; return this; }, json() { return this; } };
    limit({ ip: "a" }, res, () => {});
    limit({ ip: "b" }, res, () => assert.fail("Expected limit"));
    assert.equal(res.code, 429);
});

test("CORS allows alternate loopback ports only in development", () => {
    const { origin } = createCorsOptions("http://localhost:5173", { allowLocal: true });
    const accepts = (value) => {
        let allowed;
        origin(value, (error, result) => { assert.ifError(error); allowed = result; });
        return allowed;
    };
    assert.equal(accepts("http://localhost:5174"), true);
    assert.equal(accepts("http://127.0.0.1:5174"), true);
    assert.equal(accepts("http://localhost.evil.example:5174"), false);
    assert.equal(accepts("https://untrusted.example"), false);
});

test("production CORS has no localhost fallback", () => {
    const { origin } = createCorsOptions(null, { allowLocal: false });
    origin("http://localhost:5173", (error, allowed) => {
        assert.ifError(error);
        assert.equal(allowed, false);
    });
});

test("CORS allows configured origins and non-browser clients", () => {
    const { origin } = createCorsOptions("https://codesense.example/settings", { allowLocal: false });
    const accepts = (value) => {
        let allowed;
        origin(value, (error, result) => { assert.ifError(error); allowed = result; });
        return allowed;
    };
    assert.equal(accepts("https://codesense.example"), true);
    assert.equal(accepts("https://untrusted.example"), false);
    assert.equal(accepts(undefined), true);
    assert.equal(accepts("http://localhost:5174"), false);
});
