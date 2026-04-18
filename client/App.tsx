import "./global.css";

import { Toaster } from "@/components/ui/toaster";
import { createRoot } from "react-dom/client";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./services/auth.context";
import { ProtectedRoute } from "./components/ProtectedRoute";

// Existing pages
import Index from "./pages/Index";
import Login from "./pages/Login";
import Onboarding from "./pages/Onboarding";
import Settings from "./pages/Settings";
import NotFound from "./pages/NotFound";

// Legacy pages (kept for backwards compat)
import Analysis from "./pages/Analysis";
import History from "./pages/History";
import SessionDetail from "./pages/SessionDetail";

// New RHIM pages
import Dashboard from "./pages/Dashboard";
import PatientForm from "./pages/PatientForm/index";
import PatientDetail from "./pages/PatientDetail";
import Chat from "./pages/Chat";
import Layout from "./components/Layout";
import Patients from "./pages/Patients";
import MapPage from "./pages/Map";
import VoiceConversation from "./pages/VoiceConversation";

import { syncService } from "./services/sync.service";
import { useEffect } from "react";
import { useAuth } from "./services/auth.context";
import { I18nProvider } from "./i18n";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
  },
});

function AuthenticatedSync() {
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isAuthenticated) {
      syncService.stop();
      return;
    }

    syncService.start();
    return () => syncService.stop();
  }, [isAuthenticated]);

  return null;
}

const App = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <I18nProvider>
          <AuthProvider>
            <AuthenticatedSync />
            <Toaster />
            <Sonner />
            <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
              <Routes>
              {/* Public Routes */}
              <Route path="/" element={<Index />} />
              <Route path="/login" element={<Login />} />

              {/* Protected Routes (No Layout) */}
              <Route path="/onboarding" element={<ProtectedRoute><Onboarding /></ProtectedRoute>} />
              
              {/* Protected Routes wrapped in new Dashboard Layout */}
              <Route element={<ProtectedRoute requireOnboarding><Layout /></ProtectedRoute>}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/patients" element={<Patients />} />
                <Route path="/map" element={<MapPage />} />
                <Route path="/chat" element={<Chat />} />
                <Route path="/chat/:patientId" element={<Chat />} />
                <Route path="/voice-conversation" element={<VoiceConversation />} />
                <Route path="/patient/new" element={<PatientForm />} />
                <Route path="/patient/:id" element={<PatientDetail />} />
                <Route path="/patient/:id/edit" element={<PatientForm />} />
                <Route path="/settings" element={<Settings />} />

                {/* Legacy routes */}
                <Route path="/analysis" element={<Analysis />} />
                <Route path="/analysis/:type" element={<Analysis />} />
                <Route path="/history" element={<History />} />
                <Route path="/session/:id" element={<SessionDetail />} />
              </Route>

              <Route path="/input" element={<Navigate to="/patient/new" replace />} />

              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </I18nProvider>
    </TooltipProvider>
    </QueryClientProvider>
  );
};

createRoot(document.getElementById("root")!).render(<App />);
