import { useCallback, useEffect, useRef, useState } from "react";
import { chatApi, voiceApi, apiError } from "../services/api";
import type { ChatMessage, Language, SourceRef, VoiceStatus } from "../types";

export interface VoiceTurn {
  role: "user" | "assistant";
  content: string;
  mode?: string;
  sources?: SourceRef[];
  at: string;
}

const LANG_TAG: Record<Language, string> = { en: "en-IN", hi: "hi-IN", kn: "kn-IN" };
const SR_LANG: Record<Language, string> = { en: "en-IN", hi: "hi-IN", kn: "kn-IN" };

export function useVoiceAssistant() {
  const [language, setLanguage] = useState<Language>("en");
  const [turns, setTurns] = useState<VoiceTurn[]>([]);
  const [state, setState] = useState<"idle" | "recording" | "transcribing" | "thinking" | "speaking">("idle");
  const [error, setError] = useState<string | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus | null>(null);
  const [listening, setListening] = useState(false);

  const sessionRef = useRef<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const languageRef = useRef(language);
  languageRef.current = language;
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    voiceApi
      .status()
      .then(setVoiceStatus)
      .catch(() => setVoiceStatus({ available: false, engine: "unavailable", detail: "Voice service unreachable." }));
    return () => {
      recognitionRef.current?.stop?.();
      window.speechSynthesis?.cancel();
    };
  }, []);

  const speak = useCallback((text: string) => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.replace(/[*#_`]/g, "").slice(0, 900));
    utterance.lang = LANG_TAG[languageRef.current];
    utterance.rate = 1;
    const voices = window.speechSynthesis.getVoices();
    const match = voices.find((voice) => voice.lang.toLowerCase().startsWith(languageRef.current));
    if (match) utterance.voice = match;
    utterance.onstart = () => setState("speaking");
    utterance.onend = () => setState("idle");
    utterance.onerror = () => setState("idle");
    window.speechSynthesis.speak(utterance);
  }, []);

  const stopSpeaking = useCallback(() => {
    window.speechSynthesis?.cancel();
    setState("idle");
  }, []);

  const ask = useCallback(
    async (text: string, options: { speakReply?: boolean } = {}) => {
      const question = text.trim();
      if (!question) return;
      setError(null);
      setTurns((current) => [...current, { role: "user", content: question, at: new Date().toISOString() }]);
      setState("thinking");
      try {
        const response = await chatApi.send(question, languageRef.current, sessionRef.current);
        sessionRef.current = response.session_id;
        setTurns((current) => [
          ...current,
          {
            role: "assistant",
            content: response.answer,
            mode: response.mode,
            sources: response.sources,
            at: response.created_at,
          },
        ]);
        if (options.speakReply !== false) speak(response.answer);
        else setState("idle");
      } catch (err) {
        setError(apiError(err));
        setState("idle");
      }
    },
    [speak],
  );

  const stopRecording = useCallback(() => {
    recorderRef.current?.stop();
  }, []);

  const startRecording = useCallback(async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This browser does not expose microphone access.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (!blob.size) {
          setState("idle");
          return;
        }
        if (!voiceStatus?.available) {
          setError(
            "Server-side Whisper is unavailable in this deployment. Use the browser microphone button or type your question.",
          );
          setState("idle");
          return;
        }
        setState("transcribing");
        try {
          const result = await voiceApi.transcribe(blob, languageRef.current);
          if (!result.transcript) {
            setError(result.detail || "No speech detected. Please try again.");
            setState("idle");
            return;
          }
          await ask(result.transcript);
        } catch (err) {
          setError(apiError(err));
          setState("idle");
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setState("recording");
    } catch {
      setError("Microphone permission was denied.");
      setState("idle");
    }
  }, [ask, voiceStatus?.available]);

  const startBrowserRecognition = useCallback(() => {
    const Recognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Recognition) {
      setError("Browser speech recognition is not supported. Please type the question instead.");
      return;
    }
    const recognition = new Recognition();
    recognition.lang = SR_LANG[languageRef.current];
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = (event: any) => {
      setListening(false);
      setError(`Browser speech recognition error: ${event.error ?? "unknown"}`);
    };
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? "";
      if (transcript) void ask(transcript);
    };
    recognitionRef.current = recognition;
    recognition.start();
  }, [ask]);

  const reset = useCallback(() => {
    setTurns([]);
    sessionRef.current = null;
    setError(null);
  }, []);

  const loadHistory = useCallback(async (sessionId: string) => {
    const rows: ChatMessage[] = await chatApi.history(sessionId);
    setTurns(
      rows.map((row) => ({
        role: row.role === "user" ? "user" : "assistant",
        content: row.content,
        mode: row.mode ?? undefined,
        sources: (row.sources as SourceRef[] | null) ?? undefined,
        at: row.created_at,
      })),
    );
  }, []);

  return {
    language,
    setLanguage,
    turns,
    state,
    error,
    setError,
    voiceStatus,
    listening,
    startRecording,
    stopRecording,
    startBrowserRecognition,
    ask,
    speak,
    stopSpeaking,
    reset,
    loadHistory,
  };
}
