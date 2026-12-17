import { Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./components/layout/AppLayout";
import { ProtectedRoute, RoleGate } from "./components/layout/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { AdminPage } from "./pages/AdminPage";
import { AlertsPage } from "./pages/AlertsPage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { ChatPage } from "./pages/ChatPage";
import { CustomerProfilePage } from "./pages/CustomerProfilePage";
import { CustomersPage } from "./pages/CustomersPage";
import { DashboardPage } from "./pages/DashboardPage";
import { ExplainabilityPage } from "./pages/ExplainabilityPage";
import { LoginPage } from "./pages/LoginPage";
import { ModelMonitoringPage } from "./pages/ModelMonitoringPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PredictPage } from "./pages/PredictPage";
import { RetentionPage } from "./pages/RetentionPage";
import { RiskScoringPage } from "./pages/RiskScoringPage";
import { SettingsPage } from "./pages/SettingsPage";
import { VoicePage } from "./pages/VoicePage";

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/customers" element={<CustomersPage />} />
              <Route path="/customers/:id" element={<CustomerProfilePage />} />
              <Route path="/predict" element={<RoleGate minRole="analyst"><PredictPage /></RoleGate>} />
              <Route path="/risk" element={<RiskScoringPage />} />
              <Route path="/explainability" element={<ExplainabilityPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/retention" element={<RetentionPage />} />
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/voice" element={<VoicePage />} />
              <Route path="/alerts" element={<AlertsPage />} />
              <Route path="/models" element={<ModelMonitoringPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/admin" element={<RoleGate minRole="admin"><AdminPage /></RoleGate>} />
            </Route>
          </Route>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </ToastProvider>
    </AuthProvider>
  );
}
