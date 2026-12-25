const test = require("node:test");
const assert = require("node:assert/strict");
const { aiEngineRequestOptions, aiEngineTimeoutMs } = require("../lib/aiEngine");

test("AI requests include the shared token when configured", () => {
    const previous = process.env.AI_ENGINE_TOKEN;
    try {
        process.env.AI_ENGINE_TOKEN = "test-only-token";
        const signal = new AbortController().signal;
        const options = aiEngineRequestOptions({ language: "java", code: "class Main {}" }, signal);
        assert.equal(options.headers["X-CodeSense-Engine-Token"], "test-only-token");
        assert.equal(options.signal, signal);
        assert.equal(JSON.parse(options.body).language, "java");
        delete process.env.AI_ENGINE_TOKEN;
        assert.equal(aiEngineRequestOptions({}).headers["X-CodeSense-Engine-Token"], undefined);
    } finally {
        if (previous === undefined) delete process.env.AI_ENGINE_TOKEN;
        else process.env.AI_ENGINE_TOKEN = previous;
    }
});

test("AI timeout uses a bounded configured value", () => {
    const previous = process.env.AI_ENGINE_TIMEOUT_MS;
    try {
        process.env.AI_ENGINE_TIMEOUT_MS = "180000";
        assert.equal(aiEngineTimeoutMs(), 180000);
        process.env.AI_ENGINE_TIMEOUT_MS = "-1";
        assert.equal(aiEngineTimeoutMs(), 70000);
    } finally {
        if (previous === undefined) delete process.env.AI_ENGINE_TIMEOUT_MS;
        else process.env.AI_ENGINE_TIMEOUT_MS = previous;
    }
});
