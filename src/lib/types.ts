export type RoomType =
  | 'bedroom'
  | 'living_room'
  | 'kitchen'
  | 'bathroom'
  | 'study_room'
  | 'other';

export type MeasurementUnit = 'm' | 'ft';

export type StylePreference =
  | 'modern'
  | 'minimalist'
  | 'traditional'
  | 'scandinavian'
  | 'industrial'
  | 'bohemian'
  | 'custom';

export type DiyExperience = 'beginner' | 'intermediate' | 'advanced';

export type RenovationPriority =
  | 'appearance'
  | 'storage'
  | 'lighting'
  | 'comfort'
  | 'complete_makeover';

export type ProjectStatus = 'planning' | 'in_progress' | 'completed';

export interface Project {
  id: string;
  user_id: string;
  name: string;
  room_type: RoomType;
  length: number;
  width: number;
  height: number;
  unit: MeasurementUnit;
  location: string | null;
  budget: number;
  style: StylePreference;
  diy_experience: DiyExperience;
  priority: RenovationPriority;
  notes: string | null;
  status: ProjectStatus;
  created_at: string;
  updated_at: string;
}

export interface RoomImage {
  id: string;
  project_id: string;
  user_id: string;
  storage_path: string;
  angle_label: string | null;
  created_at: string;
}

export interface ProjectDraft {
  name: string;
  room_type: RoomType;
  length: string;
  width: string;
  height: string;
  unit: MeasurementUnit;
  location: string;
  budget: string;
  style: StylePreference;
  diy_experience: DiyExperience;
  priority: RenovationPriority;
  notes: string;
}

export type DesignStyle =
  | 'modern'
  | 'minimalist'
  | 'traditional_indian'
  | 'scandinavian'
  | 'industrial'
  | 'bohemian'
  | 'contemporary'
  | 'custom';

export type AIAnalysisStatus = 'pending' | 'completed' | 'failed';
export type DesignGenerationStatus = 'pending' | 'completed' | 'failed';

export interface AIAnalysis {
  id: string;
  project_id: string;
  user_id: string;
  source_image_path: string;
  room_type_detected: string | null;
  wall_condition: string | null;
  floor_type: string | null;
  furniture_arrangement: string | null;
  lighting_conditions: string | null;
  storage_opportunities: string | null;
  space_utilisation: string | null;
  renovation_opportunities: string | null;
  design_improvements: string | null;
  overall_assessment: string | null;
  estimated_difficulty: string | null;
  budget_range_min: number | null;
  budget_range_max: number | null;
  safety_warnings: string[];
  recommendations: Record<string, unknown> | null;
  raw_response: Record<string, unknown> | null;
  analysis_status: AIAnalysisStatus;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface DesignPreview {
  id: string;
  project_id: string;
  user_id: string;
  source_image_path: string;
  generated_image_path: string;
  design_style: DesignStyle;
  makeover_preferences: Record<string, unknown> | null;
  user_instructions: string | null;
  generation_status: DesignGenerationStatus;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface BudgetActivity {
  id: string;
  name: string;
  category: string;
  cost: number;
  benefit: number;
  essential: boolean;
  priority: 'high' | 'medium' | 'low';
}

export interface BudgetOptimisation {
  id: string;
  project_id: string;
  user_id: string;
  total_budget: number;
  total_benefit: number;
  remaining_budget: number;
  utilisation_percentage: number;
  selected_activities: BudgetActivity[];
  postponed_activities: BudgetActivity[];
  created_at: string;
  updated_at: string;
}

export interface ProductRecommendation {
  id: string;
  project_id: string;
  user_id: string;
  name: string;
  category: string;
  estimated_price: number | null;
  purchase_link: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}
