import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Mic, Square, UserRound, Stethoscope } from "lucide-react";
import { useAuth } from "@/services/auth.context";
import { getPatientById, savePatientOffline } from "@/services/idb";
import { ApiError } from "@/services/api/client";
import { healthcareApi } from "@/services/api/healthcare";
import type { AnalyzeCompleteRequest, CHWProfile, DecisionResult, ImageAnalyzeMode, PatientInput, Vitals } from "@shared/api";
import type { Gender, Patient } from "@/types";
import {
  voiceTerminalApi,
  type VoiceTerminalEvent,
  type VoiceTerminalPatientProfileResponse,
  type VoiceTerminalStatus,
} from "@/services/api/voiceTerminal";

const MAX_CONVERSATION_TURNS = 200;

type ConversationRole = "user" | "consultant";

type ConversationTurn = {
  id: number;
  role: ConversationRole;
  text: string;
};

function isMetaLine(value: string): boolean {
  const line = value.trim();
  if (!line) {
    return true;
  }

  return (
    line.startsWith("Listening...") ||
    line.startsWith("Transcribing") ||
    line.startsWith("Intake in progress.") ||
    line.startsWith("(Remaining questions") ||
    line.startsWith("Profile reset") ||
    line.startsWith("Press Enter") ||
    line.startsWith("Detected language") ||
    line.startsWith("Hybrid session complete") ||
    line.startsWith("Finalizing profile") ||
    line.startsWith("No speech detected") ||
    line.startsWith("Exiting.") ||
    line.startsWith(">")
  );
}

function toMessage(error: unknown): string {
  if (error instanceof ApiError || error instanceof Error) {
    return error.message;
  }
  return "Something went wrong while controlling speech terminal.";
}

function buildCommandPreview(status: VoiceTerminalStatus | null): string {
  if (!status) {
    return "python speech_to_text.py --mode hybrid ...";
  }
  return `python ${status.args.join(" ")}`;
}

const DANGER_SIGN_TO_SYMPTOM: Record<string, string> = {
  bleeding: "heavy bleeding",
  fever: "fever",
  cough_2weeks: "cough",
  breathlessness: "difficulty breathing",
  wound_infection: "foot ulcer",
  vomiting: "vomiting",
  dizziness: "dizziness",
};

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, unknown>;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asOptionalNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return undefined;
}

function asBoolean(value: unknown): boolean | null {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "number") {
    return value !== 0;
  }
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "yes", "y", "1", "present"].includes(normalized)) {
      return true;
    }
    if (["false", "no", "n", "0", "none", "absent"].includes(normalized)) {
      return false;
    }
  }
  return null;
}

function toStringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter((item) => Boolean(item));
}

function normalizeKeyLabel(value: string): string {
  return value.replace(/_/g, " ").replace(/\s+/g, " ").trim();
}

function extractTruthyLabels(value: unknown): string[] {
  const record = asRecord(value);
  const labels: string[] = [];

  for (const [key, rawValue] of Object.entries(record)) {
    if (asBoolean(rawValue) === true) {
      labels.push(normalizeKeyLabel(key));
    }
  }

  return labels;
}

function dedupe(values: string[]): string[] {
  return [...new Set(values.map((item) => item.trim()).filter((item) => Boolean(item)))];
}

function looksLikeDirectImagePayload(raw: Record<string, unknown>): boolean {
  const imageSignals = [
    "provider",
    "valid",
    "confidence",
    "riskLevel",
    "summary",
    "prediction",
    "decision",
    "recommendations",
    "raw",
  ];

  return imageSignals.some((key) => key in raw);
}

function resolveChwProfile(): CHWProfile {
  const fallbackId = localStorage.getItem("chw_id") || "local-chw";
  const now = new Date().toISOString();
  const fallback: CHWProfile = {
    id: fallbackId,
    name: "Local CHW",
    region: "Unknown",
    language: "en",
    createdAt: now,
    updatedAt: now,
  };

  const raw = localStorage.getItem("chwProfile");
  if (!raw) {
    return fallback;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<CHWProfile>;
    return {
      ...fallback,
      ...parsed,
      id: asString(parsed.id) || fallback.id,
      name: asString(parsed.name) || fallback.name,
      region: asString(parsed.region) || fallback.region,
      language: (asString(parsed.language) as CHWProfile["language"]) || fallback.language,
      createdAt: asString(parsed.createdAt) || fallback.createdAt,
      updatedAt: now,
    };
  } catch {
    return fallback;
  }
}

function buildVitals(raw: Record<string, unknown>): Vitals {
  const nestedVitals = asRecord(raw.vitals);
  const bpSystolic = asOptionalNumber(nestedVitals.bpSystolic ?? raw.bpSystolic);
  const bpDiastolic = asOptionalNumber(nestedVitals.bpDiastolic ?? raw.bpDiastolic);
  const directBp = asString(nestedVitals.bloodPressure ?? raw.bloodPressure);

  return {
    bloodPressure:
      directBp || (bpSystolic && bpDiastolic ? `${Math.round(bpSystolic)}/${Math.round(bpDiastolic)}` : undefined),
    temperature: asOptionalNumber(nestedVitals.temperature ?? raw.temperature ?? raw.temperatureF),
    heartRate: asOptionalNumber(nestedVitals.heartRate ?? raw.heartRate ?? raw.heartRateBpm),
    bloodGlucose: asOptionalNumber(
      nestedVitals.bloodGlucose ?? raw.bloodGlucose ?? raw.bloodSugarFasting ?? raw.bloodSugarPP,
    ),
    oxygenSaturation: asOptionalNumber(nestedVitals.oxygenSaturation ?? raw.oxygenSaturation ?? raw.spo2Percent),
    weight: asOptionalNumber(nestedVitals.weight ?? raw.weight ?? raw.weightKg),
  };
}

function buildNotes(raw: Record<string, unknown>, explicitNotes: string): string {
  const notes: string[] = [];
  const age = asOptionalNumber(raw.age ?? raw.ageYears);
  const gender = asString(raw.gender);
  const duration = asString(raw.duration);
  const pregnant = asBoolean(raw.pregnant ?? raw.isPregnant);

  if (age !== undefined) {
    notes.push(`Age: ${Math.round(age)}`);
  }
  if (gender) {
    notes.push(`Gender: ${gender}`);
  }
  if (pregnant !== null) {
    notes.push(`Pregnant: ${pregnant ? "yes" : "no"}`);
  }
  if (duration) {
    notes.push(`Duration: ${duration}`);
  }

  const medicalHistory = extractTruthyLabels(raw.medical_history).map((label) => `history ${label}`);
  if (medicalHistory.length > 0) {
    notes.push(`Medical history: ${medicalHistory.join(", ")}`);
  }

  const lifestyle = extractTruthyLabels(raw.lifestyle).map((label) => `lifestyle ${label}`);
  if (lifestyle.length > 0) {
    notes.push(`Lifestyle flags: ${lifestyle.join(", ")}`);
  }

  const accessibility = extractTruthyLabels(raw.accessibility);
  if (accessibility.length > 0) {
    notes.push(`Accessibility: ${accessibility.join(", ")}`);
  }

  if (explicitNotes) {
    notes.push(explicitNotes);
  }

  return notes.join(". ").trim();
}

function buildAnalyzePayloadFromJson(raw: Record<string, unknown>): AnalyzeCompleteRequest {
  const now = new Date().toISOString();

  // Supports submitting a full analyze-complete payload directly.
  if (raw.input && typeof raw.input === "object" && !Array.isArray(raw.input)) {
    const existing = raw as unknown as AnalyzeCompleteRequest;
    return {
      ...existing,
      chwProfile: existing.chwProfile || resolveChwProfile(),
      patientType: existing.patientType || "general",
    };
  }

  const directImagePayload = looksLikeDirectImagePayload(raw) ? raw : null;

  const baseSymptoms = toStringList(raw.symptoms);
  const fallbackSymptoms = toStringList(raw.chiefComplaints);
  const dangerSigns = asRecord(raw.danger_signs);
  const dangerSymptoms = Object.entries(dangerSigns)
    .filter(([, value]) => asBoolean(value) === true)
    .map(([key]) => DANGER_SIGN_TO_SYMPTOM[key] || normalizeKeyLabel(key));

  const symptoms = dedupe([...baseSymptoms, ...fallbackSymptoms, ...dangerSymptoms]);
  const notes =
    buildNotes(raw, asString(raw.notes) || asString(raw.ashaWorkerNotes)) ||
    asString(raw.summary) ||
    "Image-model driven ingestion";

  const explicitImageAnalysis =
    Object.keys(asRecord(raw.image_analysis)).length > 0
      ? asRecord(raw.image_analysis)
      : Object.keys(asRecord(raw.imageAnalysis)).length > 0
        ? asRecord(raw.imageAnalysis)
        : directImagePayload;

  const input: PatientInput = {
    symptoms,
    vitals: buildVitals(raw),
    notes,
    imageAnalysis: explicitImageAnalysis || undefined,
    timestamp: asString(raw.timestamp) || now,
  };

  return {
    input,
    chwProfile: resolveChwProfile(),
    patientType: "general",
  };
}

function normalizeGender(value: unknown, fallback: Gender = "other"): Gender {
  const normalized = asString(value).toLowerCase();
  if (["male", "m"].includes(normalized)) {
    return "male";
  }
  if (["female", "f"].includes(normalized)) {
    return "female";
  }
  if (normalized === "prefer_not_to_say") {
    return "prefer_not_to_say";
  }
  if (normalized === "other") {
    return "other";
  }
  return fallback;
}

function parseDurationToDays(value: unknown): number | undefined {
  const text = asString(value).toLowerCase();
  if (!text) {
    return undefined;
  }

  const match = text.match(/(\d+)\s*(hour|hours|day|days|week|weeks|month|months)/);
  if (!match) {
    const numeric = Number(text);
    return Number.isFinite(numeric) ? numeric : undefined;
  }

  const quantity = Number(match[1]);
  const unit = match[2];
  if (!Number.isFinite(quantity)) {
    return undefined;
  }

  if (unit.startsWith("hour")) {
    return Math.max(1, Math.round(quantity / 24));
  }
  if (unit.startsWith("day")) {
    return quantity;
  }
  if (unit.startsWith("week")) {
    return quantity * 7;
  }
  if (unit.startsWith("month")) {
    return quantity * 30;
  }

  return undefined;
}

function parseBloodPressure(value: string | undefined): { systolic?: number; diastolic?: number } {
  if (!value) {
    return {};
  }

  const match = value.match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
  if (!match) {
    return {};
  }

  return {
    systolic: Number(match[1]),
    diastolic: Number(match[2]),
  };
}

async function upsertPatientFromJson(
  raw: Record<string, unknown>,
  payload: AnalyzeCompleteRequest,
  result: DecisionResult,
  authWorkerId?: string,
): Promise<Patient> {
  const now = new Date().toISOString();
  const rawPatientId =
    asString(raw.patient_id) || asString(raw.patientId) || asString(raw.id) || `pt_${Date.now().toString(36)}`;
  const patientId = rawPatientId.replace(/\s+/g, "_");

  const existing = await getPatientById(patientId);
  const vitals = payload.input?.vitals || buildVitals(raw);
  const bp = parseBloodPressure(vitals.bloodPressure);
  const symptoms = payload.input?.symptoms?.length
    ? payload.input.symptoms
    : dedupe([...toStringList(raw.symptoms), ...toStringList(raw.chiefComplaints)]);

  const medicalHistory = asRecord(raw.medical_history);
  const lifestyle = asRecord(raw.lifestyle);
  const workerId = authWorkerId || payload.chwProfile?.id || existing?.ashaWorkerId || "local-chw";

  const patient: Patient = {
    id: patientId,
    ashaWorkerId: workerId,
    fullName:
      asString(raw.fullName) || asString(raw.name) || asString(raw.patient_name) || existing?.fullName || `Patient ${patientId}`,
    ageYears: asOptionalNumber(raw.age ?? raw.ageYears) ?? existing?.ageYears,
    gender: normalizeGender(raw.gender, existing?.gender || "other"),
    phone: asString(raw.phone) || existing?.phone,
    village: asString(raw.village) || existing?.village,
    district: asString(raw.district) || existing?.district,
    state: asString(raw.state) || existing?.state,
    weightKg: vitals.weight ?? existing?.weightKg,
    bpSystolic: bp.systolic ?? existing?.bpSystolic,
    bpDiastolic: bp.diastolic ?? existing?.bpDiastolic,
    heartRateBpm: vitals.heartRate ?? existing?.heartRateBpm,
    spo2Percent: vitals.oxygenSaturation ?? existing?.spo2Percent,
    temperatureF: vitals.temperature ?? existing?.temperatureF,
    bloodSugarFasting: vitals.bloodGlucose ?? existing?.bloodSugarFasting,
    cookingFuel: asString(lifestyle.cooking_fuel) || existing?.cookingFuel,
    tobaccoUse:
      asBoolean(lifestyle.smoking) === true
        ? "current_smoking"
        : asBoolean(lifestyle.smoking) === false
          ? "never"
          : existing?.tobaccoUse,
    alcoholUse:
      asBoolean(lifestyle.alcohol) === true
        ? "regular"
        : asBoolean(lifestyle.alcohol) === false
          ? "never"
          : existing?.alcoholUse,
    chiefComplaints: symptoms,
    symptomDurationDays: parseDurationToDays(raw.duration) ?? existing?.symptomDurationDays,
    currentMedications: existing?.currentMedications || [],
    knownAllergies: existing?.knownAllergies || [],
    chronicConditions: existing?.chronicConditions || [],
    pastSurgeries: existing?.pastSurgeries || [],
    pastHospitalizations: existing?.pastHospitalizations || [],
    immunizationHistory: existing?.immunizationHistory || {},
    familyHistory: existing?.familyHistory || {},
    pesticideExposure: asBoolean(lifestyle.pesticide_exposure) ?? existing?.pesticideExposure ?? false,
    agriculturalWorker: existing?.agriculturalWorker || false,
    cropTypes: existing?.cropTypes || [],
    tbPatient: asBoolean(medicalHistory.tb) ?? existing?.tbPatient ?? false,
    diabetic: asBoolean(medicalHistory.diabetes) ?? existing?.diabetic ?? false,
    hypertensive: asBoolean(medicalHistory.blood_pressure) ?? existing?.hypertensive ?? false,
    hasFootUlcer:
      symptoms.some((item) => item.toLowerCase().includes("foot ulcer")) ||
      asBoolean(asRecord(raw.danger_signs).wound_infection) === true ||
      existing?.hasFootUlcer ||
      false,
    isPregnant: asBoolean(raw.pregnant ?? raw.isPregnant) ?? existing?.isPregnant ?? false,
    breastfeeding: existing?.breastfeeding || false,
    bloodGroup: existing?.bloodGroup || "unknown",
    registrationDate: existing?.registrationDate || now,
    lastUpdated: now,
    lastVisitDate: now,
    ashaWorkerNotes:
      `${payload.input?.notes || ""}`.trim() || `${asString(raw.notes)}${result.alerts.length ? ` | Alerts: ${result.alerts.join("; ")}` : ""}`.trim(),
    status: existing?.status || "active",
  };

  await savePatientOffline(patient);
  return patient;
}

function riskBadgeClass(riskLevel: string): string {
  if (riskLevel === "High") {
    return "bg-[#fff1f2] text-[#9f1239] border-[#fecdd3]";
  }
  if (riskLevel === "Medium") {
    return "bg-[#fff7ed] text-[#b45309] border-[#fed7aa]";
  }
  return "bg-[#ecfdf3] text-[#166534] border-[#bbf7d0]";
}

export default function VoiceConversation() {
  const navigate = useNavigate();
  const { profile: authProfile } = useAuth();
  const [isRunning, setIsRunning] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [isStreamOnline, setIsStreamOnline] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusInfo, setStatusInfo] = useState<VoiceTerminalStatus | null>(null);
  const [conversationTurns, setConversationTurns] = useState<ConversationTurn[]>([]);
  const [sessionNote, setSessionNote] = useState("Waiting to start conversation...");
  const [patientProfile, setPatientProfile] = useState<Record<string, unknown> | null>(null);
  const [profileMeta, setProfileMeta] = useState<VoiceTerminalPatientProfileResponse | null>(null);
  const [isProfileVisible, setIsProfileVisible] = useState(false);
  const [patientJsonInput, setPatientJsonInput] = useState("");
  const [ingestionTab, setIngestionTab] = useState<"json" | "image">("json");
  const [isAnalyzingJson, setIsAnalyzingJson] = useState(false);
  const [jsonAnalysisError, setJsonAnalysisError] = useState<string | null>(null);
  const [jsonAnalysisResult, setJsonAnalysisResult] = useState<DecisionResult | null>(null);
  const [imageMode, setImageMode] = useState<ImageAnalyzeMode>("multi");
  const [imageSymptomsText, setImageSymptomsText] = useState("");
  const [imageFileName, setImageFileName] = useState("");
  const [imageMimeType, setImageMimeType] = useState("image/jpeg");
  const [imageBase64, setImageBase64] = useState("");
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [isImageDetecting, setIsImageDetecting] = useState(false);
  const [imageDetectError, setImageDetectError] = useState<string | null>(null);
  const [imageDetectResult, setImageDetectResult] = useState<Record<string, unknown> | null>(null);

  const sourceRef = useRef<EventSource | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const lastSpeakerRef = useRef<ConversationRole | null>(null);
  const seenEventIdsRef = useRef<Set<number>>(new Set());

  const commandPreview = useMemo(() => buildCommandPreview(statusInfo), [statusInfo]);

  const loadPatientProfile = async () => {
    try {
      const response = await voiceTerminalApi.patientProfile();
      setProfileMeta(response);
      setPatientProfile(response.profile);
      if (response.profile) {
        setPatientJsonInput(JSON.stringify(response.profile, null, 2));
      }
      if (response.available && response.profile) {
        setSessionNote("Patient profile JSON is ready.");
      } else if (!response.running) {
        setSessionNote("No patient profile JSON found yet for this run.");
      }
    } catch (error) {
      setErrorMessage(toMessage(error));
    }
  };

  const downloadPatientProfile = () => {
    if (!patientProfile) {
      return;
    }

    const blob = new Blob([JSON.stringify(patientProfile, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "patient_profile.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    let isMounted = true;

    const appendLine = (event: VoiceTerminalEvent) => {
      if (!isMounted) {
        return;
      }

      if (seenEventIdsRef.current.has(event.id)) {
        return;
      }
      seenEventIdsRef.current.add(event.id);

      if (event.kind === "process-start") {
        setIsRunning(true);
        setIsProfileVisible(false);
        setPatientProfile(null);
        setProfileMeta(null);
        setSessionNote("Speech session started.");
      } else if (event.kind === "process-exit") {
        setIsRunning(false);
        setIsProfileVisible(true);
        setSessionNote("Speech session ended.");
        void loadPatientProfile();
      }

      if (event.channel !== "stdout" || event.kind !== "line") {
        return;
      }

      const line = event.text.trim();
      if (!line) {
        return;
      }

      if (line.startsWith("You:")) {
        const text = line.replace(/^You:\s*/, "").trim();
        if (!text) {
          return;
        }

        lastSpeakerRef.current = "user";
        setConversationTurns((previous) => {
          const next: ConversationTurn[] = [...previous, { id: event.id, role: "user", text }];
          if (next.length > MAX_CONVERSATION_TURNS) {
            return next.slice(next.length - MAX_CONVERSATION_TURNS);
          }
          return next;
        });
        return;
      }

      if (line.startsWith("Doctor:") || line.startsWith("Consultant:") || line.startsWith("CHW Support:")) {
        const text = line.replace(/^(Doctor:|Consultant:|CHW Support:)\s*/, "").trim();
        if (!text) {
          return;
        }

        lastSpeakerRef.current = "consultant";
        setConversationTurns((previous) => {
          const next: ConversationTurn[] = [...previous, { id: event.id, role: "consultant", text }];
          if (next.length > MAX_CONVERSATION_TURNS) {
            return next.slice(next.length - MAX_CONVERSATION_TURNS);
          }
          return next;
        });
        return;
      }

      if (isMetaLine(line)) {
        setSessionNote(line);
        return;
      }

      if (lastSpeakerRef.current === "consultant") {
        setConversationTurns((previous) => {
          if (previous.length === 0) {
            return previous;
          }

          const last = previous[previous.length - 1];
          if (last.role !== "consultant") {
            return previous;
          }

          const merged: ConversationTurn = {
            ...last,
            text: `${last.text} ${line}`.replace(/\s+/g, " ").trim(),
          };

          return [...previous.slice(0, -1), merged];
        });
      }
    };

    const source = voiceTerminalApi.connect(appendLine, () => {
      if (isMounted) {
        setIsStreamOnline(false);
      }
    });

    source.onopen = () => {
      if (isMounted) {
        setIsStreamOnline(true);
      }
    };

    sourceRef.current = source;

    void voiceTerminalApi
      .status()
      .then((response) => {
        if (!isMounted) {
          return;
        }
        setStatusInfo(response);
        setIsRunning(response.running);
      })
      .catch((error) => {
        if (isMounted) {
          setErrorMessage(toMessage(error));
        }
      });

    return () => {
      isMounted = false;
      sourceRef.current?.close();
      sourceRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!panelRef.current) {
      return;
    }
    panelRef.current.scrollTop = panelRef.current.scrollHeight;
  }, [conversationTurns]);

  const handleMicClick = async () => {
    setIsBusy(true);
    setErrorMessage(null);

    try {
      if (!isRunning) {
        setConversationTurns([]);
        lastSpeakerRef.current = null;
        seenEventIdsRef.current.clear();
        setPatientProfile(null);
        setProfileMeta(null);
        setIsProfileVisible(false);
        setSessionNote("Starting speech session with automatic turn capture...");
        const response = await voiceTerminalApi.start();
        setIsRunning(response.running);
      } else {
        await voiceTerminalApi.record();
      }
    } catch (error) {
      setErrorMessage(toMessage(error));
    } finally {
      setIsBusy(false);
    }
  };

  const handleStop = async () => {
    setIsBusy(true);
    setErrorMessage(null);

    try {
      const response = await voiceTerminalApi.stop();
      setIsRunning(response.running);
    } catch (error) {
      setErrorMessage(toMessage(error));
    } finally {
      setIsBusy(false);
    }
  };

  const handleManualEnter = async () => {
    if (!isRunning) {
      return;
    }

    setIsBusy(true);
    setErrorMessage(null);

    try {
      await voiceTerminalApi.record();
      setSessionNote("Manual Enter sent. Speak now...");
    } catch (error) {
      setErrorMessage(toMessage(error));
    } finally {
      setIsBusy(false);
    }
  };

  const handleUseLoadedJson = () => {
    if (!patientProfile) {
      return;
    }
    setPatientJsonInput(JSON.stringify(patientProfile, null, 2));
    setJsonAnalysisError(null);
  };

  const handleRunDiagnosis = async () => {
    setJsonAnalysisError(null);
    setJsonAnalysisResult(null);

    const rawJson = patientJsonInput.trim();
    if (!rawJson) {
      setJsonAnalysisError("Paste a patient JSON object before running diagnosis.");
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      setJsonAnalysisError("Invalid JSON format. Please fix and retry.");
      return;
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      setJsonAnalysisError("Expected a JSON object (not an array or primitive).");
      return;
    }

    setIsAnalyzingJson(true);
    try {
      const payload = buildAnalyzePayloadFromJson(parsed as Record<string, unknown>);
      const response = await healthcareApi.analyzeComplete(payload);

      if (!response.success || !response.result) {
        throw new Error(response.error || "Diagnosis failed for supplied JSON.");
      }

      setJsonAnalysisResult(response.result);
      sessionStorage.setItem("analysisResult", JSON.stringify(response.result));
      if (payload.input) {
        sessionStorage.setItem("patientInput", JSON.stringify(payload.input));
      }
      const savedPatient = await upsertPatientFromJson(
        parsed as Record<string, unknown>,
        payload,
        response.result,
        authProfile?.id,
      );
      setSessionNote(`Diagnosis completed. ${savedPatient.fullName} added to My Patients.`);
    } catch (error) {
      setJsonAnalysisError(toMessage(error));
    } finally {
      setIsAnalyzingJson(false);
    }
  };

  const handleImageSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          resolve(reader.result);
          return;
        }
        reject(new Error("Unable to read image file."));
      };
      reader.onerror = () => reject(new Error("Unable to read image file."));
      reader.readAsDataURL(file);
    });

    setImageBase64(dataUrl);
    setImagePreviewUrl(dataUrl);
    setImageFileName(file.name);
    setImageMimeType(file.type || "image/jpeg");
    setImageDetectError(null);
  };

  const handleRunImageDetection = async () => {
    setImageDetectError(null);
    setImageDetectResult(null);

    if (!imageBase64) {
      setImageDetectError("Upload an image first.");
      return;
    }

    setIsImageDetecting(true);
    try {
      const response = await healthcareApi.imageAnalyze({
        imageBase64,
        mode: imageMode,
        symptoms: imageSymptomsText.trim() || undefined,
        fileName: imageFileName || "capture.jpg",
        mimeType: imageMimeType || "image/jpeg",
      });

      if (!response.success || !response.result) {
        throw new Error(response.error || "Image analysis failed.");
      }

      setImageDetectResult(response.result);
      // Use exact output from Pillar image models without transforming shape.
      setPatientJsonInput(JSON.stringify(response.result, null, 2));
      setIngestionTab("json");
      setSessionNote("Image analyzed. Raw model JSON has been pasted into JSON ingestor.");
    } catch (error) {
      setImageDetectError(toMessage(error));
    } finally {
      setIsImageDetecting(false);
    }
  };

  return (
    <div className="min-h-full bg-[#f6faf7] text-[#10231a]">
      <div className="mx-auto max-w-4xl px-4 md:px-8 py-8 space-y-5">
        <header className="rounded-2xl border border-[#dbe8de] bg-white p-5 md:p-6 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4c6a58]">Hybrid Voice Intake</p>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#0a3b26] mt-1">Terminal-Backed Speech Console</h1>
          <p className="text-sm text-[#3e5b4a] mt-2">
            Click the mic once to start the exact speech command. Recording now auto-continues after each model prompt;
            tapping the mic again is only a manual fallback.
          </p>
          <p className="mt-3 text-xs text-[#4c6a58] break-all">{commandPreview}</p>
        </header>

        <section className="rounded-2xl border border-[#dbe8de] bg-white p-6 md:p-8 shadow-sm">
          <div className="flex flex-col items-center justify-center gap-4">
            <button
              onClick={handleMicClick}
              disabled={isBusy}
              className="h-24 w-24 rounded-full grid place-items-center transition-all duration-200 shadow-sm bg-[#eaf5ee] text-[#1f6b4a] border border-[#cfe4d6] disabled:opacity-60"
              aria-label={isRunning ? "Record next turn" : "Start speech command"}
            >
              {isBusy ? <Loader2 className="w-9 h-9 animate-spin" /> : <Mic className="w-9 h-9" />}
            </button>

            <p className="text-sm font-semibold text-[#2f4f3d] text-center">
              {isRunning ? "Speech terminal running with automatic turn flow." : "Speech terminal stopped."}
            </p>

            <div className="flex items-center gap-2 text-xs text-[#456755]">
              <span
                className={`inline-block h-2.5 w-2.5 rounded-full ${
                  isStreamOnline ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              {isStreamOnline ? "Live stream connected" : "Reconnecting stream..."}
            </div>

            {isRunning && (
              <button
                onClick={handleStop}
                disabled={isBusy}
                className="inline-flex items-center gap-2 rounded-lg border border-[#f5c2c7] bg-[#fff4f5] px-4 py-2 text-sm font-semibold text-[#9f1239] disabled:opacity-60"
              >
                <Square className="w-4 h-4" />
                Stop Session
              </button>
            )}

            {errorMessage && (
              <div className="w-full max-w-2xl rounded-xl border border-[#fecaca] bg-[#fff1f2] p-3 text-sm text-[#9f1239]">
                {errorMessage}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-[#dbe8de] bg-white p-5 md:p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3 text-[#123b28]">
            <h2 className="text-lg font-bold">Live Conversation</h2>
            <button
              onClick={handleManualEnter}
              disabled={!isRunning || isBusy}
              className="inline-flex items-center gap-2 rounded-lg border border-[#cfe4d6] bg-[#eef7f1] px-3 py-1.5 text-xs font-semibold text-[#1f6b4a] disabled:opacity-50"
              aria-label="Manual mic enter"
              title="Send Enter manually to start next recording"
            >
              <Mic className="h-3.5 w-3.5" />
              Mic Enter
            </button>
          </div>
          <p className="mt-1 text-xs text-[#4c6a58]">{sessionNote}</p>

          <div
            ref={panelRef}
            className="mt-3 h-[420px] overflow-y-auto rounded-xl border border-[#dbe8de] bg-[#0f1a12] p-3"
          >
            {conversationTurns.length === 0 ? (
              <p className="text-xs text-[#9bb7a6]">No conversation yet. Tap mic, speak, and your exchange will appear here.</p>
            ) : (
              <div className="space-y-2 text-sm leading-relaxed">
                {conversationTurns.map((turn) => (
                  <div
                    key={`conversation-turn-${turn.id}`}
                    className={
                      turn.role === "user"
                        ? "rounded-xl bg-[#193024] px-3 py-2 text-[#d8f8e6]"
                        : "rounded-xl bg-[#1a253f] px-3 py-2 text-[#dce6ff]"
                    }
                  >
                    <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.08em] opacity-80">
                      {turn.role === "user" ? <UserRound className="h-3.5 w-3.5" /> : <Stethoscope className="h-3.5 w-3.5" />}
                      {turn.role === "user" ? "User" : "Consultant"}
                    </div>
                    <div>{turn.text}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-[#dbe8de] bg-white p-5 md:p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-[#123b28]">Patient JSON</h2>
            <div className="flex items-center gap-2">
              <button
                onClick={() => void loadPatientProfile()}
                disabled={isRunning || !isProfileVisible}
                className="rounded-lg border border-[#cfe4d6] bg-[#eef7f1] px-3 py-1.5 text-xs font-semibold text-[#1f6b4a]"
              >
                Refresh JSON
              </button>
              <button
                onClick={downloadPatientProfile}
                disabled={!patientProfile || isRunning || !isProfileVisible}
                className="rounded-lg border border-[#cfe4d6] bg-[#eef7f1] px-3 py-1.5 text-xs font-semibold text-[#1f6b4a] disabled:opacity-50"
              >
                Download
              </button>
            </div>
          </div>

          {isProfileVisible && profileMeta?.updatedAt && (
            <p className="mt-1 text-xs text-[#4c6a58]">Updated: {new Date(profileMeta.updatedAt).toLocaleString()}</p>
          )}

          <div className="mt-3 rounded-xl border border-[#dbe8de] bg-[#f7fbf8] p-3">
            {!isProfileVisible ? (
              <p className="text-xs text-[#4c6a58]">Patient JSON will be available after the conversation ends.</p>
            ) : patientProfile ? (
              <pre className="max-h-[280px] overflow-auto whitespace-pre-wrap break-words text-xs text-[#133c29]">
                {JSON.stringify(patientProfile, null, 2)}
              </pre>
            ) : (
              <p className="text-xs text-[#4c6a58]">No patient profile JSON loaded yet. Click Refresh JSON.</p>
            )}
          </div>

          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setIngestionTab("json")}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  ingestionTab === "json"
                    ? "border-[#1f6b4a] bg-[#1f6b4a] text-white"
                    : "border-[#cfe4d6] bg-[#eef7f1] text-[#1f6b4a]"
                }`}
              >
                JSON Ingestor
              </button>
              <button
                onClick={() => setIngestionTab("image")}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  ingestionTab === "image"
                    ? "border-[#1f6b4a] bg-[#1f6b4a] text-white"
                    : "border-[#cfe4d6] bg-[#eef7f1] text-[#1f6b4a]"
                }`}
              >
                Image Detection
              </button>
            </div>

            {ingestionTab === "json" && (
              <>
                <p className="text-sm font-semibold text-[#123b28]">JSON Ingestion Point</p>
                <p className="text-xs text-[#4c6a58]">
                  Paste a patient JSON object below. It will run through your existing backend models and return detailed diagnosis + checklist.
                </p>
                <textarea
                  value={patientJsonInput}
                  onChange={(event) => setPatientJsonInput(event.target.value)}
                  rows={12}
                  spellCheck={false}
                  className="w-full rounded-xl border border-[#cfe4d6] bg-white px-3 py-2 text-xs text-[#133c29] font-mono focus:outline-none focus:ring-2 focus:ring-[#9dc8ae]"
                  placeholder='Paste patient JSON here, for example {"age":42,"symptoms":["fever"]}'
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleUseLoadedJson}
                    disabled={!patientProfile}
                    className="rounded-lg border border-[#cfe4d6] bg-[#eef7f1] px-3 py-1.5 text-xs font-semibold text-[#1f6b4a] disabled:opacity-50"
                  >
                    Use Loaded JSON
                  </button>
                  <button
                    onClick={() => void handleRunDiagnosis()}
                    disabled={isAnalyzingJson}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#1f6b4a] bg-[#1f6b4a] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {isAnalyzingJson ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    {isAnalyzingJson ? "Running Diagnosis..." : "Run Diagnosis"}
                  </button>
                  <button
                    onClick={() => navigate("/analysis")}
                    disabled={!jsonAnalysisResult}
                    className="rounded-lg border border-[#cfe4d6] bg-[#eef7f1] px-3 py-1.5 text-xs font-semibold text-[#1f6b4a] disabled:opacity-50"
                  >
                    Open Full Analysis Page
                  </button>
                </div>
              </>
            )}

            {ingestionTab === "image" && (
              <>
                <p className="text-sm font-semibold text-[#123b28]">Image Detection (Pillar 4-5)</p>
                <p className="text-xs text-[#4c6a58]">
                  Upload an image and run image analysis. The generated JSON will be auto-pasted into the JSON ingestor tab.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-1">
                    <label className="text-xs font-semibold text-[#274836]">Mode</label>
                    <select
                      value={imageMode}
                      onChange={(event) => setImageMode(event.target.value as ImageAnalyzeMode)}
                      className="mt-1 w-full h-9 rounded-lg border border-[#cfe4d6] bg-white px-2 text-xs text-[#133c29]"
                    >
                      <option value="multi">multi</option>
                      <option value="wound">wound</option>
                      <option value="skin">skin</option>
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="text-xs font-semibold text-[#274836]">Optional Symptoms Context</label>
                    <input
                      value={imageSymptomsText}
                      onChange={(event) => setImageSymptomsText(event.target.value)}
                      className="mt-1 w-full h-9 rounded-lg border border-[#cfe4d6] bg-white px-3 text-xs text-[#133c29]"
                      placeholder="e.g. non-healing wound, redness"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) => void handleImageSelect(event)}
                    className="block w-full text-xs text-[#133c29] file:mr-3 file:rounded-lg file:border-0 file:bg-[#eef7f1] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#1f6b4a]"
                  />
                  {imagePreviewUrl && (
                    <img
                      src={imagePreviewUrl}
                      alt="Selected patient image"
                      className="max-h-52 rounded-xl border border-[#dbe8de] object-contain"
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => void handleRunImageDetection()}
                    disabled={isImageDetecting}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#1f6b4a] bg-[#1f6b4a] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {isImageDetecting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    {isImageDetecting ? "Analyzing Image..." : "Analyze Image"}
                  </button>
                </div>

                {imageDetectError && (
                  <div className="rounded-xl border border-[#fecaca] bg-[#fff1f2] p-3 text-xs text-[#9f1239]">
                    {imageDetectError}
                  </div>
                )}

                {imageDetectResult && (
                  <div className="rounded-xl border border-[#d5e6dc] bg-white p-3 text-xs text-[#1f3c2c]">
                    <p className="font-semibold mb-2">Image Analysis Output</p>
                    <pre className="max-h-44 overflow-auto whitespace-pre-wrap break-words">
                      {JSON.stringify(imageDetectResult, null, 2)}
                    </pre>
                  </div>
                )}
              </>
            )}

            {jsonAnalysisError && (
              <div className="rounded-xl border border-[#fecaca] bg-[#fff1f2] p-3 text-xs text-[#9f1239]">
                {jsonAnalysisError}
              </div>
            )}

            {jsonAnalysisResult && (
              <div className="space-y-3 rounded-xl border border-[#dbe8de] bg-[#f7fbf8] p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${riskBadgeClass(jsonAnalysisResult.finalRiskLevel)}`}>
                    {jsonAnalysisResult.finalRiskLevel} Risk
                  </span>
                  <span className="text-xs font-semibold text-[#274836]">
                    Confidence: {Math.round(jsonAnalysisResult.confidenceScore)}%
                  </span>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#4c6a58]">Detailed Diagnosis</p>
                  <p className="mt-1 text-sm text-[#153a2a]">{jsonAnalysisResult.combinedExplanation}</p>
                </div>

                {jsonAnalysisResult.prioritizedConditions.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#4c6a58]">Prioritized Conditions</p>
                    <div className="mt-2 space-y-2">
                      {jsonAnalysisResult.prioritizedConditions.map((condition, index) => (
                        <div key={`${condition.sourceModel}-${index}`} className="rounded-lg border border-[#d5e6dc] bg-white px-3 py-2 text-xs text-[#1f3c2c]">
                          <p className="font-semibold">{condition.sourceModel}</p>
                          <p>{condition.summary}</p>
                          <p className="mt-1 opacity-80">
                            {condition.riskLevel} risk | {Math.round(condition.confidence)}% confidence
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#4c6a58]">Checklist</p>
                  {jsonAnalysisResult.checklist.length === 0 ? (
                    <p className="mt-1 text-xs text-[#4c6a58]">No checklist items generated.</p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {jsonAnalysisResult.checklist.map((item) => (
                        <div key={item.id} className="rounded-lg border border-[#d5e6dc] bg-white px-3 py-2 text-xs text-[#1f3c2c]">
                          <p className="font-semibold">{item.title}</p>
                          <p className="mt-1 opacity-80">
                            {item.sourceModel} | {item.riskLevel} | {item.status}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
