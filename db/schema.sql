BEGIN;

CREATE TABLE IF NOT EXISTS sessions (
  position integer PRIMARY KEY,
  data jsonb NOT NULL,
  player_id text GENERATED ALWAYS AS (data->>'playerId') STORED NOT NULL,
  challenge_date text GENERATED ALWAYS AS (data->>'challengeDate') STORED,
  scored_daily boolean GENERATED ALWAYS AS (COALESCE((data->>'scoredDaily')::boolean, false)) STORED,
  CHECK (NOT scored_daily OR challenge_date IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS sessions_player_idx ON sessions (player_id);
CREATE UNIQUE INDEX IF NOT EXISTS sessions_scored_daily_idx
  ON sessions (player_id, challenge_date) WHERE scored_daily;

CREATE TABLE IF NOT EXISTS submissions (
  position integer PRIMARY KEY,
  data jsonb NOT NULL,
  question_id text GENERATED ALWAYS AS (data->>'questionId') STORED NOT NULL,
  producer_id text GENERATED ALWAYS AS (data->>'producerId') STORED,
  challenge_date text GENERATED ALWAYS AS (data->>'challengeDate') STORED
);
CREATE INDEX IF NOT EXISTS submissions_question_producer_idx ON submissions (question_id, producer_id);
CREATE INDEX IF NOT EXISTS submissions_challenge_date_idx ON submissions (challenge_date);

CREATE TABLE IF NOT EXISTS players (position integer PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS rooms (position integer PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS review_requests (position integer PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS admin_overlays (position integer PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS daily_overrides (position integer PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS challenges (position integer PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS rarity_snapshots (position integer PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS flags (position integer PRIMARY KEY, data jsonb NOT NULL);

ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE review_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_overlays ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE rarity_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE flags ENABLE ROW LEVEL SECURITY;

COMMIT;

