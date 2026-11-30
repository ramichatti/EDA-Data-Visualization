import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { Search, Sparkles } from "lucide-react";
import EChart from "../components/EChart";
import { Button, Card, InfoTip, Meter, SeverityBadge, TypeBadge, inputCls } from "../components/ui";
import { baseOption, chartTokens, type ChartTokens } from "../lib/chartTheme";
import { fmtBytes, fmtInt, fmtNum, fmtPct, fmtValue } from "../lib/format";
import { useL } from "../i18n";
import { useApp } from "../store";
import type { ColumnProfile, SemanticType } from "../types";

export default function Columns() {
  const { profile, focusColumn } = useApp();
  const { L } = useL();
  const cols = profile!.columns;
  const [selected, setSelected] = useState<string>(focusColumn ?? cols[0]?.name);
  const [filter, setFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState<SemanticType | "all">("all");

  useEffect(() => {
    if (focusColumn) setSelected(focusColumn);
  }, [focusColumn]);

  const list = cols.filter(
    (c) => c.name.toLowerCase().includes(filter.toLowerCase()) && (typeFilter === "all" || c.semantic_type === typeFilter),
  );
  const col = cols.find((c) => c.name === selected) ?? cols[0];
  const types = Array.from(new Set(cols.map((c) => c.semantic_type)));

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
      <Card bodyClassName="px-3 pb-3 pt-3" className="lg:sticky lg:top-0 lg:self-start">
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted" />
          <input className={clsx(inputCls, "pl-9")} placeholder={L("Rechercher une colonne…", "Search a column…")} value={filter} onChange={(e) => setFilter(e.target.value)} />
        </div>
        <div className="mb-2 flex flex-wrap gap-1">
          <button
            onClick={() => setTypeFilter("all")}
            className={clsx("rounded-md px-2 py-0.5 text-[11px]", typeFilter === "all" ? "bg-brand text-white" : "bg-surface-2 text-ink-2")}
          >
            {L("Toutes", "All")} ({cols.length})
          </button>
          {types.map((t) => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={clsx("rounded-md px-2 py-0.5 text-[11px]", typeFilter === t ? "bg-brand text-white" : "bg-surface-2 text-ink-2")}
            >
              {profile!.overview.type_labels[t]}
            </button>
          ))}
        </div>
        <ul className="max-h-[calc(100vh-280px)] space-y-0.5 overflow-y-auto">
          {list.map((c) => (
            <li key={c.name}>
              <button
                onClick={() => setSelected(c.name)}
                className={clsx(
                  "flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left",
                  c.name === col?.name ? "bg-brand-soft" : "hover:bg-surface-2",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className={clsx("block truncate text-sm", c.name === col?.name ? "font-semibold text-ink" : "text-ink-2")}>{c.name}</span>
                  <span className="text-[10px] text-muted">
                    {c.semantic_label} · {fmtPct(c.missing_pct, 0)} {L("vides", "empty")}
                  </span>
                </span>
                {c.quality.issues > 0 && (
                  <span className="rounded-full bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                    {c.quality.issues}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </Card>
      {col && <ColumnDetail key={col.name} c={col} />}
    </div>
  );
}

function StatCell({ label, value, info }: { label: string; value: string; info?: string }) {
  return (
    <div className="rounded-xl bg-surface-2 px-3 py-2.5">
      <div className="flex items-center gap-1 text-[11px] text-muted">
        {label}
        {info && <InfoTip k={info} />}
      </div>
      <div className="tabular mt-0.5 truncate text-sm font-semibold text-ink" title={value}>
        {value}
      </div>
    </div>
  );
}

function ColumnDetail({ c }: { c: ColumnProfile }) {
  const { profile, theme, askAI } = useApp();
  const { L } = useL();
  const t = chartTokens(theme);
  const issues = profile!.quality.issues.filter((i) => i.column === c.name);
  const n = c.numeric;

  return (
    <div className="min-w-0 space-y-6">
      <Card>
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-xl font-semibold text-ink">{c.name}</h2>
              <TypeBadge type={c.semantic_type} label={c.semantic_label} />
              {c.stored_as_text && (
                <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                  {L("stocké en texte", "stored as text")}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-muted">
              {L("Type technique", "Technical type")} : <code>{c.dtype}</code> · {L("Mémoire", "Memory")} : {fmtBytes(c.memory)}
              {Object.keys(c.patterns).length > 0 &&
                ` · ${L("Motif détecté", "Detected pattern")} : ${Object.entries(c.patterns)
                  .map(([k, v]) => `${k === "email" ? "e-mail" : k === "phone" ? L("téléphone", "phone") : k} (${v} %)`)
                  .join(", ")}`}
            </p>
          </div>
          <div className="w-44">
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-muted">{L("Qualité de la colonne", "Column quality")}</span>
              <span className="font-semibold text-ink">{Math.round(c.quality.score)}</span>
            </div>
            <Meter value={c.quality.score} />
          </div>
          <Button
            variant="primary"
            icon={<Sparkles className="size-4" />}
            onClick={() =>
              askAI(
                L(
                  `Explique-moi la colonne \`${c.name}\` : sa signification probable, sa distribution, ses problèmes de qualité et comment l'utiliser dans une analyse ou un tableau de bord.`,
                  `Explain the column \`${c.name}\`: its likely meaning, its distribution, its quality issues and how to use it in an analysis or a dashboard.`,
                ),
              )
            }
          >
            {L("Expliquer avec l'IA", "Explain with AI")}
          </Button>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-6">
          <StatCell label={L("Valeurs renseignées", "Populated values")} value={fmtInt(c.count)} />
          <StatCell label={L("Manquantes", "Missing")} value={`${fmtInt(c.missing)} (${fmtPct(c.missing_pct)})`} info="missing" />
          <StatCell label={L("Valeurs distinctes", "Distinct values")} value={`${fmtInt(c.unique)} (${fmtPct(c.unique_pct, 0)})`} info="cardinality" />
          {(c.empty_strings > 0 || c.placeholders > 0) && (
            <StatCell label={L("Vides déguisées", "Disguised blanks")} value={fmtInt(c.empty_strings + c.placeholders)} />
          )}
          {n && (
            <>
              <StatCell label={L("Moyenne", "Mean")} value={fmtNum(n.mean)} info="mean" />
              <StatCell label={L("Médiane", "Median")} value={fmtNum(n.median)} info="median" />
              <StatCell label={L("Écart-type", "Std. dev.")} value={fmtNum(n.std)} info="std" />
              <StatCell label="Minimum" value={fmtNum(n.min)} />
              <StatCell label="Maximum" value={fmtNum(n.max)} />
              <StatCell label="Q1 · Q3" value={`${fmtNum(n.q1)} · ${fmtNum(n.q3)}`} info="iqr" />
              <StatCell label={L("Somme", "Sum")} value={fmtNum(n.sum)} />
              <StatCell label={L("Asymétrie", "Skewness")} value={fmtNum(n.skew)} info="skew" />
              <StatCell label={L("Aplatissement", "Kurtosis")} value={fmtNum(n.kurtosis)} info="kurtosis" />
              <StatCell label={L("Zéros · Négatifs", "Zeros · Negatives")} value={`${fmtInt(n.zeros)} · ${fmtInt(n.negatives)}`} />
              <StatCell label={L("Aberrantes (IQR)", "Outliers (IQR)")} value={`${fmtInt(n.outliers)} (${fmtPct(n.outliers_pct)})`} info="outliers" />
            </>
          )}
          {c.datetime && (
            <>
              <StatCell label={L("Première date", "First date")} value={c.datetime.min.replace("T", " ").slice(0, 19)} />
              <StatCell label={L("Dernière date", "Last date")} value={c.datetime.max.replace("T", " ").slice(0, 19)} />
              <StatCell label={L("Étendue", "Span")} value={`${fmtInt(c.datetime.span_days)} ${L("jours", "days")}`} />
              <StatCell label={L("Dates futures", "Future dates")} value={fmtInt(c.datetime.future)} />
            </>
          )}
          {c.text && (
            <>
              <StatCell label={L("Longueur moyenne", "Mean length")} value={`${fmtNum(c.text.mean_length, 1)} ${L("car.", "chars")}`} />
              <StatCell label={L("Longueur min · max", "Min · max length")} value={`${c.text.min_length} · ${c.text.max_length}`} />
            </>
          )}
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        {n && <HistogramCard c={c} t={t} />}
        {n && c.semantic_type === "numeric" && <BoxCard c={c} t={t} />}
        {c.datetime && <TimelineCard c={c} t={t} />}
        {c.datetime && <WeekdayCard c={c} t={t} />}
        {c.top && c.top.values.length > 0 && !(n && c.top.values.length > 12) && <TopValuesCard c={c} t={t} />}
      </div>

      {(issues.length > 0 || c.variants) && (
        <Card title={L("Problèmes de qualité", "Quality issues")} subtitle={L(`${issues.length} problème(s) détecté(s) sur cette colonne`, `${issues.length} issue(s) detected on this column`)}>
          <ul className="space-y-2">
            {issues.map((i, k) => (
              <li key={k} className="rounded-xl border border-line p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge severity={i.severity} />
                  <span className="text-sm font-medium text-ink">{i.message}</span>
                </div>
                <p className="mt-1 text-xs text-ink-2">💡 {i.recommendation}</p>
              </li>
            ))}
          </ul>
          {c.variants && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-semibold text-ink-2">{L("Catégories écrites de plusieurs façons", "Categories written in several ways")}</p>
              <div className="flex flex-wrap gap-2">
                {c.variants.map((v) => (
                  <div key={v.normalized} className="rounded-xl border border-line px-2.5 py-1.5 text-xs">
                    {v.variants.map((x, i) => (
                      <span key={i}>
                        {i > 0 && <span className="mx-1 text-muted">≈</span>}
                        <code className="rounded bg-surface-2 px-1 whitespace-pre">{JSON.stringify(x).slice(1, -1)}</code>
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function HistogramCard({ c, t }: { c: ColumnProfile; t: ChartTokens }) {
  const { L } = useL();
  const h = c.numeric!.histogram;
  const option = useMemo(() => {
    const b = baseOption(t);
    let cats: string[];
    if (h.type === "discrete") cats = h.labels.map((l) => fmtNum(l));
    else cats = h.counts.map((_, i) => `${fmtNum(h.edges[i])} – ${fmtNum(h.edges[i + 1])}`);
    return {
      ...b,
      grid: { ...b.grid, top: 12 },
      tooltip: { ...b.tooltip, trigger: "axis", axisPointer: { type: "shadow" } },
      xAxis: { type: "category", data: cats, ...b.xAxisCommon, splitLine: { show: false }, axisLabel: { ...b.xAxisCommon.axisLabel, hideOverlap: true } },
      yAxis: { type: "value", name: L("Effectif", "Count"), ...b.yAxisCommon },
      series: [
        {
          type: "bar",
          name: L("Effectif", "Count"),
          data: h.counts,
          barCategoryGap: h.type === "discrete" ? "30%" : "6%",
          itemStyle: { color: t.series[0], borderRadius: [4, 4, 0, 0] },
          emphasis: { itemStyle: { color: t.sequential[5] } },
        },
      ],
    };
  }, [h, t, L]);
  return (
    <Card
      title="Distribution"
      subtitle={
        h.type === "continuous" && h.clipped > 0
          ? L(`Vue sur 1 % – 99 % (${fmtInt(h.clipped)} valeurs extrêmes hors cadre)`, `1%–99% view (${fmtInt(h.clipped)} extreme values off-frame)`)
          : L("Nombre de valeurs par intervalle", "Number of values per bin")
      }
    >
      <EChart option={option} height={260} />
    </Card>
  );
}

function BoxCard({ c, t }: { c: ColumnProfile; t: ChartTokens }) {
  const { L } = useL();
  const n = c.numeric!;
  const option = useMemo(() => {
    const b = baseOption(t);
    const outliers = n.outlier_sample.map((v) => [v, 0]);
    return {
      ...b,
      grid: { ...b.grid, top: 16, bottom: 12 },
      tooltip: { ...b.tooltip, trigger: "item" },
      xAxis: { type: "value", scale: true, ...b.xAxisCommon },
      yAxis: { type: "category", data: [c.name], ...b.yAxisCommon, axisLabel: { show: false }, splitLine: { show: false } },
      series: [
        {
          type: "boxplot",
          name: c.name,
          data: [[n.box.min, n.box.q1, n.box.median, n.box.q3, n.box.max]],
          boxWidth: [24, 40],
          itemStyle: { color: t.sequential[0], borderColor: t.series[0], borderWidth: 2 },
          tooltip: {
            formatter: () =>
              `<b>${c.name}</b><br/>${L("Moustache haute", "Upper whisker")} : ${fmtNum(n.box.max)}<br/>Q3 : ${fmtNum(n.box.q3)}<br/>${L("Médiane", "Median")} : ${fmtNum(n.box.median)}<br/>Q1 : ${fmtNum(n.box.q1)}<br/>${L("Moustache basse", "Lower whisker")} : ${fmtNum(n.box.min)}`,
          },
        },
        {
          type: "scatter",
          name: L("Valeurs aberrantes", "Outliers"),
          data: outliers,
          symbolSize: 8,
          itemStyle: { color: t.series[1], borderColor: t.surface, borderWidth: 2 },
          tooltip: { formatter: (p: { value: number[] }) => `${L("Valeur aberrante", "Outlier")} : <b>${fmtNum(p.value[0])}</b>` },
        },
      ],
    };
  }, [c.name, n, t, L]);
  return (
    <Card title={L("Boîte à moustaches", "Box plot")} info="outliers" subtitle={`${fmtInt(n.outliers)} ${L("valeur(s) hors de", "value(s) outside")} [${fmtNum(n.outlier_bounds[0])} ; ${fmtNum(n.outlier_bounds[1])}]`}>
      <EChart option={option} height={170} />
      <p className="mt-2 text-xs text-muted">
        {L(
          "La boîte contient 50 % des valeurs (de Q1 à Q3), le trait central est la médiane. Les points orange sont des valeurs aberrantes (échantillon).",
          "The box holds 50% of values (Q1 to Q3); the middle line is the median. Orange dots are outliers (sample).",
        )}
      </p>
    </Card>
  );
}

function TopValuesCard({ c, t }: { c: ColumnProfile; t: ChartTokens }) {
  const { L } = useL();
  const top = c.top!;
  const option = useMemo(() => {
    const b = baseOption(t);
    const vals = [...top.values].reverse();
    return {
      ...b,
      grid: { ...b.grid, top: 8, right: 60 },
      tooltip: {
        ...b.tooltip,
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (ps: { dataIndex: number }[]) => {
          const v = vals[ps[0].dataIndex];
          return `<b>${fmtValue(v.value)}</b><br/>${fmtInt(v.count)} ${L("occurrences", "occurrences")} · ${fmtPct(v.pct)}`;
        },
      },
      xAxis: { type: "value", ...b.xAxisCommon },
      yAxis: {
        type: "category",
        data: vals.map((v) => {
          const s = fmtValue(v.value);
          return s.length > 28 ? s.slice(0, 27) + "…" : s;
        }),
        ...b.yAxisCommon,
        splitLine: { show: false },
      },
      series: [
        {
          type: "bar",
          name: L("Occurrences", "Occurrences"),
          data: vals.map((v) => v.count),
          barMaxWidth: 18,
          itemStyle: { color: t.series[0], borderRadius: [0, 4, 4, 0] },
          label: { show: true, position: "right", color: t.ink2, fontSize: 11, formatter: (p: { dataIndex: number }) => fmtPct(vals[p.dataIndex].pct, 0) },
        },
      ],
    };
  }, [top, t, L]);
  return (
    <Card
      title={L("Valeurs les plus fréquentes", "Most frequent values")}
      subtitle={
        top.others > 0
          ? L(`Top ${top.values.length} · ${fmtInt(top.others)} autres occurrences non affichées`, `Top ${top.values.length} · ${fmtInt(top.others)} other occurrences not shown`)
          : L(`${top.values.length} valeur(s)`, `${top.values.length} value(s)`)
      }
    >
      <EChart option={option} height={Math.max(160, top.values.length * 26 + 30)} />
    </Card>
  );
}

function TimelineCard({ c, t }: { c: ColumnProfile; t: ChartTokens }) {
  const { L } = useL();
  const tl = c.datetime!.timeline;
  const option = useMemo(() => {
    const b = baseOption(t);
    return {
      ...b,
      grid: { ...b.grid, top: 12 },
      tooltip: { ...b.tooltip, trigger: "axis" },
      xAxis: { type: "category", data: tl.labels, ...b.xAxisCommon, splitLine: { show: false }, boundaryGap: false },
      yAxis: { type: "value", ...b.yAxisCommon },
      series: [
        {
          type: "line",
          name: L("Enregistrements", "Records"),
          data: tl.counts,
          showSymbol: false,
          lineStyle: { width: 2, color: t.series[0] },
          itemStyle: { color: t.series[0] },
          areaStyle: { color: t.series[0], opacity: 0.08 },
        },
      ],
    };
  }, [tl, t, L]);
  return (
    <Card title={L("Évolution dans le temps", "Trend over time")} subtitle={L(`Nombre d'enregistrements par ${tl.granularity}`, `Records per ${tl.granularity}`)}>
      <EChart option={option} height={240} />
    </Card>
  );
}

function WeekdayCard({ c, t }: { c: ColumnProfile; t: ChartTokens }) {
  const { L } = useL();
  const wd = c.datetime!.weekday;
  const option = useMemo(() => {
    const b = baseOption(t);
    return {
      ...b,
      grid: { ...b.grid, top: 12 },
      tooltip: { ...b.tooltip, trigger: "axis", axisPointer: { type: "shadow" } },
      xAxis: { type: "category", data: L(["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"], ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]), ...b.xAxisCommon, splitLine: { show: false } },
      yAxis: { type: "value", ...b.yAxisCommon },
      series: [{ type: "bar", name: L("Enregistrements", "Records"), data: wd, barMaxWidth: 28, itemStyle: { color: t.series[0], borderRadius: [4, 4, 0, 0] } }],
    };
  }, [wd, t, L]);
  return (
    <Card title={L("Répartition par jour de la semaine", "Breakdown by weekday")}>
      <EChart option={option} height={240} />
    </Card>
  );
}
