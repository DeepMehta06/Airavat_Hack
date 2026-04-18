/**
 * Healthcare Decision Support System - Shared Types
 * Used by both client and server
 */

// ===== Enums =====
export type RiskLevel = "Low" | "Medium" | "High";
export type Language = "en" | "hi" | "ta" | "te" | "bn" | "mr";
export type Sex = "M" | "F" | "O";
export type BleedingLevel = "light" | "moderate" | "heavy" | "severe";
export type PatientStatus = "active" | "referred" | "completed" | "archived";

// ===== CHW Profile =====
export interface CHWProfile {
  id: string;
  name: string;
  region: string;
  language: Language;
  phone?: string;
  createdAt: string;
  updatedAt: string;
}

// ===== Patient Record =====
export interface Patient {
  id: string;
  chwId: string;
  name: string;
  age: number;
  sex: Sex;
  village: string;
  phone?: string;
  notes?: string;
  status: PatientStatus;
  createdAt: string;
  updatedAt: string;
}

// ===== Vitals =====
export interface Vitals {
  bloodPressure?: string;        // "120/80"
  temperature?: number;          // 37.2
  heartRate?: number;            // 72
  respiratoryRate?: number;      // 16
  bloodGlucose?: number;         // 120
  weight?: number;               // kg
  oxygenSaturation?: number;     // %
  lastMeasuredAt?: string;
}

export type TrustStatus = "STRONG_TRUST" | "VERIFY_MANUALLY" | "UNRELIABLE";

export interface VoiceEvidence {
  transcript: string;
  detectedLanguage?: string;
  confidence?: number;
  noiseLevel?: number;
  source?: "groq_whisper" | "local_whisper" | "manual" | "voice" | "text";
  capturedAt?: string;
}

export interface ConversationEvidence {
  transcript: string;
  confidence: number;
  source: "voice" | "text";
}

export interface StructuredPatientProfile {
  symptoms: string[];
  vitals: Vitals;
  notes: string;
  riskFactors: string[];
  preliminaryFlags: string[];
  duration?: string;
  severity?: "low" | "moderate" | "high";
}

export interface ModelContribution {
  modelName: string;
  pillar?: string;
  riskLevel: RiskLevel;
  confidence: number;
  weight: number;
  summary: string;
}

export interface SafetyMultipliers {
  completeness: number;
  clarity: number;
  recency: number;
  signalStrength: number;
}

export interface SafetyEvidenceItem {
  source: string;
  detail: string;
  impact: "positive" | "negative";
  protocol?: string;
}

export interface SafetyAssessment {
  baseConfidence: number;
  calibratedConfidence: number;
  trustStatus: TrustStatus;
  multipliers: SafetyMultipliers;
  logicTrace: string[];
  humanTrace: string[];
  evidenceFor: SafetyEvidenceItem[];
  evidenceAgainst: SafetyEvidenceItem[];
  modelContributions: ModelContribution[];
}

export type ChecklistStatus = "pending" | "done" | "skipped";

export interface ChecklistItem {
  id: string;
  title: string;
  sourceModel: string;
  riskLevel: RiskLevel;
  status: ChecklistStatus;
  notes?: string;
}

export interface RiskSummaryItem {
  sourceModel: string;
  riskLevel: RiskLevel;
  confidence: number;
  summary: string;
}

export interface PrioritizedCondition {
  sourceModel: string;
  riskLevel: RiskLevel;
  confidence: number;
  summary: string;
}

// ===== Patient Input =====
export interface PatientInput {
  symptoms: string[];
  vitals: Vitals;
  notes: string;
  imageUrl?: string;
  imageAnalysis?: Record<string, unknown>;
  voiceEvidence?: VoiceEvidence;
  timestamp: string;
}

export type ImageAnalyzeMode = "skin" | "wound" | "multi";

export interface ImageAnalyzeRequest {
  imageBase64: string;
  mode: ImageAnalyzeMode;
  symptoms?: string;
  fileName?: string;
  mimeType?: string;
  patientId?: string;
  sessionId?: string;
}

export interface ImageAnalyzeResponse {
  success: boolean;
  result?: Record<string, unknown>;
  error?: string;
}

// ===== Pillar 1: Maternal Hemorrhage =====
export interface MaternalHemorrhageInput {
  symptoms: string[];
  bleedingLevel: BleedingLevel;
  bloodPressure?: string;
  heartRate?: number;
  temperature?: number;
  pregnancyWeek?: number;
  age?: number;
  parity?: number;
  gravida?: number;
  hemoglobin?: number;
  spo2?: number;
  multipleGestation?: boolean;
  priorPPH?: boolean;
  priorCaesarean?: boolean;
  uterineTone?: number;
  comorbidities?: string[];
}

export interface MaternalHemorrhageOutput {
  agentName: "Maternal Hemorrhage";
  riskLevel: RiskLevel;
  confidence: number;
  explanation: string;
  recommendations: string[];
  urgency: "routine" | "urgent" | "emergency";
  missingData: string[];
  localScore?: number;
  llmEnhanced?: boolean;
  affectedAreas?: string[];
}

// ===== Pillar 2: TB Adherence =====
export interface TBAdherenceInput {
  adherencePercent: number;
  daysMissed: number;
  symptoms: string[];
  treatmentDurationWeeks: number;
  weight?: number;
  lastWeightDate?: string;
  notes?: string;
}

export interface TBAdherenceOutput {
  agentName: "TB Adherence";
  riskLevel: RiskLevel;
  confidence: number;
  explanation: string;
  recommendations: string[];
  adherenceScore: number;
  relapseRiskScore: number;
  urgency: "routine" | "urgent" | "emergency";
  missingData: string[];
  affectedAreas?: string[];
}

// ===== Pillar 3: Pesticide Exposure =====
export interface PesticideExposureInput {
  symptoms: string[];
  occupationType: "farmer" | "farm_worker" | "sprayer" | "other";
  cropType?: string;
  season: "planting" | "growing" | "harvest" | "off_season";
  pesticidesUsed?: string[];
  timeOfExposure?: string;
  exposureRoute?: "inhalation" | "dermal" | "ingestion" | "unknown";
  notes?: string;
}

export interface PesticideExposureOutput {
  agentName: "Pesticide Exposure";
  riskLevel: RiskLevel;
  confidence: number;
  explanation: string;
  recommendations: string[];
  poisoningProbability: number;
  suspectedPesticideClass?: string;
  urgency: "routine" | "urgent" | "emergency";
  missingData: string[];
  affectedAreas?: string[];
}

// ===== Pillar 8: Referral/Escalation =====
export interface ReferralInput {
  diagnosis: string;
  riskLevel: RiskLevel;
  vitals: Vitals;
  patientLocation: {
    village: string;
    region: string;
  };
}

export interface ReferralOutput {
  shouldRefer: boolean;
  referralType: "monitor_home" | "refer_clinic" | "emergency_hospital";
  referTo: "chw_monitor" | "clinic" | "hospital" | "specialist";
  instructions: string;
  urgency: "routine" | "urgent" | "emergency";
  clinicInfo?: {
    name: string;
    distance: string;
    phone?: string;
    type: string;
  };
}

// ===== Pillar 9: Learning/Logging =====
export interface AuditLogEntry {
  id: string;
  sessionId: string;
  timestamp: string;
  action: string;
  data: Record<string, any>;
  syncStatus: "pending" | "synced" | "failed";
}

export interface SyncQueueItem {
  id: string;
  sessionId: string;
  action: string;
  payload: any;
  retries: number;
  nextRetryAt: string;
  status: "pending" | "synced" | "failed";
}

export interface ManualDecisionFeedback {
  sessionId: string;
  chwId: string;
  recommendedRiskLevel: RiskLevel;
  finalRiskLevel: RiskLevel;
  trustStatus?: TrustStatus;
  reason?: string;
  timestamp: string;
}

export interface DeviceHeuristic {
  deviceId: string;
  blurPenaltyMultiplier: number;
  noisePenaltyMultiplier: number;
  recencyStrictness: number;
  updatedAt: string;
}

export interface HeuristicsState {
  byDevice: Record<string, DeviceHeuristic>;
}

export interface GossipPacket {
  packetId: string;
  chwId: string;
  createdAt: string;
  overrides: ManualDecisionFeedback[];
  heuristics: HeuristicsState;
}

export interface GossipApplyResponse {
  success: boolean;
  applied: number;
  message: string;
}

export interface GossipExportResponse {
  success: boolean;
  packets: GossipPacket[];
  message?: string;
}

// ===== Decision Engine Output =====
export interface DecisionResult {
  finalRiskLevel: RiskLevel;
  confidenceScore: number;
  clinicalAgentOutputs: AgentOutput[];
  referralOutput: ReferralOutput;
  combinedExplanation: string;
  missingData: string[];
  prioritizedConditions: PrioritizedCondition[];
  checklist: ChecklistItem[];
  recommendations: string[];
  riskSummary: RiskSummaryItem[];
  alerts: string[];
  safetyAssessment?: SafetyAssessment;
  sessionId: string;
  timestamp: string;
}

// ===== Request/Response Contracts =====
export interface AnalysisRequest {
  input: PatientInput;
  chwProfile: CHWProfile;
  patientType: "maternal" | "tb" | "pesticide" | "general";  // Route to correct pillar
}

export interface AnalysisResponse {
  success: boolean;
  result?: DecisionResult;
  error?: string;
}

export interface AnalyzeCompleteRequest {
  input?: PatientInput;
  chwProfile?: CHWProfile;
  patientType?: "maternal" | "tb" | "pesticide" | "general";
  voiceEvidence?: ConversationEvidence | VoiceEvidence;
  imagePayload?: ImageAnalyzeRequest;
  imageAnalysis?: Record<string, unknown>;
  modelOutputs?: AgentOutput[];
}

export interface AnalyzeCompleteResponse {
  success: boolean;
  result?: DecisionResult;
  error?: string;
}

export interface ConversationTurnRequest {
  transcript: string;
  language?: Language;
  sessionId?: string;
  llmModel?: string;
  llmTimeout?: number;
  maxTurns?: number;
  includeAudio?: boolean;
}

export interface ConversationTurnResponse {
  success: boolean;
  doctorQuestion: string;
  missingFields: string[];
  audioBase64?: string;
  audioMimeType?: string;
  audioError?: string;
}

export interface ExtractSymptomsRequest {
  rawText: string;
  language: Language;
}

export interface ExtractSymptomsResponse {
  success: boolean;
  symptoms: string[];
  confidence: number;
  missingFields?: string[];
}

// ===== Session/History =====
export interface Session {
  id: string;
  patientId: string;
  chwId: string;
  timestamp: string;
  input: PatientInput;
  result: DecisionResult;
  status: "completed" | "pending_sync" | "synced";
}

export interface HistoryResponse {
  sessions: Session[];
}

// ===== Sync =====
export interface SyncRequest {
  items: SyncQueueItem[];
  chwId: string;
}

export interface SyncResponse {
  success: boolean;
  synced: number;
  failed: number;
  message: string;
}

// ===== Database Models =====
export interface DatabasePatient extends Patient {
  // Additional DB fields if needed
}

export interface DatabaseSession extends Session {
  // Additional DB fields if needed
}

// ===== Authentication =====
export interface OTPRequestPayload {
  phoneNumber: string;
}

export interface OTPRequestResponse {
  success: boolean;
  message: string;
  otpId?: string; // For tracking the OTP request
  expiresIn?: number; // seconds
  error?: string;
  sent?: boolean; // Whether SMS was successfully sent
  method?: "twilio" | "dev"; // SMS delivery method: twilio or development console
}

export interface OTPVerifyPayload {
  phoneNumber: string;
  otp: string;
}

export interface User {
  id: string;
  phoneNumber: string;
  name?: string;
  region?: string;
  language: Language;
  createdAt: string;
  lastLoginAt: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number; // seconds
}

export interface OTPVerifyResponse {
  success: boolean;
  message?: string;
  user?: User;
  tokens?: AuthTokens;
  error?: string;
}

export interface LoginResponse {
  success: boolean;
  user?: User;
  tokens?: AuthTokens;
  error?: string;
}

export interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

// ===== Chat/Follow-up =====
export interface ChatMessage {
  id: string;
  sessionId: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

export interface ChatRequest {
  message: string;
  sessionId: string;
  context?: DecisionResult;
}

export interface ChatResponse {
  success: boolean;
  response?: string;
  error?: string;
}
// ===== Demo =====
export interface DemoResponse {
  message: string;
}

// ===== Additional agent output types =====
export interface SurgicalInfectionOutput {
  agentName: "Surgical Infection";
  riskLevel: RiskLevel;
  confidence: number;
  explanation: string;
  recommendations: string[];
  urgency: "routine" | "urgent" | "emergency";
  missingData: string[];
  affectedAreas?: string[];
}

export interface DiabeticFootOutput {
  agentName: "Diabetic Foot";
  riskLevel: RiskLevel;
  confidence: number;
  explanation: string;
  recommendations: string[];
  urgency: "routine" | "urgent" | "emergency";
  missingData: string[];
  affectedAreas?: string[];
}

// ===== Agent output union (all 5 agents) =====
export type AgentOutput =
  | MaternalHemorrhageOutput
  | TBAdherenceOutput
  | PesticideExposureOutput
  | SurgicalInfectionOutput
  | DiabeticFootOutput;
