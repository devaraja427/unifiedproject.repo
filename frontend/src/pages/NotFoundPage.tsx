import { Compass } from "lucide-react";
import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-navy-950 px-6 text-center">
      <Compass className="h-10 w-10 text-aqua-300" />
      <h1 className="font-display text-3xl font-semibold text-white">Page not found</h1>
      <p className="max-w-sm text-sm text-slate-400">The page you requested does not exist. Return to the dashboard to continue monitoring churn risk.</p>
      <Link to="/dashboard" className="btn-primary">Back to dashboard</Link>
    </div>
  );
}
