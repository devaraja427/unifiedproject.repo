import { Bot, Loader2, MessageSquareText, Plus, Send, Trash2, User } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ModeBadge } from "../components/ui/Badge";
import { PageHeader, SectionCard } from "../components/ui/Card";
import { EmptyState, ErrorState } from "../components/ui/Skeleton";
import { useApi } from "../hooks/useApi";
import { apiError, chatApi } from "../services/api";
import type { ChatMessage, Language, SourceRef } from "../types";
import { dateTime } from "../utils/format";

const SUGGESTIONS = [
  "How many customers are at high risk?",
  "Which customers have the highest churn probability?",
  "What are the main reasons for churn?",
  "What is the current churn rate?",
  "How can the bank improve customer retention?",
  "Explain the retention policy for inactive members.",
];

const LANGUAGES: { code: Language; label: string }[] = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
  { code: "kn", label: "ಕನ್ನಡ" },
];

export function ChatPage() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [language, setLanguage] = useState<Language>("en");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const sessions = useApi(() => chatApi.sessions(), [sessionId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const openSession = async (id: string) => {
    setSessionId(id);
    setError(null);
    try {
      setMessages(await chatApi.history(id));
    } catch (err) {
      setError(apiError(err));
    }
  };

  const send = async (text?: string) => {
    const question = (text ?? draft).trim();
    if (!question || sending) return;
    setDraft("");
    setError(null);
    const optimistic: ChatMessage = {
      id: Date.now(),
      session_id: sessionId ?? "pending",
      role: "user",
      content: question,
      language,
      created_at: new Date().toISOString(),
    };
    setMessages((current) => [...current, optimistic]);
    setSending(true);
    try {
      const response = await chatApi.send(question, language, sessionId);
      setSessionId(response.session_id);
      setMessages((current) => [
        ...current,
        {
          id: Date.now() + 1,
          session_id: response.session_id,
          role: "assistant",
          content: response.answer,
          language: response.language,
          sources: response.sources,
          mode: response.mode,
          created_at: response.created_at,
        },
      ]);
      void sessions.reload();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setSending(false);
    }
  };

  const newChat = () => {
    setSessionId(null);
    setMessages([]);
    setError(null);
  };

  return (
    <div>
      <PageHeader
        eyebrow="AI assistant"
        title="Grounded banking assistant"
        subtitle="Local Qwen through Ollama with retrieval from approved banking policy. Answers cite the data and documents they used, and never invent customer records."
        actions={
          <button type="button" className="btn-ghost" onClick={newChat}>
            <Plus className="h-4 w-4" /> New conversation
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-4">
        <SectionCard title="Conversations" className="lg:col-span-1" delay={0.02}>
          {sessions.loading && <p className="text-xs text-slate-500">Loading…</p>}
          {sessions.error && <ErrorState message={sessions.error} onRetry={sessions.reload} />}
          <div className="space-y-1">
            {sessions.data?.map((session) => (
              <button
                key={session.session_id}
                type="button"
                onClick={() => void openSession(session.session_id)}
                className={`w-full rounded-lg px-3 py-2 text-left text-xs transition ${sessionId === session.session_id ? "bg-electric-500/20 text-white" : "text-slate-400 hover:bg-white/[0.04]"}`}
              >
                <span className="block truncate">{session.last_message}</span>
                <span className="text-[10px] text-slate-600">{dateTime(session.updated_at)}</span>
              </button>
            ))}
            {sessions.data?.length === 0 && <p className="text-xs text-slate-500">No conversations yet.</p>}
          </div>
          <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Language</p>
            <select className="input mt-2 !py-2 text-xs" value={language} onChange={(event) => setLanguage(event.target.value as Language)} aria-label="Answer language">
              {LANGUAGES.map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}
            </select>
          </div>
        </SectionCard>

        <SectionCard className="lg:col-span-3" delay={0.05}>
          <div className="flex h-[58vh] min-h-[420px] flex-col">
            <div className="flex-1 space-y-4 overflow-y-auto pr-1">
              {messages.length === 0 && (
                <EmptyState
                  icon={<MessageSquareText className="h-5 w-5" />}
                  title="Ask about the portfolio"
                  description="The assistant can read analytics, customer records and approved policy documents. It will tell you when data is unavailable."
                />
              )}
              {messages.map((message) => (
                <div key={message.id} className={`flex gap-3 ${message.role === "user" ? "justify-end" : ""}`}>
                  {message.role !== "user" && (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-aqua-400/15 text-aqua-300"><Bot className="h-4 w-4" /></span>
                  )}
                  <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${message.role === "user" ? "bg-electric-500/15 text-slate-100" : "border border-white/[0.07] bg-white/[0.03] text-slate-300"}`}>
                    <p className="whitespace-pre-wrap">{message.content}</p>
                    {message.role === "assistant" && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <ModeBadge mode={message.mode} />
                        {message.sources?.map((source: SourceRef, index) => (
                          <span key={`${source.reference}-${index}`} className="badge border-white/10 bg-white/5 text-slate-400" title={source.snippet ?? source.reference}>
                            {source.kind === "data" ? "data" : "doc"} · {source.title}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {message.role === "user" && (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-slate-400"><User className="h-4 w-4" /></span>
                  )}
                </div>
              ))}
              {sending && (
                <div className="flex items-center gap-2 text-xs text-aqua-300"><Loader2 className="h-4 w-4 animate-spin" /> Retrieving grounded context…</div>
              )}
              {error && <ErrorState message={error} />}
              <div ref={bottomRef} />
            </div>

            <div className="mt-3 border-t border-white/[0.06] pt-3">
              <div className="mb-2 flex flex-wrap gap-1.5">
                {SUGGESTIONS.slice(0, 4).map((suggestion) => (
                  <button key={suggestion} type="button" onClick={() => void send(suggestion)} className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] text-slate-400 hover:border-aqua-400/40 hover:text-slate-200">
                    {suggestion}
                  </button>
                ))}
              </div>
              <div className="flex items-end gap-2">
                <textarea
                  className="input min-h-[44px] resize-none"
                  rows={1}
                  placeholder="Ask about churn risk, customers or policy…"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void send();
                    }
                  }}
                  aria-label="Chat message"
                />
                <button type="button" className="btn-primary !px-3" onClick={() => void send()} disabled={sending || !draft.trim()} aria-label="Send message">
                  <Send className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2 text-[10px] text-slate-600">Answers are generated locally. If Ollama is unavailable the API returns a deterministic grounded fallback, clearly labelled.</p>
            </div>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
