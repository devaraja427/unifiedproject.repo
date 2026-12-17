import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { alertApi } from "../../services/api";
import { AmbientScene } from "../three/Scene";
import { FloatingAssistant } from "./FloatingAssistant";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const location = useLocation();

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await alertApi.list({ is_read: false, page_size: 1 });
        if (active) setUnread(response.total);
      } catch {
        /* the bell is non-critical */
      }
    };
    void load();
    const timer = window.setInterval(load, 60000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [location.pathname]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname]);

  return (
    <div className="relative min-h-screen">
      <AmbientScene />
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} unreadAlerts={unread} />
      <div className="lg:pl-[264px]">
        <Topbar onMenu={() => setSidebarOpen(true)} unreadAlerts={unread} />
        <main className="mx-auto w-full max-w-[1440px] px-4 pb-24 pt-6 sm:px-6 lg:px-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <FloatingAssistant />
    </div>
  );
}
