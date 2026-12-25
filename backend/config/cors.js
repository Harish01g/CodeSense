function createCorsOptions(frontendUrl = process.env.FRONTEND_URL, { allowLocal = process.env.NODE_ENV !== "production" } = {}) {
    const origins = frontendUrl
        ? new Set([new URL(frontendUrl).origin])
        : new Set(allowLocal ? ["http://localhost:5173", "http://127.0.0.1:5173"] : []);

    function isLocalDevelopmentOrigin(origin) {
        if (!allowLocal) return false;
        try {
            const url = new URL(origin);
            return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
        } catch {
            return false;
        }
    }

    return {
        origin(origin, callback) {
            callback(null, !origin || origins.has(origin) || isLocalDevelopmentOrigin(origin));
        }
    };
}

module.exports = createCorsOptions;
