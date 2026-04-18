export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | 'unknown';
export type Gender = 'male' | 'female' | 'other' | 'prefer_not_to_say';
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type ChatRole = 'user' | 'assistant' | 'system';
export type MessageInputType = 'text' | 'voice' | 'image';

export interface Patient {
  id: string;
  ashaWorkerId: string;

  // Identity
  fullName: string;
  dob?: string;
  ageYears?: number;
  ageMonths?: number;
  gender: Gender;
  maritalStatus?: string;
  aadharLast4?: string;
  phone?: string;
  photoPath?: string;

  // Location
  village?: string;
  gramPanchayat?: string;
  taluka?: string;
  district?: string;
  state?: string;
  pinCode?: string;

  // Anthropometry & Vitals
  heightCm?: number;
  weightKg?: number;
  bmi?: number;
  bloodGroup: BloodGroup;
  bpSystolic?: number;
  bpDiastolic?: number;
  heartRateBpm?: number;
  spo2Percent?: number;
  temperatureF?: number;
  hemoglobinGpdl?: number;
  bloodSugarFasting?: number;
  bloodSugarPP?: number;

  // Lifestyle
  occupation?: string;
  educationLevel?: string;
  incomeMonthlyINR?: number;
  dietType?: 'vegetarian' | 'non_vegetarian' | 'vegan' | 'eggetarian';
  mealsPerDay?: number;
  waterSource?: string;
  sanitation?: string;
  cookingFuel?: string;
  tobaccoUse?: 'never' | 'former' | 'current_smoking' | 'current_chewing' | 'current_both';
  alcoholUse?: 'never' | 'occasional' | 'regular';
  physicalActivity?: 'sedentary' | 'light' | 'moderate' | 'heavy';
  sleepHours?: number;

  // Current Complaints
  chiefComplaints: string[];
  symptomDurationDays?: number;
  painScore?: number;

  // Medical History
  currentMedications: MedicationEntry[];
  knownAllergies: string[];
  chronicConditions: string[];
  pastSurgeries: SurgeryEntry[];
  pastHospitalizations: HospitalizationEntry[];
  immunizationHistory: Record<string, boolean>;

  // Family History
  familyHistory: FamilyHistoryRecord;

  // Occupational/Environmental
  pesticideExposure: boolean;
  chemicalExposure?: string;
  agriculturalWorker: boolean;
  cropTypes: string[];

  // Special Flags
  tbPatient: boolean;
  tbTreatmentStart?: string;
  tbRegimen?: string;
  diabetic: boolean;
  hypertensive: boolean;
  hasFootUlcer: boolean;
  malnutritionGrade?: string;
  anemiaLevel?: string;

  // Reproductive (women)
  isPregnant: boolean;
  pregnancyWeeks?: number;
  lmpDate?: string;
  parity?: number;
  gravida?: number;
  abortions?: number;
  ancVisits?: number;
  deliveryType?: string;
  breastfeeding: boolean;

  // Meta
  registrationDate: string;
  lastUpdated: string;
  lastVisitDate?: string;
  ashaWorkerNotes?: string;
  status: 'active' | 'inactive' | 'referred' | 'deceased';
}

export interface MedicationEntry {
  name: string;
  dose?: string;
  frequency?: string;
  since?: string;
}

export interface SurgeryEntry {
  procedure: string;
  year?: number;
  hospital?: string;
}

export interface HospitalizationEntry {
  reason: string;
  year?: number;
  duration?: string;
}

export interface FamilyHistoryRecord {
  diabetes?: boolean;
  hypertension?: boolean;
  tuberculosis?: boolean;
  heartDisease?: boolean;
  cancer?: boolean;
  mentalIllness?: boolean;
  kidneyDisease?: boolean;
  asthma?: boolean;
  sickleCell?: boolean;
  notes?: string;
}

export interface ChatSession {
  id: string;
  patientId: string;
  ashaWorkerId: string;
  startedAt: string;
  endedAt?: string;
  summary?: string;
  reportPath?: string;
  primaryConcern?: string;
  riskFlags: string[];
  overallRiskLevel?: RiskLevel;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: ChatRole;
  content: string;
  imagePaths?: string[];
  audioPath?: string;
  transcript?: string;
  inputType: MessageInputType;
  confidenceScore?: number;
  riskLevel?: RiskLevel;
  checklist?: ChecklistItem[];
  analysisResult?: AnalysisResult;
  createdAt: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  priority: 'urgent' | 'soon' | 'routine';
  done: boolean;
}

export interface VitalsSnapshot {
  id: string;
  patientId: string;
  recordedAt: string;
  weightKg?: number;
  bpSys?: number;
  bpDia?: number;
  heartRate?: number;
  spo2?: number;
  temperatureF?: number;
  hemoglobin?: number;
  bloodSugarF?: number;
  bloodSugarPP?: number;
  notes?: string;
}

export interface AnalysisResult {
  pillar: string;
  riskLevel: RiskLevel;
  confidenceScore: number;
  summary: string;
  reasoning: string;
  recommendations: string[];
  checklist: ChecklistItem[];
  escalationRequired: boolean;
  escalationReason?: string;
}
