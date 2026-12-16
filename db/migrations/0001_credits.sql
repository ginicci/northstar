-- Ginicci credit system. NOT applied automatically.
-- Run once against the Neon database before setting CREDITS_ENABLED=true.
-- Safe to re-run: every statement is idempotent.

-- Better Auth -------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "user" (
  "id" text PRIMARY KEY,
  "name" text NOT NULL,
  "email" text NOT NULL UNIQUE,
  "emailVerified" boolean NOT NULL DEFAULT false,
  "image" text,
  "role" text NOT NULL DEFAULT 'customer' CHECK ("role" IN ('customer', 'admin')),
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "session" (
  "id" text PRIMARY KEY,
  "expiresAt" timestamp NOT NULL,
  "token" text NOT NULL UNIQUE,
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "account" (
  "id" text PRIMARY KEY,
  "accountId" text NOT NULL,
  "providerId" text NOT NULL,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamp,
  "refreshTokenExpiresAt" timestamp,
  "scope" text,
  "password" text,
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "verification" (
  "id" text PRIMARY KEY,
  "identifier" text NOT NULL,
  "value" text NOT NULL,
  "expiresAt" timestamp NOT NULL,
  "createdAt" timestamp DEFAULT now(),
  "updatedAt" timestamp DEFAULT now()
);

-- Catalog (editable from /admin) --------------------------------------------------

CREATE TABLE IF NOT EXISTS credit_packages (
  id text PRIMARY KEY,
  name text NOT NULL,
  credits integer NOT NULL CHECK (credits > 0 AND credits <= 100000),
  price_cents integer NOT NULL CHECK (price_cents >= 50 AND price_cents <= 1000000),
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_features (
  key text PRIMARY KEY,
  name text NOT NULL,
  credits integer NOT NULL CHECK (credits > 0 AND credits <= 1000),
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Balances, purchases, runs, ledger -------------------------------------------------

CREATE TABLE IF NOT EXISTS credit_balances (
  user_id text PRIMARY KEY,
  balance integer NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS credit_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  package_id text NOT NULL,
  credits integer NOT NULL CHECK (credits > 0),
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  currency text NOT NULL DEFAULT 'usd',
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'failed', 'expired', 'review')),
  stripe_session_id text UNIQUE,
  stripe_payment_intent_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS credit_purchases_user_idx ON credit_purchases (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  feature_key text NOT NULL,
  credits integer NOT NULL CHECK (credits > 0),
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'succeeded', 'refunded')),
  idempotency_key text NOT NULL UNIQUE,
  input text NOT NULL,
  output text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS ai_runs_user_idx ON ai_runs (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  delta integer NOT NULL CHECK (delta <> 0),
  balance_after integer NOT NULL CHECK (balance_after >= 0),
  kind text NOT NULL CHECK (kind IN ('purchase', 'spend', 'refund', 'adjustment')),
  feature_key text,
  purchase_id uuid,
  run_id uuid,
  actor_id text,
  note text,
  idempotency_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS credit_ledger_user_idx ON credit_ledger (user_id, created_at DESC);

-- The ledger is append-only: corrections are new adjustment entries.
CREATE OR REPLACE FUNCTION credit_ledger_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'credit_ledger is append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS credit_ledger_no_change ON credit_ledger;
CREATE TRIGGER credit_ledger_no_change
  BEFORE UPDATE OR DELETE ON credit_ledger
  FOR EACH ROW EXECUTE FUNCTION credit_ledger_append_only();

-- Seed data (admin can change these afterwards) -----------------------------------

INSERT INTO credit_packages (id, name, credits, price_cents, sort_order) VALUES
  ('starter', 'Starter', 10, 3000, 1),
  ('builder', 'Builder', 20, 5500, 2),
  ('growth', 'Growth', 50, 12500, 3),
  ('scale', 'Scale', 100, 22500, 4)
ON CONFLICT (id) DO NOTHING;

INSERT INTO ai_features (key, name, credits, sort_order) VALUES
  ('researcher', 'AI Researcher', 2, 1),
  ('strategist', 'AI Strategist', 3, 2),
  ('strategy-brief', 'Business Strategy Brief', 5, 3),
  ('advanced-analysis', 'Advanced Business Analysis', 8, 4),
  ('premium-workflow', 'Premium Agent Workflow', 10, 5)
ON CONFLICT (key) DO NOTHING;
