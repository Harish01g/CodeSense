ALTER TABLE reviews
    ADD COLUMN IF NOT EXISTS complexity JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE reviews
    ADD COLUMN IF NOT EXISTS test_cases JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE repositories
    ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS github_oauth_states (
    state_hash CHAR(64) PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS github_oauth_states_expires_at_idx
    ON github_oauth_states (expires_at);

CREATE TABLE IF NOT EXISTS github_accounts (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    github_user_id BIGINT NOT NULL,
    username VARCHAR(39) NOT NULL,
    token_ciphertext TEXT NOT NULL,
    token_iv VARCHAR(32) NOT NULL,
    token_tag VARCHAR(32) NOT NULL,
    connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
