import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Copy,
  Info,
  KeyRound,
  Lightbulb,
  RefreshCw,
  Rows3,
  Sparkles,
} from "lucide-react";
import { api, streamPost } from "../api";
import EChart from "../components/EChart";
import Markdown from "../components/Markdown";
import { Button, Card, Meter, ScoreRing, Stat, TypeBadge } from "../components/ui";
import { baseOption, chartTokens } from "../lib/chartTheme";
import { useL } from "../i18n";
import { fmtBytes, fmtInt, fmtNum, fmtPct } from "../lib/format";
import { useApp } from "../store";
import type { Insight, SemanticType } from "../types";

export const INSIGHT_STYLE: Record<Insight["level"], { icon: ReactNode; cls: string }> = {
  warning: { icon: <AlertTriangle className="size-4" />, cls: "text-amber-600 dark:text-amber-400" },
  info: { icon: <Info className="size-4" />, cls: "text-blue-600 dark:text-blue-400" },
  tip: { icon: <Lightbulb className="size-4" />, cls: "text-brand" },
  success: { icon: <CheckCircle2 className="size-4" />, cls: "text-emerald-600 dark:text-emerald-400" },
};

export default function Overview() {
  const { profile, theme, showColumn, setPage } = useApp();
  const { L } = useL();
  const p = profile!;
  const ov = p.overview;
  const q = p.quality;
  const t = chartTokens(theme);

  const missingCols = useMemo(
    () => p.columns.filter((c) => c.missing_pct > 0).sort((a, b) => b.missing_pct - a.missing_pct).slice(0, 12),
    [p.columns],
  );

  const missingOption = useMemo(() => {
    const b = baseOption(t);
    const cols = [...missingCols].reverse();
    return {
      ...b,
      grid: { ...b.grid, top: 8 },
      tooltip: { ...b.tooltip, trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: (v: number) => fmtPct(v) },
      xAxis: { type: "value", max: 100, ...b.xAxisCommon, axisLabel: { ...b.xAxisCommon.axisLabel, formatter: "{value} %" } },
      yAxis: { type: "category", data: cols.map((c) => c.name), ...b.yAxisCommon, splitLine: { show: false } },
      series: [
        {
          type: "bar",
          name: L("Valeurs manquantes", "Missing values"),
          data: cols.map((c) => c.missing_pct),
          barMaxWidth: 16,
          itemStyle: { color: t.series[0], borderRadius: [0, 4, 4, 0] },
          label: { show: true, position: "right", color: t.ink2, fontSize: 11, formatter: (x: { value: number }) => fmtPct(x.value) },
        },
      ],
    };
  }, [missingCols, t, L]);

  const typeOrder: SemanticType[] = ["numeric", "categorical", "datetime", "boolean", "text", "identifier", "constant", "empty"];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
        <Stat label={L("Lignes", "Rows")} value={fmtInt(ov.rows)} icon={<Rows3 className="size-4" />} hint={`${fmtInt(ov.cells)} ${L("cellules", "cells")}`} />
        <Stat label={L("Colonnes", "Columns")} value={fmtInt(ov.columns)} hint={`${Object.keys(ov.type_counts).length} ${L("types détectés", "types detected")}`} info="semantic" />
        <Stat
          label={L("Valeurs manquantes", "Missing values")}
          value={fmtPct(ov.missing_pct)}
          info="missing"
          hint={`${fmtInt(ov.missing_cells)} ${L("cellules vides", "empty cells")}`}
          tone={ov.missing_pct > 5 ? "warn" : "ok"}
        />
        <Stat
          label={L("Lignes dupliquées", "Duplicate rows")}
          value={fmtInt(ov.duplicate_rows)}
          info="duplicates"
          hint={ov.duplicate_rows ? `${fmtPct(ov.duplicate_pct)} ${L("des lignes", "of rows")}` : L("Aucun doublon", "No duplicates")}
          tone={ov.duplicate_rows ? "warn" : "ok"}
        />
        <Stat label={L("Mémoire", "Memory")} value={fmtBytes(ov.memory)} hint={`${L("Analysé en", "Analysed in")} ${(p.elapsed_ms / 1000).toFixed(1)} s`} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <AIExplainCard />
        <Card title={L("Score de qualité", "Quality score")} info="quality" actions={<Button size="sm" variant="ghost" onClick={() => setPage("quality")}>{L("Détails", "Details")} <ChevronRight className="size-3.5" /></Button>}>
          <div className="flex items-center gap-6">
            <ScoreRing score={q.score} grade={q.grade} />
            <div className="flex-1 space-y-3">
              <p className="text-sm font-semibold text-ink">{L("Qualité", "Quality")} : {q.label.toLowerCase()}</p>
              {(
                [
                  ["completeness", L("Complétude", "Completeness")],
                  ["uniqueness", L("Unicité", "Uniqueness")],
                  ["validity", L("Validité", "Validity")],
                  ["consistency", L("Cohérence", "Consistency")],
                ] as const
              ).map(([k, label]) => (
                <div key={k}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-ink-2">{label}</span>
                    <span className="tabular font-medium text-ink">{q.dimensions[k].toFixed(1)}</span>
                  </div>
                  <Meter value={q.dimensions[k]} />
                </div>
              ))}
            </div>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2 text-center">
            {(["high", "medium", "low"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setPage("quality")}
                className="rounded-xl border border-line px-2 py-2 hover:bg-surface-2"
              >
                <div className="text-lg font-semibold text-ink">{q.issue_counts[s]}</div>
                <div className="text-[11px] text-muted">{s === "high" ? L("Critiques", "Critical") : s === "medium" ? L("Moyens", "Medium") : L("Mineurs", "Minor")}</div>
              </button>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title={L("Insights automatiques", "Automatic insights")} subtitle={L("Lecture rapide du profil, sans IA", "Quick read of the profile, no AI needed")}>
          <ul className="space-y-2">
            {p.insights.slice(0, 10).map((ins, i) => (
              <li key={i} className="flex gap-3 rounded-xl border border-line p-3">
                <span className={clsx("mt-0.5 shrink-0", INSIGHT_STYLE[ins.level].cls)}>{INSIGHT_STYLE[ins.level].icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">{ins.title}</p>
                  <p className="text-xs leading-relaxed text-ink-2">{ins.detail}</p>
                </div>
                {ins.column && (
                  <button onClick={() => showColumn(ins.column!)} className="self-center rounded-lg p-1 text-muted hover:bg-surface-2 hover:text-brand" title={L("Voir la colonne", "View column")}>
                    <ChevronRight className="size-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Card>

        <div className="space-y-6">
          <Card title={L("Types de colonnes", "Column types")} info="semantic">
            <div className="space-y-2.5">
              {typeOrder
                .filter((k) => ov.type_counts[k])
                .map((k) => (
                  <div key={k} className="flex items-center gap-3">
                    <div className="w-36 shrink-0">
                      <TypeBadge type={k} label={ov.type_labels[k]} />
                    </div>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                      <div className="h-full rounded-full bg-[var(--ink-2)]/60" style={{ width: `${(ov.type_counts[k] / ov.columns) * 100}%` }} />
                    </div>
                    <span className="tabular w-8 text-right text-sm font-medium text-ink">{ov.type_counts[k]}</span>
                  </div>
                ))}
            </div>
          </Card>
          <Card title={L("Valeurs manquantes par colonne", "Missing values by column")} info="missing" subtitle={missingCols.length ? L("Colonnes les plus touchées", "Most affected columns") : undefined}>
            {missingCols.length ? (
              <EChart option={missingOption} height={Math.max(140, missingCols.length * 28 + 30)} onClick={(e) => e.name && showColumn(e.name)} />
            ) : (
              <p className="flex items-center gap-2 py-6 text-sm text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="size-4" /> {L("Toutes les colonnes sont complètes.", "Every column is complete.")}
              </p>
            )}
          </Card>
        </div>
      </div>

      <Card title={L("Toutes les colonnes", "All columns")} subtitle={L("Cliquez sur une colonne pour son profil détaillé", "Click a column for its detailed profile")}>
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="px-5 py-2 font-medium">{L("Colonne", "Column")}</th>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 text-right font-medium">{L("Manquants", "Missing")}</th>
                <th className="px-3 py-2 text-right font-medium">{L("Uniques", "Distinct")}</th>
                <th className="px-3 py-2 font-medium">{L("Aperçu", "Preview")}</th>
                <th className="w-40 px-5 py-2 font-medium">{L("Qualité", "Quality")}</th>
              </tr>
            </thead>
            <tbody>
              {p.columns.map((c) => (
                <tr key={c.name} onClick={() => showColumn(c.name)} className="cursor-pointer border-b border-line/60 last:border-0 hover:bg-surface-2">
                  <td className="max-w-56 truncate px-5 py-2.5 font-medium text-ink">{c.name}</td>
                  <td className="px-3 py-2.5">
                    <TypeBadge type={c.semantic_type} label={c.semantic_label} />
                  </td>
                  <td className={clsx("tabular px-3 py-2.5 text-right", c.missing_pct > 20 ? "font-medium text-brand-ink" : "text-ink-2")}>
                    {fmtPct(c.missing_pct)}
                  </td>
                  <td className="tabular px-3 py-2.5 text-right text-ink-2">{fmtInt(c.unique)}</td>
                  <td className="max-w-72 truncate px-3 py-2.5 text-xs text-muted">{preview(c, L)}</td>
                  <td className="px-5 py-2.5">
                    <div className="flex items-center gap-2">
                      <Meter value={c.quality.score} />
                      <span className="tabular w-8 text-right text-xs text-ink-2">{Math.round(c.quality.score)}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function preview(c: import("../types").ColumnProfile, L: <T>(fr: T, en: T) => T): string {
  if (c.numeric && c.semantic_type === "numeric") {
    const n = c.numeric;
    return `min ${fmtNum(n.min)} · ${L("méd", "median")} ${fmtNum(n.median)} · max ${fmtNum(n.max)}`;
  }
  if (c.datetime) return `${c.datetime.min.slice(0, 10)} → ${c.datetime.max.slice(0, 10)}`;
  if (c.top) return c.top.values.slice(0, 4).map((v) => String(v.value)).join(", ");
  return "";
}

/** Carte « Expliquer avec l'IA » : explication diffusée en continu. */
export function AIExplainCard() {
  const { currentId, health, setSettingsOpen, profile, askAI } = useApp();
  const { L, lang } = useL();
  const [text, setText] = useState<string>("");
  const [status, setStatus] = useState<"idle" | "loading" | "streaming" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [explainLang, setExplainLang] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!currentId) return;
    setText("");
    setStatus("idle");
    api
      .explanation(currentId)
      .then((r) => {
        if (r.text) {
          setText(r.text);
          setExplainLang(r.lang);
          setStatus("done");
        }
      })
      .catch(() => {});
    return () => abort.current?.abort();
  }, [currentId]);

  const run = async () => {
    if (!currentId) return;
    abort.current?.abort();
    abort.current = new AbortController();
    setText("");
    setError(null);
    setStatus("loading");
    let failed = false;
    await streamPost(
      `/api/datasets/${currentId}/ai/explain`,
      undefined,
      (e) => {
        if (e.type === "text") {
          setStatus("streaming");
          setText((t) => t + e.text);
        } else if (e.type === "error") {
          failed = true;
          setError(e.message);
          setStatus("error");
        }
      },
      abort.current.signal,
    );
    if (!failed) {
      setStatus("done");
      setExplainLang(lang);
    }
  };

  const aiReady = health?.ai_configured;

  return (
    <Card
      className="relative overflow-hidden"
      title={
        <span className="flex items-center gap-2">
          <span className="rounded-lg bg-gradient-to-br from-[#d90f1d] to-[#ff4651] p-1 text-white">
            <Sparkles className="size-3.5" />
          </span>
          {L("Explication par l'IA", "AI explanation")}
        </span>
      }
      subtitle={profile?.summary}
      actions={
        status === "done" && (
          <>
            <Button
              size="sm"
              variant="ghost"
              icon={<Copy className="size-3.5" />}
              onClick={() => {
                void navigator.clipboard.writeText(text);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? L("Copié", "Copied") : L("Copier", "Copy")}
            </Button>
            <Button size="sm" variant="ghost" icon={<RefreshCw className="size-3.5" />} onClick={run}>
              {lang === explainLang ? L("Régénérer", "Regenerate") : L("Générer en français", "Generate in English")}
            </Button>
          </>
        )
      }
    >
      {!aiReady ? (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-line-strong p-5">
          <p className="text-sm text-ink-2">
            {L(
              "Configurez votre clé API Anthropic pour obtenir une explication en langage clair : sens des colonnes, granularité, qualité, constats chiffrés et KPIs recommandés.",
              "Set your Anthropic API key to get a plain-language explanation: column meanings, granularity, quality, key figures and recommended KPIs.",
            )}
          </p>
          <Button variant="primary" icon={<KeyRound className="size-4" />} onClick={() => setSettingsOpen(true)}>
            {L("Configurer l'assistant IA", "Set up the AI assistant")}
          </Button>
        </div>
      ) : status === "idle" ? (
        <div className="flex flex-col items-start gap-4 rounded-2xl bg-gradient-to-br from-brand-soft to-transparent p-5">
          <p className="text-sm text-ink-2">
            {L(
              "L'IA lit le profil complet du jeu de données et vous explique ce qu'il représente, le sens de chaque colonne, les points de qualité à surveiller et les analyses à mener.",
              "The AI reads the full dataset profile and explains what it represents, the meaning of each column, the quality points to watch and the analyses to run.",
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" icon={<Sparkles className="size-4" />} onClick={run}>
              {L("Expliquer ce jeu de données", "Explain this dataset")}
            </Button>
            <Button onClick={() => askAI("")}>{L("Poser une question", "Ask a question")}</Button>
          </div>
        </div>
      ) : (
        <div className="max-h-[560px] overflow-y-auto pr-1">
          {status === "loading" && (
            <div className="flex items-center gap-3 py-6 text-sm text-muted">
              <span className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="size-2 animate-bounce rounded-full bg-brand" style={{ animationDelay: `${i * 120}ms` }} />
                ))}
              </span>
              {L("L'IA analyse votre jeu de données…", "The AI is analysing your dataset…")}
            </div>
          )}
          {text && <Markdown text={text} streaming={status === "streaming"} />}
          {error && (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
              {error}{" "}
              <button className="font-medium underline" onClick={run}>
                {L("Réessayer", "Retry")}
              </button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
