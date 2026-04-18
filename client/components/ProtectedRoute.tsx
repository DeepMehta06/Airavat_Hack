import { Navigate } from "react-router-dom";
import { useAuth } from "../services/auth.context";

export interface ProtectedRouteProps {
  children: React.ReactNode;
  requireOnboarding?: boolean;
}

export function ProtectedRoute({ children, requireOnboarding }: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, profile } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <span className="material-symbols-outlined text-primary text-4xl animate-spin">progress_activity</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // If onboarding is required and user has no profile yet, send to onboarding
  const hasLocalProfile = Boolean(localStorage.getItem("chwProfile"));
  const hasNamedProfile = Boolean(profile?.name && profile.name !== "Community Health Worker");
  if (requireOnboarding && !hasLocalProfile && !hasNamedProfile) {
    return <Navigate to="/onboarding" replace />;
  }

  return <>{children}</>;
}
