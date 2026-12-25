
const express = require("express");
const path = require("node:path");
const cors = require("cors");
const createCorsOptions = require("./config/cors");
const createRateLimiter = require("./middleware/rateLimit");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const pool = require("./config/db");
const reviewsRouter = require("./routes/reviews");
const repositoriesRouter = require("./routes/repositories");
const createRepositoryReviewHandler = require("./routes/repositoryReviews");
const createAuthRouter = require("./routes/auth");
const createProfileRouter = require("./routes/profile");
const createGitHubOAuthRouter = require("./routes/githubOAuth");
const createRequireAuth = require("./middleware/auth");

const app = express();

app.use(cors(createCorsOptions()));
app.use(express.json({ limit: "256kb" }));

app.get("/healthz", async (req, res) => {
    try {
        await pool.query("SELECT 1");
        return res.json({ status: "ok" });
    } catch {
        return res.status(503).json({ status: "unavailable" });
    }
});

app.get("/", (req, res) => {
    res.json({
        message: "Welcome to CodeSense API!",
        status: "Running"
    });
});

// Test PostgreSQL connection
app.get("/db-check", async (req, res) => {
    try {
        const result = await pool.query("SELECT NOW()");
        res.json({
            message: "PostgreSQL connected successfully!",
            time: result.rows[0].now
        });
    } catch (error) {
        console.error(error.message);
        res.status(500).json({
            message: "Database connection failed"
        });
    }
});

const windowMs = 15 * 60 * 1000;
const authLimit = createRateLimiter({ limit: 30, windowMs });
const reviewLimit = createRateLimiter({ limit: 20, windowMs, key: (req) => req.user.id });
const passwordLimit = createRateLimiter({ limit: 10, windowMs, key: (req) => req.user.id });
const postOnly = (limit) => (req, res, next) => req.method === "POST" ? limit(req, res, next) : next();

app.use("/api/auth", authLimit, createAuthRouter({ pool }));
app.use("/api/profile", createRequireAuth(), postOnly(passwordLimit), createProfileRouter({ pool }));
app.use("/api/github", createGitHubOAuthRouter({ pool, requireAuth: createRequireAuth() }));
app.use("/api/reviews", createRequireAuth(), postOnly(reviewLimit), reviewsRouter);
app.use("/api/repositories", createRequireAuth(), repositoriesRouter);
app.post("/api/repositories/:repositoryId/reviews", createRequireAuth(), reviewLimit, createRepositoryReviewHandler({ pool }));

// Keep malformed JSON and unexpected errors in the same JSON response shape.
app.use((error, req, res, next) => {
    if (error.type === "entity.too.large") {
        return res.status(413).json({ error: { code: "REQUEST_TOO_LARGE", message: "Request body exceeds the 256 KB limit." } });
    }
    if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
        return res.status(400).json({ error: { code: "INVALID_JSON", message: "Request body must contain valid JSON." } });
    }
    console.error("Unhandled API error:", error.message);
    return res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "An unexpected server error occurred." } });
});

const PORT = process.env.PORT || 5000;

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`CodeSense server running on port ${PORT}`);
        const jwtSecret = process.env.JWT_SECRET;
        const authReady = typeof jwtSecret === "string" && Buffer.byteLength(jwtSecret, "utf8") >= 32;
        console.log(`JWT authentication: ${authReady ? "configured" : "JWT_SECRET missing or too short"}`);
    });
}

module.exports = app;
