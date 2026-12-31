-- ============================================================================
-- RoomRevive AI - Complete Supabase Database Setup
-- ============================================================================
-- Run this entire script in your Supabase SQL Editor to create all tables,
-- storage buckets, RLS policies, and triggers needed by the application.
-- ============================================================================

-- ------------------------------------------------------------
-- Phase 1: Core tables (projects + room_images)
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  room_type text NOT NULL CHECK (room_type IN ('bedroom','living_room','kitchen','bathroom','study_room','other')),
  length numeric NOT NULL CHECK (length > 0),
  width numeric NOT NULL CHECK (width > 0),
  height numeric NOT NULL CHECK (height > 0),
  unit text NOT NULL DEFAULT 'm' CHECK (unit IN ('m','ft')),
  location text,
  budget numeric NOT NULL CHECK (budget >= 0),
  style text NOT NULL CHECK (style IN ('modern','minimalist','traditional','scandinavian','industrial','bohemian','custom')),
  diy_experience text NOT NULL CHECK (diy_experience IN ('beginner','intermediate','advanced')),
  priority text NOT NULL CHECK (priority IN ('appearance','storage','lighting','comfort','complete_makeover')),
  notes text,
  status text NOT NULL DEFAULT 'planning' CHECK (status IN ('planning','in_progress','completed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS room_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  angle_label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, storage_path)
);

CREATE INDEX IF NOT EXISTS projects_user_id_idx ON projects(user_id);
CREATE INDEX IF NOT EXISTS room_images_project_id_idx ON room_images(project_id);

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS projects_set_updated_at ON projects;
CREATE TRIGGER projects_set_updated_at
BEFORE UPDATE ON projects
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_images ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON projects TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON room_images TO authenticated;

DROP POLICY IF EXISTS "select_own_projects" ON projects;
CREATE POLICY "select_own_projects" ON projects FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_projects" ON projects;
CREATE POLICY "insert_own_projects" ON projects FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_projects" ON projects;
CREATE POLICY "update_own_projects" ON projects FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_projects" ON projects;
CREATE POLICY "delete_own_projects" ON projects FOR DELETE
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "select_own_room_images" ON room_images;
CREATE POLICY "select_own_room_images" ON room_images FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_room_images" ON room_images;
CREATE POLICY "insert_own_room_images" ON room_images FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "update_own_room_images" ON room_images;
CREATE POLICY "update_own_room_images" ON room_images FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "delete_own_room_images" ON room_images;
CREATE POLICY "delete_own_room_images" ON room_images FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ------------------------------------------------------------
-- Phase 1: Storage bucket for room photos
-- ------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('room-photos', 'room-photos', false, 10485760, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "room_photos_select_own" ON storage.objects;
CREATE POLICY "room_photos_select_own" ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'room-photos'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "room_photos_insert_own" ON storage.objects;
CREATE POLICY "room_photos_insert_own" ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'room-photos'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "room_photos_delete_own" ON storage.objects;
CREATE POLICY "room_photos_delete_own" ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'room-photos'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- ------------------------------------------------------------
-- Phase 1: Revoke anon grants
-- ------------------------------------------------------------

REVOKE ALL ON projects FROM anon;
REVOKE ALL ON room_images FROM anon;

-- ------------------------------------------------------------
-- Phase 2: Tasks and expenses tables
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS renovation_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','completed')),
  difficulty text CHECK (difficulty IN ('beginner','intermediate','advanced')),
  estimated_cost numeric CHECK (estimated_cost IS NULL OR estimated_cost >= 0),
  estimated_minutes integer CHECK (estimated_minutes IS NULL OR estimated_minutes > 0),
  instructions text,
  safety_notes text,
  tools_needed text[] NOT NULL DEFAULT '{}',
  materials_needed text[] NOT NULL DEFAULT '{}',
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL,
  amount numeric NOT NULL CHECK (amount > 0),
  spent_on date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS renovation_tasks_project_id_idx ON renovation_tasks(project_id);
CREATE INDEX IF NOT EXISTS expenses_project_id_idx ON expenses(project_id);

CREATE OR REPLACE FUNCTION sync_task_completed_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status <> 'completed' THEN
    NEW.completed_at = now();
  ELSIF NEW.status <> 'completed' THEN
    NEW.completed_at = NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS renovation_tasks_sync_completed_at ON renovation_tasks;
CREATE TRIGGER renovation_tasks_sync_completed_at
BEFORE UPDATE ON renovation_tasks
FOR EACH ROW EXECUTE FUNCTION sync_task_completed_at();

ALTER TABLE renovation_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON renovation_tasks TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON expenses TO authenticated;
REVOKE ALL ON renovation_tasks FROM anon;
REVOKE ALL ON expenses FROM anon;

DROP POLICY IF EXISTS "select_own_tasks" ON renovation_tasks;
CREATE POLICY "select_own_tasks" ON renovation_tasks FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_tasks" ON renovation_tasks;
CREATE POLICY "insert_own_tasks" ON renovation_tasks FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "update_own_tasks" ON renovation_tasks;
CREATE POLICY "update_own_tasks" ON renovation_tasks FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "delete_own_tasks" ON renovation_tasks;
CREATE POLICY "delete_own_tasks" ON renovation_tasks FOR DELETE
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "select_own_expenses" ON expenses;
CREATE POLICY "select_own_expenses" ON expenses FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_expenses" ON expenses;
CREATE POLICY "insert_own_expenses" ON expenses FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "update_own_expenses" ON expenses;
CREATE POLICY "update_own_expenses" ON expenses FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "delete_own_expenses" ON expenses;
CREATE POLICY "delete_own_expenses" ON expenses FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ------------------------------------------------------------
-- Phase 2: Progress photos table
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS progress_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  stage text NOT NULL DEFAULT 'before' CHECK (stage IN ('before','during','after')),
  caption text,
  taken_on date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS progress_photos_project_id_idx ON progress_photos(project_id);

ALTER TABLE progress_photos ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON progress_photos TO authenticated;
REVOKE ALL ON progress_photos FROM anon;

DROP POLICY IF EXISTS "select_own_progress_photos" ON progress_photos;
CREATE POLICY "select_own_progress_photos" ON progress_photos FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_progress_photos" ON progress_photos;
CREATE POLICY "insert_own_progress_photos" ON progress_photos FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "update_own_progress_photos" ON progress_photos;
CREATE POLICY "update_own_progress_photos" ON progress_photos FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "delete_own_progress_photos" ON progress_photos;
CREATE POLICY "delete_own_progress_photos" ON progress_photos FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ------------------------------------------------------------
-- Phase 2: Pin search_path on trigger functions
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_task_completed_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status <> 'completed' THEN
    NEW.completed_at = now();
  ELSIF NEW.status <> 'completed' THEN
    NEW.completed_at = NULL;
  END IF;
  RETURN NEW;
END;
$$;

-- ------------------------------------------------------------
-- Phase 3: Budget allocations table
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS budget_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (length(trim(category)) > 0),
  amount numeric NOT NULL CHECK (amount >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, category)
);

CREATE INDEX IF NOT EXISTS budget_allocations_project_id_idx ON budget_allocations(project_id);

ALTER TABLE budget_allocations ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON budget_allocations TO authenticated;
REVOKE ALL ON budget_allocations FROM anon;

DROP POLICY IF EXISTS "select_own_budget_allocations" ON budget_allocations;
CREATE POLICY "select_own_budget_allocations" ON budget_allocations FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_budget_allocations" ON budget_allocations;
CREATE POLICY "insert_own_budget_allocations" ON budget_allocations FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "update_own_budget_allocations" ON budget_allocations;
CREATE POLICY "update_own_budget_allocations" ON budget_allocations FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "delete_own_budget_allocations" ON budget_allocations;
CREATE POLICY "delete_own_budget_allocations" ON budget_allocations FOR DELETE
TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.sync_budget_allocation_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS budget_allocations_sync_updated_at ON budget_allocations;
CREATE TRIGGER budget_allocations_sync_updated_at
BEFORE UPDATE ON budget_allocations
FOR EACH ROW EXECUTE FUNCTION public.sync_budget_allocation_updated_at();

-- ------------------------------------------------------------
-- Phase 4: AI analyses table
-- ------------------------------------------------------------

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

-- ------------------------------------------------------------
-- Phase 4: Design previews table
-- ------------------------------------------------------------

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

-- ------------------------------------------------------------
-- Phase 4: Budget optimisations table
-- ------------------------------------------------------------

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

-- ------------------------------------------------------------
-- Phase 4: Product recommendations table
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS product_recommendations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  category text NOT NULL CHECK (length(trim(category)) > 0),
  estimated_price numeric CHECK (estimated_price IS NULL OR estimated_price >= 0),
  purchase_link text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS product_recommendations_project_id_idx ON product_recommendations(project_id);

CREATE OR REPLACE FUNCTION public.sync_product_recommendation_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS product_recommendations_sync_updated_at ON product_recommendations;
CREATE TRIGGER product_recommendations_sync_updated_at
BEFORE UPDATE ON product_recommendations
FOR EACH ROW EXECUTE FUNCTION public.sync_product_recommendation_updated_at();

ALTER TABLE product_recommendations ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON product_recommendations TO authenticated;
REVOKE ALL ON product_recommendations FROM anon;

DROP POLICY IF EXISTS "select_own_product_recommendations" ON product_recommendations;
CREATE POLICY "select_own_product_recommendations" ON product_recommendations FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_product_recommendations" ON product_recommendations;
CREATE POLICY "insert_own_product_recommendations" ON product_recommendations FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "update_own_product_recommendations" ON product_recommendations;
CREATE POLICY "update_own_product_recommendations" ON product_recommendations FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "delete_own_product_recommendations" ON product_recommendations;
CREATE POLICY "delete_own_product_recommendations" ON product_recommendations FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ============================================================================
-- Setup Complete! All tables, indexes, RLS policies, and triggers created.
-- ============================================================================