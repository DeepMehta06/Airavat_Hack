import { useLocation, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { AlertCircle } from "lucide-react";
import { useI18n } from "@/i18n";

const NotFound = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useI18n();

  useEffect(() => {
    console.error(
      "404 Error: User attempted to access non-existent route:",
      location.pathname
    );
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="text-center max-w-md">
        <AlertCircle className="w-16 h-16 text-danger mx-auto mb-4" />
        <h1 className="text-4xl font-bold text-foreground mb-2">404</h1>
        <p className="text-lg text-muted-foreground mb-6">
          {t("Page not found")}
        </p>
        <p className="text-sm text-muted-foreground mb-8">
          {t("The page you're looking for doesn't exist or has been moved.")}
        </p>
        <button
          onClick={() => navigate("/")}
          className="btn-primary"
        >
          {t("Return to Home")}
        </button>
      </div>
    </div>
  );
};

export default NotFound;
