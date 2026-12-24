export type Student = {
  id: string;
  name: string;
  section?: string;
  grade?: string;
  notes?: string;
  folder_name: string;
  folder_path: string;
  created_at: string;
};

export type Activity = {
  id: string;
  category: string;
  title: string;
  instructions?: string;
  instructions_ml?: string;
  config: any;
  is_builtin?: number;
};

export type QuestionSetItem = {
  id?: string;
  activity_id: string;
  position?: number;
  instructions_override?: string;
  config?: any;
  activity_title?: string;
  activity_category?: string;
  activity_instructions?: string;
  activity_config?: any;
};

export type QuestionSet = {
  id: string;
  name: string;
  description?: string;
  items?: QuestionSetItem[];
  item_count?: number;
};

export type Assessment = {
  id: string;
  student_id: string;
  question_set_id: string;
  question_set_name?: string;
  folder_path: string;
  status: string;
  started_at?: string;
  ended_at?: string;
  planned_duration_minutes?: number;
  report_path?: string;
  created_at?: string;
  question_count?: number;
  completed_count?: number;
  total_active_ms?: number;
  attempt_count?: number;
  graded_count?: number;
  correct_count?: number;
  student_name?: string;
  student_section?: string;
  student_grade?: string;
};

export type AssessmentQuestion = {
  id: string;
  assessment_id: string;
  question_number: number;
  activity_id: string;
  folder_path: string;
  status: string;
  total_active_ms: number;
  activity_title: string;
  activity_category: string;
  activity_instructions: string;
  activity_instructions_ml?: string;
  config: any;
};

export type Attempt = {
  id: string;
  assessment_question_id: string;
  attempt_number: number;
  started_at?: string;
  completed_at?: string;
  duration_ms?: number;
  response_text?: string;
  response_json?: string;
  drawing_path?: string;
  is_correct?: number | null;
};

export type Observation = {
  id: string;
  assessment_id: string;
  assessment_question_id?: string | null;
  observation_type?: string;
  assistance_level?: string;
  notes?: string;
  created_at: string;
};

export type ReportQuestion = AssessmentQuestion & { attempts: Attempt[] };

export type AssessmentReportData = {
  assessment: Assessment;
  student: Student | null;
  questions: ReportQuestion[];
  observations: Observation[];
};

export type Settings = {
  mlSpeaker?: 'meera' | 'arjun';
  mlRate?: number;
  mlPitch?: number;
  reduceMotion: boolean;
  language: 'en' | 'ml' | 'both';
  teacherName: string;
  musicEnabled: boolean;
  soundEffects: boolean;
  voiceNarration: boolean;
  narrationLanguage: 'ml' | 'en' | 'both';
  autoAdvance: boolean;
};

// Adaptive persistence types (Task 5) shared by Electron and browser modes.
export type {
  ActivityTrialRecord,
  ActivityTrialRow,
  AdaptationDecisionRecord,
  AdaptationDecisionRow,
  AdaptationOutcomeRecord,
  AdaptationOutcomeRow,
  AdaptiveRetentionPolicy,
  BatchWriteResult,
  ConsentRecordInput,
  ConsentRecordRow,
  DeletionResult,
  InteractionEventRecord,
  InteractionEventRow,
  LearningProfileRecord,
  LearningProfileRow,
  LearningSessionRecord,
  LearningSessionRow,
  ObjectiveHistory,
  PerformanceRecordInput,
  PerformanceRecordRow,
  ResearchExportOptions,
  RetentionResult,
  SaveResult,
  SchemaSummary,
  StimulusEventRecord,
  StimulusEventRow,
  StudentBaselineRecord,
  StudentBaselineRow,
  TeacherObservationRecord,
  TeacherObservationRow,
} from '../../electron/lib/adaptiveRepositoryTypes';
