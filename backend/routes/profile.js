const express = require("express");
const bcrypt = require("bcryptjs");

function publicProfile(row) {
    return {
        userId: row.id,
        email: row.email,
        displayName: row.display_name ?? null,
        createdAt: row.created_at
    };
}

function createProfileRouter({ pool }) {
    const router = express.Router();

    router.get("/", async (req, res, next) => {
        try {
            const result = await pool.query(
                "SELECT id, email, display_name, created_at FROM users WHERE id = $1",
                [req.user.id]
            );
            if (!result.rows[0]) return res.status(404).json({ error: { code: "PROFILE_NOT_FOUND", message: "Profile was not found." } });
            return res.json(publicProfile(result.rows[0]));
        } catch (error) { return next(error); }
    });

    router.patch("/", async (req, res, next) => {
        const value = req.body?.displayName;
        if (value !== null && (typeof value !== "string" || !value.trim() || value.trim().length > 80 || /[\u0000-\u001f\u007f]/.test(value))) {
            return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Display name must contain 1 to 80 characters, or be null to clear it." } });
        }
        try {
            const result = await pool.query(
                "UPDATE users SET display_name = $2 WHERE id = $1 RETURNING id, email, display_name, created_at",
                [req.user.id, value === null ? null : value.trim()]
            );
            if (!result.rows[0]) return res.status(404).json({ error: { code: "PROFILE_NOT_FOUND", message: "Profile was not found." } });
            return res.json(publicProfile(result.rows[0]));
        } catch (error) { return next(error); }
    });
    router.post("/password", async (req, res, next) => {
        const { currentPassword, newPassword } = req.body || {};
        if (typeof currentPassword !== "string" || !currentPassword ||
            Buffer.byteLength(currentPassword, "utf8") > 72 ||
            typeof newPassword !== "string" || newPassword.length < 12 ||
            Buffer.byteLength(newPassword, "utf8") > 72) {
            return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Enter your current password and a new password of at least 12 characters and at most 72 UTF-8 bytes." } });
        }
        try {
            const result = await pool.query("SELECT password_hash FROM users WHERE id = $1", [req.user.id]);
            if (!result.rows[0] || !(await bcrypt.compare(currentPassword, result.rows[0].password_hash))) {
                return res.status(400).json({ error: { code: "INVALID_CURRENT_PASSWORD", message: "Current password is incorrect." } });
            }
            const hash = await bcrypt.hash(newPassword, 12);
            const updated = await pool.query(
                "UPDATE users SET password_hash = $2 WHERE id = $1 AND password_hash = $3",
                [req.user.id, hash, result.rows[0].password_hash]
            );
            if (!updated.rowCount) {
                return res.status(409).json({ error: { code: "PROFILE_CHANGED", message: "Account changed. Please try again." } });
            }
            return res.json({ message: "Password updated." });
        } catch (error) { return next(error); }
    });

    return router;
}

module.exports = createProfileRouter;
