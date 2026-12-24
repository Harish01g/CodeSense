function createCorsOptions(frontendUrl = process.env.FRONTEND_URL) {
    const origins = frontendUrl
        ? new Set([new URL(frontendUrl).origin])
        : new Set(["http://localhost:5173", "http://127.0.0.1:5173"]);
    return {
        origin(origin, callback) {
            callback(null, !origin || origins.has(origin));
        }
    };
}

module.exports = createCorsOptions;
