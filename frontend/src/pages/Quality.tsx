import { useMemo, useState } from "react";
import clsx from "clsx";
import { CheckCircle2, Search, Sparkles, Wand2 } from "lucide-react";
import EChart from "../components/EChart";
import { Button, Card, InfoTip, Meter, ScoreRing, Segmented, SeverityBadge, inputCls } from "../components/ui";
import { baseOption, chartTokens } from "../lib/chartTheme";
import { fmtInt, fmtPct } from "../lib/format";
import { useL } from "../i18n";
import { useApp } from "../store";
import type { Severity } from "../types";

const DIMS = [
  { k: "completeness", label: ["Complétude", "Completeness"], q: ["Les données sont-elles toutes renseignées ?", "Is all the data populated?"] },
  { k: "uniqueness", label: ["Unicité", "Uniqueness"], q: ["Y a-t-il des doublons ?", "Are there duplicates?"] },
  { k: "validity", label: ["Validité", "Validity"], q: ["Les valeurs respectent-elles leur format ?", "Do values follow their format?"] },
  { k: "consistency", label: ["Cohérence", "Consistency"], q: ["La saisie est-elle uniforme ?", "Is data entry uniform?"] },
] as const;

export default function Quality() {
  const { profile, showColumn, askAI, theme } = useApp();
  const { L } = useL();
  const q = profile!.quality;
  const [sev, setSev] = useState<Severity | "all">("all");
  const [search, setSearch] = useState("");
  const t = chartTokens(theme);

  const issues = q.issues.filter(
    (i) =>
      (sev === "all" || i.severity === sev) &&
      (!search || `${i.column ?? ""} ${i.message}`.toLowerCase().includes(search.toLowerCase())),
  );

  const ranked = useMemo(() => [...profile!.columns].sort((a, b) => a.quality.score - b.quality.score), [profile]);

  const mm = profile!.missing_matrix;
  const missingOption = useMemo(() => {
    if (!mm.columns.length) return null;
    const b = baseOption(t);
    const data: [number, number, number][] = [];
    mm.rows.forEach((row, ri) => row.forEach((v, ci) => data.push([ci, ri, v])));
    const rowLabels = (mm.row_index ?? mm.rows.map((_, i) => i)).map((i) => `${L("Ligne", "Row")} ${i + 1}`);
    return {
      ...b,
      grid: { left: 8, right: 8, top: 8, bottom: 8, containLabel: true },
      tooltip: {
        ...b.tooltip,
        formatter: (p: { value: [number, number, number] }) =>
          `<b>${mm.columns[p.value[0]]}</b><br/>${rowLabels[p.value[1]]} : ${p.value[2] ? `<b>${L("manquante", "missing")}</b>` : L("renseignée", "populated")}`,
      },
      xAxis: {
        type: "category",
        data: mm.columns,
        ...b.xAxisCommon,
        splitLine: { show: false },
        axisLabel: { ...b.xAxisCommon.axisLabel, rotate: mm.columns.length > 6 ? 35 : 0, interval: 0 },
      },
      yAxis: { type: "category", data: rowLabels, inverse: true, ...b.yAxisCommon, axisLabel: { show: false }, splitLine: { show: false } },
      visualMap: { show: false, min: 0, max: 1, inRange: { color: [t.present, t.missing] } },
      series: [{ type: "heatmap", data, itemStyle: { borderColor: t.surface, borderWidth: 1 }, progressive: 0 }],
    };
  }, [mm, t, L]);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[340px_1fr]">
        <Card title={L("Score global", "Overall score")} info="quality">
          <div className="flex flex-col items-center gap-3 py-2">
            <ScoreRing score={q.score} grade={q.grade} size={160} />
            <p className="text-sm font-semibold text-ink">{L("Qualité", "Quality")} : {q.label.toLowerCase()}</p>
            <div className="flex gap-2">
              {(["high", "medium", "low"] as const).map((s) => (
                <button key={s} onClick={() => setSev(s)} className="flex items-center gap-1.5">
                  <SeverityBadge severity={s} />
                  <span className="text-xs font-semibold text-ink">{q.issue_counts[s]}</span>
                </button>
              ))}
            </div>
            <Button
              className="mt-2 w-full"
              variant="primary"
              icon={<Wand2 className="size-4" />}
              onClick={() =>
                askAI(
                  L(
                    "Propose-moi un plan de nettoyage priorisé pour ce jeu de données : pour chaque problème de qualité important, explique l'impact, la correction recommandée et donne le code (SQL et pandas) pour l'appliquer.",
                    "Give me a prioritised cleaning plan for this dataset: for each important quality issue, explain the impact, the recommended fix and the code (SQL and pandas) to apply it.",
                  ),
                )
              }
            >
              {L("Plan de nettoyage par l'IA", "AI cleaning plan")}
            </Button>
          </div>
        </Card>
        <div className="grid gap-4 sm:grid-cols-2">
          {DIMS.map((d) => {
            const v = q.dimensions[d.k];
            return (
              <div key={d.k} className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                    {L(d.label[0], d.label[1])} <InfoTip k={d.k} />
                  </span>
                  <span className="text-2xl font-semibold text-ink">{v.toFixed(1)}</span>
                </div>
                <p className="mt-0.5 mb-3 text-xs text-muted">{L(d.q[0], d.q[1])}</p>
                <Meter value={v} />
              </div>
            );
          })}
        </div>
      </div>

      <Card
        title={`${L("Problèmes détectés", "Detected issues")} (${issues.length})`}
        subtitle={L("Triés par sévérité puis par nombre de lignes touchées", "Sorted by severity, then by affected rows")}
        actions={
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted" />
              <input className={clsx(inputCls, "w-56 pl-9")} placeholder={L("Filtrer…", "Filter…")} value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Segmented
              size="sm"
              value={sev}
              onChange={setSev}
              options={[
                { value: "all", label: L("Tous", "All") },
                { value: "high", label: L("Haute", "High") },
                { value: "medium", label: L("Moyenne", "Medium") },
                { value: "low", label: L("Basse", "Low") },
              ]}
            />
          </>
        }
      >
        {issues.length === 0 ? (
          <p className="flex items-center gap-2 py-8 text-sm text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="size-4" /> {L("Aucun problème pour ce filtre.", "No issue for this filter.")}
          </p>
        ) : (
          <div className="-mx-5 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="px-5 py-2 font-medium">{L("Sévérité", "Severity")}</th>
                  <th className="px-3 py-2 font-medium">{L("Colonne", "Column")}</th>
                  <th className="px-3 py-2 font-medium">{L("Problème", "Issue")}</th>
                  <th className="px-3 py-2 text-right font-medium">{L("Lignes", "Rows")}</th>
                  <th className="px-5 py-2 font-medium">{L("Recommandation", "Recommendation")}</th>
                </tr>
              </thead>
              <tbody>
                {issues.map((i, k) => (
                  <tr key={k} className="border-b border-line/60 align-top last:border-0">
                    <td className="px-5 py-3">
                      <SeverityBadge severity={i.severity} />
                    </td>
                    <td className="px-3 py-3">
                      {i.column ? (
                        <button onClick={() => showColumn(i.column!)} className="font-medium text-ink hover:text-brand hover:underline">
                          {i.column}
                        </button>
                      ) : (
                        <span className="text-muted italic">{L("Jeu entier", "Whole dataset")}</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-ink-2">{i.message}</td>
                    <td className="tabular px-3 py-3 text-right whitespace-nowrap text-ink-2">
                      {i.count ? (
                        <>
                          {fmtInt(i.count)}
                          <span className="block text-[11px] text-muted">{fmtPct(i.pct)}</span>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="max-w-md px-5 py-3 text-xs leading-relaxed text-ink-2">{i.recommendation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card
          title={L("Carte des valeurs manquantes", "Missing values map")}
          subtitle={missingOption ? L(`Échantillon de ${mm.rows.length} lignes réparties sur le jeu · rouge = valeur manquante`, `Sample of ${mm.rows.length} rows spread across the dataset · red = missing value`) : undefined}
        >
          {missingOption ? (
            <EChart option={missingOption} height={340} />
          ) : (
            <p className="flex items-center gap-2 py-8 text-sm text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="size-4" /> {L("Aucune valeur manquante.", "No missing values.")}
            </p>
          )}
        </Card>
        <Card title={L("Classement des colonnes", "Column ranking")} subtitle={L("De la moins fiable à la plus fiable", "From least to most reliable")}>
          <div className="max-h-[360px] space-y-1 overflow-y-auto pr-1">
            {ranked.map((c) => (
              <button key={c.name} onClick={() => showColumn(c.name)} className="grid w-full grid-cols-[1fr_110px_36px] items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-surface-2">
                <span className="truncate text-sm text-ink">{c.name}</span>
                <Meter value={c.quality.score} />
                <span className="tabular text-right text-xs font-medium text-ink-2">{Math.round(c.quality.score)}</span>
              </button>
            ))}
          </div>
          <Button
            size="sm"
            variant="ghost"
            className="mt-3"
            icon={<Sparkles className="size-3.5" />}
            onClick={() =>
              askAI(
                L(
                  "Quelles règles de qualité (contrôles automatiques) devrais-je mettre en place sur ces données pour un pipeline de production ? Donne-les sous forme de tableau : colonne, règle, seuil, sévérité.",
                  "Which data quality rules (automated checks) should I put in place on this data for a production pipeline? Give them as a table: column, rule, threshold, severity.",
                ),
              )
            }
          >
            {L("Suggérer des règles de contrôle qualité", "Suggest data quality rules")}
          </Button>
        </Card>
      </div>
    </div>
  );
}
