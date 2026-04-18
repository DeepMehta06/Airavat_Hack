import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CHWProfile, Language } from "@shared/api";
import { storageService } from "../services/storage";
import { Heart, User, MapPin, Globe } from "lucide-react";
import { useAuth } from "../services/auth.context";
import { getChwId } from "../services/api/client";
import { useI18n } from "@/i18n";

export default function Onboarding() {
  const navigate = useNavigate();
  const { profile: authProfile, createProfile } = useAuth();
  const { t, language: appLanguage, setLanguage: setAppLanguage } = useI18n();
  const [step, setStep] = useState<"language" | "profile">("language");
  const [language, setLanguage] = useState<Language>(appLanguage as Language);
  const [profileForm, setProfileForm] = useState({
    name: "",
    region: "",
  });

  const languages: { label: string; code: Language }[] = [
    { label: "English", code: "en" },
    { label: "हिंदी", code: "hi" },
    { label: "मराठी", code: "mr" },
  ];

  const handleContinue = async () => {
    if (step === "language") {
      setAppLanguage(language as "en" | "hi" | "mr");
      setStep("profile");
    } else if (step === "profile") {
      if (profileForm.name && profileForm.region) {
        await createProfile({
          name: profileForm.name,
          region: profileForm.region,
          language,
          facility: "",
          state: profileForm.region,
          experience: 0,
          specializations: [],
        });

        const newProfile: CHWProfile = {
          id: authProfile?.id ?? getChwId() ?? `chw_${Date.now()}`,
          name: profileForm.name,
          region: profileForm.region,
          language,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        setAppLanguage(language as "en" | "hi" | "mr");
        await storageService.saveCHWProfile(newProfile);
        localStorage.setItem("chwProfile", JSON.stringify(newProfile));
        navigate("/dashboard");
      }
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/5 to-secondary/5 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <Heart className="w-12 h-12 text-primary" />
          </div>
          <h1 className="text-3xl font-bold text-foreground">
            {t("Healthcare Assistant")}
          </h1>
          <p className="text-muted-foreground mt-2">
            {t("Community Health Worker Support System")}
          </p>
        </div>

        {/* Card */}
        <div className="card-elevated p-8">
          {step === "language" ? (
            <>
              <h2 className="text-xl font-semibold mb-6 text-foreground">
                {t("Select Your Language")}
              </h2>
              <div className="space-y-3">
                {languages.map((lang) => (
                  <button
                    key={lang.code}
                    onClick={() => {
                      setLanguage(lang.code);
                      setAppLanguage(lang.code as "en" | "hi" | "mr");
                    }}
                    className={`w-full flex items-center gap-3 p-4 rounded-lg border-2 transition-all ${
                      language === lang.code
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-background text-foreground hover:border-primary/50"
                    }`}
                  >
                    <Globe className="w-5 h-5" />
                    <span className="font-medium">{lang.label}</span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <h2 className="text-xl font-semibold mb-6 text-foreground">
                {t("Your Profile")}
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    <div className="flex items-center gap-2 mb-1">
                      <User className="w-4 h-4" />
                      {t("Full Name")}
                    </div>
                  </label>
                  <input
                    type="text"
                    value={profileForm.name}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, name: e.target.value })
                    }
                    placeholder={t("Enter your name")}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    <div className="flex items-center gap-2 mb-1">
                      <MapPin className="w-4 h-4" />
                      {t("Region/Location")}
                    </div>
                  </label>
                  <input
                    type="text"
                    value={profileForm.region}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, region: e.target.value })
                    }
                    placeholder={t("Enter your region")}
                    className="input-field"
                  />
                </div>
              </div>
            </>
          )}

          {/* Buttons */}
          <div className="flex gap-3 mt-8">
            {step === "profile" && (
              <button
                onClick={() => setStep("language")}
                className="btn-outline flex-1"
              >
                {t("Back")}
              </button>
            )}
            <button
              onClick={handleContinue}
              disabled={
                step === "profile" && (!profileForm.name || !profileForm.region)
              }
              className="btn-primary flex-1 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {step === "language" ? t("Continue") : t("Complete Setup")}
            </button>
          </div>
        </div>

        {/* Progress indicator */}
        <div className="flex gap-2 mt-6 justify-center">
          <div
            className={`h-1 w-8 rounded-full transition-all ${
              step === "language" ? "bg-primary" : "bg-muted"
            }`}
          />
          <div
            className={`h-1 w-8 rounded-full transition-all ${
              step === "profile" ? "bg-primary" : "bg-muted"
            }`}
          />
        </div>
      </div>
    </div>
  );
}
