import { useNavigate } from "react-router-dom";
import { CHWProfile } from "@shared/api";
import { useState, useEffect } from "react";
import { LogOut, RotateCcw, Info } from "lucide-react";
import { useAuth } from "../services/auth.context";
import { useI18n } from "@/i18n";

export default function Settings() {
  const navigate = useNavigate();
  const { profile, logout } = useAuth();
  const { t } = useI18n();
  const [chwProfile, setCHWProfile] = useState<CHWProfile | null>(null);

  useEffect(() => {
    const profileStr = localStorage.getItem("chwProfile");
    if (profileStr) {
      setCHWProfile(JSON.parse(profileStr));
    }
  }, []);

  const handlelogoutClick = async () => {
    if (window.confirm(t("Are you sure you want to logout?"))) {
      await logout();
      navigate("/login");
    }
  };

  const handleReset = async () => {
    if (
      window.confirm(
        t("Are you sure? This will clear all local data but keep your profile.")
      )
    ) {
      const { storageService } = await import("../services/storage");
      await storageService.clearAll();
      alert(t("All data cleared"));
    }
  };

  return (
    <div className="max-w-3xl mx-auto p-2 md:p-0 pb-20 space-y-6">
      <div className="px-2">
        <h1 className="text-2xl font-bold text-emerald-950">{t("Settings")}</h1>
        <p className="text-sm text-emerald-700/80 mt-1">{t("Manage your profile and local app data.")}</p>
      </div>

        {/* Profile Section */}
        {profile && (
          <div className="card-elevated p-6 mb-6">
            <h2 className="font-semibold text-lg text-foreground mb-4">
              {t("Profile Information")}
            </h2>
            <div className="space-y-4">
              <div>
                <p className="text-sm text-muted-foreground">{t("Name")}</p>
                <p className="text-foreground font-medium">{profile.name || t("Community Health Worker")}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">{t("Phone Number")}</p>
                <p className="text-foreground font-medium">{profile.phone}</p>
              </div>
              {chwProfile && (
                <>
                  <div>
                    <p className="text-sm text-muted-foreground">{t("Region")}</p>
                    <p className="text-foreground font-medium">
                      {chwProfile.region}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">{t("Language")}</p>
                    <p className="text-foreground font-medium">
                      {chwProfile.language}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">{t("CHW ID")}</p>
                    <p className="text-foreground font-mono text-sm">
                      {chwProfile.id}
                    </p>
                  </div>
                </>
              )}
              <div>
                <p className="text-sm text-muted-foreground">{t("User ID")}</p>
                <p className="text-foreground font-mono text-xs break-all">
                  {profile.id}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* App Information */}
        <div className="card-elevated p-6 mb-6">
          <h2 className="font-semibold text-lg text-foreground mb-4 flex items-center gap-2">
            <Info className="w-5 h-5" />
            {t("About")}
          </h2>
          <div className="space-y-3 text-sm">
            <div>
              <p className="text-muted-foreground">{t("App Version")}</p>
              <p className="text-foreground">1.0.0</p>
            </div>
            <div>
              <p className="text-muted-foreground">{t("Type")}</p>
              <p className="text-foreground">{t("Progressive Web App (PWA)")}</p>
            </div>
            <div>
              <p className="text-muted-foreground">{t("Storage")}</p>
              <p className="text-foreground">{t("IndexedDB (Offline-First)")}</p>
            </div>
            <div>
              <p className="text-muted-foreground">{t("Agents")}</p>
              <p className="text-foreground">{t("5 Healthcare Decision Agents")}</p>
            </div>
          </div>
        </div>

        {/* Data Management */}
        <div className="card-elevated p-6 mb-6">
          <h2 className="font-semibold text-lg text-foreground mb-4">
            {t("Data Management")}
          </h2>
          <div className="space-y-3">
            <button
              onClick={handleReset}
              className="w-full flex items-center gap-3 p-4 rounded-lg border-2 border-warning bg-warning/10 text-warning hover:bg-warning/20 transition"
            >
              <RotateCcw className="w-5 h-5" />
              <div className="text-left">
                <p className="font-semibold">{t("Clear All Data")}</p>
                <p className="text-sm opacity-90">
                  {t("Remove all local assessments (profile remains)")}
                </p>
              </div>
            </button>

            <button
              onClick={handlelogoutClick}
              className="w-full flex items-center gap-3 p-4 rounded-lg border-2 border-danger bg-danger/10 text-danger hover:bg-danger/20 transition"
            >
              <LogOut className="w-5 h-5" />
              <div className="text-left">
                <p className="font-semibold">{t("Logout")}</p>
                <p className="text-sm opacity-90">{t("Sign out securely")}</p>
              </div>
            </button>
          </div>
        </div>

        {/* Features */}
        <div className="card-elevated p-6 mb-6">
          <h2 className="font-semibold text-lg text-foreground mb-4">
            {t("Features")}
          </h2>
          <ul className="space-y-3 text-sm">
            <li className="flex items-start gap-2">
              <span className="text-success mt-1">✓</span>
              <span className="text-foreground">{t("Multi-agent AI analysis")}</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-success mt-1">✓</span>
              <span className="text-foreground">
                {t("Voice-first input (voice-to-text)")}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-success mt-1">✓</span>
              <span className="text-foreground">{t("Image capture and analysis")}</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-success mt-1">✓</span>
              <span className="text-foreground">{t("Offline-first functionality")}</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-success mt-1">✓</span>
              <span className="text-foreground">{t("Data synchronization")}</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-success mt-1">✓</span>
              <span className="text-foreground">{t("Assessment history")}</span>
            </li>
          </ul>
        </div>
    </div>
  );
}
