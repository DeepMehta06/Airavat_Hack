import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Session, CHWProfile } from "@shared/api";
import { storageService } from "../services/storage";
import { ChevronLeft, Calendar, AlertCircle, TrendingUp, CheckCircle } from "lucide-react";
import { useI18n } from "@/i18n";

function widthClassFromPercent(percent: number): string {
  if (percent <= 0) return "w-0";
  if (percent <= 10) return "w-[10%]";
  if (percent <= 20) return "w-[20%]";
  if (percent <= 30) return "w-[30%]";
  if (percent <= 40) return "w-[40%]";
  if (percent <= 50) return "w-1/2";
  if (percent <= 60) return "w-[60%]";
  if (percent <= 70) return "w-[70%]";
  if (percent <= 80) return "w-[80%]";
  if (percent <= 90) return "w-[90%]";
  return "w-full";
}

export default function History() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [chwProfile, setCHWProfile] = useState<CHWProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadHistory = async () => {
      try {
        const profileStr = localStorage.getItem("chwProfile");
        if (profileStr) {
          const profile = JSON.parse(profileStr) as CHWProfile;
          setCHWProfile(profile);

          const allSessions = await storageService.getSessionsByChwId(
            profile.id
          );
          setSessions(allSessions);
        }
      } catch (error) {
        console.error("History load error:", error);
      } finally {
        setLoading(false);
      }
    };

    loadHistory();
  }, []);

  const getRiskIcon = (risk: string) => {
    switch (risk) {
      case "High":
        return <AlertCircle className="w-5 h-5 text-danger" />;
      case "Medium":
        return <TrendingUp className="w-5 h-5 text-warning" />;
      default:
        return <CheckCircle className="w-5 h-5 text-success" />;
    }
  };

  const getRiskBgColor = (risk: string) => {
    switch (risk) {
      case "High":
        return "bg-danger/10";
      case "Medium":
        return "bg-warning/10";
      default:
        return "bg-success/10";
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">{t("Loading history...")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-primary text-primary-foreground p-4 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto flex items-center gap-3">
          <button
            onClick={() => navigate("/")}
            className="p-2 hover:bg-primary/80 rounded-lg transition"
            title={t("Go back")}
            aria-label={t("Go back")}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="text-xl font-bold flex-1">{t("Assessment History")}</h1>
          <span className="text-sm opacity-90">{t("{{value}} total", { value: sessions.length })}</span>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-4xl mx-auto p-4 pb-8">
        {sessions.length === 0 ? (
          <div className="text-center py-12">
            <Calendar className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-50" />
            <h2 className="text-xl font-semibold text-foreground mb-2">
              {t("No Assessments Yet")}
            </h2>
            <p className="text-muted-foreground mb-6">
              {t("Start by creating a new patient assessment")}
            </p>
            <button
              onClick={() => navigate("/input")}
              className="btn-primary"
            >
              {t("Create Assessment")}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {sessions.map((session) => (
              <button
                key={session.id}
                onClick={() => {
                  sessionStorage.setItem(
                    "selectedSessionId",
                    session.id
                  );
                  navigate("/session/" + session.id);
                }}
                className={`card-elevated p-5 hover:shadow-md transition-all text-left border border-border hover:border-primary w-full ${getRiskBgColor(
                  session.result.finalRiskLevel
                )}`}
              >
                <div className="space-y-3">
                  {/* Top row: Date and Risk Level */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Calendar className="w-4 h-4" />
                      {new Date(session.timestamp).toLocaleDateString()}{" "}
                      {new Date(session.timestamp).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                    <div className="flex items-center gap-2">
                      {getRiskIcon(session.result.finalRiskLevel)}
                      <span className="font-semibold text-foreground">
                        {session.result.finalRiskLevel}
                      </span>
                    </div>
                  </div>

                  {/* Symptoms */}
                  <div>
                    <p className="text-sm font-semibold text-muted-foreground mb-1">
                      {t("Symptoms:")}
                    </p>
                    <p className="text-foreground">
                      {session.input.symptoms.slice(0, 3).join(", ")}
                      {session.input.symptoms.length > 3 ? "..." : ""}
                    </p>
                  </div>

                  {/* Confidence Score */}
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      {t("Confidence:")}
                    </span>
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
                        <div className={`h-full bg-primary ${widthClassFromPercent(session.result.confidenceScore)}`} />
                      </div>
                      <span className="font-semibold text-foreground w-10">
                        {session.result.confidenceScore}%
                      </span>
                    </div>
                  </div>

                  {/* Session ID */}
                  <p className="text-xs text-muted-foreground font-mono">
                    {t("ID")}:{" "}{session.id.slice(0, 20)}...
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
