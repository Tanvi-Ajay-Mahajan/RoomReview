/*
# Phase 4: AI room analyses table

1. Plain-English summary
- Stores AI-generated room analysis results linked to a renovation project.
- Each analysis references the source photograph (in the private `room-photos`
  bucket) and contains structured detection results plus recommendations.

2. New Tables
- `ai_analyses`
  - id (uuid, primary key, auto-generated)
  - project_id (uuid, NOT NULL, references projects, cascade delete)
  - user_id (uuid, NOT NULL, defaults to authenticated user, references auth.users)
  - source_image_path (text, NOT NULL, path of the analysed photo in storage)
  - room_type_detected (text, optional)
  - wall_condition (text, optional)
  - floor_type (text, optional)
  - furniture_arrangement (text, optional)
  - lighting_conditions (text, optional)
  - storage_opportunities (text, optional)
  - space_utilisation (text, optional)
  - renovation_opportunities (text, optional)
  - design_improvements (text, optional)
  - overall_assessment (text, optional)
  - estimated_difficulty (text, optional)
  - budget_range_min (numeric, >= 0, optional)
  - budget_range_max (numeric, >= 0, optional)
  - safety_warnings (text[], default empty)
  - recommendations (jsonb, optional, structured recommendation categories)
  - raw_response (jsonb, optional, the model's raw output for debugging)
  - analysis_status (text, NOT NULL, default 'completed', one of: pending | completed | failed)
  - error_message (text, optional)
  - created_at, updated_at (timestamps, automatic)

3. Indexes
- ai_analyses(project_id) — per-project analysis history.
- ai_analyses(user_id) — per-user analysis history.

4. Security
- RLS ENABLED; grants to `authenticated` only (no anon).
- Owner-scoped policies; analysis rows are additionally verified against the
  parent project's owner, matching the existing Phase 1/2/3 pattern.
*/

CREATE TABLE IF NOT EXISTS ai_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  source_image_path text NOT NULL,
  room_type_detected text,
  wall_condition text,
  floor_type text,
  furniture_arrangement text,
  lighting_conditions text,
  storage_opportunities text,
  space_utilisation text,
  renovation_opportunities text,
  design_improvements text,
  overall_assessment text,
  estimated_difficulty text,
  budget_range_min numeric CHECK (budget_range_min IS NULL OR budget_range_min >= 0),
  budget_range_max numeric CHECK (budget_range_max IS NULL OR budget_range_max >= 0),
  safety_warnings text[] NOT NULL DEFAULT '{}',
  recommendations jsonb,
  raw_response jsonb,
  analysis_status text NOT NULL DEFAULT 'completed' CHECK (analysis_status IN ('pending','completed','failed')),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_analyses_project_id_idx ON ai_analyses(project_id);
CREATE INDEX IF NOT EXISTS ai_analyses_user_id_idx ON ai_analyses(user_id);

CREATE OR REPLACE FUNCTION public.sync_ai_analysis_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS ai_analyses_sync_updated_at ON ai_analyses;
CREATE TRIGGER ai_analyses_sync_updated_at
BEFORE UPDATE ON ai_analyses
FOR EACH ROW EXECUTE FUNCTION public.sync_ai_analysis_updated_at();

ALTER TABLE ai_analyses ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON ai_analyses TO authenticated;
REVOKE ALL ON ai_analyses FROM anon;

DROP POLICY IF EXISTS "select_own_ai_analyses" ON ai_analyses;
CREATE POLICY "select_own_ai_analyses" ON ai_analyses FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_ai_analyses" ON ai_analyses;
CREATE POLICY "insert_own_ai_analyses" ON ai_analyses FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "update_own_ai_analyses" ON ai_analyses;
CREATE POLICY "update_own_ai_analyses" ON ai_analyses FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "delete_own_ai_analyses" ON ai_analyses;
CREATE POLICY "delete_own_ai_analyses" ON ai_analyses FOR DELETE
TO authenticated USING (auth.uid() = user_id);