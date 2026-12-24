const assert = require("node:assert/strict");
const test = require("node:test");
const pool = require("../config/db");
const router = require("../routes/reviews");
const handler = router.stack.find((layer) => layer.route?.path === "/" && layer.route.methods.get).route.stack[0].handle;
const originalQuery = pool.query;
test.after(() => { pool.query = originalQuery; });

async function call(query) {
    const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
    let error;
    await handler({ query, user: { id: "user-1" } }, res, (err) => { error = err; });
    if (error) throw error;
    return res;
}

test("history filters use parameters and retain ownership", async () => {
    pool.query = async (sql, params) => {
        assert.match(sql, /user_id = \$1/);
        assert.match(sql, /status = \$5/);
        assert.match(sql, /LOWER\(\$4\)/);
        assert.deepEqual(params, ["user-1", 20, 0, "java", "FAILED"]);
        return { rows: [] };
    };
    assert.equal((await call({ q: " java ", status: "FAILED" })).statusCode, 200);
});

test("history rejects invalid filters", async () => {
    pool.query = async () => { throw Error("Unexpected query"); };
    assert.equal((await call({ status: "UNKNOWN" })).statusCode, 400);
    assert.equal((await call({ q: ["java"] })).statusCode, 400);
});
