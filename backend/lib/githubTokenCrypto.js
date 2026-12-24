const { createCipheriv, createDecipheriv, randomBytes } = require("node:crypto");

function encryptionKey() {
    const value = process.env.GITHUB_TOKEN_ENCRYPTION_KEY;
    if (typeof value !== "string" || !/^[0-9a-f]{64}$/i.test(value)) return null;
    return Buffer.from(value, "hex");
}

function encryptToken(token) {
    const key = encryptionKey();
    if (!key) throw new Error("GitHub token encryption is not configured.");
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
    return { ciphertext: ciphertext.toString("base64"), iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64") };
}

function decryptToken(record) {
    const key = encryptionKey();
    if (!key) throw new Error("GitHub token encryption is not configured.");
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(record.token_iv, "base64"));
    decipher.setAuthTag(Buffer.from(record.token_tag, "base64"));
    return Buffer.concat([
        decipher.update(Buffer.from(record.token_ciphertext, "base64")),
        decipher.final()
    ]).toString("utf8");
}

function isTokenEncryptionConfigured() {
    return Boolean(encryptionKey());
}

module.exports = { decryptToken, encryptToken, isTokenEncryptionConfigured };
