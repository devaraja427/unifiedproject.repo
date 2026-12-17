import { AnimatePresence, motion } from "framer-motion";
import { Bot, Loader2, Mic, MicOff, Send, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useVoiceAssistant } from "../../hooks/useVoiceAssistant";
import { ModeBadge } from "../ui/Badge";
import type { Language } from "../../types";

const LANGUAGES: { code: Language; label: string }[] = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
  { code: "kn", label: "ಕನ್ನಡ" },
];

export function FloatingAssistant() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const assistant = useVoiceAssistant();
  const { turns, state, error, listening, voiceStatus } = assistant;
  const busy = state === "thinking" || state === "transcribing";

  const submit = () => {
    const value = draft.trim();
    if (!value) return;
    setDraft("");
    void assistant.ask(value);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="fixed bottom-5 left-5 z-[70] flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-electric-500 to-aqua-400 p-3.5 text-navy-950 shadow-glow transition hover:scale-105"
        aria-label="Open voice assistant"
      >
        {open ? <X className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.25 }}
            className="fixed bottom-20 left-5 z-[70] flex max-h-[70vh] w-[min(380px,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-2xl border border-white/10 bg-navy-900/95 shadow-card backdrop-blur-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-aqua-400/15 text-aqua-300">
                  <Bot className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">BankGuard Assistant</p>
                  <p className="text-[10px] text-slate-500">
                    {voiceStatus?.available ? `Whisper · ${voiceStatus.engine}` : "Browser mic fallback"}
                  </p>
                </div>
              </div>
              <select
                value={assistant.language}
                onChange={(event) => assistant.setLanguage(event.target.value as Language)}
                className="rounded-lg border border-white/10 bg-navy-950/80 px-2 py-1 text-[11px] text-slate-300"
                aria-label="Assistant language"
              >
                {LANGUAGES.map((language) => (
                  <option key={language.code} value={language.code}>
                    {language.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {turns.length === 0 && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-400">Ask about portfolio risk, customers or retention policy.</p>
                  {["How many customers are at high risk?", "Which customers have the highest churn probability?"].map((question) => (
                    <button
                      key={question}
                      type="button"
                      onClick={() => void assistant.ask(question)}
                      className="w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-left text-[11px] text-slate-300 hover:border-aqua-400/40"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              )}
              {turns.slice(-6).map((turn, index) => (
                <div
                  key={`${turn.at}-${index}`}
                  className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${
                    turn.role === "user"
                      ? "ml-6 bg-electric-500/15 text-slate-100"
                      : "mr-2 border border-white/[0.06] bg-white/[0.03] text-slate-300"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{turn.content}</p>
                  {turn.role === "assistant" && (
                    <div className="mt-1.5">
                      <ModeBadge mode={turn.mode} />
                    </div>
                  )}
                </div>
              ))}
              {busy && (
                <p className="flex items-center gap-2 text-[11px] text-aqua-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {state === "transcribing" ? "Transcribing with Whisper…" : "Thinking…"}
                </p>
              )}
              {error && <p className="text-[11px] text-rose-300">{error}</p>}
            </div>

            <div className="border-t border-white/[0.06] p-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={voiceStatus?.available ? (state === "recording" ? assistant.stopRecording : assistant.startRecording) : assistant.startBrowserRecognition}
                  className={`rounded-xl border p-2 ${
                    state === "recording" || listening
                      ? "border-rose-400/40 bg-rose-500/15 text-rose-300"
                      : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-aqua-400/40"
                  }`}
                  aria-label={state === "recording" ? "Stop recording" : "Start voice input"}
                >
                  {state === "recording" || listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                <input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") submit();
                  }}
                  placeholder="Ask the assistant…"
                  className="input !py-2 text-xs"
                  aria-label="Assistant question"
                />
                <button type="button" onClick={submit} disabled={busy} className="btn-primary !px-3 !py-2" aria-label="Send question">
                  <Send className="h-4 w-4" />
                </button>
              </div>
              <Link to="/voice" onClick={() => setOpen(false)} className="mt-2 block text-center text-[10px] uppercase tracking-[0.16em] text-slate-500 hover:text-aqua-300">
                Open full voice assistant
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
