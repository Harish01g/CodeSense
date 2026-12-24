const express = require("express");
const { randomUUID } = require("node:crypto");
const pool = require("../config/db");

const router = express.Router();
const MAX_CODE_LENGTH = 100_000;

function publicReview(row) {
    return {
        reviewId: row.id,
        repositoryId: row.repository_id ?? null,
        filesAnalyzed: row.files_analyzed ?? 0,
        complexity: row.complexity ?? [],
        testCases: row.test_cases ?? [],
        language: row.language,
        status: row.status,
        issuesFound: row.issues.length,
        issues: row.issues,
        summary: row.summary,
        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
}

router.post("/", async (req, res, next) => {
    const { language, code } = req.body ?? {};
    const errors = {};

    if (typeof language !== "string" || language.trim().length === 0 || language.trim().length > 50) {
        errors.language = "Provide a language name between 1 and 50 characters.";
    }
    if (typeof code !== "string" || code.trim().length === 0) {
        errors.code = "Provide non-empty source code.";
    } else if (code.length > MAX_CODE_LENGTH) {
        errors.code = `Source code must be ${MAX_CODE_LENGTH} characters or fewer.`;
    }
    if (Object.keys(errors).length > 0) {
        return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Review request is invalid.", details: errors } });
    }

    try {
        const id = randomUUID();
        const result = await pool.query(
            `INSERT INTO reviews (id, user_id, language, code, status, issues, summary)
             VALUES ($1, $2, $3, $4, 'PENDING', '[]'::jsonb, 'Review is queued for analysis.')
             RETURNING id, language, status, issues, summary, complexity, test_cases, created_at, updated_at`,
            [id, req.user.id, language.trim().toLowerCase(), code]
        );
        const reviewId = result.rows[0].id;
        let analysisResponse;
        try {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 70_000);
            try {
                const response = await fetch(`${process.env.AI_ENGINE_URL || "http://127.0.0.1:8000"}/analyze`, {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ language: language.trim().toLowerCase(), code }),
                    signal: controller.signal
                });
                if (!response.ok) {
                    throw new Error(`AI engine returned HTTP ${response.status}`);
                }
                analysisResponse = await response.json();
            } finally {
                clearTimeout(timeout);
            }
            if (analysisResponse.status !== "COMPLETED" || !Array.isArray(analysisResponse.issues) || typeof analysisResponse.summary !== "string") {
                throw new Error("AI engine returned an invalid response");
            }
        } catch (error) {
            await pool.query(
                "UPDATE reviews SET status = 'FAILED', summary = $2, updated_at = NOW() WHERE id = $1",
                [reviewId, "Analysis could not be completed. Please try again later."]
            );
            console.error("Review analysis failed:", error.name || "Error");
            return res.status(502).json({
                error: {
                    code: "ANALYSIS_FAILED",
                    message: "The review was saved, but analysis could not be completed.",
                    details: { reviewId }
                }
            });
        }

        const updated = await pool.query(
            `UPDATE reviews SET status = 'COMPLETED', issues = $2::jsonb, summary = $3, complexity = $4::jsonb, test_cases = $5::jsonb, updated_at = NOW()
             WHERE id = $1
             RETURNING id, language, status, issues, summary, complexity, test_cases, created_at, updated_at`,
            [reviewId, JSON.stringify(analysisResponse.issues), analysisResponse.summary, JSON.stringify(analysisResponse.complexity || []), JSON.stringify(analysisResponse.testCases || [])]
        );
        return res.status(201).json(publicReview(updated.rows[0]));
    } catch (error) {
        return next(error);
    }
});

router.get("/", async (req, res, next) => {
    const limitValue = req.query.limit ?? "20";
    const offsetValue = req.query.offset ?? "0";
    if (!/^\d+$/.test(String(limitValue)) || !/^\d+$/.test(String(offsetValue))) {
        return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "limit and offset must be whole numbers." } });
    }
    const limit = Number(limitValue);
    const offset = Number(offsetValue);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100 || !Number.isInteger(offset) || offset < 0) {
        return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "limit must be 1–100 and offset must be 0 or greater." } });
    }
    try {
        const search = req.query.q ?? "";
        const status = req.query.status ?? "";
        if (typeof search !== "string" || search.length > 100 || typeof status !== "string" || (status && !["PENDING", "COMPLETED", "FAILED"].includes(status))) {
            return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Search must be at most 100 characters and status must be PENDING, COMPLETED, or FAILED." } });
        }
        const params = [req.user.id, limit, offset];
        const conditions = ["user_id = $1"];
        if (search.trim()) {
            params.push(search.trim());
            conditions.push(`POSITION(LOWER($${params.length}) IN LOWER(COALESCE(summary, '') || ' ' || language)) > 0`);
        }
        if (status) {
            params.push(status);
            conditions.push(`status = $${params.length}`);
        }
        const result = await pool.query(
            `SELECT id, repository_id, files_analyzed, language, status, issues, summary, complexity, test_cases, created_at, updated_at
             FROM reviews WHERE ${conditions.join(" AND ")} ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
            params
        );
        return res.json({ reviews: result.rows.map(publicReview), limit, offset });
    } catch (error) {
        return next(error);
    }
});

router.get("/:id", async (req, res, next) => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.params.id)) {
        return res.status(400).json({ error: { code: "INVALID_REVIEW_ID", message: "Review ID must be a UUID." } });
    }
    try {
        const result = await pool.query(
            `SELECT id, repository_id, files_analyzed, language, status, issues, summary, complexity, test_cases, created_at, updated_at
             FROM reviews WHERE id = $1 AND user_id = $2`,
            [req.params.id, req.user.id]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ error: { code: "REVIEW_NOT_FOUND", message: "Review was not found." } });
        }
        return res.json(publicReview(result.rows[0]));
    } catch (error) {
        return next(error);
    }
});

module.exports = router;
