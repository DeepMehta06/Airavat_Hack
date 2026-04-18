import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import { useI18n } from "@/i18n";
import { healthcareApi } from "@/services/api/healthcare";
import { learningLoggingAgent } from "@/services/pillars/learning/agent";
import type {
  ChecklistItem,
  ChecklistStatus,
  DecisionResult,
  RiskLevel,
  TrustStatus,
} from "@shared/api";

type ChecklistState = Record<
  string,
  {
    status: ChecklistStatus;
    notes: string;
  }
>;

type AnalyserInsight = {
  confidence: number;
  band: "High" | "Moderate" | "Low";
  summary: string;
  reasons: string[];
  caution?: string;
};

function trustTone(status?: TrustStatus) {
  if (status === "STRONG_TRUST") {
    return {
      badge: "bg-[#ECFDF3] text-[#166534] border-[#B7E9C8]",
      label: "Strong Trust",
    };
  }

  if (status === "VERIFY_MANUALLY") {
    return {
      badge: "bg-[#FFFAEB] text-[#B54708] border-[#F7E3B0]",
      label: "Verify Manually",
    };
  }

  return {
    badge: "bg-[#FEF3F2] text-[#B42318] border-[#F9D4D0]",
    label: "Unreliable",
  };
}

function riskTone(level: RiskLevel) {
  if (level === "High") {
    return {
      badge: "bg-[#FEF3F2] text-[#B42318] border-[#F9D4D0]",
      bar: "#B42318",
    };
  }

  if (level === "Medium") {
    return {
      badge: "bg-[#FFFAEB] text-[#B54708] border-[#F7E3B0]",
      bar: "#B54708",
    };
  }

  return {
    badge: "bg-[#ECFDF3] text-[#166534] border-[#B7E9C8]",
    bar: "#166534",
  };
}

function normalizePercent(value?: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return 0;
  }
  if (value <= 1) {
    return Math.round(value * 100);
  }
  return Math.round(value);
}

function getDeviceId(): string {
  const existing = localStorage.getItem("rhim_device_id");
  if (existing) {
    return existing;
  }
  const generated = `device_${Math.random().toString(36).slice(2, 10)}`;
  localStorage.setItem("rhim_device_id", generated);
  return generated;
}

function buildAnalyserInsight(result: DecisionResult): AnalyserInsight {
  const safety = result.safetyAssessment;
  const confidence = normalizePercent(safety?.calibratedConfidence ?? result.confidenceScore);

  const band: "High" | "Moderate" | "Low" = confidence >= 80 ? "High" : confidence >= 55 ? "Moderate" : "Low";
  const reasons: string[] = [];

  if (safety?.baseConfidence !== undefined) {
    reasons.push(
      `Base confidence ${normalizePercent(safety.baseConfidence)}% was calibrated to ${confidence}% after safety checks.`,
    );
  } else {
    reasons.push(`Final confidence is ${confidence}% from combined model outputs.`);
  }

  const topCondition = (result.prioritizedConditions || [])[0];
  if (topCondition) {
    reasons.push(
      `Top driver is ${topCondition.sourceModel} at ${normalizePercent(topCondition.confidence)}% (${topCondition.riskLevel} risk).`,
    );
  }

  const multipliers = safety?.multipliers
    ? Object.entries(safety.multipliers)
        .filter(([, value]) => typeof value === "number")
        .sort((a, b) => a[1] - b[1])
    : [];

  if (multipliers.length > 0) {
    const [weakestKey, weakestValue] = multipliers[0];
    reasons.push(`Weakest reliability factor is ${weakestKey} (${Math.round(weakestValue * 100)}%).`);
  }

  if ((result.alerts || []).length > 0) {
    reasons.push(`System generated ${result.alerts.length} alert(s), which increases clinical caution.`);
  }

  const summary =
    band === "High"
      ? "Confidence is strong. Proceed with recommendations while continuing routine monitoring."
      : band === "Moderate"
        ? "Confidence is moderate. Follow recommendations and verify key findings before closure."
        : "Confidence is low. Prioritize manual verification and escalate if symptoms persist or worsen.";

  const caution =
    safety?.trustStatus === "UNRELIABLE"
      ? "Trust status is unreliable. Manual review is required before final clinical action."
      : safety?.trustStatus === "VERIFY_MANUALLY"
        ? "Trust status suggests manual verification before final sign-off."
        : undefined;

  return { confidence, band, summary, reasons, caution };
}

export default function Analysis() {
  const navigate = useNavigate();
  const { t } = useI18n();

  const [result, setResult] = useState<DecisionResult | null>(null);
  const [healthStatus, setHealthStatus] = useState<"checking" | "online" | "offline">("checking");
  const [checklistState, setChecklistState] = useState<ChecklistState>({});
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [isSavingFeedback, setIsSavingFeedback] = useState(false);

  useEffect(() => {
    const saved = sessionStorage.getItem("analysisResult");
    if (!saved) {
      setResult(null);
      return;
    }

    try {
      const parsed = JSON.parse(saved) as DecisionResult;
      setResult(parsed);
      const initialChecklist: ChecklistState = {};
      for (const item of parsed.checklist || []) {
        initialChecklist[item.id] = {
          status: item.status,
          notes: item.notes || "",
        };
      }
      setChecklistState(initialChecklist);
    } catch {
      setResult(null);
      setChecklistState({});
    }
  }, []);

  useEffect(() => {
    const refreshHealth = async () => {
      try {
        await healthcareApi.health();
        setHealthStatus("online");
      } catch {
        setHealthStatus("offline");
      }
    };

    refreshHealth();
    const timer = window.setInterval(refreshHealth, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const safety = result?.safetyAssessment;
  const trust = trustTone(safety?.trustStatus);
  const analyserInsight = useMemo(() => (result ? buildAnalyserInsight(result) : null), [result]);

  const checklistItems: ChecklistItem[] = useMemo(() => {
    if (!result) {
      return [];
    }

    return (result.checklist || []).map((item) => {
      const local = checklistState[item.id];
      return {
        ...item,
        status: local?.status || item.status,
        notes: local?.notes || item.notes,
      };
    });
  }, [checklistState, result]);

  const handleChecklistStatus = (id: string, status: ChecklistStatus) => {
    setChecklistState((prev) => ({
      ...prev,
      [id]: {
        status,
        notes: prev[id]?.notes || "",
      },
    }));
  };

  const handleChecklistNotes = (id: string, notes: string) => {
    setChecklistState((prev) => ({
      ...prev,
      [id]: {
        status: prev[id]?.status || "pending",
        notes,
      },
    }));
  };

  const handleFeedback = async (finalRiskLevel: RiskLevel, reason: string) => {
    if (!result) {
      return;
    }

    setIsSavingFeedback(true);
    setFeedbackMessage(null);

    try {
      const chwId = localStorage.getItem("chw_id") || "local-chw";
      const deviceId = getDeviceId();

      await learningLoggingAgent.recordDecisionFeedback({
        sessionId: result.sessionId,
        chwId,
        recommendedRiskLevel: result.finalRiskLevel,
        finalRiskLevel,
        trustStatus: safety?.trustStatus,
        reason,
      });

      const heuristicPatch = learningLoggingAgent.deriveHeuristicPatchFromSafety(
        deviceId,
        safety?.trustStatus,
        safety?.multipliers?.clarity,
        finalRiskLevel,
        result.finalRiskLevel,
      );

      await learningLoggingAgent.updateDeviceHeuristic(deviceId, heuristicPatch, `feedback:${reason}`);
      setFeedbackMessage(t("Feedback saved locally for Pillar 9 learning."));
    } catch (error) {
      console.error("Feedback logging failed:", error);
      setFeedbackMessage(t("Unable to save feedback right now."));
    } finally {
      setIsSavingFeedback(false);
    }
  };

  const handleGenerateGossipPacket = async () => {
    setIsSavingFeedback(true);
    setFeedbackMessage(null);

    try {
      const chwId = localStorage.getItem("chw_id") || "local-chw";
      const packet = await learningLoggingAgent.buildGossipPacket(chwId);
      const payload = JSON.stringify(packet, null, 2);

      let copied = false;
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(payload);
          copied = true;
        } catch {
          copied = false;
        }
      }

      await healthcareApi.gossipApply(packet);
      setFeedbackMessage(
        copied
          ? t("Gossip packet copied and uploaded for relay sync.")
          : t("Gossip packet uploaded for relay sync."),
      );
    } catch (error) {
      console.error("Gossip packet generation failed:", error);
      setFeedbackMessage(t("Could not generate gossip packet."));
    } finally {
      setIsSavingFeedback(false);
    }
  };

  const handlePullGossipUpdates = async () => {
    setIsSavingFeedback(true);
    setFeedbackMessage(null);

    try {
      const chwId = localStorage.getItem("chw_id") || "local-chw";
      const response = await healthcareApi.gossipExport(chwId, 30);
      const packets = response.packets || [];

      for (const packet of packets) {
        await learningLoggingAgent.applyGossipPacket(packet);
      }

      setFeedbackMessage(t("{{count}} gossip packet(s) applied locally.", { count: String(packets.length) }));
    } catch (error) {
      console.error("Gossip sync pull failed:", error);
      setFeedbackMessage(t("Unable to pull gossip updates right now."));
    } finally {
      setIsSavingFeedback(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAF7] text-[#111827]">
      <nav className="sticky top-0 z-20 border-b border-[#E5E7EB] bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 md:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(-1)}
              className="h-10 w-10 rounded-full border border-[#E5E7EB] bg-white grid place-items-center hover:bg-[#F9FAFB]"
              aria-label={t("Go back")}
              title={t("Go back")}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-lg md:text-xl font-bold">{t("Unified Clinical Analysis")}</h1>
              <p className="text-xs text-[#667085]">{t("Trust-calibrated decision, evidence, and sync status")}</p>
            </div>
          </div>

          <button
            onClick={() => navigate("/dashboard")}
            className="text-sm font-semibold text-[#1F6B4A] hover:text-[#16553A]"
          >
            {t("Back to Dashboard")}
          </button>
        </div>
      </nav>

      <main className="mx-auto max-w-7xl px-4 md:px-8 py-6 md:py-8">
        {!result ? (
          <div className="rounded-2xl border border-dashed border-[#D0D5DD] bg-white p-10 text-center text-[#667085]">
            <ShieldAlert className="w-10 h-10 mx-auto mb-3 text-[#98A2B3]" />
            <p>{t("No analysis found for this session. Run a new patient analysis from input.")}</p>
            <button
              onClick={() => navigate("/input")}
              className="mt-4 h-11 px-4 rounded-lg bg-[#1F6B4A] text-white font-semibold hover:bg-[#16553A]"
            >
              {t("Go to Input")}
            </button>
          </div>
        ) : (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
            <article className="rounded-2xl border border-[#E5E7EB] bg-white p-5 md:p-6 shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.14em] text-[#667085] font-semibold mb-2">{t("Unified Safety Decision")}</p>
                  <h2 className="text-2xl md:text-3xl font-extrabold text-[#111827]">
                    {t("{{value}} Risk", { value: result.finalRiskLevel })}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-3 py-1 rounded-full border text-xs font-bold uppercase tracking-wider ${trust.badge}`}>
                    {trust.label}
                  </span>
                  <span
                    className={`px-3 py-1 rounded-full border text-xs font-bold uppercase tracking-wider ${
                      healthStatus === "online"
                        ? "bg-[#ECFDF3] text-[#166534] border-[#B7E9C8]"
                        : healthStatus === "offline"
                          ? "bg-[#FEF3F2] text-[#B42318] border-[#F9D4D0]"
                          : "bg-[#F9FAFB] text-[#667085] border-[#E5E7EB]"
                    }`}
                  >
                    <Activity className="w-3 h-3 inline mr-1" />
                    {healthStatus === "online" ? t("Backend Online") : healthStatus === "offline" ? t("Backend Offline") : t("Checking")}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
                <div className="rounded-xl border border-[#E5E7EB] bg-[#FCFCFB] p-4">
                  <p className="text-xs uppercase tracking-wider text-[#667085] font-semibold">{t("Calibrated Confidence")}</p>
                  <p className="text-3xl font-bold text-[#111827] mt-1">{Math.round(safety?.calibratedConfidence ?? result.confidenceScore)}%</p>
                </div>
                <div className="rounded-xl border border-[#E5E7EB] bg-[#FCFCFB] p-4">
                  <p className="text-xs uppercase tracking-wider text-[#667085] font-semibold">{t("Referral Urgency")}</p>
                  <p className="text-3xl font-bold text-[#111827] mt-1">{result.referralOutput.urgency}</p>
                </div>
              </div>
            </article>

            {analyserInsight ? (
              <article className="rounded-2xl border border-[#D6E4FF] bg-[#F7FAFF] p-5 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-[0.14em] text-[#475467] font-semibold">ANALYSER AI</p>
                    <h3 className="text-lg font-bold text-[#111827] mt-1">Confidence and Decision Explainer</h3>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full border text-xs font-bold ${{
                      High: "bg-[#ECFDF3] text-[#166534] border-[#B7E9C8]",
                      Moderate: "bg-[#FFFAEB] text-[#B54708] border-[#F7E3B0]",
                      Low: "bg-[#FEF3F2] text-[#B42318] border-[#F9D4D0]",
                    }[analyserInsight.band]}`}
                  >
                    {analyserInsight.band} Confidence ({analyserInsight.confidence}%)
                  </span>
                </div>

                <p className="text-sm text-[#344054] mt-3">{analyserInsight.summary}</p>

                <ul className="mt-3 space-y-2 text-sm text-[#344054]">
                  {analyserInsight.reasons.map((reason, idx) => (
                    <li key={`analyser-reason-${idx}`} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 mt-0.5 text-[#1F6B4A]" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>

                {analyserInsight.caution ? (
                  <div className="mt-3 rounded-lg border border-[#F7E3B0] bg-[#FFFAEB] px-3 py-2 text-sm text-[#7A4B00]">
                    {analyserInsight.caution}
                  </div>
                ) : null}
              </article>
            ) : null}

            <article className="rounded-2xl border border-[#E5E7EB] bg-white p-5 md:p-6">
              <h3 className="text-lg font-bold mb-3">{t("Risk Summary")}</h3>
              <div className="space-y-3">
                {(result.riskSummary || []).map((item, idx) => {
                  const confidence = normalizePercent(item.confidence);
                  const tone = riskTone(item.riskLevel);
                  return (
                    <div key={`${item.sourceModel}-${idx}`} className="rounded-xl border border-[#E5E7EB] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-[#111827]">{item.sourceModel}</p>
                        <span className={`px-2.5 py-1 rounded-full border text-xs font-bold ${tone.badge}`}>
                          {item.riskLevel} · {confidence}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#EEF2F0] mt-2 overflow-hidden">
                        <div className="h-full" style={{ width: `${Math.max(2, confidence)}%`, background: tone.bar }} />
                      </div>
                      <p className="text-sm text-[#4B5563] mt-2">{item.summary}</p>
                    </div>
                  );
                })}
                {(!result.riskSummary || result.riskSummary.length === 0) && (
                  <p className="text-sm text-[#667085]">{t("No model risk summary available.")}</p>
                )}
              </div>
            </article>

            <article className="rounded-2xl border border-[#E5E7EB] bg-white p-5 md:p-6">
              <h3 className="text-lg font-bold mb-3">{t("Prioritized Conditions")}</h3>
              <div className="space-y-2">
                {(result.prioritizedConditions || []).map((condition, idx) => (
                  <div key={`${condition.sourceModel}-${idx}`} className="rounded-xl border border-[#E5E7EB] p-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#111827]">{condition.sourceModel}</p>
                      <p className="text-sm text-[#4B5563]">{condition.summary}</p>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full border text-xs font-bold ${riskTone(condition.riskLevel).badge}`}>
                      {condition.riskLevel}
                    </span>
                  </div>
                ))}
                {(!result.prioritizedConditions || result.prioritizedConditions.length === 0) && (
                  <p className="text-sm text-[#667085]">{t("No prioritized conditions generated.")}</p>
                )}
              </div>
            </article>

            <article className="rounded-2xl border border-[#E5E7EB] bg-white p-5 md:p-6">
              <h3 className="text-lg font-bold mb-3">{t("Final Alerts")}</h3>
              <ul className="space-y-2">
                {(result.alerts || []).map((alert, idx) => (
                  <li key={`alert-${idx}`} className="flex items-start gap-2 text-[#7F1D1D]">
                    <AlertTriangle className="w-4 h-4 mt-0.5 text-[#B42318]" />
                    <span>{alert}</span>
                  </li>
                ))}
                {(!result.alerts || result.alerts.length === 0) && (
                  <li className="text-sm text-[#667085]">{t("No final alerts.")}</li>
                )}
              </ul>
            </article>

            <article className="rounded-2xl border border-[#E5E7EB] bg-white p-5 md:p-6">
              <h3 className="text-lg font-bold mb-3">{t("Action Checklist")}</h3>
              <div className="space-y-3">
                {checklistItems.map((item) => (
                  <div key={item.id} className="rounded-xl border border-[#E5E7EB] p-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-[#111827]">{item.title}</p>
                        <p className="text-xs text-[#667085] mt-1">
                          {item.sourceModel} · {item.riskLevel}
                        </p>
                      </div>
                      <select
                        value={item.status}
                        onChange={(e) => handleChecklistStatus(item.id, e.target.value as ChecklistStatus)}
                        className="h-9 rounded-lg border border-[#D0D5DD] bg-white px-2 text-sm"
                      >
                        <option value="pending">{t("pending")}</option>
                        <option value="done">{t("done")}</option>
                        <option value="skipped">{t("skipped")}</option>
                      </select>
                    </div>
                    <textarea
                      value={item.notes || ""}
                      onChange={(e) => handleChecklistNotes(item.id, e.target.value)}
                      placeholder={t("Add checklist notes")}
                      rows={2}
                      className="mt-2 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
                    />
                  </div>
                ))}
                {checklistItems.length === 0 && (
                  <p className="text-sm text-[#667085]">{t("No checklist items generated for this case.")}</p>
                )}
              </div>
            </article>

            <article className="rounded-2xl border border-[#E5E7EB] bg-white p-5 md:p-6">
              <h3 className="text-lg font-bold mb-3">{t("Recommendations")}</h3>
              <ul className="space-y-2">
                {(result.recommendations || []).map((recommendation, idx) => (
                  <li key={`${recommendation}-${idx}`} className="flex items-start gap-2 text-[#374151]">
                    <CheckCircle2 className="w-4 h-4 mt-0.5 text-[#1F6B4A]" />
                    <span>{recommendation}</span>
                  </li>
                ))}
                {(!result.recommendations || result.recommendations.length === 0) && (
                  <li className="text-sm text-[#667085]">{t("No recommendations available.")}</li>
                )}
              </ul>
            </article>

            {(safety?.evidenceFor?.length || safety?.evidenceAgainst?.length) ? (
              <article className="rounded-2xl border border-[#E5E7EB] bg-white p-5 md:p-6">
                <h3 className="text-lg font-bold mb-3">{t("Evidence Board")}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-[#D1FADF] bg-[#F6FEF9] p-4">
                    <p className="font-semibold text-[#166534] mb-2">{t("Evidence For")}</p>
                    <ul className="space-y-2 text-sm text-[#14532D]">
                      {(safety?.evidenceFor || []).map((item, idx) => (
                        <li key={`evidence-for-${idx}`}>• {item.source}: {item.detail}</li>
                      ))}
                      {(!safety?.evidenceFor || safety.evidenceFor.length === 0) && (
                        <li>{t("No confirming evidence recorded yet.")}</li>
                      )}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4">
                    <p className="font-semibold text-[#B42318] mb-2">{t("Evidence Against")}</p>
                    <ul className="space-y-2 text-sm text-[#7F1D1D]">
                      {(safety?.evidenceAgainst || []).map((item, idx) => (
                        <li key={`evidence-against-${idx}`}>• {item.source}: {item.detail}</li>
                      ))}
                      {(!safety?.evidenceAgainst || safety.evidenceAgainst.length === 0) && (
                        <li>{t("No contradictory evidence recorded yet.")}</li>
                      )}
                    </ul>
                  </div>
                </div>
              </article>
            ) : null}

            <article className="rounded-2xl border border-[#E5E7EB] bg-white p-5 md:p-6">
              <h3 className="text-lg font-bold mb-3">{t("Pillar 9 Feedback and Sync")}</h3>
              <p className="text-sm text-[#667085] mb-4">
                {t("Record manual decisions so this device can learn and share safer heuristics.")}
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isSavingFeedback}
                  onClick={() => handleFeedback(result.finalRiskLevel, "chw_confirmed")}
                  className="px-3 py-2 rounded-lg border border-[#B7E9C8] bg-[#ECFDF3] text-[#166534] text-sm font-semibold disabled:opacity-60"
                >
                  {isSavingFeedback ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  {t("Confirm Recommendation")}
                </button>
                <button
                  type="button"
                  disabled={isSavingFeedback}
                  onClick={() => handleFeedback("High", "chw_escalated_to_high")}
                  className="px-3 py-2 rounded-lg border border-[#F9D4D0] bg-[#FEF3F2] text-[#B42318] text-sm font-semibold disabled:opacity-60"
                >
                  {t("Override to High Risk")}
                </button>
                <button
                  type="button"
                  disabled={isSavingFeedback}
                  onClick={handleGenerateGossipPacket}
                  className="px-3 py-2 rounded-lg border border-[#D0D5DD] bg-white text-[#344054] text-sm font-semibold disabled:opacity-60"
                >
                  {t("Share Gossip Packet")}
                </button>
                <button
                  type="button"
                  disabled={isSavingFeedback}
                  onClick={handlePullGossipUpdates}
                  className="px-3 py-2 rounded-lg border border-[#D0D5DD] bg-white text-[#344054] text-sm font-semibold disabled:opacity-60"
                >
                  {t("Pull Gossip Updates")}
                </button>
              </div>

              {feedbackMessage && (
                <p className="text-sm text-[#4B5563] mt-3 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  {feedbackMessage}
                </p>
              )}
            </article>
          </motion.div>
        )}
      </main>
    </div>
  );
}
