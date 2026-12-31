import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, Plus, Pencil, ExternalLink, ShoppingCart } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Select,
  Spinner,
} from '@/components/ui';
import { formatINR } from '@/lib/format';
import type { Project } from '@/lib/types';
import type { ProductRecommendation } from '@/lib/types';

const PRODUCT_CATEGORIES = [
  'paint',
  'tiles',
  'wallpaper',
  'lighting',
  'furniture',
  'tools',
  'fabric',
  'hardware',
  'labour',
  'other',
] as const;

export function ProductRecommendationsPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [products, setProducts] = useState<ProductRecommendation[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

  const [form, setForm] = useState<{
    project_id: string;
    name: string;
    category: ProductCategory;
    estimated_price: string;
    purchase_link: string;
    notes: string;
  }>({
    project_id: '',
    name: '',
    category: 'paint',
    estimated_price: '',
    purchase_link: '',
    notes: '',
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const [pRes, prRes] = await Promise.all([
          supabase.from('projects').select('*').order('name'),
          supabase
            .from('product_recommendations')
            .select('*')
            .order('created_at', { ascending: false }),
        ]);
        if (pRes.error) throw pRes.error;
        if (prRes.error) throw prRes.error;
        if (cancelled) return;
        const loadedProjects = (pRes.data ?? []) as Project[];
        setProjects(loadedProjects);
        setProducts((prRes.data ?? []) as ProductRecommendation[]);
        if (loadedProjects[0] && !selectedProject) {
          setSelectedProject(loadedProjects[0].id);
        }
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : 'Failed to load products.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, selectedProject]);

  const projectProducts = useMemo(
    () => products.filter((p) => p.project_id === selectedProject),
    [products, selectedProject]
  );
  const totalEstimated = projectProducts.reduce(
    (sum, p) => sum + (Number(p.estimated_price) || 0),
    0
  );

  async function handleAdd() {
    if (!form.project_id || !form.name.trim()) {
      setError('Please choose a project and give the product a name.');
      return;
    }
    const price = form.estimated_price ? Number(form.estimated_price) : null;
    if (form.estimated_price && (isNaN(price!) || price! < 0)) {
      setError('Estimated price must be zero or a positive number.');
      return;
    }
    setSaving(true);
    setError(null);
    if (editingId) {
      const { error: err } = await supabase
        .from('product_recommendations')
        .update({
          name: form.name.trim(),
          category: form.category,
          estimated_price: price,
          purchase_link: form.purchase_link.trim() || null,
          notes: form.notes.trim() || null,
        })
        .eq('id', editingId);
      setSaving(false);
      if (err) return setError(err.message);
      setProducts((xs) =>
        xs.map((p) =>
          p.id === editingId
            ? {
                ...p,
                name: form.name.trim(),
                category: form.category,
                estimated_price: price,
                purchase_link: form.purchase_link.trim() || null,
                notes: form.notes.trim() || null,
              }
            : p
        )
      );
      setEditingId(null);
    } else {
      const { data: created, error: err } = await supabase
        .from('product_recommendations')
        .insert({
          project_id: form.project_id,
          name: form.name.trim(),
          category: form.category,
          estimated_price: price,
          purchase_link: form.purchase_link.trim() || null,
          notes: form.notes.trim() || null,
        })
        .select()
        .single();
      setSaving(false);
      if (err) return setError(err.message);
      if (created) setProducts((ps) => [created as ProductRecommendation, ...ps]);
    }
    setForm({
      project_id: form.project_id,
      name: '',
      category: 'paint',
      estimated_price: '',
      purchase_link: '',
      notes: '',
    });
  }

  function handleEdit(product: ProductRecommendation) {
    setForm({
      project_id: product.project_id,
      name: product.name,
      category: product.category as typeof form.category,
      estimated_price: String(product.estimated_price ?? ''),
      purchase_link: product.purchase_link ?? '',
      notes: product.notes ?? '',
    });
    setEditingId(product.id);
  }

  function cancelEdit() {
    setEditingId(null);
    setForm({
      project_id: form.project_id,
      name: '',
      category: 'paint',
      estimated_price: '',
      purchase_link: '',
      notes: '',
    });
  }

  async function handleDelete(id: string, name: string) {
    if (!window.confirm(`Remove "${name}" from product recommendations?`)) return;
    const { error: err } = await supabase
      .from('product_recommendations')
      .delete()
      .eq('id', id);
    if (err) return setError(err.message);
    setProducts((xs) => xs.filter((p) => p.id !== id));
    if (editingId === id) cancelEdit();
  }

  if (loading) return <Spinner label="Loading products..." />;

  if (projects.length === 0) {
    return (
      <div>
        <PageHeader
          title="Product Recommendations"
          subtitle="Track products you plan to buy for your renovation."
        />
        <EmptyState
          icon={ShoppingCart}
          title="Create a project first"
          description="Create a renovation project before adding product recommendations."
          action={
            <Link
              to="/projects/new"
              className="rounded-xl bg-primary-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-primary-800"
            >
              Create Project
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Product Recommendations"
        subtitle="Save products with estimated prices and purchase links for your project."
      />
      {error && <ErrorState message={error} />}
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="p-6 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-base font-semibold text-charcoal-900">
              {editingId ? 'Edit Product' : 'Add Product'}
            </h3>
            {editingId && (
              <Button variant="secondary" onClick={cancelEdit}>
                Cancel
              </Button>
            )}
          </div>
          <div className="space-y-4">
            <Select
              label="Project"
              value={selectedProject}
              onChange={(v) => {
                setSelectedProject(v);
                setForm((f) => ({ ...f, project_id: v }));
              }}
              options={projects.map((p) => ({ value: p.id, label: p.name }))}
            />
            <Input
              label="Product name"
              value={form.name}
              onChange={(v) => setForm((f) => ({ ...f, name: v }))}
              placeholder="e.g. Asian Paints Royale Emulsion"
              required
            />
            <Select
              label="Category"
              value={form.category}
              onChange={(v) => setForm((f) => ({ ...f, category: v }))}
              options={PRODUCT_CATEGORIES.map((c) => ({
                value: c,
                label: c.charAt(0).toUpperCase() + c.slice(1),
              }))}
            />
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Estimated price (INR)"
                type="number"
                min="0"
                step="any"
                value={form.estimated_price}
                onChange={(v) => setForm((f) => ({ ...f, estimated_price: v }))}
                suffix="INR"
              />
              <Input
                label="Purchase link"
                type="url"
                value={form.purchase_link}
                onChange={(v) => setForm((f) => ({ ...f, purchase_link: v }))}
                placeholder="https://example.com/product"
              />
            </div>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-charcoal-800">
                Notes (optional)
              </span>
              <textarea
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                rows={3}
                placeholder="e.g. Matte finish, 5L pack, buy from local store"
                className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-charcoal-900 placeholder:text-neutral-400 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
            </label>
            <Button onClick={handleAdd} loading={saving} className="w-full">
              {editingId ? 'Save Changes' : <><Plus className="h-4 w-4" /> Add Product</>}
            </Button>
          </div>
        </Card>

        <div className="lg:col-span-3">
          {projectProducts.length === 0 ? (
            <EmptyState
              icon={ShoppingCart}
              title="No products yet"
              description="Add products you plan to purchase for this renovation project."
            />
          ) : (
            <Card className="divide-y divide-neutral-100">
              <div className="px-5 py-4">
                <p className="text-xs font-medium uppercase tracking-wide text-neutral-400">
                  Total estimated cost
                </p>
                <p className="mt-0.5 text-lg font-semibold text-charcoal-900">
                  {formatINR(totalEstimated)}
                </p>
              </div>
              {projectProducts.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-4 p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-charcoal-900 truncate">
                      {p.name}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {p.category} · {p.estimated_price ? formatINR(Number(p.estimated_price)) : 'Price not set'}
                    </p>
                    {p.notes && (
                      <p className="mt-1 text-xs text-neutral-600 truncate max-w-[200px]">
                        {p.notes}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {p.purchase_link && (
                      <a
                        href={p.purchase_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg p-2 text-primary-700 hover:bg-primary-50"
                        aria-label={`Buy ${p.name}`}
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                    <button
                      onClick={() => handleEdit(p)}
                      className="rounded-lg p-2 text-primary-700 hover:bg-primary-50"
                      aria-label={`Edit ${p.name}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(p.id, p.name)}
                      className="rounded-lg p-2 text-error-600 hover:bg-error-50"
                      aria-label={`Delete ${p.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
