// Process-local limits for a single backend instance. Use a shared store when scaling out.
function createRateLimiter({ limit, windowMs, key = (req) => req.ip, now = Date.now, maxKeys = 10000 }) {
    const buckets = new Map();
    return (req, res, next) => {
        const time = now();
        const identity = String(key(req) || "unknown");
        let bucket = buckets.get(identity);
        if (!bucket || time >= bucket.resetAt) {
            if (!bucket && buckets.size >= maxKeys) {
                for (const [id, entry] of buckets) {
                    if (time >= entry.resetAt) buckets.delete(id);
                }
                if (buckets.size >= maxKeys) {
                    res.set("Retry-After", "60");
                    return res.status(429).json({ error: { code: "RATE_LIMITED", message: "Too many requests. Please try again later." } });
                }
            }
            bucket = { count: 0, resetAt: time + windowMs };
            buckets.set(identity, bucket);
        }
        if (bucket.count >= limit) {
            res.set("Retry-After", String(Math.max(1, Math.ceil((bucket.resetAt - time) / 1000))));
            return res.status(429).json({ error: { code: "RATE_LIMITED", message: "Too many requests. Please try again later." } });
        }
        bucket.count++;
        return next();
    };
}

module.exports = createRateLimiter;
