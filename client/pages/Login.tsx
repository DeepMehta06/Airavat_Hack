import { useNavigate } from "react-router-dom";
import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/services/auth.context";
import { authApi } from "@/services/api/auth";
import { AppBrand } from "@/components/AppBrand";
import { useI18n } from "@/i18n";

type Step = "phone" | "otp";
const isLocalDev =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1" ||
  window.location.hostname === "::1";

export default function Login() {
  const navigate = useNavigate();
  const { login, isAuthenticated, isLoading: authLoading } = useAuth();
  const { t } = useI18n();

  const [step, setStep] = useState<Step>("phone");
  const [fullName, setFullName] = useState(() => localStorage.getItem("lastUsedName") || "");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [resendTimer, setResendTimer] = useState(0);

  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // If already logged in, redirect
  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      navigate("/dashboard", { replace: true });
    }
  }, [isAuthenticated, authLoading, navigate]);

  // Countdown timer for resend
  const startResendTimer = () => {
    setResendTimer(45);
    timerRef.current = setInterval(() => {
      setResendTimer((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Step 1: Send OTP
  const handleSendOtp = async () => {
    if (!fullName.trim()) {
      setError(t("Please enter your name."));
      return;
    }
    if (!phoneNumber.trim()) {
      setError(t("Please enter a valid phone number."));
      return;
    }
    setError(null);
    setDevOtp(null);
    setIsLoading(true);
    try {
      const result = await authApi.sendOtp(phoneNumber.trim());
      if (result.otpId && (result.sent === false || isLocalDev)) {
        setDevOtp(result.otpId.split(":").pop() ?? null);
      }
      setStep("otp");
      startResendTimer();
      // Focus first OTP box after a tick
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || t("Failed to send OTP. Try again."));
    } finally {
      setIsLoading(false);
    }
  };

  // Resend OTP
  const handleResendOtp = async () => {
    if (resendTimer > 0) return;
    setError(null);
    setDevOtp(null);
    setIsLoading(true);
    setOtp(["", "", "", "", "", ""]);
    try {
      const result = await authApi.sendOtp(phoneNumber.trim());
      if (result.otpId && (result.sent === false || isLocalDev)) {
        setDevOtp(result.otpId.split(":").pop() ?? null);
      }
      startResendTimer();
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || t("Failed to resend OTP."));
    } finally {
      setIsLoading(false);
    }
  };

  // OTP box auto-advance
  const handleOtpChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return; // digits only
    const newOtp = [...otp];
    newOtp[index] = value.slice(-1);
    setOtp(newOtp);
    if (value !== "" && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && otp[index] === "" && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  // Step 2: Verify OTP
  const handleVerify = async () => {
    const otpString = otp.join("");
    if (otpString.length < 6) {
      setError(t("Please enter the complete 6-digit OTP."));
      return;
    }
    setError(null);
    setIsLoading(true);
    try {
      await login(phoneNumber.trim(), otpString, fullName.trim());
      localStorage.setItem("lastUsedName", fullName.trim());
      navigate("/dashboard");
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || t("Invalid OTP. Please try again."));
      setIsLoading(false);
    }
  };

  const handlePhoneKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleSendOtp();
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <span className="material-symbols-outlined text-primary text-4xl animate-spin">progress_activity</span>
      </div>
    );
  }

  return (
    <div className="bg-surface-container-lowest text-on-background min-h-screen">
      <div className="flex flex-col md:flex-row min-h-screen w-full overflow-x-hidden">
        {/* Hero Image Section */}
        <motion.div
          initial={{ opacity: 0, x: -50 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8 }}
          className="relative w-full h-[35vh] md:h-screen md:w-1/2 lg:w-3/5 overflow-hidden"
        >
          <img
            alt={t("Healthcare Assistant")}
            className="absolute inset-0 w-full h-full object-cover object-top md:object-center"
            referrerPolicy="no-referrer"
            crossOrigin="anonymous"
            src="https://lh3.googleusercontent.com/aida/ADBb0uj7b_iUBHykiPLl4wczP7If7Qk_Ie9dHDFdiUDOqb7AQrnQsuRAf2q5guRLs8ERVJr9A7nebP0jq4LmWXOE-BGncDrINL0Z3INx1Z0fPv7TenmsijOy46b6vsFvh3ZAumN-G8R_g2dlnb8kA8SGHvH-VWdbZ-ye1tt7lW7zaeJnA3RToUvbDf5gYiOeILeV9hudlC23414i53LA5unD1E0a8roKwvPjZzA7e_Q2631hWZRdGRU3qY4ptxSxX3qD0JNiBkvAH6by1A"
          />
          {/* Mobile gradient */}
          <div className="absolute inset-0 bg-gradient-to-t from-surface-container-lowest via-surface-container-lowest/20 to-transparent md:hidden"></div>
          {/* Desktop gradient */}
          <div className="hidden md:block absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-surface-container-lowest"></div>

          {/* Overlay tagline — desktop only */}
          <div className="hidden md:block absolute bottom-12 left-10 right-24 z-10">
            <h2 className="text-white text-3xl font-bold leading-tight drop-shadow-lg">
              {t("Empowering community health, one consultation at a time.")}
            </h2>
          </div>
        </motion.div>

        {/* Right Panel */}
        <motion.div
          initial={{ opacity: 0, x: 50 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="flex-1 flex flex-col justify-center items-center px-8 py-12 bg-surface-container-lowest relative z-10 -mt-8 md:mt-0 rounded-t-3xl md:rounded-none"
        >
          <div className="w-full max-w-md">
            {/* Brand */}
            <div className="mb-10 text-center md:text-left">
              <AppBrand
                className="justify-center md:justify-start mb-4"
                iconClassName="h-10 w-10 rounded-lg"
                textClassName="text-primary text-2xl font-extrabold tracking-wide"
              />
              <h2 className="text-3xl font-bold text-on-surface mb-2">
                {step === "phone" ? t("Sign In to Your Account") : t("Verify Your Number")}
              </h2>
              <p className="text-on-surface-variant text-sm">
                {step === "phone"
                  ? t("Enter your name and phone number to receive an OTP")
                  : t("OTP sent to {{phone}}. Enter the 6-digit code below.", { phone: phoneNumber })}
              </p>
            </div>

            {/* Step indicator */}
            <div className="flex items-center gap-3 mb-8">
              <div className={`flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold transition-colors ${step === "phone" ? "bg-primary text-on-primary" : "bg-primary/20 text-primary"}`}>
                {step === "otp" ? <span className="material-symbols-outlined text-sm">check</span> : "1"}
              </div>
              <div className={`flex-1 h-0.5 transition-colors ${step === "otp" ? "bg-primary" : "bg-outline-variant"}`}></div>
              <div className={`flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold transition-colors ${step === "otp" ? "bg-primary text-on-primary" : "bg-outline-variant/50 text-on-surface-variant"}`}>2</div>
              <div className="flex-1 h-0.5 bg-outline-variant"></div>
              <div className="flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold bg-outline-variant/50 text-on-surface-variant">3</div>
            </div>
            <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-8 -mt-4 px-0.5">
              <span>{t("Phone")}</span>
              <span className="pl-2">{t("Verify OTP")}</span>
              <span>{t("Dashboard")}</span>
            </div>

            <AnimatePresence mode="wait">
              {/* ── STEP 1: Phone Number ── */}
              {step === "phone" && (
                <motion.div
                  key="phone-step"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.3 }}
                  className="space-y-5"
                >
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-on-surface-variant">{t("Full Name")}</label>
                    <div className="relative group flex items-center">
                      <span className="absolute left-3.5 text-on-surface-variant group-focus-within:text-primary transition-colors pointer-events-none material-symbols-outlined text-[18px]">person</span>
                      <input
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        onKeyDown={handlePhoneKeyDown}
                        className="w-full pl-11 pr-4 py-4 bg-surface-container-low border border-outline-variant rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent transition-all outline-none text-base"
                        placeholder={t("Your full name")}
                        type="text"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-on-surface-variant">{t("Phone Number")}</label>
                    <div className="relative group flex items-center">
                      <span className="absolute left-3.5 flex items-center gap-1.5 text-on-surface-variant group-focus-within:text-primary transition-colors pointer-events-none">
                        <span className="material-symbols-outlined text-[18px]">smartphone</span>
                        <span className="text-sm font-bold border-r border-outline-variant pr-2.5">+91</span>
                      </span>
                      <input
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        onKeyDown={handlePhoneKeyDown}
                        className="w-full pl-24 pr-4 py-4 bg-surface-container-low border border-outline-variant rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent transition-all outline-none text-base"
                        placeholder="98765 43210"
                        type="tel"
                        maxLength={10}
                        autoFocus
                      />
                    </div>
                  </div>

                  {error && (
                    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2 text-error text-sm bg-error-container px-4 py-3 rounded-xl">
                      <span className="material-symbols-outlined text-sm">error</span>
                      {error}
                    </motion.div>
                  )}

                  {devOtp && (
                    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="text-sm bg-primary/10 text-primary px-4 py-3 rounded-xl">
                      {t("Local dev OTP:")} <span className="font-bold tracking-widest">{devOtp}</span>
                    </motion.div>
                  )}

                  <motion.button
                    whileHover={!isLoading ? { scale: 1.02 } : {}}
                    whileTap={!isLoading ? { scale: 0.98 } : {}}
                    disabled={isLoading}
                    onClick={handleSendOtp}
                    className="w-full bg-primary text-on-primary font-bold py-4 rounded-xl shadow-md flex items-center justify-center gap-2 text-sm disabled:opacity-70 transition-all"
                  >
                    {isLoading ? (
                      <>
                        <span className="material-symbols-outlined animate-spin text-base">progress_activity</span>
                        {t("Sending OTP...")}
                      </>
                    ) : (
                      <>
                        {t("Get OTP")}
                        <span className="material-symbols-outlined text-base">send</span>
                      </>
                    )}
                  </motion.button>

                  <p className="text-center text-sm text-on-surface-variant pt-2">
                    {t("New to ArogyaSahayak?")}{" "}
                    <button className="text-primary font-semibold hover:underline">{t("Create an account")}</button>
                  </p>
                </motion.div>
              )}

              {/* ── STEP 2: OTP Entry ── */}
              {step === "otp" && (
                <motion.div
                  key="otp-step"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.3 }}
                  className="space-y-6"
                >
                  {/* OTP boxes */}
                  <div className="space-y-3">
                    <label className="block text-sm font-medium text-on-surface-variant">{t("Enter 6-digit OTP")}</label>
                    <div className="flex gap-2 justify-between">
                      {otp.map((digit, i) => (
                        <motion.input
                          key={i}
                          whileFocus={{ scale: 1.08, boxShadow: "0 0 0 2px var(--tw-shadow-color)" }}
                          ref={(el) => (otpRefs.current[i] = el)}
                          value={digit}
                          onChange={(e) => handleOtpChange(i, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(i, e)}
                          className="w-11 h-14 text-center text-xl font-bold bg-surface-container border-2 border-outline-variant rounded-xl focus:ring-0 focus:border-primary outline-none transition-all caret-transparent"
                          maxLength={1}
                          type="text"
                          inputMode="numeric"
                        />
                      ))}
                    </div>
                  </div>

                  {/* Resend */}
                  <div className="flex items-center justify-between text-sm">
                    <button
                      onClick={() => { setStep("phone"); setError(null); setOtp(["","","","","",""]); }}
                      className="text-on-surface-variant hover:text-primary transition-colors flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-sm">arrow_back</span>
                      {t("Change number")}
                    </button>
                    <button
                      onClick={handleResendOtp}
                      disabled={resendTimer > 0 || isLoading}
                      className={`font-semibold transition-colors ${resendTimer > 0 ? "text-on-surface-variant/50 cursor-not-allowed" : "text-primary hover:underline"}`}
                    >
                      {resendTimer > 0 ? t("Resend OTP in {{seconds}}s", { seconds: resendTimer }) : t("Resend OTP")}
                    </button>
                  </div>

                  {error && (
                    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2 text-error text-sm bg-error-container px-4 py-3 rounded-xl">
                      <span className="material-symbols-outlined text-sm">error</span>
                      {error}
                    </motion.div>
                  )}

                  <motion.button
                    whileHover={!isLoading ? { scale: 1.02 } : {}}
                    whileTap={!isLoading ? { scale: 0.98 } : {}}
                    disabled={isLoading || otp.join("").length < 6}
                    onClick={handleVerify}
                    className="w-full bg-primary text-on-primary font-bold py-4 rounded-xl shadow-md flex items-center justify-center gap-2 text-sm disabled:opacity-60 transition-all"
                  >
                    {isLoading ? (
                      <>
                        <span className="material-symbols-outlined animate-spin text-base">progress_activity</span>
                        {t("Verifying...")}
                      </>
                    ) : (
                      <>
                        {t("Verify & Sign In")}
                        <span className="material-symbols-outlined text-base">verified_user</span>
                      </>
                    )}
                  </motion.button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Legal */}
            <div className="mt-10 pt-8 border-t border-outline-variant">
              <p className="text-[11px] text-on-surface-variant/70 leading-relaxed text-center">
                {t("By signing in, you agree to ArogyaSahayak's")}{" "}
                <button className="underline hover:text-primary transition-colors">{t("Terms of Service")}</button>{" "}
                {t("and")}{" "}
                <button className="underline hover:text-primary transition-colors">{t("Privacy Policy")}</button>.
              </p>
            </div>
          </div>

          {/* Footer */}
          <footer className="mt-auto pt-8 w-full max-w-md">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4 border-t border-outline-variant pt-6">
              <p className="text-xs text-on-surface-variant">{t("© 2024 ArogyaSahayak")}</p>
              <div className="flex gap-4">
                <button className="text-xs text-on-surface-variant hover:text-primary transition-colors">{t("Privacy")}</button>
                <button className="text-xs text-on-surface-variant hover:text-primary transition-colors">{t("Terms")}</button>
                <button className="text-xs text-on-surface-variant hover:text-primary transition-colors">{t("Support")}</button>
              </div>
            </div>
          </footer>
        </motion.div>
      </div>
    </div>
  );
}
