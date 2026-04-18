import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Session } from "@shared/api";
import { storageService } from "../services/storage";
import { ChevronLeft, Download, Share2 } from "lucide-react";
import { useI18n } from "@/i18n";

export default function SessionDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useI18n();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadSession = async () => {
      try {
        if (!id) {
          navigate("/history");
          return;
        }

        const sessions = await storageService.getAllSessions();
        const foundSession = sessions.find((s) => s.id === id);

        if (foundSession) {
          setSession(foundSession);
        } else {
          navigate("/history");
        }
      } catch (error) {
        console.error("Load session error:", error);
        navigate("/history");
      } finally {
        setLoading(false);
      }
    };

    loadSession();
  }, [id, navigate]);

  const handleExport = () => {
    if (!session) return;

    const dataStr = JSON.stringify(session, null, 2);
    const dataBlob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `assessment_${session.id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">{t("Loading session...")}</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-center">
          <h1 className="text-xl font-semibold text-foreground">
            {t("Session Not Found")}
          </h1>
          <button
            onClick={() => navigate("/history")}
            className="mt-4 btn-primary"
          >
            {t("Back to History")}
          </button>
        </div>
      </div>
    );
  }

  const getRiskColor = (risk: string) => {
    switch (risk) {
      case "High":
        return "text-danger bg-danger/10 border-danger/30";
      case "Medium":
        return "text-warning bg-warning/10 border-warning/30";
      default:
        return "text-success bg-success/10 border-success/30";
    }
  };

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Header */}
      <div className="bg-primary text-primary-foreground p-4 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto flex items-center gap-3">
          <button
            onClick={() => navigate("/history")}
            className="p-2 hover:bg-primary/80 rounded-lg transition"
            title={t("Back to History")}
            aria-label={t("Back to History")}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="text-xl font-bold flex-1">{t("Session Details")}</h1>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-4xl mx-auto p-4">
        {/* Risk Summary */}
        <div
          className={`card-elevated p-6 mb-6 border-2 ${getRiskColor(
            session.result.finalRiskLevel
          )}`}
        >
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-2xl font-bold">
                {session.result.finalRiskLevel} Risk
              </h2>
              <p className="opacity-90 mt-1">
                {t("Confidence")}: {session.result.confidenceScore}%
              </p>
            </div>
            <div className="text-right text-sm opacity-90">
              <p>
                {new Date(session.timestamp).toLocaleDateString()}
              </p>
              <p>
                {new Date(session.timestamp).toLocaleTimeString()}
              </p>
            </div>
          </div>
        </div>

        {/* Patient Input */}
        <div className="card-elevated p-6 mb-6">
          <h3 className="font-semibold text-lg text-foreground mb-4">
            {t("Patient Input")}
          </h3>
          <div className="space-y-4">
            <div>
              <p className="text-sm font-semibold text-muted-foreground">
                {t("Symptoms")}
              </p>
              <div className="flex flex-wrap gap-2 mt-2">
                {session.input.symptoms.map((symptom, idx) => (
                  <span
                    key={idx}
                    className="px-3 py-1 bg-primary/10 text-primary rounded-full text-sm"
                  >
                    {symptom}
                  </span>
                ))}
              </div>
            </div>

            {Object.keys(session.input.vitals).length > 0 && (
              <div>
                <p className="text-sm font-semibold text-muted-foreground">
                  {t("Vitals")}
                </p>
                <div className="grid grid-cols-2 gap-2 mt-2 text-sm">
                  {Object.entries(session.input.vitals).map(([key, value]) =>
                    value ? (
                      <div key={key}>
                        <span className="text-muted-foreground">
                          {t(key)}:
                        </span>{" "}
                        <span className="font-semibold text-foreground">
                          {value}
                        </span>
                      </div>
                    ) : null
                  )}
                </div>
              </div>
            )}

            {session.input.notes && (
              <div>
                <p className="text-sm font-semibold text-muted-foreground">
                  {t("Notes")}
                </p>
                <p className="text-foreground text-sm mt-2">
                  {session.input.notes}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Analysis Result */}
        <div className="card-elevated p-6 mb-6">
          <h3 className="font-semibold text-lg text-foreground mb-4">
            {t("Analysis Result")}
          </h3>
          <div className="bg-muted/30 p-4 rounded-lg whitespace-pre-line text-foreground text-sm leading-relaxed">
            {session.result.combinedExplanation}
          </div>
        </div>

        {/* Agent Outputs */}
        <div className="mb-6">
          <h3 className="font-semibold text-lg text-foreground mb-4">
            {t("Agent Findings")}
          </h3>
          <div className="space-y-3">
            {session.result.clinicalAgentOutputs.map((agent, idx) => (
              <div
                key={idx}
                className={`card-elevated p-4 border ${getRiskColor(
                  agent.riskLevel
                )}`}
              >
                <h4 className="font-semibold mb-2">{agent.agentName}</h4>
                <p className="text-sm mb-2 opacity-90">
                  {agent.explanation}
                </p>
                <ul className="text-sm space-y-1">
                  {agent.recommendations.slice(0, 2).map((rec, ridx) => (
                    <li key={ridx} className="flex gap-2">
                      <span>•</span>
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Session ID and Actions */}
        <div className="card-elevated p-6">
          <div className="mb-4">
            <p className="text-xs font-semibold text-muted-foreground mb-1">
              {t("Session ID")}
            </p>
            <p className="font-mono text-sm text-foreground break-all">
              {session.id}
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleExport}
              className="flex-1 flex items-center justify-center gap-2 py-2 px-4 bg-secondary text-secondary-foreground rounded-lg hover:bg-secondary/90 transition"
            >
              <Download className="w-4 h-4" />
              {t("Export JSON")}
            </button>
            <button className="flex-1 flex items-center justify-center gap-2 py-2 px-4 bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition" title={t("Share")} aria-label={t("Share")}> 
              <Share2 className="w-4 h-4" />
              {t("Share")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
