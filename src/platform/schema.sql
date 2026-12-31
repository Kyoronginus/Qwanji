PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS kanji(
  char         TEXT PRIMARY KEY,
  grade        INTEGER NOT NULL,
  kanken_level INTEGER NOT NULL DEFAULT 20,
  stroke_count INTEGER NOT NULL,
  freq         INTEGER,
  on_yomi      TEXT NOT NULL DEFAULT '',
  kun_yomi     TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS problems(
  id              TEXT PRIMARY KEY,
  word            TEXT NOT NULL,
  reading         TEXT NOT NULL,
  sentence_before TEXT NOT NULL,
  sentence_target TEXT NOT NULL,
  sentence_after  TEXT NOT NULL,
  definition      TEXT NOT NULL DEFAULT '',
  grade           INTEGER NOT NULL,
  kanken_level    INTEGER NOT NULL DEFAULT 20,
  vocab_tier      INTEGER NOT NULL DEFAULT 1,
  source          TEXT NOT NULL DEFAULT 'tatoeba'
);

CREATE TABLE IF NOT EXISTS problem_kanjis(
  problem_id TEXT NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  position   INTEGER NOT NULL,
  char       TEXT NOT NULL REFERENCES kanji(char),
  PRIMARY KEY (problem_id, position)
);

CREATE TABLE IF NOT EXISTS kanji_cards(
  char           TEXT PRIMARY KEY REFERENCES kanji(char),
  due            INTEGER NOT NULL,
  stability      REAL NOT NULL DEFAULT 0,
  difficulty     REAL NOT NULL DEFAULT 0,
  elapsed_days   INTEGER NOT NULL DEFAULT 0,
  scheduled_days INTEGER NOT NULL DEFAULT 0,
  learning_step  INTEGER NOT NULL DEFAULT 0,
  reps           INTEGER NOT NULL DEFAULT 0,
  lapses         INTEGER NOT NULL DEFAULT 0,
  state          INTEGER NOT NULL DEFAULT 0 CHECK (state IN (0, 1, 2, 3)),
  last_review    INTEGER,
  updated_at     INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS review_logs(
  id          TEXT PRIMARY KEY,
  char        TEXT NOT NULL REFERENCES kanji(char),
  problem_id  TEXT NOT NULL REFERENCES problems(id),
  reviewed_at INTEGER NOT NULL,
  score       REAL NOT NULL,
  passed      INTEGER NOT NULL CHECK (passed IN (0, 1)),
  overridden  INTEGER NOT NULL DEFAULT 0 CHECK (overridden IN (0, 1)),
  rating      INTEGER NOT NULL CHECK (rating IN (1, 2, 3, 4))
);

CREATE TABLE IF NOT EXISTS test_logs(
  id         TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  char       TEXT NOT NULL REFERENCES kanji(char),
  problem_id TEXT NOT NULL REFERENCES problems(id),
  tested_at  INTEGER NOT NULL,
  score      REAL NOT NULL,
  passed     INTEGER NOT NULL CHECK (passed IN (0, 1)),
  overridden INTEGER NOT NULL DEFAULT 0 CHECK (overridden IN (0, 1))
);

CREATE TABLE  IF NOT EXISTS settings(
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_kanji_grade ON kanji(grade);
CREATE INDEX IF NOT EXISTS idx_problem_kanjis_char ON problem_kanjis(char);
CREATE INDEX IF NOT EXISTS idx_kanji_cards_due ON kanji_cards(due);
CREATE INDEX IF NOT EXISTS idx_review_logs_char_time ON review_logs(char, reviewed_at);
CREATE INDEX IF NOT EXISTS idx_test_logs_time ON test_logs(tested_at);
CREATE INDEX IF NOT EXISTS idx_test_logs_char ON test_logs(char);