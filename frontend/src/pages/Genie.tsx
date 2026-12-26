import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { motion } from "motion/react";
import {
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from "lucide-react";
import { http, qc, useAuth, useToast } from "../api";
import { CartPanel } from "./Cart";
import { MarkdownMessage } from "../components/MarkdownMessage";
import { ToolResultCard } from "../components/ChatCards";

type ToolStatus = {
  id: string;
  name: string;
  label: string;
  status: "running" | "done" | "error";
  error?: string;
};

type Msg = {
  role: "me" | "genie" | "card" | "error";
  text: string;
  toolName?: string;
  data?: unknown;
  ok?: boolean;
  metaText?: string;
};

const TOOL_LABELS: Record<string, string> = {
  search_restaurants: "Searching restaurants…",
  get_menu: "Fetching menu…",
  add_to_cart: "Updating your cart…",
  view_cart: "Checking your cart…",
  preview_order: "Preparing order summary…",
  place_order: "Placing your confirmed order…",
  track_order: "Checking order status…",
  cancel_order: "Cancelling order…",
};

const useChat = create<{ owner: string; loadedFor: string; msgs: Msg[] }>(() => ({
  owner: "",
  loadedFor: "",
  msgs: [],
}));
const addMsg = (m: Msg) => useChat.setState((s) => ({ msgs: [...s.msgs, m] }));

const PROMPTS = [
  "Find spicy veg food under ₹300 arriving within 30 minutes",
  "Mujhe teekha paneer 300 ke andar chahiye",
  "Show me a light Jain dinner",
  "Where is my last order?",
];

type SpeechRec = {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type HistoryRow = {
  role: "me" | "genie";
  text: string;
  meta?: { cards?: Array<{ name: string; data: unknown }> };
};

export default function Genie() {
  const token = useAuth((s) => s.token);
  const msgs = useChat((s) => s.msgs);
  const loadedFor = useChat((s) => s.loadedFor);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [activeTools, setActiveTools] = useState<ToolStatus[]>([]);
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const recRef = useRef<SpeechRec | null>(null);
  const showToast = useToast((s) => s.show);

  if (useChat.getState().owner !== token) {
    useChat.setState({ owner: token, loadedFor: "", msgs: [] });
  }

  useEffect(() => {
    if (!token || loadedFor === token) return;
    http
      .get<HistoryRow[]>("/chat")
      .then((r) => {
        const expanded: Msg[] = [];
        for (const row of r.data) {
          expanded.push({ role: row.role, text: row.text });
          if (row.role === "genie" && row.meta?.cards?.length) {
            for (const c of row.meta.cards) {
              expanded.push({ role: "card", text: c.name, toolName: c.name, data: c.data, ok: true });
            }
          }
        }
        useChat.setState({ owner: token, loadedFor: token, msgs: expanded });
      })
      .catch(() => {
        useChat.setState({ loadedFor: token });
      });
  }, [token, loadedFor]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [msgs, activeTools]);

  const speak = (text: string) => {
    if (!speakReplies || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const plain = text.replace(/[#*`>_]/g, "").slice(0, 420);
    const utter = new SpeechSynthesisUtterance(plain);
    utter.lang = "en-IN";
    window.speechSynthesis.speak(utter);
  };

  function toggleVoice() {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRec;
      webkitSpeechRecognition?: new () => SpeechRec;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      showToast("Voice input is not supported in this browser.", "error");
      return;
    }
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }
    const rec = new SR();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript ?? "";
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function send(message: string) {
    if (!message.trim() || busy) return;
    setInput("");
    setBusy(true);
    setActiveTools([]);
    addMsg({ role: "me", text: message });
    let lastReply = "";

    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message }),
      });
      if (!r.ok || !r.body) {
        throw new Error("Message failed. Please check your login and retry.");
      }

      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let streaming = false;
      let toolSeq = 0;

      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const lines = (buffer + value).split("\n");
        buffer = lines.pop() ?? "";
        for (const raw of lines) {
          if (!raw.trim()) continue;
          const e = JSON.parse(raw);

          if (e.type === "token") {
            lastReply += e.text;
            if (!streaming) {
              addMsg({ role: "genie", text: e.text });
            } else {
              useChat.setState((s) => ({
                msgs: [
                  ...s.msgs.slice(0, -1),
                  {
                    ...s.msgs[s.msgs.length - 1],
                    text: s.msgs[s.msgs.length - 1].text + e.text,
                  },
                ],
              }));
            }
            streaming = true;
            continue;
          }

          streaming = false;

          if (e.type === "tool_start") {
            const label = e.label || TOOL_LABELS[e.name] || `Running ${String(e.name).replace(/_/g, " ")}…`;
            const id = `${e.name}-${++toolSeq}`;
            setActiveTools((prev) => [...prev, { id, name: e.name, label, status: "running" }]);
            continue;
          }

          if (e.type === "tool_result") {
            const ok = Boolean(e.ok);
            const friendlyErr =
              !ok && e.data && typeof e.data === "object" && "error" in e.data
                ? String((e.data as { error: unknown }).error)
                : undefined;

            setActiveTools((prev) => {
              const idx = prev.findIndex((t) => t.name === e.name && t.status === "running");
              if (idx === -1) return prev;
              const copy = [...prev];
              copy[idx] = {
                ...copy[idx],
                status: ok ? "done" : "error",
                label: ok
                  ? copy[idx].label.replace(/…$/, "") + " done"
                  : copy[idx].label.replace(/…$/, "") + " failed",
                error: friendlyErr,
              };
              return copy;
            });

            if (ok && e.data) {
              addMsg({
                role: "card",
                text: String(e.name),
                toolName: String(e.name),
                data: e.data,
                ok: true,
              });
            } else if (!ok && friendlyErr) {
              addMsg({
                role: "error",
                text: friendlyErr,
              });
            }

            qc.invalidateQueries({ queryKey: ["cart"] });
            qc.invalidateQueries({ queryKey: ["orders"] });
            continue;
          }

          if (e.type === "error") {
            addMsg({ role: "error", text: e.text });
            continue;
          }

          if (e.type === "done" && typeof e.latency_ms === "number") {
            const secs = (e.latency_ms / 1000).toFixed(1);
            const toolCount = Number(e.tool_calls_count ?? 0);
            const metaText =
              toolCount > 0 ? `${secs}s • ${toolCount} tool${toolCount === 1 ? "" : "s"}` : `${secs}s`;
            useChat.setState((s) => {
              const idx = [...s.msgs].reverse().findIndex((m) => m.role === "genie");
              if (idx === -1) return s;
              const realIdx = s.msgs.length - 1 - idx;
              const next = [...s.msgs];
              next[realIdx] = { ...next[realIdx], metaText };
              return { msgs: next };
            });
          }
        }
      }
      if (lastReply.trim()) speak(lastReply);
    } catch (x) {
      addMsg({ role: "error", text: (x as Error).message });
    }
    setBusy(false);
    setTimeout(() => setActiveTools([]), 2200);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <section className="panel flex h-[calc(100vh-120px)] min-h-[540px] flex-col overflow-hidden p-0 shadow-sm">
        {/* Chat Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-plum px-4 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-mango text-plum shadow-sm">
              <Sparkles size={17} />
            </span>
            <div>
              <h1 className="text-base leading-none sm:text-lg">Genie AI Assistant</h1>
              <p className="mt-0.5 text-[11px] text-white/70">
                Fast streaming • Live MCP tools • English & Hinglish
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMobileCartOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-mango/20 px-2.5 py-1.5 text-xs font-semibold text-mango hover:bg-mango/30 lg:hidden"
            >
              <ShoppingBag size={14} /> Cart
            </button>
            <button
              type="button"
              onClick={() => setSpeakReplies((v) => !v)}
              title="Toggle voice read-aloud"
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-semibold hover:bg-white/20"
            >
              {speakReplies ? <Volume2 size={14} className="text-mango" /> : <VolumeX size={14} />}
              <span className="hidden sm:inline">{speakReplies ? "TTS On" : "TTS Off"}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                await http.delete("/chat");
                useChat.setState({ msgs: [] });
                setActiveTools([]);
                showToast("Started a new chat");
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-semibold hover:bg-white/20 disabled:opacity-50"
            >
              <RotateCcw size={14} /> New
            </button>
          </div>
        </div>

        {/* Messages Stream */}
        <div aria-live="polite" className="flex flex-1 flex-col gap-3 overflow-auto bg-paper p-4">
          {!msgs.length && (
            <div className="my-auto space-y-4 text-center">
              <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-mango-soft text-plum shadow-xs">
                <Sparkles size={28} />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl">Ask me to find or order food</h2>
                <p className="mx-auto mt-1 max-w-md text-xs text-stone-500 sm:text-sm">
                  I strictly enforce your diet, allergens, budget, and explicit confirmation before
                  placing any order. English, Hinglish, or voice all work!
                </p>
              </div>
              <div className="mx-auto grid max-w-xl gap-2 sm:grid-cols-2">
                {PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => send(p)}
                    className="cursor-pointer rounded-xl border border-stone-200 bg-white p-3 text-left text-xs font-medium text-stone-700 shadow-2xs transition hover:border-mango hover:bg-mango-soft/40"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {msgs.map((m, i) => {
            if (m.role === "card" && m.toolName) {
              const hasCard =
                (m.toolName === "search_restaurants" && Array.isArray(m.data) && m.data.length > 0) ||
                m.toolName === "get_menu" ||
                m.toolName === "view_cart" ||
                m.toolName === "add_to_cart" ||
                m.toolName === "preview_order" ||
                m.toolName === "place_order" ||
                m.toolName === "track_order" ||
                m.toolName === "cancel_order";
              if (!hasCard) return null;
              return (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="max-w-full"
                >
                  <ToolResultCard
                    name={m.toolName}
                    data={m.data}
                    onQuickConfirm={(text) => send(text)}
                    busy={busy}
                  />
                </motion.div>
              );
            }

            if (m.role === "me") {
              return (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="self-end max-w-[85%] rounded-2xl rounded-br-sm bg-plum px-4 py-2.5 text-sm text-white shadow-xs"
                >
                  {m.text}
                </motion.div>
              );
            }

            if (m.role === "error") {
              return (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex max-w-[92%] items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
                >
                  <XCircle size={15} className="mt-0.5 shrink-0" />
                  <span>{m.text}</span>
                </motion.div>
              );
            }

            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="max-w-[92%] rounded-2xl rounded-bl-sm border border-stone-200/90 bg-white px-4 py-3 shadow-2xs"
              >
                <MarkdownMessage text={m.text} />
                {m.metaText && (
                  <p className="mt-2 border-t border-stone-100 pt-1 text-[10px] font-medium text-stone-400">
                    {m.metaText}
                  </p>
                )}
              </motion.div>
            );
          })}

          {/* Live MCP Tool Activity Pills */}
          {activeTools.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {activeTools.map((t) => (
                <span
                  key={t.id}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                    t.status === "running"
                      ? "border-mango/50 bg-mango-soft text-plum"
                      : t.status === "done"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-red-200 bg-red-50 text-red-700"
                  }`}
                >
                  {t.status === "running" && <Loader2 size={12} className="animate-spin" />}
                  {t.status === "done" && <CheckCircle2 size={12} />}
                  {t.status === "error" && <XCircle size={12} />}
                  {t.label}
                </span>
              ))}
            </div>
          )}

          {busy && activeTools.every((t) => t.status !== "running") && (
            <p className="inline-flex items-center gap-2 text-xs font-medium text-stone-500 animate-pulse">
              <Sparkles size={13} className="text-mango" /> Genie is writing…
            </p>
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <div className="space-y-2 border-t border-stone-200 bg-white p-3">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <button
              type="button"
              onClick={toggleVoice}
              aria-label={listening ? "Stop voice input" : "Start voice input"}
              className={`cursor-pointer rounded-xl border px-3 py-2 transition ${
                listening
                  ? "border-red-500 bg-red-50 text-red-700 animate-pulse"
                  : "border-stone-200 bg-stone-50 text-stone-600 hover:border-plum"
              }`}
            >
              {listening ? <MicOff size={18} /> : <Mic size={18} />}
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={1500}
              aria-label="Message Genie"
              placeholder={
                listening ? "Listening… speak in English or Hinglish" : "Ask for food, Hinglish works too…"
              }
              className="field flex-1"
            />
            <button className="btn px-4" disabled={busy} aria-label="Send message">
              <Send size={17} />
            </button>
          </form>
          <p className="flex items-center gap-1.5 text-[11px] text-stone-400">
            <ShieldCheck size={12} className="text-emerald-600 shrink-0" />
            Listed allergen data cannot rule out kitchen cross-contact. Unsure? Ask for Twiggy human support.
          </p>
        </div>
      </section>

      {/* Desktop Live Cart Sidebar */}
      <div className="hidden lg:block space-y-4">
        <div className="sticky top-20">
          <CartPanel />
        </div>
      </div>

      {/* Mobile Live Cart Drawer */}
      {mobileCartOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-xs lg:hidden">
          <div className="max-h-[85vh] w-full overflow-auto rounded-t-3xl bg-paper p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-display text-lg font-extrabold text-plum">Live Cart</span>
              <button
                type="button"
                aria-label="Close cart"
                onClick={() => setMobileCartOpen(false)}
                className="cursor-pointer rounded-full bg-stone-200 p-1.5 text-stone-700"
              >
                <X size={16} />
              </button>
            </div>
            <CartPanel />
          </div>
        </div>
      )}
    </div>
  );
}
