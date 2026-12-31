/*
# Phase 4: AI design previews table

1. Plain-English summary
- Stores AI-generated room makeover preview images linked to a renovation
  project. Each preview references the source photograph and the generated
  result image (both in the private `room-photos` bucket).

2. New Tables
- `design_previews`
  - id (uuid, primary key, auto-generated)
  - project_id (uuid, NOT NULL, references projects, cascade delete)
  - user_id (uuid, NOT NULL, defaults to authenticated user, references auth.users)
  - source_image_path (text, NOT NULL, path of the original photo)
  - generated_image_path (text, NOT NULL, path of the AI-generated preview)
  - design_style (text, NOT NULL, one of: modern | minimalist | traditional_indian | scandinavian | industrial | bohemian | contemporary | custom)
  - makeover_preferences (jsonb, optional, selected makeover categories)
  - user_instructions (text, optional)
  - generation_status (text, NOT NULL, default 'completed', one of: pending | completed | failed)
  - error_message (text, optional)
  - created_at, updated_at (timestamps, automatic)

3. Indexes
- design_previews(project_id) — per-project design gallery.
- design_previews(user_id) — per-user design history.

4. Security
- RLS ENABLED; grants to `authenticated` only (no anon).
- Owner-scoped policies; preview rows are additionally verified against the
  parent project's owner, matching the existing Phase 1/2/3 pattern.
*/

CREATE TABLE IF NOT EXISTS design_previews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  source_image_path text NOT NULL,
  generated_image_path text NOT NULL,
  design_style text NOT NULL CHECK (design_style IN ('modern','minimalist','traditional_indian','scandinavian','industrial','bohemian','contemporary','custom')),
  makeover_preferences jsonb,
  user_instructions text,
  generation_status text NOT NULL DEFAULT 'completed' CHECK (generation_status IN ('pending','completed','failed')),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS design_previews_project_id_idx ON design_previews(project_id);
CREATE INDEX IF NOT EXISTS design_previews_user_id_idx ON design_previews(user_id);

CREATE OR REPLACE FUNCTION public.sync_design_preview_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS design_previews_sync_updated_at ON design_previews;
CREATE TRIGGER design_previews_sync_updated_at
BEFORE UPDATE ON design_previews
FOR EACH ROW EXECUTE FUNCTION public.sync_design_preview_updated_at();

ALTER TABLE design_previews ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON design_previews TO authenticated;
REVOKE ALL ON design_previews FROM anon;

DROP POLICY IF EXISTS "select_own_design_previews" ON design_previews;
CREATE POLICY "select_own_design_previews" ON design_previews FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_design_previews" ON design_previews;
CREATE POLICY "insert_own_design_previews" ON design_previews FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "update_own_design_previews" ON design_previews;
CREATE POLICY "update_own_design_previews" ON design_previews FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "delete_own_design_previews" ON design_previews;
CREATE POLICY "delete_own_design_previews" ON design_previews FOR DELETE
TO authenticated USING (auth.uid() = user_id);