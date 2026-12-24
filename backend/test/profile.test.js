const assert = require("node:assert/strict");
const test = require("node:test");
const bcrypt = require("bcryptjs");
const createProfileRouter = require("../routes/profile");

const userId = "d6e6e2ba-f0d4-490d-b9c5-9a0b2d4f2141";
const row = { id: userId, email: "dev@example.com", display_name: "Dev", created_at: "2026-12-24" };

async function call(pool, method, path, body) {
    const router = createProfileRouter({ pool });
    const route = router.stack.find((layer) => layer.route?.path === path && layer.route.methods[method]);
    assert.ok(route);
    const res = {
        statusCode: 200,
        status(code) { this.statusCode = code; return this; },
        json(value) { this.body = value; return this; }
    };
    let error;
    await route.route.stack[0].handle({ user: { id: userId }, body }, res, (err) => { error = err; });
    if (error) throw error;
    return res;
}

test("profile reads only the authenticated user and omits password hashes", async () => {
    const res = await call({ query: async (sql, params) => {
        assert.match(sql, /WHERE id = \$1/);
        assert.deepEqual(params, [userId]);
        return { rows: [{ ...row, password_hash: "private" }] };
    } }, "get", "/");
    assert.equal(res.body.displayName, "Dev");
    assert.equal(res.body.password_hash, undefined);
});

test("profile validates and saves a trimmed name or clears it", async () => {
    const pool = { query: async (_sql, params) => {
        assert.deepEqual(params, [userId, "Developer"]);
        return { rows: [{ ...row, display_name: params[1] }] };
    } };
    assert.equal((await call(pool, "patch", "/", { displayName: " Developer " })).body.displayName, "Developer");
    const invalid = await call(pool, "patch", "/", { displayName: "x".repeat(81) });
    assert.equal(invalid.statusCode, 400);
    const cleared = await call({ query: async (_sql, params) => {
        assert.deepEqual(params, [userId, null]);
        return { rows: [{ ...row, display_name: null }] };
    } }, "patch", "/", { displayName: null });
    assert.equal(cleared.body.displayName, null);
});

test("password change verifies the current password and stores a hash", async () => {
    const oldHash = await bcrypt.hash("current-password", 4);
    let calls = 0;
    const pool = { query: async (sql, params) => {
        calls++;
        if (calls === 1) return { rows: [{ password_hash: oldHash }] };
        assert.match(sql, /AND password_hash = \$3/);
        assert.equal(params[0], userId);
        assert.equal(params[2], oldHash);
        assert.notEqual(params[1], "new-password-123");
        assert.ok(await bcrypt.compare("new-password-123", params[1]));
        return { rowCount: 1 };
    } };
    const res = await call(pool, "post", "/password", { currentPassword: "current-password", newPassword: "new-password-123" });
    assert.equal(res.statusCode, 200);
    assert.equal(calls, 2);
    const invalid = await call({ query: async () => ({ rows: [{ password_hash: oldHash }] }) }, "post", "/password",
        { currentPassword: "wrong-password", newPassword: "new-password-123" });
    assert.equal(invalid.body.error.code, "INVALID_CURRENT_PASSWORD");
});
