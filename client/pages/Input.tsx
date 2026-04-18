import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AgentOutput,
  CHWProfile,
  ImageAnalyzeMode,
  PatientInput,
  Vitals,
  VoiceEvidence,
} from "@shared/api";
import { Mic, Upload, ChevronLeft } from "lucide-react";
import { useI18n } from "@/i18n";
import { VoiceInput } from "@/components/ui/VoiceInput";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import type { TranscriptResult } from "@/services/groqWhisper";
import { MaternalHemorrhageAgent } from "@/services/agents/maternalHemorrhageAgent";
import { TBAdherenceAgent } from "@/services/agents/tbAdherenceAgent";
import { PesticideExposureAgent } from "@/services/agents/pesticidesExposureAgent";
import { DiabeticFootAgent } from "@/services/agents/diabeticFootAgent";
import { SurgicalInfectionAgent } from "@/services/agents/surgicalInfectionAgent";
import { healthcareApi } from "@/services/api/healthcare";
import { ApiError } from "@/services/api/client";
import { learningLoggingAgent } from "@/services/pillars/learning/agent";

interface InputFormData extends PatientInput {}

const COMMON_SYMPTOMS = [
  "fever",
  "cough",
  "weakness",
  "dizziness",
  "heavy bleeding",
  "abdominal pain",
  "difficulty breathing",
  "chest pain",
  "nausea",
  "diarrhea",
  "headache",
  "muscle pain",
  "night sweats",
  "weight loss",
];

const LOCAL_AGENTS = [
  new MaternalHemorrhageAgent(),
  new TBAdherenceAgent(),
  new PesticideExposureAgent(),
  new DiabeticFootAgent(),
  new SurgicalInfectionAgent(),
];

const SYMPTOM_KEYWORDS: Record<string, string[]> = {
  fever: ["fever", "bukhar", "jwar"],
  cough: ["cough", "khansi"],
  weakness: ["weakness", "kamzori"],
  dizziness: ["dizziness", "chakkar"],
  "difficulty breathing": ["breath", "saans", "breathing"],
  nausea: ["nausea", "vomit", "ulti"],
  diarrhea: ["diarrhea", "loose motion", "dast"],
  headache: ["headache", "sir dard"],
  "night sweats": ["night sweat", "raat ko pasina"],
  "weight loss": ["weight loss", "wajan kam"],
};

function extractSymptomsFromTranscript(transcript: string): string[] {
  const text = transcript.toLowerCase();
  const extracted: string[] = [];

  for (const [symptom, keywords] of Object.entries(SYMPTOM_KEYWORDS)) {
    if (keywords.some((keyword) => text.includes(keyword))) {
      extracted.push(symptom);
    }
  }

  return extracted;
}

export default function Input() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const isOnline = useOnlineStatus();
  const [inputMode, setInputMode] = useState<"manual" | "voice" | "image">(
    "manual"
  );
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [customSymptom, setCustomSymptom] = useState("");
  const [vitals, setVitals] = useState<Vitals>({
    bloodPressure: "",
    temperature: undefined,
    heartRate: undefined,
  });
  const [notes, setNotes] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);
  const [imageAnalysis, setImageAnalysis] = useState<Record<string, unknown> | undefined>(undefined);
  const [imagePayload, setImagePayload] = useState<{
    imageBase64: string;
    mode: ImageAnalyzeMode;
    symptoms?: string;
    fileName?: string;
    mimeType?: string;
    patientId?: string;
  } | undefined>(undefined);
  const [voiceEvidence, setVoiceEvidence] = useState<VoiceEvidence | undefined>(undefined);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleAddSymptom = (symptom: string) => {
    if (!selectedSymptoms.includes(symptom)) {
      setSelectedSymptoms([...selectedSymptoms, symptom]);
    }
  };

  const handleRemoveSymptom = (symptom: string) => {
    setSelectedSymptoms(selectedSymptoms.filter((s) => s !== symptom));
  };

  const handleAddCustomSymptom = () => {
    if (customSymptom.trim()) {
      handleAddSymptom(customSymptom.trim());
      setCustomSymptom("");
    }
  };

  const handleVoiceTranscript = (transcript: string) => {
    setNotes(transcript);
    const extracted = extractSymptomsFromTranscript(transcript);
    if (extracted.length > 0) {
      setSelectedSymptoms((prev) => Array.from(new Set([...prev, ...extracted])));
    }
  };

  const handleVoiceResult = (result: TranscriptResult) => {
    setVoiceEvidence({
      transcript: result.text,
      detectedLanguage: result.detectedLanguage,
      confidence: result.confidence,
      noiseLevel: result.noiseLevel,
      source: "groq_whisper",
      capturedAt: new Date().toISOString(),
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = async () => {
        const result = reader.result;
        if (typeof result !== "string") {
          alert("Unable to read image file.");
          return;
        }

        setIsAnalyzingImage(true);
        try {
          const mode: ImageAnalyzeMode = "multi";
          const patientId = localStorage.getItem("active_patient_id") || localStorage.getItem("chw_id") || "temp-patient";
          const payload = {
            imageBase64: result,
            mode,
            symptoms: selectedSymptoms.join(", "),
            fileName: file.name,
            mimeType: file.type || "image/jpeg",
            patientId,
          };

          setImagePayload(payload);
          setImageAnalysis({
            status: "pending_backend_analysis",
            fileName: file.name,
            mode,
          });
          setNotes(`Image attached: ${file.name}`);
        } catch (error) {
          const message = error instanceof Error ? error.message : "Image attach failed";
          alert(message);
          setImageAnalysis(undefined);
          setImagePayload(undefined);
        } finally {
          setIsAnalyzingImage(false);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async () => {
    if (selectedSymptoms.length === 0) {
      alert(t("Please select at least one symptom"));
      return;
    }

    const savedProfile = localStorage.getItem("chwProfile");
    if (!savedProfile) {
      alert(t("Please complete CHW onboarding before analysis."));
      return;
    }

    let chwProfile: CHWProfile;
    try {
      const parsed = JSON.parse(savedProfile) as CHWProfile;
      if (!parsed?.id || !parsed?.name || !parsed?.region || !parsed?.language) {
        throw new Error("Invalid CHW profile");
      }
      chwProfile = parsed;
    } catch {
      alert(t("CHW profile is invalid. Please update onboarding details."));
      return;
    }

    setIsAnalyzing(true);
    setSubmitError(null);

    const input: PatientInput = {
      symptoms: selectedSymptoms,
      vitals,
      notes,
      imageAnalysis,
      voiceEvidence,
      timestamp: new Date().toISOString(),
    };
    const modelOutputs: AgentOutput[] = LOCAL_AGENTS.map((agent) => agent.analyze(input));

    sessionStorage.setItem("patientInput", JSON.stringify(input));

    try {
      const payload = await healthcareApi.analyzeComplete({
        input,
        chwProfile,
        patientType: "general",
        modelOutputs,
        ...(imagePayload ? { imagePayload } : {}),
      });

      if (!payload.success || !payload.result) {
        throw new Error(payload.error || "Analysis failed");
      }

      sessionStorage.setItem("analysisResult", JSON.stringify(payload.result));

      try {
        const packet = await learningLoggingAgent.buildGossipPacket(chwProfile.id);
        await healthcareApi.gossipApply(packet);
      } catch (gossipError) {
        console.error("Gossip auto-sync failed", gossipError);
      }

      navigate("/analysis", { state: { input } });
    } catch (error) {
      const message =
        error instanceof ApiError || error instanceof Error
          ? error.message
          : "Unable to complete analysis";
      setSubmitError(message);
      alert(message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-primary text-primary-foreground p-4 sticky top-0 z-10">
        <div className="max-w-2xl mx-auto flex items-center gap-3">
          <button
            onClick={() => navigate("/")}
            className="p-2 hover:bg-primary/80 rounded-lg transition"
            title={t("Go back")}
            aria-label={t("Go back")}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="text-xl font-bold flex-1">{t("Patient Assessment")}</h1>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-2xl mx-auto p-4 pb-24">
        {/* Input Mode Selection */}
        <div className="card-elevated p-6 mb-6">
          <h2 className="font-semibold text-foreground mb-4">{t("Input Method")}</h2>
          <div className="grid grid-cols-3 gap-3">
            <button
              onClick={() => setInputMode("manual")}
              className={`p-3 rounded-lg border-2 transition-all ${
                inputMode === "manual"
                  ? "border-primary bg-primary/10"
                  : "border-border bg-background"
              }`}
            >
              <div className="text-2xl mb-1">📝</div>
              <div className="text-xs font-medium">{t("Manual")}</div>
            </button>
            <button
              onClick={() => setInputMode("voice")}
              className={`p-3 rounded-lg border-2 transition-all ${
                inputMode === "voice"
                  ? "border-primary bg-primary/10"
                  : "border-border bg-background"
              }`}
            >
              <Mic className="w-6 h-6 mx-auto mb-1 text-primary" />
              <div className="text-xs font-medium">{t("Voice")}</div>
            </button>
            <button
              onClick={() => setInputMode("image")}
              className={`p-3 rounded-lg border-2 transition-all ${
                inputMode === "image"
                  ? "border-primary bg-primary/10"
                  : "border-border bg-background"
              }`}
            >
              <Upload className="w-6 h-6 mx-auto mb-1 text-primary" />
              <div className="text-xs font-medium">{t("Image")}</div>
            </button>
          </div>
        </div>

        {/* Mode-Specific Content */}
        {inputMode === "manual" && (
          <>
            {/* Symptoms */}
            <div className="card-elevated p-6 mb-6">
              <h2 className="font-semibold text-foreground mb-4">{t("Symptoms")}</h2>

              {/* Quick select buttons */}
              <div className="flex flex-wrap gap-2 mb-4">
                {COMMON_SYMPTOMS.map((symptom) => (
                  <button
                    key={symptom}
                    onClick={() => handleAddSymptom(symptom)}
                    className={`px-3 py-2 rounded-full text-sm transition-all ${
                      selectedSymptoms.includes(symptom)
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:bg-primary/20"
                    }`}
                  >
                    + {t(symptom)}
                  </button>
                ))}
              </div>

              {/* Custom symptom input */}
              <div className="flex gap-2 mb-4">
                <input
                  type="text"
                  value={customSymptom}
                  onChange={(e) => setCustomSymptom(e.target.value)}
                  onKeyPress={(e) => e.key === "Enter" && handleAddCustomSymptom()}
                  placeholder={t("Add custom symptom")}
                  className="input-field text-sm"
                />
                <button
                  onClick={handleAddCustomSymptom}
                  className="px-4 py-2 bg-secondary text-secondary-foreground rounded-lg font-medium hover:bg-secondary/90"
                >
                  {t("Add")}
                </button>
              </div>

              {/* Selected symptoms */}
              {selectedSymptoms.length > 0 && (
                <div className="flex flex-wrap gap-2 p-4 bg-secondary/10 rounded-lg">
                  {selectedSymptoms.map((symptom) => (
                    <div
                      key={symptom}
                      className="bg-secondary text-secondary-foreground px-3 py-1 rounded-full text-sm flex items-center gap-2"
                    >
                        {t(symptom)}
                      <button
                        onClick={() => handleRemoveSymptom(symptom)}
                        className="text-lg leading-none hover:opacity-70"
                          title={t("Remove symptom")}
                          aria-label={t("Remove symptom")}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Vitals */}
            <div className="card-elevated p-6 mb-6">
              <h2 className="font-semibold text-foreground mb-4">{t("Vitals")}</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    {t("Blood Pressure (e.g., 120/80)")}
                  </label>
                  <input
                    type="text"
                    value={vitals.bloodPressure || ""}
                    onChange={(e) =>
                      setVitals({ ...vitals, bloodPressure: e.target.value })
                    }
                    placeholder={t("Systolic/Diastolic")}
                    className="input-field"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      {t("Temperature (deg C)")}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={vitals.temperature || ""}
                      onChange={(e) =>
                        setVitals({
                          ...vitals,
                          temperature: e.target.value
                            ? parseFloat(e.target.value)
                            : undefined,
                        })
                      }
                      placeholder={t("36.5")}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      {t("Heart Rate (bpm)")}
                    </label>
                    <input
                      type="number"
                      value={vitals.heartRate || ""}
                      onChange={(e) =>
                        setVitals({
                          ...vitals,
                          heartRate: e.target.value
                            ? parseInt(e.target.value, 10)
                            : undefined,
                        })
                      }
                      placeholder={t("72")}
                      className="input-field"
                    />
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {inputMode === "voice" && (
          <div className="card-elevated p-6 mb-6 text-center">
            <div className="w-full py-8 rounded-lg border-2 border-primary bg-primary/5 flex flex-col items-center gap-3">
              <Mic className="w-10 h-10 text-primary" />
              <div className="text-lg font-semibold">{t("Tap to record")}</div>
              <p className="text-sm text-muted-foreground">
                {t("Describe patient symptoms in your own words")}
              </p>
              <VoiceInput
                isOnline={isOnline}
                fieldLabel={t("Patient voice note")}
                onTranscript={handleVoiceTranscript}
                onTranscriptionResult={handleVoiceResult}
              />
              {!isOnline && (
                <p className="text-xs text-muted-foreground">
                  {t("Voice transcription requires internet connectivity")}
                </p>
              )}
            </div>
            {notes && (
              <div className="mt-4 p-4 bg-muted/30 rounded-lg text-left">
                <p className="text-sm text-muted-foreground mb-2">
                  {t("Transcribed:")}
                </p>
                <p className="text-foreground">{notes}</p>
              </div>
            )}
            {voiceEvidence && (
              <div className="mt-4 p-4 bg-muted/30 rounded-lg text-left">
                <p className="text-sm text-muted-foreground mb-1">Voice Evidence</p>
                <p className="text-xs text-muted-foreground">
                  {t("Language")}: {voiceEvidence.detectedLanguage || "unknown"} | {t("Confidence")}: {voiceEvidence.confidence ?? "n/a"}
                </p>
              </div>
            )}
          </div>
        )}

        {inputMode === "image" && (
          <div className="card-elevated p-6 mb-6">
            <label className="block cursor-pointer">
              <div className="border-2 border-dashed border-primary/50 rounded-lg p-8 text-center hover:bg-primary/5 transition">
                <Upload className="w-12 h-12 mx-auto mb-3 text-primary" />
                <p className="font-semibold text-foreground">
                  {t("Upload patient image")}
                </p>
                <p className="text-sm text-muted-foreground mt-2">
                  {t("(wounds, skin conditions, etc.)")}
                </p>
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
                title={t("Upload patient image")}
              />
            </label>
            {isAnalyzingImage && (
              <div className="mt-4 p-4 bg-primary/10 rounded-lg">
                <p className="text-sm text-foreground">Analyzing image...</p>
              </div>
            )}
            {notes && (
              <div className="mt-4 p-4 bg-muted/30 rounded-lg">
                <p className="text-sm text-muted-foreground">{notes}</p>
              </div>
            )}
            {imageAnalysis && (
              <div className="mt-4 p-4 bg-muted/30 rounded-lg">
                <p className="text-sm font-medium text-foreground mb-2">Image Analysis JSON</p>
                <pre className="text-xs text-muted-foreground whitespace-pre-wrap break-all">
                  {JSON.stringify(imageAnalysis, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* Notes */}
        <div className="card-elevated p-6 mb-20">
          <h2 className="font-semibold text-foreground mb-4">
            {t("Clinical Notes")}
          </h2>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t("Add any additional clinical observations or context...")}
            className="w-full px-4 py-3 border border-input rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none"
            rows={4}
          />
        </div>

        {submitError && (
          <div className="card-elevated p-4 mb-20 border border-red-200 bg-red-50">
            <p className="text-sm text-red-700">{submitError}</p>
          </div>
        )}
      </div>

      {/* Floating Action Button */}
      <div className="fixed bottom-0 left-0 right-0 bg-background border-t border-border p-4">
        <div className="max-w-2xl mx-auto">
          <button
            onClick={handleSubmit}
            disabled={isAnalyzing || selectedSymptoms.length === 0}
            className="w-full btn-primary py-4 font-semibold text-lg disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isAnalyzing ? t("Analyzing...") : t("Analyze Patient")}
          </button>
        </div>
      </div>
    </div>
  );
}
