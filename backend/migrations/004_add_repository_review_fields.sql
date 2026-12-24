ALTER TABLE reviews
    ADD COLUMN IF NOT EXISTS repository_id UUID REFERENCES repositories(id) ON DELETE SET NULL;

ALTER TABLE reviews
    ADD COLUMN IF NOT EXISTS files_analyzed INTEGER NOT NULL DEFAULT 0 CHECK (files_analyzed >= 0);

CREATE INDEX IF NOT EXISTS reviews_repository_created_at_idx
    ON reviews (repository_id, created_at DESC);