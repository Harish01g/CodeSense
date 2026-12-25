function aiEngineRequestOptions(body, signal) {
    const headers = { "content-type": "application/json" };
    if (process.env.AI_ENGINE_TOKEN) {
        headers["X-CodeSense-Engine-Token"] = process.env.AI_ENGINE_TOKEN;
    }
    return { method: "POST", headers, body: JSON.stringify(body), signal };
}

function aiEngineTimeoutMs() {
    const configured = Number(process.env.AI_ENGINE_TIMEOUT_MS);
    return Number.isInteger(configured) && configured >= 1000 && configured <= 300000 ? configured : 70000;
}

module.exports = { aiEngineRequestOptions, aiEngineTimeoutMs };
