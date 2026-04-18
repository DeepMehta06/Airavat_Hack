import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Activity, Mic, Upload, AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { useAuth } from "@/services/auth.context";
import { useI18n } from "@/i18n";
import { healthcareApi } from "@/services/api/healthcare";
import { ApiError } from "@/services/api/client";
import { learningLoggingAgent } from "@/services/pillars/learning/agent";
import type { CHWProfile, PatientInput } from "@shared/api";

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
};

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}

function buildChwProfile(fallbackName: string, fallbackId: string): CHWProfile {
  const now = new Date().toISOString();
  const raw = localStorage.getItem("chwProfile");
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as CHWProfile;
      if (parsed?.id && parsed?.name && parsed?.region && parsed?.language) {
        return parsed;
      }
    } catch {
      // Ignore parse failures and use fallback profile.
    }
  }

  return {
    id: fallbackId,
    name: fallbackName,
    region: "Unknown",
    language: "en",
    createdAt: now,
    updatedAt: now,
  };
}

type ConversationTurn = {
  role: "patient" | "doctor";
  text: string;
};

type GeneratedConversationPayload = {
  input: PatientInput;
  patientType: "general";
  voiceEvidence: {
    transcript: string;
    confidence: number;
    source: "voice";
  };
};

export default function Chat() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { t } = useI18n();

  const [source, setSource] = useState<"voice" | "text">("text");
  const [transcript, setTranscript] = useState("");
  const [confidence, setConfidence] = useState(78);
  const [isConversationActive, setIsConversationActive] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isDoctorResponding, setIsDoctorResponding] = useState(false);
  const [conversationTurns, setConversationTurns] = useState<ConversationTurn[]>([]);
  const [generatedPayload, setGeneratedPayload] = useState<GeneratedConversationPayload | null>(null);
  const [isRunningPipeline, setIsRunningPipeline] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageFileName, setImageFileName] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pipelineSummary, setPipelineSummary] = useState<{
    finalRiskLevel: string;
    confidenceScore: number;
    alerts: string[];
  } | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef(transcript);
  const isConversationActiveRef = useRef(isConversationActive);
  const isListeningRef = useRef(isListening);
  const isDoctorRespondingRef = useRef(isDoctorResponding);
  const isProcessingTurnRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const canRun = useMemo(() => transcript.trim().length > 0 && !isRunningPipeline, [transcript, isRunningPipeline]);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    isConversationActiveRef.current = isConversationActive;
  }, [isConversationActive]);

  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  useEffect(() => {
    isDoctorRespondingRef.current = isDoctorResponding;
  }, [isDoctorResponding]);

  useEffect(() => {
    return () => {
      isConversationActiveRef.current = false;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      recognitionRef.current?.stop();
      window.speechSynthesis?.cancel();
    };
  }, []);

  const playDoctorAudio = async (audioBase64?: string, questionText?: string) => {
    if (audioBase64) {
      const audio = new Audio(audioBase64);
      audioRef.current = audio;
      await new Promise<void>((resolve) => {
        audio.onended = () => resolve();
        audio.onerror = () => resolve();
        audio.play().catch(() => resolve());
      });
      return;
    }

    if (questionText && window.speechSynthesis) {
      const utterance = new SpeechSynthesisUtterance(questionText);
      await new Promise<void>((resolve) => {
        utterance.onend = () => resolve();
        utterance.onerror = () => resolve();
        window.speechSynthesis.speak(utterance);
      });
    }
  };

  const stopListening = () => {
    if (!recognitionRef.current || !isListeningRef.current) {
      return;
    }
    try {
      recognitionRef.current.stop();
    } catch {
      // Ignore noisy stop calls when engine already stopped.
    }
  };

  const startListening = () => {
    if (!recognitionRef.current || !isConversationActiveRef.current) {
      return;
    }
    try {
      recognitionRef.current.start();
      setIsListening(true);
    } catch {
      // Browser can throw if start is called while already active.
    }
  };

  const processPatientUtterance = async (utterance: string) => {
    const cleaned = utterance.replace(/\s+/g, " ").trim();
    if (!cleaned || isProcessingTurnRef.current || !isConversationActiveRef.current) {
      return;
    }

    isProcessingTurnRef.current = true;
    stopListening();
    setIsDoctorResponding(true);
    setErrorMessage(null);

    setConversationTurns((prev) => [...prev, { role: "patient", text: cleaned }]);
    const mergedTranscript = `${transcriptRef.current} ${cleaned}`.trim();
    transcriptRef.current = mergedTranscript;
    setTranscript(mergedTranscript);

    try {
      const fallbackName = profile?.name || "Local CHW";
      const fallbackId = profile?.id || localStorage.getItem("chw_id") || "local-chw";
      const chwProfile = buildChwProfile(fallbackName, fallbackId);

      const response = await healthcareApi.conversationNextTurn({
        transcript: mergedTranscript,
        language: chwProfile.language || "en",
        includeAudio: false,
      });

      if (!response.success) {
        throw new Error("Unable to generate counter question");
      }

      setConversationTurns((prev) => [...prev, { role: "doctor", text: response.doctorQuestion }]);
      if (response.audioError) {
        setErrorMessage(`Piper audio unavailable: ${response.audioError}`);
      }
      await playDoctorAudio(response.audioBase64, response.doctorQuestion);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Doctor response failed";
      setErrorMessage(message);
    } finally {
      setIsDoctorResponding(false);
      isProcessingTurnRef.current = false;
      if (isConversationActiveRef.current) {
        startListening();
      }
    }
  };

  const ensureRecognition = () => {
    if (recognitionRef.current) {
      return true;
    }

    const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      setErrorMessage(t("This browser does not support speech recognition."));
      return false;
    }

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = "en-IN";
    recognition.interimResults = false;
    recognition.continuous = true;

    recognition.onresult = (event) => {
      let finalText = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result?.isFinal && result?.[0]?.transcript) {
          finalText += `${result[0].transcript} `;
        }
      }

      if (finalText.trim()) {
        void processPatientUtterance(finalText);
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
      if (isConversationActiveRef.current) {
        setErrorMessage(t("Voice capture failed. Please retry in a quieter place."));
      }
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    return true;
  };

  const buildConversationPayload = (finalTranscript: string): GeneratedConversationPayload => ({
    input: {
      symptoms: [],
      vitals: {},
      notes: finalTranscript,
      timestamp: new Date().toISOString(),
    },
    patientType: "general",
    voiceEvidence: {
      transcript: finalTranscript,
      confidence,
      source: "voice",
    },
  });

  const startConversation = () => {
    if (!ensureRecognition()) {
      return;
    }

    setSource("voice");
    setErrorMessage(null);
    setSuccessMessage(null);
    setGeneratedPayload(null);
    setIsConversationActive(true);
    startListening();
  };

  const stopConversation = () => {
    setIsConversationActive(false);
    isConversationActiveRef.current = false;
    stopListening();
    window.speechSynthesis?.cancel();

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    const finalTranscript = transcriptRef.current.trim();
    if (!finalTranscript) {
      setErrorMessage(t("No conversation captured. Start the mic and speak first."));
      return;
    }

    const payload = buildConversationPayload(finalTranscript);
    setGeneratedPayload(payload);
    sessionStorage.setItem("conversationPayload", JSON.stringify(payload));
    setSuccessMessage(t("Conversation stopped. JSON payload created."));
  };

  const toggleConversation = () => {
    if (isConversationActiveRef.current) {
      stopConversation();
      return;
    }
    startConversation();
  };

  const handleImageUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const asDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          resolve(reader.result);
          return;
        }
        reject(new Error("Failed to read image"));
      };
      reader.onerror = () => reject(new Error("Failed to read image"));
      reader.readAsDataURL(file);
    });

    setImageBase64(asDataUrl);
    setImageFileName(file.name);
    setImageMimeType(file.type || "image/jpeg");
    setPreviewUrl(asDataUrl);
  };

  const runUnifiedPipeline = async () => {
    if (!transcript.trim()) {
      setErrorMessage(t("Please provide conversation notes before running analysis."));
      return;
    }

    setErrorMessage(null);
    setSuccessMessage(null);
    setIsRunningPipeline(true);

    const now = new Date().toISOString();
    const fallbackName = profile?.name || "Local CHW";
    const fallbackId = profile?.id || localStorage.getItem("chw_id") || "local-chw";
    const chwProfile = buildChwProfile(fallbackName, fallbackId);

    const input: PatientInput = {
      symptoms: [],
      vitals: {},
      notes: transcript.trim(),
      timestamp: now,
    };

    try {
      const response = await healthcareApi.analyzeComplete({
        input,
        chwProfile,
        patientType: "general",
        voiceEvidence: {
          transcript: transcript.trim(),
          confidence,
          source,
        },
        ...(imageBase64
          ? {
              imagePayload: {
                imageBase64,
                mode: "multi",
                fileName: imageFileName || "capture.jpg",
                mimeType: imageMimeType || "image/jpeg",
              },
            }
          : {}),
      });

      if (!response.success || !response.result) {
        throw new Error(response.error || "Pipeline analysis failed");
      }

      sessionStorage.setItem("analysisResult", JSON.stringify(response.result));
      sessionStorage.setItem("patientInput", JSON.stringify(input));

      try {
        const packet = await learningLoggingAgent.buildGossipPacket(chwProfile.id);
        await healthcareApi.gossipApply(packet);
      } catch (gossipError) {
        console.error("Gossip apply failed", gossipError);
      }

      setPipelineSummary({
        finalRiskLevel: response.result.finalRiskLevel,
        confidenceScore: response.result.confidenceScore,
        alerts: response.result.alerts || [],
      });
      setSuccessMessage(t("Unified pipeline completed successfully."));
    } catch (error) {
      const message = error instanceof ApiError || error instanceof Error ? error.message : "Pipeline execution failed";
      setErrorMessage(message);
      setSuccessMessage(null);
    } finally {
      setIsRunningPipeline(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6faf7] text-[#10231a]">
      <div className="mx-auto max-w-5xl px-4 md:px-8 py-8 space-y-6">
        <header className="rounded-2xl border border-[#dbe8de] bg-white p-5 md:p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4c6a58]">{t("Unified AI Pipeline")}</p>
              <h1 className="text-2xl md:text-3xl font-extrabold text-[#0a3b26] mt-1">
                {t("Conversation to Final Clinical Intelligence")}
              </h1>
            </div>
            <button
              onClick={() => navigate("/analysis")}
              className="px-4 py-2 rounded-lg border border-[#bdd5c3] text-[#1f6b4a] font-semibold hover:bg-[#eef7f1]"
            >
              {t("Open Analysis")}
            </button>
          </div>
        </header>

        <section className="rounded-2xl border border-[#dbe8de] bg-white p-5 md:p-6 space-y-4 shadow-sm">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h2 className="text-lg font-bold">{t("Step 1: Conversation Ingestion")}</h2>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSource("text")}
                className={`px-3 py-1.5 rounded-lg text-sm font-semibold ${
                  source === "text" ? "bg-[#1f6b4a] text-white" : "bg-[#edf4ef] text-[#395b48]"
                }`}
              >
                {t("Text")}
              </button>
              <button
                onClick={() => setSource("voice")}
                className={`px-3 py-1.5 rounded-lg text-sm font-semibold ${
                  source === "voice" ? "bg-[#1f6b4a] text-white" : "bg-[#edf4ef] text-[#395b48]"
                }`}
              >
                {t("Voice")}
              </button>
            </div>
          </div>

          <textarea
            value={transcript}
            onChange={(event) => setTranscript(event.target.value)}
            rows={6}
            placeholder={t("Describe symptoms, duration, severity, and context from the conversation...")}
            className="w-full rounded-xl border border-[#d3e1d7] px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1f6b4a]/30"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[#dbe8de] p-3">
              <label className="text-xs font-semibold uppercase tracking-wider text-[#4c6a58]">{t("Conversation Confidence")}</label>
              <input
                type="range"
                min={0}
                max={100}
                value={confidence}
                onChange={(event) => setConfidence(Number(event.target.value))}
                className="w-full mt-2"
              />
              <p className="text-sm font-semibold mt-1">{confidence}%</p>
            </div>

            <div className="rounded-xl border border-[#dbe8de] p-3 flex items-center justify-between">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-[#4c6a58] block">{t("Voice Capture")}</label>
                <p className="text-sm text-[#4c6a58] mt-1">
                  {isConversationActive
                    ? isDoctorResponding
                      ? t("Doctor is responding with the next question...")
                      : isListening
                      ? t("Listening... speak your response")
                      : t("Preparing microphone...")
                    : t("Click mic to start conversation, click again to stop and finalize JSON")}
                </p>
              </div>
              <button
                onClick={toggleConversation}
                className={`h-11 w-11 rounded-full grid place-items-center ${
                  isConversationActive ? "bg-red-100 text-red-700" : "bg-[#eaf5ee] text-[#1f6b4a]"
                }`}
                aria-label={t("Toggle voice recording")}
              >
                <Mic className="w-5 h-5" />
              </button>
            </div>
          </div>

          {conversationTurns.length > 0 && (
            <div className="rounded-xl border border-[#dbe8de] p-3 max-h-52 overflow-y-auto space-y-2">
              {conversationTurns.map((turn, index) => (
                <div
                  key={`turn-${index}`}
                  className={`rounded-lg px-3 py-2 text-sm ${
                    turn.role === "patient" ? "bg-[#eef7f1] text-[#123b28]" : "bg-[#f1f5ff] text-[#1e3a8a]"
                  }`}
                >
                  <span className="font-semibold mr-2">{turn.role === "patient" ? t("Patient") : t("Doctor")}: </span>
                  {turn.text}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[#dbe8de] bg-white p-5 md:p-6 space-y-4 shadow-sm">
          <h2 className="text-lg font-bold">{t("Step 3: Optional Image Upload")}</h2>
          <label className="block cursor-pointer">
            <div className="rounded-xl border-2 border-dashed border-[#b8d2be] p-5 text-center hover:bg-[#f3faf5] transition">
              <Upload className="w-9 h-9 mx-auto text-[#1f6b4a]" />
              <p className="text-sm font-semibold mt-2">{t("Upload DFU / skin / wound image")}</p>
            </div>
            <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
          </label>

          {previewUrl && (
            <div className="rounded-xl border border-[#dbe8de] p-3">
              <p className="text-sm font-semibold mb-2">{imageFileName}</p>
              <img src={previewUrl} alt="Uploaded preview" className="max-h-52 rounded-lg border border-[#dbe8de]" />
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[#dbe8de] bg-white p-5 md:p-6 space-y-4 shadow-sm">
          <h2 className="text-lg font-bold">{t("Run Full Pipeline")}</h2>
          <p className="text-sm text-[#4c6a58]">
            {t("Execution order: Conversation -> Profile -> Optional Image -> Multi-Model -> Rules -> Pillar 8 -> Final Output")}
          </p>

          {generatedPayload && (
            <div className="rounded-xl border border-[#dbe8de] bg-[#f8fbf9] p-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4c6a58] mb-2">{t("Generated Conversation JSON")}</p>
              <pre className="text-xs text-[#2f4f3d] whitespace-pre-wrap break-all">
                {JSON.stringify(generatedPayload, null, 2)}
              </pre>
            </div>
          )}

          <button
            onClick={runUnifiedPipeline}
            disabled={!canRun}
            className="w-full h-12 rounded-xl bg-[#1f6b4a] hover:bg-[#18533a] text-white font-semibold disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
          >
            {isRunningPipeline ? <Loader2 className="w-5 h-5 animate-spin" /> : <Activity className="w-5 h-5" />}
            {isRunningPipeline ? t("Running unified pipeline...") : t("Analyze Complete")}
          </button>

          {errorMessage && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border border-[#fecaca] bg-[#fff1f2] p-3 text-sm text-[#9f1239] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5" />
              <span>{errorMessage}</span>
            </motion.div>
          )}

          {successMessage && pipelineSummary && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border border-[#b7e9c8] bg-[#ecfdf3] p-4 space-y-2">
              <p className="text-sm font-semibold text-[#166534] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                {successMessage}
              </p>
              <p className="text-sm text-[#14532d]">{t("Final Risk")}: <strong>{pipelineSummary.finalRiskLevel}</strong></p>
              <p className="text-sm text-[#14532d]">{t("Confidence")}: <strong>{Math.round(pipelineSummary.confidenceScore)}%</strong></p>
              {pipelineSummary.alerts.length > 0 && (
                <ul className="text-sm text-[#14532d] list-disc pl-5">
                  {pipelineSummary.alerts.map((alert, index) => (
                    <li key={`pipeline-alert-${index}`}>{alert}</li>
                  ))}
                </ul>
              )}
              <div className="pt-2">
                <button
                  onClick={() => navigate("/analysis")}
                  className="px-4 py-2 rounded-lg bg-[#1f6b4a] text-white font-semibold hover:bg-[#18533a]"
                >
                  {t("Open Final Output")}
                </button>
              </div>
            </motion.div>
          )}
        </section>
      </div>
    </div>
  );
}
