-- Persistent user profile, routine and product history.
CREATE TABLE IF NOT EXISTS profiles (
  user_id     TEXT PRIMARY KEY,
  skin_type   TEXT CHECK (skin_type IN ('dry', 'oily', 'combination', 'normal', 'sensitive')),
  hair_type   TEXT CHECK (hair_type IN ('straight', 'wavy', 'curly', 'coily')),
  concerns    TEXT[] NOT NULL DEFAULT '{}',
  allergies   TEXT[] NOT NULL DEFAULT '{}',
  goals       TEXT,
  pregnant    BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS routine_steps (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  period      TEXT NOT NULL CHECK (period IN ('am', 'pm', 'weekly')),
  position    INTEGER NOT NULL,
  product     TEXT NOT NULL,
  category    TEXT NOT NULL,
  ingredients TEXT,
  actives     TEXT[] NOT NULL DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS routine_steps_user_idx ON routine_steps (user_id, period, position);

CREATE TABLE IF NOT EXISTS product_history (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  product     TEXT NOT NULL,
  verdict     TEXT NOT NULL CHECK (verdict IN ('liked', 'neutral', 'disliked', 'reaction', 'analyzed')),
  reaction    TEXT,
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS product_history_user_idx ON product_history (user_id, created_at DESC);
