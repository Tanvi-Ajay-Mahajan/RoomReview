import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, Plus, Wrench, Package, ShieldAlert } from 'lucide-react';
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

type TaskStatus = 'pending' | 'in_progress' | 'completed';
type TaskDifficulty = 'beginner' | 'intermediate' | 'advanced';

interface TaskItem {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  instructions: string | null;
  safety_notes: string | null;
  tools_needed: string[];
  materials_needed: string[];
  status: TaskStatus;
  difficulty: TaskDifficulty | null;
  estimated_cost: string | number | null;
  estimated_minutes: number | null;
}

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
];

const STATUS_BADGE: Record<TaskStatus, string> = {
  pending: 'bg-neutral-100 text-charcoal-700',
  in_progress: 'bg-primary-50 text-primary-800',
  completed: 'bg-success-50 text-success-700',
};

const DIFFICULTY_LABELS: Record<TaskDifficulty, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

function minutesLabel(mins: number | null): string {
  if (!mins || mins <= 0) return '';
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function TasksPage() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    project_id: '',
    title: '',
    description: '',
    instructions: '',
    safety_notes: '',
    tools_needed: '',
    materials_needed: '',
    difficulty: 'beginner' as TaskDifficulty,
    estimated_cost: '',
    estimated_minutes: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const [pRes, tRes] = await Promise.all([
          supabase.from('projects').select('*').order('name'),
          supabase
            .from('renovation_tasks')
            .select(
              'id, project_id, title, description, instructions, safety_notes, tools_needed, materials_needed, status, difficulty, estimated_cost, estimated_minutes'
            )
            .order('created_at', { ascending: false }),
        ]);
        if (pRes.error) throw pRes.error;
        if (tRes.error) throw tRes.error;
        if (cancelled) return;
        const ps = (pRes.data ?? []) as Project[];
        setProjects(ps);
        setTasks((tRes.data ?? []) as TaskItem[]);
        if (ps.length) {
          setForm((f) => (f.project_id ? f : { ...f, project_id: ps[0].id }));
        }
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : 'Failed to load tasks.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function handleAdd() {
    if (!form.project_id || !form.title.trim()) {
      setError('Please choose a project and give the task a title.');
      return;
    }
    const cost = form.estimated_cost ? Number(form.estimated_cost) : null;
    if (form.estimated_cost && (isNaN(cost!) || cost! < 0)) {
      setError('Estimated cost must be zero or a positive number.');
      return;
    }
    const mins = form.estimated_minutes ? Number(form.estimated_minutes) : null;
    if (
      form.estimated_minutes &&
      (isNaN(mins!) || !Number.isInteger(mins!) || mins! <= 0)
    ) {
      setError('Estimated time must be a positive whole number of minutes.');
      return;
    }
    setSaving(true);
    setError(null);
    const { data: created, error: err } = await supabase
      .from('renovation_tasks')
      .insert({
        project_id: form.project_id,
        title: form.title.trim(),
        description: form.description.trim() || null,
        instructions: form.instructions.trim() || null,
        safety_notes: form.safety_notes.trim() || null,
        tools_needed: form.tools_needed.trim()
          ? form.tools_needed.split(',').map((t) => t.trim()).filter(Boolean)
          : [],
        materials_needed: form.materials_needed.trim()
          ? form.materials_needed.split(',').map((t) => t.trim()).filter(Boolean)
          : [],
        difficulty: form.difficulty,
        estimated_cost: cost,
        estimated_minutes: mins,
      })
      .select(
        'id, project_id, title, description, instructions, safety_notes, tools_needed, materials_needed, status, difficulty, estimated_cost, estimated_minutes'
      )
      .single();
    setSaving(false);
    if (err) return setError(err.message);
    if (created) setTasks((ts) => [created as TaskItem, ...ts]);
    setForm((f) => ({
      ...f,
      title: '',
      description: '',
      instructions: '',
      safety_notes: '',
      tools_needed: '',
      materials_needed: '',
      difficulty: 'beginner',
      estimated_cost: '',
      estimated_minutes: '',
    }));
  }

  async function handleStatusChange(id: string, status: TaskStatus) {
    const { error: err } = await supabase
      .from('renovation_tasks')
      .update({ status })
      .eq('id', id);
    if (err) return setError(err.message);
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, status } : t)));
  }

  async function handleDelete(id: string, title: string) {
    if (!window.confirm(`Delete task "${title}"? This cannot be undone.`)) return;
    const { error: err } = await supabase
      .from('renovation_tasks')
      .delete()
      .eq('id', id);
    if (err) return setError(err.message);
    setTasks((ts) => ts.filter((t) => t.id !== id));
  }

  if (loading) return <Spinner label="Loading tasks..." />;

  const projectName = (id: string) =>
    projects.find((p) => p.id === id)?.name ?? 'Unknown project';

  const counts = {
    pending: tasks.filter((t) => t.status === 'pending').length,
    in_progress: tasks.filter((t) => t.status === 'in_progress').length,
    completed: tasks.filter((t) => t.status === 'completed').length,
  };

  return (
    <div>
      <PageHeader
        title="DIY Tasks"
        subtitle="Plan the hands-on work for each project and track it to done."
      />
      {error && <ErrorState message={error} />}

      {projects.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="No projects yet"
          description="Create a renovation project first, then plan its tasks here."
          action={
            <Link
              to="/projects/new"
              className="rounded-xl bg-primary-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-primary-800"
            >
              Create Project
            </Link>
          }
        />
      ) : (
        <>
          <div className="mb-6 grid grid-cols-3 gap-4">
            <Card className="p-4 text-center">
              <p className="text-2xl font-semibold text-charcoal-900">{counts.pending}</p>
              <p className="text-xs text-neutral-500">Pending</p>
            </Card>
            <Card className="p-4 text-center">
              <p className="text-2xl font-semibold text-primary-700">
                {counts.in_progress}
              </p>
              <p className="text-xs text-neutral-500">In Progress</p>
            </Card>
            <Card className="p-4 text-center">
              <p className="text-2xl font-semibold text-success-700">
                {counts.completed}
              </p>
              <p className="text-xs text-neutral-500">Completed</p>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="p-6 lg:col-span-2">
              <h3 className="font-display text-base font-semibold text-charcoal-900">
                Add Task
              </h3>
              <div className="mt-4 space-y-4">
                <Select
                  label="Project"
                  value={form.project_id}
                  onChange={(v) => setForm((f) => ({ ...f, project_id: v }))}
                  options={projects.map((p) => ({ value: p.id, label: p.name }))}
                />
                <Input
                  label="Task title"
                  value={form.title}
                  onChange={(v) => setForm((f) => ({ ...f, title: v }))}
                  placeholder="e.g. Sand and prime the feature wall"
                  required
                />
                <Select
                  label="Difficulty"
                  value={form.difficulty}
                  onChange={(v) =>
                    setForm((f) => ({ ...f, difficulty: v as TaskDifficulty }))
                  }
                  options={(Object.keys(DIFFICULTY_LABELS) as TaskDifficulty[]).map(
                    (d) => ({ value: d, label: DIFFICULTY_LABELS[d] })
                  )}
                />
                <div className="grid grid-cols-2 gap-4">
                  <Input
                    label="Est. cost"
                    type="number"
                    min="0"
                    step="any"
                    value={form.estimated_cost}
                    onChange={(v) => setForm((f) => ({ ...f, estimated_cost: v }))}
                    suffix="INR"
                  />
                  <Input
                    label="Est. time"
                    type="number"
                    min="1"
                    step="1"
                    value={form.estimated_minutes}
                    onChange={(v) => setForm((f) => ({ ...f, estimated_minutes: v }))}
                    suffix="min"
                  />
                </div>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-charcoal-800">
                    Step-by-step instructions
                  </span>
                  <textarea
                    value={form.instructions}
                    onChange={(e) => setForm((f) => ({ ...f, instructions: e.target.value }))}
                    rows={3}
                    placeholder="e.g. 1. Clean the wall surface. 2. Apply primer. 3. Paint with two coats."
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-charcoal-900 placeholder:text-neutral-400 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-charcoal-800">
                    Safety notes (optional)
                  </span>
                  <textarea
                    value={form.safety_notes}
                    onChange={(e) => setForm((f) => ({ ...f, safety_notes: e.target.value }))}
                    rows={2}
                    placeholder="e.g. Wear gloves, ensure ventilation, turn off power."
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-charcoal-900 placeholder:text-neutral-400 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  />
                </label>
                <div className="grid grid-cols-2 gap-4">
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-charcoal-800">
                      Tools needed (comma separated)
                    </span>
                    <input
                      value={form.tools_needed}
                      onChange={(e) => setForm((f) => ({ ...f, tools_needed: e.target.value }))}
                      placeholder="e.g. paintbrush, roller, sandpaper"
                      className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-charcoal-900 placeholder:text-neutral-400 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-charcoal-800">
                      Materials needed (comma separated)
                    </span>
                    <input
                      value={form.materials_needed}
                      onChange={(e) => setForm((f) => ({ ...f, materials_needed: e.target.value }))}
                      placeholder="e.g. paint, primer, drop cloth"
                      className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-charcoal-900 placeholder:text-neutral-400 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                    />
                  </label>
                </div>
                <Button onClick={handleAdd} loading={saving} className="w-full">
                  <Plus className="h-4 w-4" />
                  Add Task
                </Button>
              </div>
            </Card>

            <div className="lg:col-span-3">
              {tasks.length === 0 ? (
                <EmptyState
                  icon={Wrench}
                  title="No tasks planned"
                  description="Break your renovation into manageable DIY tasks and track each one to completion."
                />
              ) : (
                <Card className="divide-y divide-neutral-100">
                  {tasks.map((t) => (
                    <div key={t.id} className="p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-charcoal-900">
                            {t.title}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-neutral-500">
                            {projectName(t.project_id)}
                            {t.difficulty && ` · ${DIFFICULTY_LABELS[t.difficulty]}`}
                            {t.estimated_minutes
                              ? ` · ${minutesLabel(t.estimated_minutes)}`
                              : ''}
                            {t.estimated_cost != null &&
                              Number(t.estimated_cost) > 0 &&
                              ` · ${formatINR(Number(t.estimated_cost))}`}
                          </p>
                          {t.description && (
                            <p className="mt-1.5 text-xs leading-relaxed text-neutral-600">
                              {t.description}
                            </p>
                          )}
                          {t.instructions && (
                            <div className="mt-2 rounded-xl bg-neutral-50 p-3">
                              <p className="text-xs font-medium uppercase tracking-wide text-neutral-400 mb-1">
                                Instructions
                              </p>
                              <p className="text-xs text-charcoal-700 leading-relaxed">{t.instructions}</p>
                            </div>
                          )}
                          <div className="mt-2 flex flex-wrap gap-2">
                            {t.tools_needed?.length && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs text-primary-700 bg-primary-50">
                                <Package className="h-3 w-3" /> {t.tools_needed.join(', ')}
                              </span>
                            )}
                            {t.materials_needed?.length && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs text-primary-700 bg-primary-50">
                                <Package className="h-3 w-3" /> {t.materials_needed.join(', ')}
                              </span>
                            )}
                            {t.safety_notes && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs text-warning-700 bg-warning-50">
                                <ShieldAlert className="h-3 w-3" /> {t.safety_notes}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${STATUS_BADGE[t.status]}`}
                          >
                            {STATUS_LABELS_BY[t.status]}
                          </span>
                          <button
                            onClick={() => handleDelete(t.id, t.title)}
                            className="rounded-lg p-2 text-error-600 hover:bg-error-50"
                            aria-label={`Delete ${t.title}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      <div className="mt-3">
                        <select
                          value={t.status}
                          onChange={(e) => handleStatusChange(t.id, e.target.value as TaskStatus)}
                          aria-label={`Status for ${t.title}`}
                          className="appearance-none rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-sm text-charcoal-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                        >
                          {STATUS_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </Card>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const STATUS_LABELS_BY: Record<TaskStatus, string> = {
  pending: 'Pending',
  in_progress: 'In Progress',
  completed: 'Completed',
};
