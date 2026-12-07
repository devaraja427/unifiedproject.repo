import { AudioLines, Bot, CircleStop, Globe2, Loader2, Mic, Send, Volume2, VolumeX, Waves } from "lucide-react";
import { useState } from "react";
import { ModeBadge } from "../components/ui/Badge";
import { PageHeader, SectionCard } from "../components/ui/Card";
import { EmptyState, ErrorState } from "../components/ui/Skeleton";
import { useVoiceAssistant } from "../hooks/useVoiceAssistant";
import type { Language, SourceRef } from "../types";

const LANGUAGES: { code: Language; label: string; native: string; sample: string }[] = [
  { code: "en", label: "English", native: "English", sample: "Show high-risk customers" },
  { code: "hi", label: "Hindi", native: "हिन्दी", sample: "मुझे उच्च जोखिम वाले ग्राहक दिखाओ।" },
  { code: "kn", label: "Kannada", native: "ಕನ್ನಡ", sample: "ನನಗೆ ಹೆಚ್ಚಿನ ಅಪಾಯದ ಗ್ರಾಹಕರನ್ನು ತೋರಿಸಿ." },
];

export function VoicePage() {
  const assistant = useVoiceAssistant();
  const { state, turns, error, voiceStatus, listening, language } = assistant;
  const [draft, setDraft] = useState("");
  const busy = state === "transcribing" || state === "thinking";
  const selected = LANGUAGES.find((item) => item.code === language)!;

  const sendText = () => {
    const value = draft.trim();
    if (!value) return;
    setDraft("");
    void assistant.ask(value);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Multilingual voice"
        title="Voice assistant"
        subtitle="Speak in English, Hindi or Kannada. Speech is transcribed by Whisper when the server engine is available; otherwise the browser microphone is used. Answers are spoken with the browser's text-to-speech voice."
        actions={
          <button type="button" className="btn-ghost" onClick={assistant.reset}>
            <Waves className="h-4 w-4" /> Clear conversation
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="space-y-4">
          <SectionCard title="Language" delay={0.02}>
            <div className="space-y-2">
              {LANGUAGES.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => assistant.setLanguage(item.code)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm transition ${language === item.code ? "border-aqua-400/50 bg-aqua-400/10 text-white" : "border-white/10 bg-white/[0.02] text-slate-300 hover:border-white/20"}`}
                >
                  <span><span className="block text-sm">{item.native}</span><span className="text-[10px] uppercase tracking-[0.14em] text-slate-500">{item.label}</span></span>
                  {language === item.code && <Globe2 className="h-4 w-4 text-aqua-300" />}
                </button>
              ))}
            </div>
            <p className="mt-3 rounded-lg border border-white/[0.07] bg-white/[0.02] p-2 text-[11px] text-slate-400">Try: “{selected.sample}”</p>
          </SectionCard>

          <SectionCard title="Speech engine" delay={0.05}>
            <div className="space-y-2 text-xs text-slate-400">
              <div className="flex items-center justify-between"><span>Server Whisper</span><span className={voiceStatus?.available ? "text-emerald-300" : "text-amber-300"}>{voiceStatus?.available ? voiceStatus.engine : "unavailable"}</span></div>
              <div className="flex items-center justify-between"><span>Text to speech</span><span className="text-emerald-300">browser</span></div>
              <div className="flex items-center justify-between"><span>LLM</span><span className="text-aqua-300">Qwen via Ollama</span></div>
              <p className="pt-1 text-[10px] leading-relaxed text-slate-600">{voiceStatus?.detail}</p>
            </div>
          </SectionCard>

          <SectionCard title="How it works" delay={0.08}>
            <ol className="space-y-2 text-[11px] leading-relaxed text-slate-400">
              <li>1. Microphone audio is captured in the browser.</li>
              <li>2. Whisper transcribes it on the server, or the browser recogniser does it locally.</li>
              <li>3. The transcript is sent to the grounded assistant.</li>
              <li>4. The answer is shown with sources and read aloud.</li>
            </ol>
          </SectionCard>
        </div>

        <SectionCard className="xl:col-span-2" delay={0.06}>
          <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-gradient-to-b from-white/[0.04] to-transparent p-6">
            <div className={`relative flex h-32 w-32 items-center justify-center rounded-full ${state === "recording" || listening ? "bg-rose-500/20" : "bg-electric-500/15"}`}>
              {(state === "recording" || listening) && <span className="absolute inset-0 animate-ping rounded-full bg-rose-500/20" />}
              {state === "speaking" && <span className="absolute inset-0 animate-pulse-soft rounded-full bg-aqua-400/20" />}
              <AudioLines className={`h-12 w-12 ${state === "recording" || listening ? "text-rose-300" : "text-aqua-300"}`} />
            </div>
            <p className="mt-4 text-sm font-medium text-slate-200">
              {state === "recording" ? "Listening… tap stop when finished" : state === "transcribing" ? "Transcribing with Whisper…" : state === "thinking" ? "Thinking…" : state === "speaking" ? "Speaking the answer…" : "Tap the microphone to speak"}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {voiceStatus?.available ? (
                <button
                  type="button"
                  onClick={state === "recording" ? assistant.stopRecording : assistant.startRecording}
                  disabled={busy || state === "speaking"}
                  className={state === "recording" ? "btn-danger" : "btn-primary"}
                >
                  {state === "recording" ? <CircleStop className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  {state === "recording" ? "Stop recording" : "Record"}
                </button>
              ) : (
                <button type="button" onClick={assistant.startBrowserRecognition} disabled={busy || listening} className="btn-primary">
                  {listening ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />} Use browser microphone
                </button>
              )}
              <button type="button" onClick={assistant.stopSpeaking} className="btn-ghost">
                <VolumeX className="h-4 w-4" /> Stop voice
              </button>
            </div>
            <p className="mt-3 text-[10px] text-slate-600">Audio is processed for transcription only and is not stored by the demo API.</p>
          </div>

          {error && <div className="mt-4"><ErrorState message={error} /></div>}

          <div className="mt-5 max-h-[42vh] space-y-3 overflow-y-auto pr-1">
            {turns.length === 0 && (
              <EmptyState icon={<Mic className="h-5 w-5" />} title="No conversation yet" description="Use the microphone or type a question below. Answers stay inside the authorised dashboard data." />
            )}
            {turns.map((turn, index) => (
              <div key={`${turn.at}-${index}`} className={`flex gap-3 ${turn.role === "user" ? "justify-end" : ""}`}>
                {turn.role === "assistant" && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-aqua-400/15 text-aqua-300"><Bot className="h-4 w-4" /></span>}
                <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${turn.role === "user" ? "bg-electric-500/15 text-slate-100" : "border border-white/[0.07] bg-white/[0.03] text-slate-300"}`}>
                  <p className="whitespace-pre-wrap">{turn.content}</p>
                  {turn.role === "assistant" && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <ModeBadge mode={turn.mode} />
                      <button type="button" onClick={() => assistant.speak(turn.content)} className="rounded-full border border-white/10 p-1 text-slate-400 hover:text-aqua-300" aria-label="Read answer aloud">
                        <Volume2 className="h-3 w-3" />
                      </button>
                      {turn.sources?.map((source: SourceRef, index2) => (
                        <span key={`${source.reference}-${index2}`} className="badge border-white/10 bg-white/5 text-slate-400">{source.title}</span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 flex items-center gap-2 border-t border-white/[0.06] pt-4">
            <input
              className="input"
              placeholder={`Ask in ${selected.native}…`}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter") sendText(); }}
              aria-label="Voice assistant text fallback"
            />
            <button type="button" className="btn-primary !px-3" onClick={sendText} disabled={busy || !draft.trim()} aria-label="Send question">
              <Send className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-[10px] text-slate-600">The assistant can only read data your role is authorised to see. It cannot modify customers or send offers.</p>
        </SectionCard>
      </div>
    </div>
  );
}
