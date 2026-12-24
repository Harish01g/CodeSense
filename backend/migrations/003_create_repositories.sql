CREATE TABLE IF NOT EXISTS repositories (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    github_repository_id BIGINT NOT NULL,
    owner VARCHAR(39) NOT NULL,
    name VARCHAR(100) NOT NULL,
    full_name VARCHAR(140) NOT NULL,
    html_url TEXT NOT NULL,
    default_branch VARCHAR(255) NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, github_repository_id)
);

CREATE INDEX IF NOT EXISTS repositories_user_created_at_idx
    ON repositories (user_id, created_at DESC);