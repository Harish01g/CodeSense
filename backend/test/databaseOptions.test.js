const test = require("node:test");
const assert = require("node:assert/strict");

test("hosted database connections keep TLS certificate verification enabled", async () => {
    const previous = process.env.DATABASE_URL;
    process.env.DATABASE_URL = "postgresql://example.invalid/codesense?sslmode=require";
    try {
        const pool = require("../config/db");
        assert.equal(pool.options.ssl.rejectUnauthorized, true);
        assert.equal(new URL(pool.options.connectionString).searchParams.has("sslmode"), false);
        await pool.end();
    } finally {
        if (previous === undefined) delete process.env.DATABASE_URL;
        else process.env.DATABASE_URL = previous;
    }
});
