/*
# Phase 4: Product recommendations table

1. Plain-English summary
- Stores user-curated product recommendations linked to a renovation project.
- Each product has a name, category, estimated price, purchase link and optional notes.
- Lets users track genuine products they plan to buy, with real prices and links.

2. New Tables
- `product_recommendations`
  - id (uuid, primary key, auto-generated)
  - project_id (uuid, NOT NULL, references projects, cascade delete)
  - user_id (uuid, NOT NULL, defaults to authenticated user, references auth.users)
  - name (text, NOT NULL, product name)
  - category (text, NOT NULL, e.g. paint, tiles, lighting, furniture, tools, fabric, hardware)
  - estimated_price (numeric, >= 0, optional estimated price in INR)
  - purchase_link (text, optional, genuine URL to buy the product)
  - notes (text, optional)
  - created_at, updated_at (timestamps, automatic)

3. Indexes
- product_recommendations(project_id) — per-project product list.

4. Security
- RLS ENABLED; grants to `authenticated` only (no anon).
- Owner-scoped policies matching the existing Phase 1/2/3/4 pattern.
*/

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
