/*
# Phase 4: Budget optimisation results table

1. Plain-English summary
- Stores saved 0/1 Knapsack budget optimisation results linked to a
  renovation project. Lets users revisit recommended activity selections
  and compare planned versus actual spend.

2. New Tables
- `budget_optimisations`
  - id (uuid, primary key, auto-generated)
  - project_id (uuid, NOT NULL, references projects, cascade delete)
  - user_id (uuid, NOT NULL, defaults to authenticated user, references auth.users)
  - total_budget (numeric, NOT NULL, >= 0)
  - total_benefit (numeric, NOT NULL, >= 0)
  - remaining_budget (numeric, NOT NULL, >= 0)
  - utilisation_percentage (numeric, NOT NULL, >= 0)
  - selected_activities (jsonb, NOT NULL, array of selected activity objects)
  - postponed_activities (jsonb, NOT NULL, array of postponed activity objects)
  - created_at, updated_at (timestamps, automatic)

3. Indexes
- budget_optimisations(project_id) — per-project optimisation history.
- budget_optimisations(user_id) — per-user optimisation history.

4. Security
- RLS ENABLED; grants to `authenticated` only (no anon).
- Owner-scoped policies; optimisation rows are additionally verified against
  the parent project's owner, matching the existing Phase 1/2/3 pattern.
*/

CREATE TABLE IF NOT EXISTS budget_optimisations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  total_budget numeric NOT NULL CHECK (total_budget >= 0),
  total_benefit numeric NOT NULL CHECK (total_benefit >= 0),
  remaining_budget numeric NOT NULL CHECK (remaining_budget >= 0),
  utilisation_percentage numeric NOT NULL CHECK (utilisation_percentage >= 0 AND utilisation_percentage <= 100),
  selected_activities jsonb NOT NULL DEFAULT '[]',
  postponed_activities jsonb NOT NULL DEFAULT '[]',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS budget_optimisations_project_id_idx ON budget_optimisations(project_id);
CREATE INDEX IF NOT EXISTS budget_optimisations_user_id_idx ON budget_optimisations(user_id);

CREATE OR REPLACE FUNCTION public.sync_budget_optimisation_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS budget_optimisations_sync_updated_at ON budget_optimisations;
CREATE TRIGGER budget_optimisations_sync_updated_at
BEFORE UPDATE ON budget_optimisations
FOR EACH ROW EXECUTE FUNCTION public.sync_budget_optimisation_updated_at();

ALTER TABLE budget_optimisations ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON budget_optimisations TO authenticated;
REVOKE ALL ON budget_optimisations FROM anon;

DROP POLICY IF EXISTS "select_own_budget_optimisations" ON budget_optimisations;
CREATE POLICY "select_own_budget_optimisations" ON budget_optimisations FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_budget_optimisations" ON budget_optimisations;
CREATE POLICY "insert_own_budget_optimisations" ON budget_optimisations FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "update_own_budget_optimisations" ON budget_optimisations;
CREATE POLICY "update_own_budget_optimisations" ON budget_optimisations FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "delete_own_budget_optimisations" ON budget_optimisations;
CREATE POLICY "delete_own_budget_optimisations" ON budget_optimisations FOR DELETE
TO authenticated USING (auth.uid() = user_id);