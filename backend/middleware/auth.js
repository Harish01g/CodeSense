const jwt = require("jsonwebtoken");

function createRequireAuth() {
    return (req, res, next) => {
        const secret = process.env.JWT_SECRET;
        if (typeof secret !== "string" || Buffer.byteLength(secret, "utf8") < 32) {
            return res.status(503).json({
                error: {
                    code: "AUTH_NOT_CONFIGURED",
                    message: "Authentication is not configured. Set a JWT_SECRET of at least 32 characters."
                }
            });
        }

        const authorization = req.get ? req.get("authorization") : req.headers?.authorization;
        const match = typeof authorization === "string" ? authorization.match(/^Bearer\s+(.+)$/i) : null;
        if (!match) {
            return res.status(401).json({ error: { code: "AUTH_REQUIRED", message: "A Bearer token is required." } });
        }
        try {
            const payload = jwt.verify(match[1], secret, { algorithms: ["HS256"], issuer: "codesense" });
            if (!payload || typeof payload !== "object" || typeof payload.sub !== "string" || typeof payload.email !== "string") {
                return res.status(401).json({ error: { code: "INVALID_TOKEN", message: "The access token is invalid or expired." } });
            }
            req.user = { id: payload.sub, email: payload.email };
            return next();
        } catch {
            return res.status(401).json({ error: { code: "INVALID_TOKEN", message: "The access token is invalid or expired." } });
        }
    };
}

module.exports = createRequireAuth;