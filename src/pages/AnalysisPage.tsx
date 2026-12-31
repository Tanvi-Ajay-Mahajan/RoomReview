import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Sparkles } from 'lucide-react';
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
import { formatINR } from '@/lib/format';
import type { Project, RoomImage, AIAnalysis } from '@/lib/types';

const ANALYSIS_FUNCTION_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-room-analysis`;

interface AnalysisStep {
  id: number;
  label: string;
  completed: boolean;
}

const analysisSteps: AnalysisStep[] = [
  { id: 1, label: 'Select Project', completed: false },
  { id: 2, label: 'Select Photograph', completed: false },
  { id: 3, label: 'AI Analysis', completed: false },
  { id: 4, label: 'Review Results', completed: false },
];

export function AnalysisPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [projects, setProjects] = useState<Project[]>([]);
  const [images, setImages] = useState<RoomImage[]>([]);
  const [analyses, setAnalyses] = useState<AIAnalysis[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>('');
  const [selectedImage, setSelectedImage] = useState<RoomImage | null>(null);
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AIAnalysis | null>(null);

  useEffect(() => {
    if (!user) return;
    loadProjects();
  }, [user]);

  async function loadProjects() {
    setLoading(true);
    setError(null);
    try {
      const [pRes, aRes] = await Promise.all([
        supabase.from('projects').select('*').order('name'),
        supabase.from('ai_analyses').select('*').order('created_at', { ascending: false }),
      ]);
      if (pRes.error) throw pRes.error;
      if (aRes.error) throw aRes.error;
      setProjects((pRes.data ?? []) as Project[]);
      setAnalyses((aRes.data ?? []) as AIAnalysis[]);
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

  async function handleAnalyze() {
    if (!selectedImage || !selectedProject || !user) return;
    setError(null);
    setAnalyzing(true);
    setAnalysisResult(null);

    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) {
        setError('You must be signed in to run AI analysis.');
        return;
      }

      const response = await fetch(ANALYSIS_FUNCTION_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          project_id: selectedProject,
          source_image_path: selectedImage.storage_path,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        setError(result.error || 'AI analysis failed.');
        return;
      }

      setAnalysisResult(result.analysis as AIAnalysis);
      setAnalyses((prev) => [result.analysis as AIAnalysis, ...prev]);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis request failed.');
    } finally {
      setAnalyzing(false);
      setLoading(false);
    }
  }

  const projectAnalyses = useMemo(() => analyses.filter((a) => a.project_id === selectedProject), [analyses, selectedProject]);

  if (loading) return <Spinner label="Loading..." />;

  if (projects.length === 0) {
    return (
      <div>
        <PageHeader title="AI Room Analysis" subtitle="Analyze your room photographs with AI." />
        <EmptyState
          icon={Sparkles}
          title="No projects yet"
          description="Create a renovation project and upload photographs before running AI analysis."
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
        title="AI Room Analysis"
        subtitle="Upload a room photograph and get an AI-powered assessment with recommendations."
      />
      {error && <ErrorState message={error} />}

      <div className="mb-6 flex items-center justify-between">
        <ol className="flex items-center gap-2">
          {analysisSteps.map((s, i) => (
            <li key={s.label} className="flex flex-1 items-center gap-2">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  i < step
                    ? 'bg-primary-700 text-white'
                    : i === step
                      ? 'bg-primary-100 text-primary-800 ring-2 ring-primary-600'
                      : 'bg-neutral-100 text-neutral-400'
                }`}
              >
                {i < step ? <span className="h-3 w-3 bg-current rounded-full" /> : i + 1}
              </span>
              <span
                className={`hidden text-sm font-medium sm:block ${
                  i === step ? 'text-charcoal-900' : 'text-neutral-400'
                }`}
              >
                {s.label}
              </span>
              {i < analysisSteps.length - 1 && <span className="h-px flex-1 bg-neutral-200" />}
            </li>
          ))}
        </ol>
      </div>

      {step === 0 && (
        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="p-6 lg:col-span-2">
            <h3 className="font-display text-base font-semibold text-charcoal-900 mb-4">Select Project</h3>
            <div className="space-y-3">
              {projects.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setSelectedProject(p.id);
                    setStep(1);
                    loadProjectImages(p.id);
                  }}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-colors ${
                    selectedProject === p.id
                      ? 'bg-primary-50 border-primary-200 text-primary-800'
                      : 'border-neutral-200 bg-white text-charcoal-700 hover:border-primary-300 hover:bg-primary-50'
                  }`}
                >
                  <span className="flex-1 truncate">{p.name}</span>
                  <span className="text-xs text-neutral-400">{p.room_type.replace('_', ' ')}</span>
                </button>
              ))}
            </div>
          </Card>

          <div className="lg:col-span-3 space-y-6">
            <Card className="p-5">
              <h3 className="font-display text-base font-semibold text-charcoal-900 mb-3">How it works</h3>
              <ol className="space-y-4 text-sm text-neutral-600">
                <li className="flex gap-3">
                  <span className="shrink-0 rounded-full bg-primary-100 text-primary-800 px-2 py-0.5 text-xs">1</span>
                  Select a renovation project with uploaded photographs.
                </li>
                <li className="flex gap-3">
                  <span className="shrink-0 rounded-full bg-primary-100 text-primary-800 px-2 py-0.5 text-xs">2</span>
                  Choose a photograph from different angles for analysis.
                </li>
                <li className="flex gap-3">
                  <span className="shrink-0 rounded-full bg-primary-100 text-primary-800 px-2 py-0.5 text-xs">3</span>
                  Submit for AI analysis using Google Gemini Vision.
                </li>
                <li className="flex gap-3">
                  <span className="shrink-0 rounded-full bg-primary-100 text-primary-800 px-2 py-0.5 text-xs">4</span>
                  Review the structured assessment and recommendations.
                </li>
              </ol>
            </Card>
            <Card className="p-5 bg-neutral-50 border-neutral-200">
              <h4 className="text-sm font-semibold text-charcoal-800 mb-2">Important</h4>
              <p className="text-xs text-neutral-600 leading-relaxed">
                AI analysis requires a configured Gemini API key on the server. If not configured, you will see a
                configuration message instead of results. Analysis results are estimates, not professional inspections.
              </p>
            </Card>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="p-6 lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-semibold text-charcoal-900">Select Photograph</h3>
              <Button variant="secondary" onClick={() => setStep(0)}>
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
            </div>
            <p className="text-sm text-neutral-500 mb-4">Choose a room photograph to analyze:</p>
            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2">
              {images.length === 0 ? (
                <div className="rounded-xl border border-dashed border-neutral-200 bg-neutral-50 p-6 text-center">
                  <p className="text-sm text-neutral-500">No photographs uploaded for this project.</p>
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
                    className={`flex items-center gap-3 p-3 rounded-xl border transition-colors ${
                      selectedImage?.id === img.id
                        ? 'bg-primary-50 border-primary-200'
                        : 'border-neutral-200 bg-white hover:border-primary-300 hover:bg-primary-50'
                    }`}
                  >
                    <div className="shrink-0 rounded-xl overflow-hidden border border-neutral-200">
                      <span className="flex h-16 w-24 items-center justify-center text-neutral-400 text-xs">
                        Photo
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-charcoal-900 truncate">
                        {img.angle_label || 'Unlabelled angle'}
                      </p>
                      <p className="text-xs text-neutral-500">{new Date(img.created_at).toLocaleDateString('en-IN')}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </Card>

          <div className="lg:col-span-3 space-y-6">
            {selectedImage && (
              <Card className="p-5">
                <h3 className="font-display text-base font-semibold text-charcoal-900 mb-3">Selected Photograph</h3>
                <div className="aspect-video rounded-xl border border-neutral-200 bg-neutral-100 flex items-center justify-center mb-3">
                  <span className="text-neutral-400 text-sm">Photo preview</span>
                </div>
                <p className="text-xs text-neutral-500">
                  {selectedImage.angle_label || 'Unlabelled angle'} · {new Date(selectedImage.created_at).toLocaleDateString('en-IN')}
                </p>
                <Button onClick={() => handleAnalyze()} loading={analyzing} className="w-full mt-4">
                  {analyzing ? 'Analyzing with AI...' : 'Run AI Analysis'}
                  <Sparkles className="h-4 w-4 ml-2" />
                </Button>
              </Card>
            )}
            <Card className="p-5 bg-neutral-50 border-neutral-200">
              <h4 className="text-sm font-semibold text-charcoal-800 mb-2">What AI detects</h4>
              <ul className="space-y-2 text-xs text-neutral-600">
                <li>• Room type and condition</li>
                <li>• Wall and floor condition</li>
                <li>• Furniture arrangement</li>
                <li>• Lighting assessment</li>
                <li>• Storage opportunities</li>
                <li>• Renovation opportunities</li>
                <li>• Design improvements</li>
                <li>• Budget range estimates</li>
                <li>• Safety warnings</li>
              </ul>
            </Card>
          </div>
        </div>
      )}
      {step === 3 && (
        <div className="grid gap-6 lg:grid-cols-5">
          {analysisResult && (
            <Card className="p-6 lg:col-span-3">
              <div className="flex items-center justify-between mb-6">
                <h3 className="font-display text-base font-semibold text-charcoal-900">
                  Analysis Results
                </h3>
                <Button variant="secondary" onClick={() => setStep(0)}>
                  <ArrowLeft className="h-4 w-4" /> Back
                </Button>
              </div>

              <div className="space-y-4">
                <div className="rounded-xl border border-neutral-100 p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-neutral-400 mb-1">
                    Overall Assessment
                  </p>
                  <p className="text-sm text-charcoal-700 leading-relaxed">
                    {analysisResult.overall_assessment ?? 'No assessment provided.'}
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-neutral-100 p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-neutral-400 mb-1">
                      Room Type Detected
                    </p>
                    <p className="text-sm font-medium text-charcoal-900">
                      {analysisResult.room_type_detected ?? 'Not detected'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-neutral-100 p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-neutral-400 mb-1">
                      Estimated Difficulty
                    </p>
                    <p className="text-sm font-medium text-charcoal-900">
                      {analysisResult.estimated_difficulty ?? 'Not specified'}
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-neutral-100 p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-neutral-400 mb-1">
                      Wall Condition
                    </p>
                    <p className="text-sm text-charcoal-700">
                      {analysisResult.wall_condition ?? 'Not specified'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-neutral-100 p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-neutral-400 mb-1">
                      Floor Type
                    </p>
                    <p className="text-sm text-charcoal-700">
                      {analysisResult.floor_type ?? 'Not specified'}
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-neutral-100 p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-neutral-400 mb-1">
                      Lighting Conditions
                    </p>
                    <p className="text-sm text-charcoal-700">
                      {analysisResult.lighting_conditions ?? 'Not specified'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-neutral-100 p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-neutral-400 mb-1">
                      Furniture Arrangement
                    </p>
                    <p className="text-sm text-charcoal-700">
                      {analysisResult.furniture_arrangement ?? 'Not specified'}
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  {analysisResult.storage_opportunities && (
                    <div className="rounded-xl border border-neutral-100 p-4">
                      <p className="text-xs font-medium uppercase tracking-wide text-neutral-400 mb-1">
                        Storage Opportunities
                      </p>
                      <p className="text-sm text-charcoal-700">
                        {analysisResult.storage_opportunities}
                      </p>
                    </div>
                  )}
                  {analysisResult.space_utilisation && (
                    <div className="rounded-xl border border-neutral-100 p-4">
                      <p className="text-xs font-medium uppercase tracking-wide text-neutral-400 mb-1">
                        Space Utilisation
                      </p>
                      <p className="text-sm text-charcoal-700">
                        {analysisResult.space_utilisation}
                      </p>
                    </div>
                  )}
                  {analysisResult.renovation_opportunities && (
                    <div className="rounded-xl border border-neutral-100 p-4">
                      <p className="text-xs font-medium uppercase tracking-wide text-neutral-400 mb-1">
                        Renovation Opportunities
                      </p>
                      <p className="text-sm text-charcoal-700">
                        {analysisResult.renovation_opportunities}
                      </p>
                    </div>
                  )}
                  {analysisResult.design_improvements && (
                    <div className="rounded-xl border border-neutral-100 p-4">
                      <p className="text-xs font-medium uppercase tracking-wide text-neutral-400 mb-1">
                        Design Improvements
                      </p>
                      <p className="text-sm text-charcoal-700">
                        {analysisResult.design_improvements}
                      </p>
                    </div>
                  )}
                </div>

                {(analysisResult.budget_range_min != null || analysisResult.budget_range_max != null) && (
                  <div className="rounded-xl border border-primary-100 bg-primary-50 p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-primary-700 mb-1">
                      Estimated Budget Range
                    </p>
                    <p className="text-sm font-semibold text-charcoal-900">
                      {analysisResult.budget_range_min != null ? formatINR(analysisResult.budget_range_min) : 'N/A'}
                      {' - '}
                      {analysisResult.budget_range_max != null ? formatINR(analysisResult.budget_range_max) : 'N/A'}
                    </p>
                  </div>
                )}

                {analysisResult.safety_warnings && analysisResult.safety_warnings.length > 0 && (
                  <div className="rounded-xl border border-error-100 bg-error-50 p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-error-700 mb-1">
                      Safety Warnings
                    </p>
                    <ul className="space-y-1 text-sm text-error-700">
                      {analysisResult.safety_warnings.map((w, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="shrink-0 mt-0.5">⚠</span>
                          {w}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {analysisResult.recommendations && (
                  <div className="rounded-xl border border-neutral-100 p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-neutral-400 mb-1">
                      Recommendations
                    </p>
                    <div className="text-sm text-charcoal-700 leading-relaxed">
                      {typeof analysisResult.recommendations === 'string'
                        ? analysisResult.recommendations
                        : JSON.stringify(analysisResult.recommendations, null, 2)}
                    </div>
                  </div>
                )}
              </div>
            </Card>
          )}

          <Card className="p-6 lg:col-span-2">
            <div className="flex items-center justify-between mb-6">
              <h3 className="font-display text-base font-semibold text-charcoal-900">
                Previous Analyses
              </h3>
              <Button variant="secondary" onClick={() => setStep(0)}>
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
            </div>
            <div className="space-y-3">
              {projectAnalyses.length === 0 ? (
                <div className="rounded-xl border border-dashed border-neutral-200 bg-neutral-50 p-6 text-center">
                  <p className="text-sm text-neutral-500">No previous analyses for this project.</p>
                </div>
              ) : (
                projectAnalyses.map((a) => (
                  <Card key={a.id} className="p-3 cursor-pointer hover:bg-neutral-50 transition-colors">
                    <p className="text-sm font-medium text-charcoal-900 truncate">
                      Analysis of {a.source_image_path.split('/').pop() ?? 'image'}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {a.analysis_status} · {new Date(a.created_at).toLocaleDateString('en-IN')}
                    </p>
                    {a.overall_assessment && (
                      <p className="mt-1 text-xs text-neutral-700 line-clamp-2">{a.overall_assessment}</p>
                    )}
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