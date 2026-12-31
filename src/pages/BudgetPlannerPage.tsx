
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Plus, Trash2, Wallet, Sparkles, Check } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, EmptyState, ErrorState, Input, PageHeader, Select, Spinner } from '@/components/ui';
import { formatINR } from '@/lib/format';
import type { Project, BudgetActivity } from '@/lib/types';

interface Allocation {
  id: string;
  project_id: string;
  category: string;
  amount: string | number;
}

interface Expense {
  id: string;
  project_id: string;
  category: string;
  amount: string | number;
}

const categories = [
  'paint',
  'primer',
  'wallpaper',
  'lighting',
  'decorations',
  'storage',
  'furniture',
  'tools',
  'labour',
  'miscellaneous',
];

function titleCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function BudgetPlannerPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [selectedProject, setSelectedProject] = useState('');
  const [category, setCategory] = useState('paint');
  const [amount, setAmount] = useState('');
  const [editing, setEditing] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* 0/1 Knapsack budget optimisation state */
  const [optActivities, setOptActivities] = useState<BudgetActivity[]>([]);
  const [optBudget, setOptBudget] = useState('');
  const [optActivityName, setOptActivityName] = useState('');
  const [optActivityCost, setOptActivityCost] = useState('');
  const [optActivityBenefit, setOptActivityBenefit] = useState('');
  const [optActivityEssential, setOptActivityEssential] = useState(true);
  const [optActivityPriority, setOptActivityPriority] = useState<'high' | 'medium' | 'low'>('medium');

  const [optResult, setOptResult] = useState<{
    selected: BudgetActivity[];
    postponed: BudgetActivity[];
    totalCost: number;
    totalBenefit: number;
    remaining: number;
    utilisation: number;
  } | null>(null);

  const [optimising, setOptimising] = useState(false);
  const [optSaving, setOptSaving] = useState(false);

  /**
   * 0/1 Knapsack algorithm for budget optimisation.
   * Maximises total benefit subject to budget constraint.
   * Deterministic calculation in TypeScript — no LLM involved.
   */
  function knapsack(
    activities: BudgetActivity[],
    budget: number
  ): {
    selected: BudgetActivity[];
    postponed: BudgetActivity[];
    totalCost: number;
    totalBenefit: number;
    remaining: number;
    utilisation: number;
  } {
    const n = activities.length;
    const W = Math.floor(budget);

    const dp: number[][] = Array.from(
      { length: n + 1 },
      () => Array(W + 1).fill(0)
    );

    const keep: boolean[][] = Array.from(
      { length: n + 1 },
      () => Array(W + 1).fill(false)
    );

    for (let i = 1; i <= n; i++) {
      const cost = Math.floor(activities[i - 1].cost);
      const benefit = activities[i - 1].benefit;

      for (let w = 0; w <= W; w++) {
        if (
          cost <= w &&
          dp[i - 1][w - cost] + benefit > dp[i - 1][w]
        ) {
          dp[i][w] = dp[i - 1][w - cost] + benefit;
          keep[i][w] = true;
        } else {
          dp[i][w] = dp[i - 1][w];
        }
      }
    }

    const selected: BudgetActivity[] = [];
    const postponed: BudgetActivity[] = [];

    let w = W;

    for (let i = n; i >= 1; i--) {
      if (keep[i][w]) {
        selected.push(activities[i - 1]);
        w -= Math.floor(activities[i - 1].cost);
      } else {
        postponed.push(activities[i - 1]);
      }
    }

    const totalCost = selected.reduce((sum, a) => sum + a.cost, 0);
    const totalBenefit = selected.reduce((sum, a) => sum + a.benefit, 0);
    const remaining = budget - totalCost;
    const utilisation = budget > 0
      ? Math.round((totalCost / budget) * 100)
      : 0;

    return {
      selected,
      postponed,
      totalCost,
      totalBenefit,
      remaining,
      utilisation,
    };
  }

  useEffect(() => {
    if (!user) return;

    let cancelled = false;

    (async () => {
      try {
        const [pRes, aRes, eRes] = await Promise.all([
          supabase.from('projects').select('*').order('name'),
          supabase
            .from('budget_allocations')
            .select('id, project_id, category, amount')
            .order('category'),
          supabase.from('expenses').select('id, project_id, category, amount'),
        ]);

        if (pRes.error) throw pRes.error;
        if (aRes.error) throw aRes.error;
        if (eRes.error) throw eRes.error;

        if (cancelled) return;

        const loadedProjects = (pRes.data ?? []) as Project[];

        setProjects(loadedProjects);
        setAllocations((aRes.data ?? []) as Allocation[]);
        setExpenses((eRes.data ?? []) as Expense[]);

        if (loadedProjects[0]) {
          setSelectedProject(loadedProjects[0].id);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Failed to load budget data.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  const project = projects.find(
    (item) => item.id === selectedProject
  ) ?? null;

  const projectAllocations = allocations.filter(
    (item) => item.project_id === selectedProject
  );

  const projectExpenses = expenses.filter(
    (item) => item.project_id === selectedProject
  );

  const plannedTotal = projectAllocations.reduce(
    (sum, item) => sum + Number(item.amount),
    0
  );

  const actualTotal = projectExpenses.reduce(
    (sum, item) => sum + Number(item.amount),
    0
  );

  const projectBudget = project ? Number(project.budget) : 0;
  const remaining = projectBudget - actualTotal;

  const utilisation = projectBudget > 0
    ? Math.round((actualTotal / projectBudget) * 100)
    : 0;

  const actualByCategory = useMemo(() => {
    const result: Record<string, number> = {};

    for (const expense of projectExpenses) {
      result[expense.category] =
        (result[expense.category] ?? 0) + Number(expense.amount);
    }

    return result;
  }, [projectExpenses]);

  async function addAllocation() {
    if (!selectedProject || !category || !amount) {
      setError('Choose a category and enter a planned amount.');
      return;
    }

    const value = Number(amount);

    if (!Number.isFinite(value) || value < 0) {
      setError('Planned amount must be zero or a positive number.');
      return;
    }

    setSaving(true);
    setError(null);

    const { data, error: err } = await supabase
      .from('budget_allocations')
      .insert({
        project_id: selectedProject,
        category,
        amount: value,
      })
      .select('id, project_id, category, amount')
      .maybeSingle();

    setSaving(false);

    if (err) {
      return setError(
        err.message.includes('duplicate')
          ? 'That category already has a planned amount for this project.'
          : err.message
      );
    }

    if (data) {
      setAllocations((items) =>
        [...items, data as Allocation].sort(
          (a, b) => a.category.localeCompare(b.category)
        )
      );
    }

    setAmount('');
  }

  async function updateAllocation(item: Allocation) {
    const value = Number(editing[item.id]);

    if (!Number.isFinite(value) || value < 0) {
      setError('Planned amount must be zero or a positive number.');
      return;
    }

    setSaving(true);
    setError(null);

    const { error: err } = await supabase
      .from('budget_allocations')
      .update({ amount: value })
      .eq('id', item.id);

    setSaving(false);

    if (err) return setError(err.message);

    setAllocations((items) =>
      items.map((current) =>
        current.id === item.id
          ? { ...current, amount: value }
          : current
      )
    );

    setEditing((values) => {
      const next = { ...values };
      delete next[item.id];
      return next;
    });
  }

  async function deleteAllocation(item: Allocation) {
    if (!window.confirm(
      `Remove the planned ${titleCase(item.category)} allocation?`
    )) return;

    const { error: err } = await supabase
      .from('budget_allocations')
      .delete()
      .eq('id', item.id);

    if (err) return setError(err.message);

    setAllocations((items) =>
      items.filter((current) => current.id !== item.id)
    );
  }

  /* Knapsack activity handlers */

  function addOptActivity() {
    if (!optActivityName.trim()) {
      setError('Please enter an activity name.');
      return;
    }

    const cost = Number(optActivityCost);
    const benefit = Number(optActivityBenefit);

    if (!Number.isFinite(cost) || cost < 0) {
      setError('Cost must be a non-negative number.');
      return;
    }

    if (!Number.isFinite(benefit) || benefit < 0) {
      setError('Benefit must be a non-negative number.');
      return;
    }

    const newActivity: BudgetActivity = {
      id: crypto.randomUUID(),
      name: optActivityName.trim(),
      category: 'general',
      cost,
      benefit,
      essential: optActivityEssential,
      priority: optActivityPriority,
    };

    setOptActivities((prev) => [...prev, newActivity]);
    setOptActivityName('');
    setOptActivityCost('');
    setOptActivityBenefit('');
    setOptActivityEssential(true);
    setOptActivityPriority('medium');
    setError(null);
  }

  function removeOptActivity(id: string) {
    setOptActivities((prev) =>
      prev.filter((a) => a.id !== id)
    );

    setOptResult(null);
  }

  async function runOptimisation() {
    if (!selectedProject) {
      setError('Please select a project.');
      return;
    }

    const budget = Number(optBudget);

    if (!Number.isFinite(budget) || budget < 0) {
      setError('Please enter a valid total budget.');
      return;
    }

    if (optActivities.length === 0) {
      setError('Please add at least one activity.');
      return;
    }

    setOptimising(true);
    setError(null);

    try {
      const result = knapsack(optActivities, budget);
      setOptResult(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Optimisation failed.'
      );
    } finally {
      setOptimising(false);
    }
  }

  async function saveOptimisation() {
    if (!optResult || !selectedProject || !user) return;

    setOptSaving(true);
    setError(null);

    try {
      const { error: err } = await supabase
        .from('budget_optimisations')
        .insert({
          project_id: selectedProject,
          user_id: user.id,
          total_budget: Number(optBudget),
          total_benefit: optResult.totalBenefit,
          remaining_budget: optResult.remaining,
          utilisation_percentage: optResult.utilisation,
          selected_activities: optResult.selected,
          postponed_activities: optResult.postponed,
        })
        .select()
        .single();

      if (err) throw err;

      setOptResult(null);
      setOptActivities([]);
      setOptBudget('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to save optimisation.'
      );
    } finally {
      setOptSaving(false);
    }
  }

  if (loading) {
    return <Spinner label="Loading budget data..." />;
  }

  if (error && projects.length === 0) {
    return (
      <div>
        <PageHeader
          title="Budget Planner"
          subtitle="Plan your renovation spend and compare it with actual expenses."
        />
        <ErrorState message={error} />
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div>
        <PageHeader
          title="Budget Planner"
          subtitle="Plan your renovation spend and compare it with actual expenses."
        />
        <EmptyState
          icon={Wallet}
          title="Create a project first"
          description="Your project budget and expenses power this planner. Create a project to start planning."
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

  const maxCategoryValue = Math.max(
    1,
    ...projectAllocations.map((item) =>
      Math.max(
        Number(item.amount),
        actualByCategory[item.category] ?? 0
      )
    )
  );

  return (
    <div>
      <PageHeader
        title="Budget Planner"
        subtitle="Plan your renovation spend and compare it with actual expenses."
      />

      {error && <ErrorState message={error} />}

      <div className="space-y-6">
        <Card className="p-5">
          <Select
            label="Project"
            value={selectedProject}
            onChange={setSelectedProject}
            options={projects.map((item) => ({
              value: item.id,
              label: item.name,
            }))}
          />
        </Card>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard label="Project budget" value={formatINR(projectBudget)} />
          <SummaryCard label="Planned allocations" value={formatINR(plannedTotal)} />
          <SummaryCard label="Actual spending" value={formatINR(actualTotal)} />
          <SummaryCard
            label="Remaining budget"
            value={formatINR(remaining)}
            tone={remaining < 0 ? 'error' : 'success'}
          />
        </div>

        <Card className="p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-charcoal-900">
                Budget utilisation
              </h2>
              <p className="mt-1 text-sm text-neutral-500">
                Actual spending against the budget set for {project?.name}.
              </p>
            </div>

            <span
              className={`text-2xl font-semibold ${
                utilisation > 100
                  ? 'text-error-600'
                  : 'text-primary-800'
              }`}
            >
              {utilisation}%
            </span>
          </div>

          <div className="mt-5 h-3 overflow-hidden rounded-full bg-neutral-100">
            <div
              className={`h-full rounded-full transition-all ${
                utilisation > 100 ? 'bg-error-600' : 'bg-primary-700'
              }`}
              style={{ width: `${Math.min(utilisation, 100)}%` }}
            />
          </div>

          {utilisation > 100 && (
            <p className="mt-3 flex items-center gap-2 text-sm text-error-700">
              <AlertTriangle className="h-4 w-4" />
              Actual spending is above the project budget.
            </p>
          )}
        </Card>

        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="p-6 lg:col-span-2">
            <h2 className="font-display text-base font-semibold text-charcoal-900">
              Add planned category
            </h2>

            <p className="mt-1 text-xs leading-relaxed text-neutral-500">
              These are your own planning figures. Add supplier quotes when you have them.
            </p>

            <div className="mt-5 space-y-4">
              <Select
                label="Category"
                value={category}
                onChange={setCategory}
                options={categories
                  .filter(
                    (item) =>
                      !projectAllocations.some(
                        (allocation) => allocation.category === item
                      )
                  )
                  .map((item) => ({
                    value: item,
                    label: titleCase(item),
                  }))}
              />

              <Input
                label="Planned amount"
                type="number"
                min="0"
                step="any"
                value={amount}
                onChange={setAmount}
                suffix="INR"
                required
              />

              <Button onClick={addAllocation} loading={saving} className="w-full">
                <Plus className="h-4 w-4" />
                Add category
              </Button>
            </div>
          </Card>

          <Card className="divide-y divide-neutral-100 lg:col-span-3">
            <div className="flex items-center justify-between px-5 py-4">
              <div>
                <h2 className="font-display text-base font-semibold text-charcoal-900">
                  Planned vs actual
                </h2>
                <p className="mt-1 text-xs text-neutral-500">
                  Actuals come from your Expense Tracker.
                </p>
              </div>
            </div>

            {projectAllocations.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm text-neutral-500">
                  No planned categories yet.
                </p>
                <p className="mt-1 text-xs text-neutral-400">
                  Add your first allocation to start comparing spend.
                </p>
              </div>
            ) : (
              projectAllocations.map((item) => {
                const planned = Number(item.amount);
                const actual = actualByCategory[item.category] ?? 0;
                const editValue = editing[item.id] ?? String(planned);

                return (
                  <div key={item.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-charcoal-900">
                          {titleCase(item.category)}
                        </p>
                        <p className="mt-0.5 text-xs text-neutral-500">
                          Actual: {formatINR(actual)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <Input
                          label=""
                          type="number"
                          min="0"
                          step="any"
                          value={editValue}
                          onChange={(value) =>
                            setEditing((values) => ({
                              ...values,
                              [item.id]: value,
                            }))
                          }
                          suffix="INR"
                        />

                        <Button
                          variant="secondary"
                          onClick={() => updateAllocation(item)}
                          disabled={editing[item.id] === undefined}
                        >
                          Save
                        </Button>

                        <button
                          onClick={() => deleteAllocation(item)}
                          className="rounded-lg p-2 text-error-600 hover:bg-error-50"
                          aria-label={`Delete ${item.category} allocation`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 space-y-2">
                      <BudgetBar
                        label="Planned"
                        value={planned}
                        max={maxCategoryValue}
                        color="bg-primary-600"
                      />

                      <BudgetBar
                        label="Actual"
                        value={actual}
                        max={maxCategoryValue}
                        color={
                          actual > planned
                            ? 'bg-error-600'
                            : 'bg-success-500'
                        }
                      />
                    </div>
                  </div>
                );
              })
            )}
          </Card>
        </div>

        {/* Budget Optimisation - 0/1 Knapsack */}
        <Card className="p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-charcoal-900 flex items-center gap-2">
                <Sparkles className="h-5 w-5" />
                Budget Optimisation (0/1 Knapsack)
              </h2>

              <p className="mt-1 text-sm text-neutral-500">
                Select renovation activities within your budget to maximise total benefit. Deterministic calculation
                — no AI involved.
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="p-5 lg:col-span-2">
              <h3 className="font-display text-base font-semibold text-charcoal-900 mb-4">
                Add Activity
              </h3>

              <div className="space-y-4">
                <Input
                  label="Activity name"
                  value={optActivityName}
                  onChange={setOptActivityName}
                  placeholder="e.g. Paint feature wall"
                  required
                />

                <div className="grid grid-cols-2 gap-4">
                  <Input
                    label="Estimated cost (INR)"
                    type="number"
                    min="0"
                    step="any"
                    value={optActivityCost}
                    onChange={setOptActivityCost}
                    required
                  />

                  <Input
                    label="Benefit (1-100)"
                    type="number"
                    min="0"
                    step="1"
                    value={optActivityBenefit}
                    onChange={setOptActivityBenefit}
                    required
                  />
                </div>

                <div className="flex items-center gap-2">
                  <input
                    id="opt-essential"
                    type="checkbox"
                    checked={optActivityEssential}
                    onChange={(e) => setOptActivityEssential(e.target.checked)}
                    className="rounded border-neutral-300 text-primary-700 focus:ring-primary-600"
                  />

                  <label
                    htmlFor="opt-essential"
                    className="text-sm text-charcoal-700"
                  >
                    Essential activity
                  </label>
                </div>

                <Select
                  label="Priority"
                  value={optActivityPriority}
                  onChange={(value) =>
                    setOptActivityPriority(value as 'high' | 'medium' | 'low')
                  }
                  options={[
                    { value: 'high', label: 'High' },
                    { value: 'medium', label: 'Medium' },
                    { value: 'low', label: 'Low' },
                  ]}
                />

                <Input
                  label="Total budget for optimisation (INR)"
                  type="number"
                  min="0"
                  step="any"
                  value={optBudget}
                  onChange={setOptBudget}
                  required
                />

                <Button onClick={addOptActivity} className="w-full">
                  <Plus className="h-4 w-4" />
                  Add Activity
                </Button>
              </div>
            </Card>

            <Card className="p-5 lg:col-span-3 overflow-y-auto max-h-[600px]">
              <h3 className="font-display text-base font-semibold text-charcoal-900 mb-4">
                Activities ({optActivities.length})
              </h3>

              {optActivities.length === 0 ? (
                <p className="text-sm text-neutral-500 text-center py-8">
                  No activities added yet. Add renovation activities with cost and benefit to optimise.
                </p>
              ) : (
                <div className="space-y-3">
                  {optActivities.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl border border-neutral-100 bg-white"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-charcoal-900 truncate">
                          {a.name}
                        </p>

                        <p className="text-xs text-neutral-500">
                          {formatINR(a.cost)} · Benefit: {a.benefit} · {a.priority}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-medium ${
                            a.essential
                              ? 'bg-success-50 text-success-700'
                              : 'bg-neutral-100 text-neutral-600'
                          }`}
                        >
                          {a.essential ? 'Essential' : 'Optional'}
                        </span>

                        <button
                          onClick={() => removeOptActivity(a.id)}
                          className="rounded-lg p-1.5 text-error-600 hover:bg-error-50"
                          aria-label="Remove activity"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-4 flex items-center gap-3">
                <Input
                  label="Budget (INR)"
                  type="number"
                  min="0"
                  step="any"
                  value={optBudget}
                  onChange={setOptBudget}
                  required
                />

                <Button
                  onClick={runOptimisation}
                  loading={optimising}
                  className="w-full"
                >
                  {optimising ? 'Optimising...' : 'Run Optimisation'}
                </Button>
              </div>
            </Card>
          </div>

          {optResult && (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SummaryCard
                label="Total Budget"
                value={formatINR(Number(optBudget))}
              />

              <SummaryCard
                label="Selected Cost"
                value={formatINR(optResult.totalCost)}
              />

              <SummaryCard
                label="Total Benefit"
                value={String(optResult.totalBenefit)}
              />

              <SummaryCard
                label="Remaining"
                value={formatINR(optResult.remaining)}
                tone={optResult.remaining < 0 ? 'error' : 'success'}
              />
            </div>
          )}

          {optResult && (
            <Card className="mt-6 p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-base font-semibold text-charcoal-900">
                  Optimisation Results
                </h3>

                <Button
                  onClick={saveOptimisation}
                  loading={optSaving}
                  disabled={!optResult}
                >
                  <Check className="h-4 w-4 mr-2" />
                  Save Results
                </Button>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div>
                  <h4 className="text-sm font-semibold text-charcoal-800 mb-3">
                    Recommended Activities
                  </h4>

                  {optResult.selected.length === 0 ? (
                    <p className="text-sm text-neutral-500">
                      No activities fit within the budget.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {optResult.selected.map((a) => (
                        <div
                          key={a.id}
                          className="flex items-center justify-between p-2 rounded-lg bg-success-50 border border-success-100"
                        >
                          <div>
                            <p className="text-sm font-medium text-charcoal-900">
                              {a.name}
                            </p>

                            <p className="text-xs text-neutral-500">
                              {formatINR(a.cost)} · Benefit {a.benefit}
                            </p>
                          </div>

                          <span className="text-sm font-semibold text-success-700">
                            {formatINR(a.cost)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-charcoal-800 mb-3">
                    Postponed Activities
                  </h4>

                  {optResult.postponed.length === 0 ? (
                    <p className="text-sm text-neutral-500">
                      All activities fit within budget.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {optResult.postponed.map((a) => (
                        <div
                          key={a.id}
                          className="flex items-center justify-between p-2 rounded-lg bg-neutral-50 border border-neutral-100"
                        >
                          <div>
                            <p className="text-sm font-medium text-charcoal-900">
                              {a.name}
                            </p>

                            <p className="text-xs text-neutral-500">
                              {formatINR(a.cost)} · Benefit {a.benefit}
                            </p>
                          </div>

                          <span className="text-sm font-semibold text-neutral-500">
                            {formatINR(a.cost)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-neutral-100">
                <p className="text-sm text-charcoal-700">
                  <strong>Budget utilisation:</strong> {optResult.utilisation}%
                </p>

                <p className="text-sm text-charcoal-700">
                  <strong>Remaining budget:</strong> {formatINR(optResult.remaining)}
                </p>

                <p className="text-xs text-neutral-500 mt-2">
                  Results are based on the costs and benefit scores you entered. Benefit scores are subjective —
                  adjust them to match your renovation priorities.
                </p>
              </div>
            </Card>
          )}
        </Card>
      </div>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string;
  tone?: 'default' | 'success' | 'error';
}) {
  const color =
    tone === 'error'
      ? 'text-error-600'
      : tone === 'success'
        ? 'text-success-700'
        : 'text-charcoal-900';

  return (
    <Card className="p-5">
      <p className="text-xs text-neutral-500">{label}</p>
      <p className={`mt-2 font-display text-xl font-semibold ${color}`}>
        {value}
      </p>
    </Card>
  );
}

function BudgetBar({
  label,
  value,
  max,
  color,
}: {
  label: string;
  value: number;
  max: number;
  color: string;
}) {
  return (
    <div className="flex items-center gap-3 text-xs">
      <span className="w-14 text-neutral-400">{label}</span>

      <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-100">
        <div
          className={`h-full rounded-full ${color}`}
          style={{
            width: `${Math.min((value / max) * 100, 100)}%`,
          }}
        />
      </div>

      <span className="w-20 text-right font-medium text-charcoal-700">
        {formatINR(value)}
      </span>
    </div>
  );
}
