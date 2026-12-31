
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Sparkles, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  Spinner,
} from '@/components/ui';
import type { Project, RoomImage, DesignPreview, DesignStyle } from '@/lib/types';

const DESIGN_FUNCTION_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-room-makeover`;

const DESIGN_STYLES: { value: DesignStyle; label: string }[] = [
  { value: 'modern', label: 'Modern' },
  { value: 'minimalist', label: 'Minimalist' },
  { value: 'traditional_indian', label: 'Traditional Indian' },
  { value: 'scandinavian', label: 'Scandinavian' },
  { value: 'industrial', label: 'Industrial' },
  { value: 'bohemian', label: 'Bohemian' },
  { value: 'contemporary', label: 'Contemporary' },
  { value: 'custom', label: 'Custom' },
];

const MAKEOVER_PREFERENCES = [
  { value: 'wall_colour', label: 'Wall Colour Changes' },
  { value: 'furniture', label: 'Furniture Changes' },
  { value: 'lighting', label: 'Lighting Improvements' },
  { value: 'flooring', label: 'Floor Appearance' },
  { value: 'storage', label: 'Storage Improvements' },
  { value: 'decor', label: 'Decorative Elements' },
  { value: 'transformation', label: 'Overall Room Transformation' },
];

export function DesignGalleryPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [projects, setProjects] = useState<Project[]>([]);
  const [images, setImages] = useState<RoomImage[]>([]);
  const [designs, setDesigns] = useState<DesignPreview[]>([]);
  const [selectedProject, setSelectedProject] = useState('');
  const [selectedImage, setSelectedImage] = useState<RoomImage | null>(null);
  const [designStyle, setDesignStyle] = useState<DesignStyle>('modern');
  const [selectedPreferences, setSelectedPreferences] = useState<string[]>([]);
  const [userInstructions, setUserInstructions] = useState('');
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [designResult, setDesignResult] = useState<DesignPreview | null>(null);

  useEffect(() => {
    if (!user) return;
    loadProjects();
  }, [user]);

  async function loadProjects() {
    setLoading(true);
    setError(null);

    try {
      const [pRes, dRes] = await Promise.all([
        supabase.from('projects').select('*').order('name'),
        supabase
          .from('design_previews')
          .select('*')
          .order('created_at', { ascending: false }),
      ]);

      if (pRes.error) throw pRes.error;
      if (dRes.error) throw dRes.error;

      setProjects((pRes.data ?? []) as Project[]);
      setDesigns((dRes.data ?? []) as DesignPreview[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load projects.');
    } finally {
      setLoading(false);
    }
  }

  async function loadProjectImages(projectId: string) {
    setLoading(true);
    setError(null);

    try {
      const { data, error: err } = await supabase
        .from('room_images')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at');

      if (err) throw err;

      setImages((data ?? []) as RoomImage[]);
      setSelectedImage(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load photographs.');
    } finally {
      setLoading(false);
    }
  }

  function togglePreference(value: string) {
    setSelectedPreferences((prev) =>
      prev.includes(value)
        ? prev.filter((v) => v !== value)
        : [...prev, value]
    );
  }

  async function handleGenerate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!selectedImage || !selectedProject || !user) return;

    setError(null);
    setGenerating(true);
    setDesignResult(null);

    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;

      if (!token) {
        setError('You must be signed in to generate designs.');
        return;
      }

      const response = await fetch(DESIGN_FUNCTION_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          project_id: selectedProject,
          source_image_path: selectedImage.storage_path,
          design_style: designStyle,
          makeover_preferences: Object.fromEntries(
            selectedPreferences.map((p) => [p, true])
          ),
          user_instructions: userInstructions,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setError(result.error || 'Design generation failed.');
        return;
      }

      setDesignResult(result.design as DesignPreview);
      setDesigns((prev) => [result.design as DesignPreview, ...prev]);
      setStep(3);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Design generation request failed.'
      );
    } finally {
      setGenerating(false);
    }
  }

  async function handleDeleteDesign(id: string, path: string) {
    if (!window.confirm('Delete this design preview? This cannot be undone.')) {
      return;
    }

    try {
      const { error: delErr } = await supabase
        .from('design_previews')
        .delete()
        .eq('id', id);

      if (delErr) throw delErr;

      try {
        await supabase.storage.from('room-photos').remove([path]);
      } catch {
        // Storage cleanup failure does not prevent deleting the database record.
      }

      setDesigns((prev) => prev.filter((d) => d.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete design.');
    }
  }

  const projectDesigns = useMemo(
    () => designs.filter((d) => d.project_id === selectedProject),
    [designs, selectedProject]
  );

  if (loading) {
    return <Spinner label="Loading..." />;
  }

  if (projects.length === 0) {
    return (
      <div>
        <PageHeader
          title="Design Gallery"
          subtitle="Generate AI-powered room makeover previews."
        />

        {error && <ErrorState message={error} />}

        <EmptyState
          icon={Sparkles}
          title="No projects yet"
          description="Create a renovation project and upload photographs before generating makeover designs."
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
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Design Gallery"
        subtitle="Generate AI-powered room makeover previews and save them to your projects."
      />

      {error && <ErrorState message={error} />}

      {/* Step Indicator */}
      <div className="mb-6 flex items-center justify-between">
        <ol className="flex items-center gap-2">
          {[
            { id: 1, label: 'Select Project' },
            { id: 2, label: 'Select Photograph' },
            { id: 3, label: 'Choose Style & Preferences' },
            { id: 4, label: 'Generate Makeover' },
            { id: 5, label: 'View Designs' },
          ].map((s, i) => (
            <li key={s.id} className="flex flex-1 items-center gap-2">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  i < step
                    ? 'bg-primary-700 text-white'
                    : i === step
                      ? 'bg-primary-100 text-primary-800 ring-2 ring-primary-600'
                      : 'bg-neutral-100 text-neutral-400'
                }`}
              >
                {i < step ? (
                  <span className="h-3 w-3 rounded-full bg-current" />
                ) : (
                  i + 1
                )}
              </span>

              <span
                className={`hidden text-sm font-medium sm:block ${
                  i === step ? 'text-charcoal-900' : 'text-neutral-400'
                }`}
              >
                {s.label}
              </span>

              {i < 4 && (
                <span className="h-px flex-1 bg-neutral-200" />
              )}
            </li>
          ))}
        </ol>
      </div>

      {/* Step 0: Select Project */}
      {step === 0 && (
        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="p-6 lg:col-span-2">
            <h3 className="mb-4 font-display text-base font-semibold text-charcoal-900">
              Select Project
            </h3>

            <div className="space-y-3">
              {projects.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setSelectedProject(p.id);
                    setStep(1);
                    loadProjectImages(p.id);
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl border p-3 transition-colors ${
                    selectedProject === p.id
                      ? 'border-primary-200 bg-primary-50 text-primary-800'
                      : 'border-neutral-200 bg-white text-charcoal-700 hover:border-primary-300 hover:bg-primary-50'
                  }`}
                >
                  <span className="flex-1 truncate">{p.name}</span>
                  <span className="text-xs text-neutral-400">
                    {p.room_type.replace('_', ' ')}
                  </span>
                </button>
              ))}
            </div>
          </Card>

          <div className="space-y-6 lg:col-span-3">
            <Card className="p-5">
              <h3 className="mb-3 font-display text-base font-semibold text-charcoal-900">
                How it works
              </h3>

              <ol className="space-y-4 text-sm text-neutral-600">
                <li className="flex gap-3">
                  <span className="shrink-0 rounded-full bg-primary-100 px-2 py-0.5 text-xs text-primary-800">1</span>
                  Select a renovation project with uploaded photographs.
                </li>
                <li className="flex gap-3">
                  <span className="shrink-0 rounded-full bg-primary-100 px-2 py-0.5 text-xs text-primary-800">2</span>
                  Choose a photograph as the reference image.
                </li>
                <li className="flex gap-3">
                  <span className="shrink-0 rounded-full bg-primary-100 px-2 py-0.5 text-xs text-primary-800">3</span>
                  Pick a design style and makeover preferences.
                </li>
                <li className="flex gap-3">
                  <span className="shrink-0 rounded-full bg-primary-100 px-2 py-0.5 text-xs text-primary-800">4</span>
                  Generate an AI makeover preview.
                </li>
                <li className="flex gap-3">
                  <span className="shrink-0 rounded-full bg-primary-100 px-2 py-0.5 text-xs text-primary-800">5</span>
                  Save and view your design gallery.
                </li>
              </ol>
            </Card>

            <Card className="border-neutral-200 bg-neutral-50 p-5">
              <h4 className="mb-2 text-sm font-semibold text-charcoal-800">
                Important
              </h4>
              <p className="text-xs leading-relaxed text-neutral-600">
                Design generation requires an image-generation API configured
                on the server. If not configured, you will see a configuration
                message. Generated concepts are design ideas, not
                construction-accurate plans.
              </p>
            </Card>
          </div>
        </div>
      )}

      {/* Step 1: Select Photograph */}
      {step === 1 && (
        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="p-6 lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-charcoal-900">
                Select Photograph
              </h3>
              <Button variant="secondary" onClick={() => setStep(0)}>
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
            </div>

            <p className="mb-4 text-sm text-neutral-500">
              Choose a room photograph as the reference:
            </p>

            <div className="max-h-[500px] space-y-3 overflow-y-auto pr-2">
              {images.length === 0 ? (
                <div className="rounded-xl border border-dashed border-neutral-200 bg-neutral-50 p-6 text-center">
                  <p className="text-sm text-neutral-500">
                    No photographs uploaded for this project.
                  </p>
                  <Button
                    variant="secondary"
                    onClick={() => navigate(`/projects/${selectedProject}`)}
                    className="mt-3"
                  >
                    Go to Project
                  </Button>
                </div>
              ) : (
                images.map((img) => (
                  <button
                    key={img.id}
                    onClick={() => {
                      setSelectedImage(img);
                      setStep(2);
                    }}
                    className={`flex items-center gap-3 rounded-xl border p-3 transition-colors ${
                      selectedImage?.id === img.id
                        ? 'border-primary-200 bg-primary-50'
                        : 'border-neutral-200 bg-white hover:border-primary-300 hover:bg-primary-50'
                    }`}
                  >
                    <div className="shrink-0 overflow-hidden rounded-xl border border-neutral-200">
                      <span className="flex h-16 w-24 items-center justify-center text-xs text-neutral-400">
                        Photo
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-charcoal-900">
                        {img.angle_label || 'Unlabelled angle'}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {new Date(img.created_at).toLocaleDateString('en-IN')}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Step 2: Choose Style & Preferences */}
      {step === 2 && selectedImage && (
        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="p-6 lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-charcoal-900">
                Choose Style & Preferences
              </h3>
              <Button variant="secondary" onClick={() => setStep(1)}>
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
            </div>

            <form onSubmit={handleGenerate} className="space-y-5">
              <div>
                <label className="mb-2 block text-sm font-medium text-charcoal-800">
                  Design Style
                </label>

                <div className="grid grid-cols-2 gap-3">
                  {DESIGN_STYLES.map((style) => (
                    <button
                      key={style.value}
                      type="button"
                      onClick={() => setDesignStyle(style.value)}
                      className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                        designStyle === style.value
                          ? 'border-primary-600 bg-primary-700 text-white'
                          : 'border-neutral-200 bg-white text-charcoal-700 hover:border-primary-300 hover:bg-primary-50'
                      }`}
                    >
                      {style.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-charcoal-800">
                  Makeover Preferences
                </label>
                <p className="mb-3 text-xs text-neutral-500">
                  Select what you'd like to change:
                </p>

                <div className="grid grid-cols-2 gap-2">
                  {MAKEOVER_PREFERENCES.map((pref) => (
                    <button
                      key={pref.value}
                      type="button"
                      onClick={() => togglePreference(pref.value)}
                      className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                        selectedPreferences.includes(pref.value)
                          ? 'border-primary-600 bg-primary-50 text-primary-800'
                          : 'border-neutral-200 bg-white text-charcoal-700 hover:border-primary-300'
                      }`}
                    >
                      {pref.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-charcoal-800">
                  Optional Instructions
                </label>
                <textarea
                  value={userInstructions}
                  onChange={(e) => setUserInstructions(e.target.value)}
                  rows={3}
                  placeholder="e.g. Keep the wooden sofa, add more plants, warm lighting..."
                  className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-charcoal-900 placeholder:text-neutral-400 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                />
              </div>

              <Button type="submit" loading={generating} className="w-full">
                {generating ? 'Generating Makeover...' : 'Generate Design Preview'}
                <Sparkles className="ml-2 h-4 w-4" />
              </Button>
            </form>
          </Card>

          <div className="space-y-6 lg:col-span-3">
            <Card className="p-5">
              <h3 className="mb-3 font-display text-base font-semibold text-charcoal-900">
                Reference Photograph
              </h3>
              <div className="mb-3 flex aspect-video items-center justify-center rounded-xl border border-neutral-200 bg-neutral-100">
                <span className="text-sm text-neutral-400">Selected photo</span>
              </div>
              <p className="text-xs text-neutral-500">
                {selectedImage.angle_label || 'Unlabelled angle'}
              </p>
            </Card>

            <Card className="border-neutral-200 bg-neutral-50 p-5">
              <h4 className="mb-2 text-sm font-semibold text-charcoal-800">
                Design Styles
              </h4>
              <ul className="space-y-1 text-sm text-neutral-600">
                {DESIGN_STYLES.map((s) => (
                  <li key={s.value} className="flex justify-between">
                    <span>{s.label}</span>
                    <span className="text-xs text-neutral-400">
                      {designStyle === s.value ? 'Selected' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}

      {/* Step 3: Generated Design */}
      {step === 3 && designResult && (
        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="p-6 lg:col-span-2">
            <div className="mb-6 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-charcoal-900">
                Generated Design
              </h3>
              <Button variant="secondary" onClick={() => setStep(4)}>
                View Gallery <ArrowLeft className="h-4 w-4" />
              </Button>
            </div>

            <div className="space-y-4">
              <div className="mb-4 flex aspect-video items-center justify-center rounded-xl border border-neutral-200 bg-neutral-100">
                <span className="text-sm text-neutral-400">
                  Generated design preview
                </span>
              </div>

              <p className="text-xs font-medium text-charcoal-700">Style</p>
              <span className="inline-block rounded-lg bg-primary-100 px-3 py-1 text-xs font-medium text-primary-800">
                {designResult.design_style.replace('_', ' ')}
              </span>

              <p className="mt-2 text-xs text-neutral-500">
                Generated design concepts are ideas, not construction-accurate plans.
              </p>
            </div>
          </Card>
        </div>
      )}

      {/* Step 4: Design Gallery */}
      {step === 4 && (
        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="p-6 lg:col-span-2">
            <div className="mb-6 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-charcoal-900">
                Design Gallery
              </h3>
              <Button variant="secondary" onClick={() => setStep(0)}>
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
            </div>

            <div className="space-y-3">
              {projectDesigns.length === 0 ? (
                <div className="rounded-xl border border-dashed border-neutral-200 bg-neutral-50 p-6 text-center">
                  <p className="text-sm text-neutral-500">
                    No designs generated yet.
                  </p>
                </div>
              ) : (
                projectDesigns.map((d) => (
                  <Card
                    key={d.id}
                    className="cursor-pointer p-3 transition-colors hover:bg-neutral-50"
                  >
                    <p className="truncate text-sm font-medium text-charcoal-900">
                      {d.design_style.replace('_', ' ')} Design
                    </p>

                    <p className="text-xs text-neutral-500">
                      {d.generation_status} ·{' '}
                      {new Date(d.created_at).toLocaleDateString('en-IN')}
                    </p>

                    <button
                      onClick={() =>
                        handleDeleteDesign(d.id, d.generated_image_path)
                      }
                      className="mt-2 text-xs font-medium text-error-600 hover:text-error-700"
                    >
                      <Trash2 className="mr-1 inline h-4 w-4" /> Delete
                    </button>
                  </Card>
                ))
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
