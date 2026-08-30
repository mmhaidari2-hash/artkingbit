-- Schema for ArtKingBit application
--
-- Target: Supabase-managed Postgres. Safe to re-run: every statement is
-- idempotent, so this doubles as the migration for databases created by an
-- earlier version of this file.
--
-- Apply with the Supabase SQL editor, or:
--   psql "$DATABASE_URL" -f backend/db/schema.sql

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

-- Keeps updated_at honest even if a client forgets to send it.
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- Application-side mirror of an identity. Holds both Supabase Auth users
-- (id = auth.users.id) and wallet users from SIWE (id = 'eth:0x...').
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  email TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.artworks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  creator_id TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mystery_boxes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  price NUMERIC(20,8) NOT NULL DEFAULT 0,
  items JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  artwork_id UUID,
  box_id UUID,
  amount NUMERIC(20,8) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL DEFAULT 'pending',
  stripe_payment_intent_id TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Queue-backed AI work. Rows are created by the API and advanced by the worker.
CREATE TABLE IF NOT EXISTS public.ai_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  requester_id TEXT,
  artwork_id UUID,
  payload JSONB,
  result JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Columns added after the first release; no-ops on a fresh database.
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS stripe_payment_intent_id TEXT;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE public.ai_jobs      ADD COLUMN IF NOT EXISTS requester_id TEXT;
ALTER TABLE public.ai_jobs      ADD COLUMN IF NOT EXISTS artwork_id UUID;
ALTER TABLE public.ai_jobs      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- ---------------------------------------------------------------------------
-- Sync Supabase Auth users into public.users
--
-- Guarded because the auth schema only exists on Supabase. Without this,
-- email/password users would have no public.users row and the foreign keys
-- below would reject their transactions.
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'auth') THEN

    EXECUTE $fn$
      CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public
      AS $body$
      BEGIN
        INSERT INTO public.users (id, email)
        VALUES (NEW.id::text, NEW.email)
        ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email;
        RETURN NEW;
      END;
      $body$;
    $fn$;

    EXECUTE 'DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users';
    EXECUTE 'CREATE TRIGGER on_auth_user_created
               AFTER INSERT ON auth.users
               FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user()';

    -- Backfill identities that predate the trigger so the FKs can be added.
    EXECUTE 'INSERT INTO public.users (id, email)
             SELECT id::text, email FROM auth.users
             ON CONFLICT (id) DO NOTHING';
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- Constraints
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ai_jobs_type_check') THEN
    ALTER TABLE public.ai_jobs ADD CONSTRAINT ai_jobs_type_check
      CHECK (type IN ('valuation', 'quality_assessment'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ai_jobs_status_check') THEN
    ALTER TABLE public.ai_jobs ADD CONSTRAINT ai_jobs_status_check
      CHECK (status IN ('pending', 'processing', 'completed', 'failed'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'transactions_status_check') THEN
    ALTER TABLE public.transactions ADD CONSTRAINT transactions_status_check
      CHECK (status IN ('pending', 'completed', 'failed', 'canceled'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'transactions_amount_check') THEN
    ALTER TABLE public.transactions ADD CONSTRAINT transactions_amount_check
      CHECK (amount >= 0);
  END IF;

  -- A transaction settles exactly one thing.
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'transactions_subject_check') THEN
    ALTER TABLE public.transactions ADD CONSTRAINT transactions_subject_check
      CHECK (num_nonnulls(artwork_id, box_id) = 1);
  END IF;

  -- Foreign keys. ON DELETE SET NULL keeps financial history after a listing
  -- is removed; user deletion cascades because their rows are their own.
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'artworks_creator_id_fkey') THEN
    ALTER TABLE public.artworks ADD CONSTRAINT artworks_creator_id_fkey
      FOREIGN KEY (creator_id) REFERENCES public.users(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'transactions_user_id_fkey') THEN
    ALTER TABLE public.transactions ADD CONSTRAINT transactions_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'transactions_artwork_id_fkey') THEN
    ALTER TABLE public.transactions ADD CONSTRAINT transactions_artwork_id_fkey
      FOREIGN KEY (artwork_id) REFERENCES public.artworks(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'transactions_box_id_fkey') THEN
    ALTER TABLE public.transactions ADD CONSTRAINT transactions_box_id_fkey
      FOREIGN KEY (box_id) REFERENCES public.mystery_boxes(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ai_jobs_requester_id_fkey') THEN
    ALTER TABLE public.ai_jobs ADD CONSTRAINT ai_jobs_requester_id_fkey
      FOREIGN KEY (requester_id) REFERENCES public.users(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ai_jobs_artwork_id_fkey') THEN
    ALTER TABLE public.ai_jobs ADD CONSTRAINT ai_jobs_artwork_id_fkey
      FOREIGN KEY (artwork_id) REFERENCES public.artworks(id) ON DELETE SET NULL;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

DROP TRIGGER IF EXISTS transactions_set_updated_at ON public.transactions;
CREATE TRIGGER transactions_set_updated_at
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS ai_jobs_set_updated_at ON public.ai_jobs;
CREATE TRIGGER ai_jobs_set_updated_at
  BEFORE UPDATE ON public.ai_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Indexes
--
-- Each one backs a query the API actually issues (list newest first, filter
-- by owner, reconcile a Stripe webhook).
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS artworks_created_at_idx
  ON public.artworks (created_at DESC);
CREATE INDEX IF NOT EXISTS artworks_creator_id_idx
  ON public.artworks (creator_id, created_at DESC);

CREATE INDEX IF NOT EXISTS mystery_boxes_created_at_idx
  ON public.mystery_boxes (created_at DESC);

CREATE INDEX IF NOT EXISTS transactions_user_id_idx
  ON public.transactions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS transactions_status_idx
  ON public.transactions (status);

-- Unique so a replayed Stripe webhook cannot create a second settlement row.
CREATE UNIQUE INDEX IF NOT EXISTS transactions_stripe_payment_intent_id_key
  ON public.transactions (stripe_payment_intent_id)
  WHERE stripe_payment_intent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS ai_jobs_requester_id_idx
  ON public.ai_jobs (requester_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_jobs_created_at_idx
  ON public.ai_jobs (created_at DESC);
CREATE INDEX IF NOT EXISTS ai_jobs_status_idx
  ON public.ai_jobs (status)
  WHERE status IN ('pending', 'processing');

-- ---------------------------------------------------------------------------
-- Row level security
--
-- The anon key is public by design, so every table is closed by default.
-- The backend authenticates callers itself and writes with the service role
-- key, which bypasses RLS. Policies below only widen *reads*.
-- ---------------------------------------------------------------------------

ALTER TABLE public.users         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artworks      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mystery_boxes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_jobs       ENABLE ROW LEVEL SECURITY;

-- The catalog is meant to be browsable without an account.
DROP POLICY IF EXISTS artworks_public_read ON public.artworks;
CREATE POLICY artworks_public_read ON public.artworks
  FOR SELECT USING (true);

DROP POLICY IF EXISTS mystery_boxes_public_read ON public.mystery_boxes;
CREATE POLICY mystery_boxes_public_read ON public.mystery_boxes
  FOR SELECT USING (true);

-- Owner-scoped reads need auth.uid(), which only exists on Supabase.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'auth') THEN

    EXECUTE 'DROP POLICY IF EXISTS users_self_read ON public.users';
    EXECUTE 'CREATE POLICY users_self_read ON public.users
               FOR SELECT USING (auth.uid()::text = id)';

    EXECUTE 'DROP POLICY IF EXISTS transactions_owner_read ON public.transactions';
    EXECUTE 'CREATE POLICY transactions_owner_read ON public.transactions
               FOR SELECT USING (auth.uid()::text = user_id)';

    EXECUTE 'DROP POLICY IF EXISTS ai_jobs_owner_read ON public.ai_jobs';
    EXECUTE 'CREATE POLICY ai_jobs_owner_read ON public.ai_jobs
               FOR SELECT USING (auth.uid()::text = requester_id)';
  END IF;
END;
$$;
