import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { ChevronDown, ChevronRight, Database, KeyRound, Lock, RotateCcw, Send, Sparkles, Square, Terminal, User } from "lucide-react";
import { api, streamPost } from "../api";
import Markdown from "../components/Markdown";
import { Button, Spinner } from "../components/ui";
import { fmtInt } from "../lib/format";
import { useL } from "../i18n";
import { useApp } from "../store";
import type { ChatMessage, ToolCall } from "../types";
import { ResultTable } from "./DataPage";

const QUICK = {
  fr: [
    { label: "Explique-moi ce jeu de données", prompt: "Explique-moi ce jeu de données : de quoi parle-t-il, que représente une ligne et à quoi servent les colonnes ?" },
    { label: "Problèmes de qualité prioritaires", prompt: "Quels sont les problèmes de qualité les plus importants dans ces données et comment les corriger en priorité ?" },
    { label: "Top 5 et tendances", prompt: "Donne-moi les 5 constats chiffrés les plus intéressants de ces données (top catégories, tendances, valeurs remarquables). Calcule-les précisément." },
    { label: "KPIs pour un dashboard BI", prompt: "Propose 6 KPIs pertinents pour un tableau de bord Power BI ou Tableau sur ces données, avec leur formule (DAX ou SQL) et le visuel conseillé." },
    { label: "Analyses à mener", prompt: "Quelles analyses statistiques ou métier recommandes-tu de mener sur ces données, et dans quel ordre ?" },
    { label: "Dictionnaire de données", prompt: "Rédige un dictionnaire de données sous forme de tableau : colonne, description métier probable, type, format, valeurs autorisées, règles de qualité." },
  ],
  en: [
    { label: "Explain this dataset", prompt: "Explain this dataset: what is it about, what does one row represent and what are the columns for?" },
    { label: "Top-priority quality issues", prompt: "What are the most important quality issues in this data and how should I fix them first?" },
    { label: "Top 5 findings & trends", prompt: "Give me the 5 most interesting quantified findings in this data (top categories, trends, notable values). Compute them precisely." },
    { label: "KPIs for a BI dashboard", prompt: "Suggest 6 relevant KPIs for a Power BI or Tableau dashboard on this data, with their formula (DAX or SQL) and the recommended visual." },
    { label: "Analyses to run", prompt: "Which statistical or business analyses do you recommend running on this data, and in what order?" },
    { label: "Data dictionary", prompt: "Write a data dictionary as a table: column, likely business description, type, format, allowed values, quality rules." },
  ],
};

export default function Assistant() {
  const { currentId, health, setSettingsOpen, consumePrompt, profile } = useApp();
  const { L, lang } = useL();
  const quick = QUICK[lang];
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const started = useRef(false);

  const aiReady = !!health?.ai_configured;

  useEffect(() => {
    if (!currentId) return;
    api
      .chatLog(currentId)
      .then((log) => setMessages(log))
      .catch(() => setMessages([]))
      .finally(() => setLoaded(true));
  }, [currentId]);

  useEffect(() => {
    if (!loaded || started.current) return;
    started.current = true;
    const p = consumePrompt();
    if (p && aiReady) void send(p);
    else inputRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, aiReady]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, status]);

  const update = (fn: (m: ChatMessage) => ChatMessage) =>
    setMessages((ms) => {
      const copy = [...ms];
      copy[copy.length - 1] = fn(copy[copy.length - 1]);
      return copy;
    });

  async function send(text: string) {
    const msg = text.trim();
    if (!msg || busy || !currentId) return;
    setInput("");
    setBusy(true);
    setStatus(L("Réflexion…", "Thinking…"));
    setMessages((m) => [...m, { role: "user", content: msg }, { role: "assistant", content: "", tools: [], pending: true }]);
    abort.current = new AbortController();
    await streamPost(
      `/api/datasets/${currentId}/ai/chat`,
      { message: msg },
      (e) => {
        if (e.type === "status") setStatus(e.text);
        else if (e.type === "text") {
          setStatus(null);
          update((m) => ({ ...m, content: m.content + e.text }));
        } else if (e.type === "tool_call") {
          setStatus(`${L("Calcul en cours", "Computing")} : ${e.purpose || L("requête SQL", "SQL query")}…`);
          update((m) => ({ ...m, tools: [...(m.tools ?? []), { id: e.id, query: e.query, purpose: e.purpose }] }));
        } else if (e.type === "tool_result") {
          setStatus(L("Analyse des résultats…", "Analysing results…"));
          update((m) => ({ ...m, tools: (m.tools ?? []).map((tc) => (tc.id === e.id ? { ...tc, result: e.result } : tc)) }));
        } else if (e.type === "error") {
          update((m) => ({ ...m, error: e.message }));
        }
      },
      abort.current.signal,
    );
    update((m) => ({ ...m, pending: false }));
    setStatus(null);
    setBusy(false);
    inputRef.current?.focus();
  }

  const reset = async () => {
    if (!currentId) return;
    abort.current?.abort();
    await api.resetChat(currentId).catch(() => {});
    setMessages([]);
  };

  if (!aiReady) {
    return (
      <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center p-8 text-center">
        <div className="mb-5 rounded-3xl bg-gradient-to-br from-[#d90f1d] to-[#ff4651] p-4 text-white shadow-lg shadow-brand/30">
          <Sparkles className="size-8" />
        </div>
        <h2 className="text-xl font-semibold text-ink">{L("Activez l'assistant IA", "Enable the AI assistant")}</h2>
        <p className="mt-2 text-sm text-muted">
          {L(
            "L'assistant de DataVision s'appuie sur Claude (Anthropic). Ajoutez votre clé API pour poser vos questions en langage naturel : l'IA comprend le profil de vos données et calcule les chiffres exacts en SQL, localement.",
            "DataVision's assistant runs on Claude (Anthropic). Add your API key to ask questions in plain language: the AI understands your data profile and computes exact figures with SQL, locally.",
          )}
        </p>
        <Button className="mt-5" variant="primary" icon={<KeyRound className="size-4" />} onClick={() => setSettingsOpen(true)}>
          {L("Configurer la clé API", "Set up the API key")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-full">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl px-6 py-6">
            {!loaded ? (
              <Spinner />
            ) : messages.length === 0 ? (
              <Welcome onPick={(p) => void send(p)} name={profile?.dataset.name ?? ""} quick={quick} />
            ) : (
              <div className="space-y-6">
                {messages.map((m, i) => (
                  <Message key={i} m={m} streaming={busy && i === messages.length - 1} status={i === messages.length - 1 ? status : null} />
                ))}
              </div>
            )}
            <div ref={bottom} className="h-4" />
          </div>
        </div>

        <div className="border-t border-line bg-surface/80 px-6 py-4 backdrop-blur">
          <div className="mx-auto max-w-3xl">
            <div className="flex items-end gap-2 rounded-2xl border border-line-strong bg-surface p-2 shadow-sm focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
              <textarea
                ref={inputRef}
                value={input}
                rows={1}
                onChange={(e) => {
                  setInput(e.target.value);
                  e.target.style.height = "auto";
                  e.target.style.height = `${Math.min(180, e.target.scrollHeight)}px`;
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send(input);
                  }
                }}
                placeholder={L("Posez une question sur vos données… (ex. « Quelle région génère le plus de chiffre d'affaires ? »)", "Ask a question about your data… (e.g. \"Which region generates the most revenue?\")")}
                className="max-h-44 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-ink placeholder:text-muted focus:outline-none"
              />
              {busy ? (
                <Button variant="secondary" icon={<Square className="size-3.5" />} onClick={() => abort.current?.abort()}>
                  {L("Arrêter", "Stop")}
                </Button>
              ) : (
                <Button variant="primary" icon={<Send className="size-4" />} disabled={!input.trim()} onClick={() => void send(input)}>
                  {L("Envoyer", "Send")}
                </Button>
              )}
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-muted">
              <span>
                {L(
                  "Entrée pour envoyer · Maj + Entrée pour un saut de ligne · l'IA peut se tromper : vérifiez les chiffres clés.",
                  "Enter to send · Shift + Enter for a new line · the AI can make mistakes: check key figures.",
                )}
              </span>
              {messages.length > 0 && (
                <button onClick={reset} className="flex items-center gap-1 hover:text-brand">
                  <RotateCcw className="size-3" /> {L("Nouvelle conversation", "New conversation")}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <aside className="hidden w-80 shrink-0 overflow-y-auto border-l border-line bg-surface p-5 xl:block">
        <h3 className="text-sm font-semibold text-ink">{L("Questions rapides", "Quick questions")}</h3>
        <ul className="mt-3 space-y-1.5">
          {quick.map((q) => (
            <li key={q.label}>
              <button
                disabled={busy}
                onClick={() => void send(q.prompt)}
                className="w-full rounded-xl border border-line px-3 py-2 text-left text-xs text-ink-2 hover:border-brand hover:bg-brand-soft disabled:opacity-50"
              >
                {q.label}
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-6 rounded-2xl bg-surface-2 p-4 text-xs leading-relaxed text-ink-2">
          <p className="mb-2 flex items-center gap-1.5 font-semibold text-ink">
            <Lock className="size-3.5 text-brand" /> {L("Ce que l'IA reçoit", "What the AI receives")}
          </p>
          <ul className="list-disc space-y-1 pl-4">
            <li>{L(`Le profil statistique (${fmtInt(profile?.overview.columns)} colonnes, qualité, corrélations)`, `The statistical profile (${fmtInt(profile?.overview.columns)} columns, quality, correlations)`)}</li>
            <li>{L("Un petit échantillon de lignes (désactivable dans Paramètres)", "A small row sample (can be turned off in Settings)")}</li>
            <li>{L(`Les résultats des requêtes SQL qu'elle exécute — localement sur vos ${fmtInt(profile?.overview.rows)} lignes`, `Results of the SQL queries it runs — locally on your ${fmtInt(profile?.overview.rows)} rows`)}</li>
          </ul>
          <p className="mt-2 text-muted">{L("Le fichier complet n'est jamais envoyé.", "The full file is never sent.")}</p>
        </div>
      </aside>
    </div>
  );
}

function Welcome({ onPick, name, quick }: { onPick: (p: string) => void; name: string; quick: { label: string; prompt: string }[] }) {
  const { L } = useL();
  return (
    <div className="py-8 text-center">
      <img src="/logo-mark.png" alt="" className="mx-auto size-16 rounded-2xl shadow-lg" />
      <h2 className="mt-4 text-xl font-semibold text-ink">{L(`Que voulez-vous savoir sur « ${name} » ?`, `What would you like to know about "${name}"?`)}</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted">
        {L(
          "Posez votre question en langage naturel. L'assistant connaît le profil de vos données et exécute des requêtes SQL pour vous donner des chiffres exacts.",
          "Ask your question in plain language. The assistant knows your data profile and runs SQL queries to give you exact figures.",
        )}
      </p>
      <div className="mt-6 grid gap-2 text-left sm:grid-cols-2">
        {quick.map((q) => (
          <button key={q.label} onClick={() => onPick(q.prompt)} className="rounded-2xl border border-line bg-surface p-4 hover:border-brand hover:bg-brand-soft">
            <span className="flex items-center gap-2 text-sm font-medium text-ink">
              <Sparkles className="size-3.5 text-brand" /> {q.label}
            </span>
            <span className="mt-1 line-clamp-2 block text-xs text-muted">{q.prompt}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Message({ m, streaming, status }: { m: ChatMessage; streaming: boolean; status: string | null }) {
  if (m.role === "user") {
    return (
      <div className="flex justify-end gap-3">
        <div className="max-w-[85%] rounded-2xl rounded-tr-md bg-brand px-4 py-2.5 text-sm whitespace-pre-wrap text-white shadow-sm">{m.content}</div>
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted">
          <User className="size-4" />
        </div>
      </div>
    );
  }
  return (
    <div className="flex gap-3">
      <img src="/logo-mark.png" alt="DataVision AI" className="size-8 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1 space-y-3">
        {(m.tools ?? []).length > 0 && (
          <div className="space-y-2">
            {m.tools!.map((t) => (
              <ToolBlock key={t.id} t={t} />
            ))}
          </div>
        )}
        {m.content && <Markdown text={m.content} streaming={streaming && !status} />}
        {status && (
          <div className="flex items-center gap-2 text-sm text-muted">
            <span className="flex gap-1">
              {[0, 1, 2].map((i) => (
                <span key={i} className="size-1.5 animate-bounce rounded-full bg-brand" style={{ animationDelay: `${i * 120}ms` }} />
              ))}
            </span>
            {status}
          </div>
        )}
        {m.error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            {m.error}
          </div>
        )}
      </div>
    </div>
  );
}

function ToolBlock({ t }: { t: ToolCall }) {
  const { L } = useL();
  const [open, setOpen] = useState(false);
  const ok = t.result && !t.result.error;
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface-2">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs">
        {open ? <ChevronDown className="size-3.5 text-muted" /> : <ChevronRight className="size-3.5 text-muted" />}
        <Database className={clsx("size-3.5", !t.result ? "animate-pulse text-brand" : ok ? "text-emerald-600" : "text-red-600")} />
        <span className="font-medium text-ink">{t.purpose || L("Requête SQL", "SQL query")}</span>
        <span className="ml-auto text-muted">
          {!t.result ? L("en cours…", "running…") : ok ? `${fmtInt(t.result.row_count)} ${L("ligne(s)", "row(s)")} · ${t.result.elapsed_ms} ms` : L("erreur", "error")}
        </span>
      </button>
      {open && (
        <div className="space-y-2 border-t border-line px-3 py-3">
          <pre className="overflow-x-auto rounded-lg bg-surface p-2.5 font-mono text-[11px] leading-relaxed text-ink">
            <Terminal className="mr-1 inline size-3 text-muted" />
            {t.query}
          </pre>
          {t.result && <ResultTable result={t.result} maxHeight={260} />}
        </div>
      )}
    </div>
  );
}
