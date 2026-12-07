import {
  Activity,
  BarChart3,
  Bell,
  BrainCircuit,
  HeartHandshake,
  LayoutDashboard,
  MessageSquareText,
  Mic,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "../../types";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  minRole: Role;
  badge?: "alerts";
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const navigation: NavGroup[] = [
  {
    title: "Overview",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, minRole: "viewer" },
      { to: "/analytics", label: "Analytics", icon: BarChart3, minRole: "viewer" },
    ],
  },
  {
    title: "Intelligence",
    items: [
      { to: "/predict", label: "Churn Prediction", icon: Sparkles, minRole: "analyst" },
      { to: "/risk", label: "Risk Scoring", icon: ShieldAlert, minRole: "viewer" },
      { to: "/explainability", label: "Explainability", icon: BrainCircuit, minRole: "viewer" },
      { to: "/retention", label: "Retention", icon: HeartHandshake, minRole: "viewer" },
    ],
  },
  {
    title: "Customers",
    items: [
      { to: "/customers", label: "Customers", icon: Users, minRole: "viewer" },
      { to: "/alerts", label: "Alerts Center", icon: Bell, minRole: "viewer", badge: "alerts" },
    ],
  },
  {
    title: "Assistants",
    items: [
      { to: "/chat", label: "AI Assistant", icon: MessageSquareText, minRole: "viewer" },
      { to: "/voice", label: "Voice Assistant", icon: Mic, minRole: "viewer" },
    ],
  },
  {
    title: "System",
    items: [
      { to: "/models", label: "Model Monitoring", icon: Activity, minRole: "viewer" },
      { to: "/settings", label: "Settings", icon: Settings, minRole: "viewer" },
      { to: "/admin", label: "Admin Console", icon: ShieldCheck, minRole: "admin" },
    ],
  },
];

export const routeTitles: Record<string, string> = {
  "/dashboard": "Executive Dashboard",
  "/customers": "Customer Management",
  "/predict": "Churn Prediction",
  "/risk": "Risk Scoring Engine",
  "/explainability": "SHAP Explainability",
  "/analytics": "Portfolio Analytics",
  "/retention": "Retention Recommendations",
  "/chat": "AI Assistant",
  "/voice": "Multilingual Voice Assistant",
  "/alerts": "Alerts Center",
  "/models": "Model Monitoring",
  "/settings": "Settings",
  "/admin": "Admin Console",
};
