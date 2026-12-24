const express = require("express");
const { randomUUID } = require("node:crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const PASSWORD_ROUNDS = 12;
const TOKEN_TTL_SECONDS = 60 * 60;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getJwtSecret() {
    const secret = process.env.JWT_SECRET;
    return typeof secret === "string" && Buffer.byteLength(secret, "utf8") >= 32 ? secret : null;
}

function createToken(user, secret) {
    return jwt.sign(
        { email: user.email },
        secret,
        { algorithm: "HS256", subject: user.id, issuer: "codesense", expiresIn: TOKEN_TTL_SECONDS }
    );
}

function authUnavailable(res) {
    return res.status(503).json({
        error: {
            code: "AUTH_NOT_CONFIGURED",
            message: "Authentication is not configured. Set a JWT_SECRET of at least 32 characters."
        }
    });
}

function createAuthRouter({ pool }) {
    const router = express.Router();

    router.post("/register", async (req, res, next) => {
        const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
        const password = req.body?.password;
        const errors = {};
        if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
            errors.email = "Provide a valid email address of at most 254 characters.";
        }
        if (typeof password !== "string" || password.length < 12) {
            errors.password = "Password must contain at least 12 characters.";
        } else if (Buffer.byteLength(password, "utf8") > 72) {
            errors.password = "Password must be at most 72 UTF-8 bytes.";
        }
        if (Object.keys(errors).length > 0) {
            return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Registration details are invalid.", details: errors } });
        }

        const secret = getJwtSecret();
        if (!secret) return authUnavailable(res);

        let client;
        let transactionStarted = false;
        try {
            const passwordHash = await bcrypt.hash(password, PASSWORD_ROUNDS);
            client = await pool.connect();
            await client.query("BEGIN");
            transactionStarted = true;
            const userId = randomUUID();
            let result;
            try {
                result = await client.query(
                    `INSERT INTO users (id, email, password_hash)
                     VALUES ($1, $2, $3)
                     RETURNING id, email, created_at`,
                    [userId, email, passwordHash]
                );
            } catch (error) {
                if (error.code === "23505") {
                    await client.query("ROLLBACK");
                    transactionStarted = false;
                    return res.status(409).json({ error: { code: "EMAIL_IN_USE", message: "An account with this email already exists." } });
                }
                throw error;
            }

            // Reviews created before authentication belong to the first local account.
            await client.query("UPDATE reviews SET user_id = $1 WHERE user_id IS NULL", [userId]);
            await client.query("COMMIT");
            transactionStarted = false;

            const user = result.rows[0];
            return res.status(201).json({
                user: { userId: user.id, email: user.email, createdAt: user.created_at },
                token: createToken(user, secret),
                tokenType: "Bearer",
                expiresIn: TOKEN_TTL_SECONDS
            });
        } catch (error) {
            if (client && transactionStarted) {
                try { await client.query("ROLLBACK"); } catch { /* keep the original failure */ }
            }
            return next(error);
        } finally {
            client?.release();
        }
    });

    router.post("/login", async (req, res, next) => {
        const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
        const password = req.body?.password;
        if (!EMAIL_PATTERN.test(email) || typeof password !== "string" || password.length === 0 || Buffer.byteLength(password, "utf8") > 72) {
            return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Email or password is invalid." } });
        }

        const secret = getJwtSecret();
        if (!secret) return authUnavailable(res);

        try {
            const result = await pool.query(
                "SELECT id, email, password_hash, created_at FROM users WHERE email = $1",
                [email]
            );
            const user = result.rows[0];
            if (!user || !(await bcrypt.compare(password, user.password_hash))) {
                return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect." } });
            }
            return res.json({
                user: { userId: user.id, email: user.email, createdAt: user.created_at },
                token: createToken(user, secret),
                tokenType: "Bearer",
                expiresIn: TOKEN_TTL_SECONDS
            });
        } catch (error) {
            return next(error);
        }
    });

    return router;
}

module.exports = createAuthRouter;