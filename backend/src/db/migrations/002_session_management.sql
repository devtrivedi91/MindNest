ALTER TABLE refresh_tokens
  ADD COLUMN IF NOT EXISTS session_id UUID;

UPDATE refresh_tokens
SET session_id = gen_random_uuid()
WHERE session_id IS NULL;

ALTER TABLE refresh_tokens
  ALTER COLUMN session_id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN session_id SET NOT NULL;

ALTER TABLE refresh_tokens
  ADD COLUMN IF NOT EXISTS user_agent TEXT,
  ADD COLUMN IF NOT EXISTS last_used_at TIMESTAMPTZ;

UPDATE refresh_tokens
SET last_used_at = created_at
WHERE last_used_at IS NULL;

ALTER TABLE refresh_tokens
  ALTER COLUMN last_used_at SET DEFAULT now(),
  ALTER COLUMN last_used_at SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_session
  ON refresh_tokens(user_id, session_id);
