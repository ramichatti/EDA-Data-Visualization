import { useEffect, useMemo, useState, type ReactNode } from "react";
import clsx from "clsx";
import { BarChart3, BoxSelect, ChartLine, ChartPie, ChartScatter, Image as ImageIcon, Sparkles, Table2, TrendingUp } from "lucide-react";
import { api, type ChartData } from "../api";
import EChart from "../components/EChart";
import { Button, Card, Field, Segmented, Spinner, inputCls } from "../components/ui";
import { baseOption, chartTokens, type ChartTokens } from "../lib/chartTheme";
import { fmtInt, fmtNum } from "../lib/format";
import { useL } from "../i18n";
import { useApp } from "../store";

type Tr = <T>(fr: T, en: T) => T;
import type { ColumnProfile } from "../types";

type Kind = "bar" | "histogram" | "line" | "scatter" | "box" | "pie";
interface Spec {
  type: Kind;
  x?: string;
  y?: string;
  group?: string;
  agg: string;
  bins?: number;
}

const kinds = (L: Tr): { value: Kind; label: string; icon: ReactNode; help: string }[] => [
  { value: "bar", label: L("Barres", "Bars"), icon: <BarChart3 className="size-4" />, help: L("Comparer des catégories", "Compare categories") },
  { value: "histogram", label: L("Histogramme", "Histogram"), icon: <TrendingUp className="size-4" />, help: L("Distribution d'une mesure", "Distribution of a measure") },
  { value: "line", label: L("Courbe", "Line"), icon: <ChartLine className="size-4" />, help: L("Évolution dans le temps", "Trend over time") },
  { value: "scatter", label: L("Nuage de points", "Scatter"), icon: <ChartScatter className="size-4" />, help: L("Relation entre deux mesures", "Relationship between two measures") },
  { value: "box", label: L("Boîte à moustaches", "Box plot"), icon: <BoxSelect className="size-4" />, help: L("Dispersion par catégorie", "Spread by category") },
  { value: "pie", label: L("Secteurs", "Pie"), icon: <ChartPie className="size-4" />, help: L("Part d'un total (≤ 8 parts)", "Share of a total (≤ 8 slices)") },
];

const aggs = (L: Tr) => [
  { value: "count", label: L("Nombre de lignes", "Row count") },
  { value: "sum", label: L("Somme", "Sum") },
  { value: "mean", label: L("Moyenne", "Mean") },
  { value: "median", label: L("Médiane", "Median") },
  { value: "min", label: "Minimum" },
  { value: "max", label: "Maximum" },
  { value: "nunique", label: L("Valeurs distinctes", "Distinct values") },
];

function suggestions(cols: ColumnProfile[], L: Tr): { label: string; spec: Spec }[] {
  const num = cols.filter((c) => c.semantic_type === "numeric");
  const cat = cols.filter((c) => (c.semantic_type === "categorical" || c.semantic_type === "boolean") && c.unique <= 50);
  const dt = cols.filter((c) => c.semantic_type === "datetime");
  const out: { label: string; spec: Spec }[] = [];
  if (cat[0] && num[0]) out.push({ label: L(`${num[0].name} total par ${cat[0].name}`, `Total ${num[0].name} by ${cat[0].name}`), spec: { type: "bar", x: cat[0].name, y: num[0].name, agg: "sum" } });
  if (dt[0]) out.push({ label: L(`Évolution du nombre de lignes (${dt[0].name})`, `Row count over time (${dt[0].name})`), spec: { type: "line", x: dt[0].name, agg: "count" } });
  if (dt[0] && num[0]) out.push({ label: L(`${num[0].name} dans le temps`, `${num[0].name} over time`), spec: { type: "line", x: dt[0].name, y: num[0].name, agg: "sum" } });
  if (num[0]) out.push({ label: L(`Distribution de ${num[0].name}`, `Distribution of ${num[0].name}`), spec: { type: "histogram", x: num[0].name, agg: "count", bins: 30 } });
  if (num.length >= 2) out.push({ label: `${num[0].name} × ${num[1].name}`, spec: { type: "scatter", x: num[0].name, y: num[1].name, agg: "count" } });
  if (cat[0] && num[0]) out.push({ label: L(`${num[0].name} par ${cat[0].name} (dispersion)`, `${num[0].name} by ${cat[0].name} (spread)`), spec: { type: "box", x: cat[0].name, y: num[0].name, agg: "count" } });
  if (cat[1]) out.push({ label: L(`Répartition par ${cat[1].name}`, `Breakdown by ${cat[1].name}`), spec: { type: "pie", x: cat[1].name, agg: "count" } });
  return out.slice(0, 6);
}

export default function Visualize() {
  const { profile, currentId, theme, askAI } = useApp();
  const { L } = useL();
  const KINDS = kinds(L);
  const AGGS = aggs(L);
  const cols = profile!.columns;
  const sugg = useMemo(() => suggestions(cols, L), [cols, L]);
  const [spec, setSpec] = useState<Spec>(sugg[0]?.spec ?? { type: "bar", x: cols[0]?.name, agg: "count" });
  const [data, setData] = useState<ChartData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<"chart" | "table">("chart");
  const t = chartTokens(theme);

  const numCols = cols.filter((c) => c.semantic_type === "numeric" || c.semantic_type === "boolean");
  // Catégories d'abord (les identifiants et textes libres en dernier : rarement utiles en axe)
  const catOrder = ["categorical", "boolean", "constant", "text", "identifier"];
  const catCols = cols
    .filter((c) => catOrder.includes(c.semantic_type))
    .sort((a, b) => catOrder.indexOf(a.semantic_type) - catOrder.indexOf(b.semantic_type));
  const dtCols = cols.filter((c) => c.semantic_type === "datetime");

  const xOptions =
    spec.type === "histogram" || spec.type === "scatter"
      ? numCols
      : spec.type === "line"
        ? [...dtCols, ...numCols]
        : catCols.length
          ? [...catCols, ...numCols.filter((c) => c.unique <= 50)]
          : cols;
  const needsY = spec.type === "scatter" || spec.type === "box" || ((spec.type === "bar" || spec.type === "line" || spec.type === "pie") && spec.agg !== "count");
  const groupAllowed = spec.type === "bar" || spec.type === "line" || spec.type === "scatter";

  useEffect(() => {
    if (!currentId) return;
    if (!spec.x && spec.type !== "box") return;
    if (needsY && !spec.y) return;
    setLoading(true);
    setError(null);
    const id = setTimeout(() => {
      api
        .chart(currentId, { ...spec, top: 25 })
        .then(setData)
        .catch((e) => {
          setError((e as Error).message);
          setData(null);
        })
        .finally(() => setLoading(false));
    }, 150);
    return () => clearTimeout(id);
  }, [currentId, spec, needsY]);

  const option = useMemo(() => (data ? buildOption(data, t, spec, L) : null), [data, t, spec, L]);
  const update = (patch: Partial<Spec>) => setSpec((s) => ({ ...s, ...patch }));

  const changeType = (k: Kind) => {
    const next: Spec = { ...spec, type: k, group: undefined };
    if (k === "histogram" || k === "scatter") {
      next.x = numCols.find((c) => c.name === spec.x)?.name ?? numCols[0]?.name;
      if (k === "scatter") next.y = numCols.find((c) => c.name !== next.x)?.name;
    }
    if (k === "line") next.x = dtCols[0]?.name ?? numCols[0]?.name;
    if (k === "bar" || k === "pie" || k === "box") next.x = catCols.find((c) => c.unique <= 50)?.name ?? catCols[0]?.name;
    if (k === "box") next.y = numCols[0]?.name;
    if (k === "pie" && !["count", "sum"].includes(next.agg)) next.agg = "count";
    setSpec(next);
  };

  return (
    <div className="space-y-6">
      <Card bodyClassName="py-4">
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <button
              key={k.value}
              onClick={() => changeType(k.value)}
              title={k.help}
              className={clsx(
                "flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition-colors",
                spec.type === k.value ? "border-brand bg-brand-soft font-medium text-brand-ink" : "border-line text-ink-2 hover:border-line-strong",
              )}
            >
              {k.icon}
              {k.label}
            </button>
          ))}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {spec.type !== "box" && (
            <Field
              label={
                spec.type === "histogram"
                  ? L("Mesure", "Measure")
                  : spec.type === "line"
                    ? L("Axe X (date ou nombre)", "X axis (date or number)")
                    : spec.type === "scatter"
                      ? L("Axe X", "X axis")
                      : L("Catégorie (axe X)", "Category (X axis)")
              }
            >
              <select className={inputCls} value={spec.x ?? ""} onChange={(e) => update({ x: e.target.value })}>
                {xOptions.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {spec.type === "box" && (
            <Field label={L("Grouper par (catégorie)", "Group by (category)")}>
              <select className={inputCls} value={spec.x ?? ""} onChange={(e) => update({ x: e.target.value || undefined })}>
                <option value="">{L("— Aucun —", "— None —")}</option>
                {catCols.map((c) => (
                  <option key={c.name}>{c.name}</option>
                ))}
              </select>
            </Field>
          )}
          {(spec.type === "bar" || spec.type === "line" || spec.type === "pie") && (
            <Field label={L("Calcul", "Aggregation")}>
              <select className={inputCls} value={spec.agg} onChange={(e) => update({ agg: e.target.value, y: e.target.value === "count" ? undefined : (spec.y ?? numCols[0]?.name) })}>
                {AGGS.filter((a) => spec.type !== "pie" || ["count", "sum"].includes(a.value)).map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {needsY && (
            <Field label={spec.type === "scatter" ? L("Axe Y", "Y axis") : L("Mesure", "Measure")}>
              <select className={inputCls} value={spec.y ?? ""} onChange={(e) => update({ y: e.target.value })}>
                {numCols.map((c) => (
                  <option key={c.name}>{c.name}</option>
                ))}
              </select>
            </Field>
          )}
          {groupAllowed && (
            <Field label={L("Couleur / groupe (optionnel)", "Colour / group (optional)")}>
              <select className={inputCls} value={spec.group ?? ""} onChange={(e) => update({ group: e.target.value || undefined })}>
                <option value="">{L("— Aucun —", "— None —")}</option>
                {catCols
                  .filter((c) => c.unique <= 50 && c.name !== spec.x)
                  .map((c) => (
                    <option key={c.name}>{c.name}</option>
                  ))}
              </select>
            </Field>
          )}
          {spec.type === "histogram" && (
            <Field label={`${L("Nombre d'intervalles", "Number of bins")} : ${spec.bins ?? 30}`}>
              <input type="range" min={5} max={100} value={spec.bins ?? 30} onChange={(e) => update({ bins: Number(e.target.value) })} className="mt-2 w-full accent-[var(--brand)]" />
            </Field>
          )}
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[1fr_300px]">
        <Card
          title={chartTitle(spec, L)}
          subtitle={subtitle(data, L)}
          actions={
            <Segmented
              size="sm"
              value={view}
              onChange={setView}
              options={[
                { value: "chart", label: <><ImageIcon className="size-3.5" /> {L("Graphique", "Chart")}</> },
                { value: "table", label: <><Table2 className="size-3.5" /> {L("Tableau", "Table")}</> },
              ]}
            />
          }
        >
          <div className={clsx("transition-opacity", loading && data && "opacity-50")}>
            {error ? (
              <p className="py-16 text-center text-sm text-brand-ink">{error}</p>
            ) : !option ? (
              <Spinner />
            ) : view === "chart" ? (
              <EChart option={option} height={440} />
            ) : (
              <DataTableView data={data!} L={L} />
            )}
          </div>
        </Card>
        <div className="space-y-6">
          <Card title={L("Graphiques suggérés", "Suggested charts")} subtitle={L("Selon les types de vos colonnes", "Based on your column types")}>
            <ul className="space-y-1.5">
              {sugg.map((s) => (
                <li key={s.label}>
                  <button onClick={() => setSpec(s.spec)} className="flex w-full items-center gap-2 rounded-xl border border-line px-3 py-2 text-left text-xs text-ink-2 hover:border-brand hover:bg-brand-soft">
                    <span className="text-brand">{KINDS.find((k) => k.value === s.spec.type)?.icon}</span>
                    <span className="min-w-0 truncate">{s.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <Card title={L("Besoin d'idées ?", "Need ideas?")}>
            <p className="mb-3 text-xs text-muted">
              {L(
                "L'IA peut proposer les visualisations les plus parlantes pour votre jeu de données et un tableau de bord type.",
                "The AI can suggest the most telling visualisations for your dataset and a sample dashboard.",
              )}
            </p>
            <Button
              size="sm"
              variant="primary"
              icon={<Sparkles className="size-3.5" />}
              onClick={() =>
                askAI(
                  L(
                    "Quelles visualisations et quel tableau de bord (KPIs, graphiques, filtres) recommandes-tu pour ce jeu de données ? Justifie chaque choix et précise les colonnes à utiliser.",
                    "Which visualisations and which dashboard (KPIs, charts, filters) do you recommend for this dataset? Justify each choice and name the columns to use.",
                  ),
                )
              }
            >
              {L("Suggérer un tableau de bord", "Suggest a dashboard")}
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}

function chartTitle(s: Spec, L: Tr): string {
  const agg = aggs(L).find((a) => a.value === s.agg)?.label.toLowerCase();
  switch (s.type) {
    case "histogram":
      return L(`Distribution de ${s.x}`, `Distribution of ${s.x}`);
    case "scatter":
      return L(`${s.y} en fonction de ${s.x}`, `${s.y} vs ${s.x}`);
    case "box":
      return s.x ? L(`Dispersion de ${s.y} par ${s.x}`, `Spread of ${s.y} by ${s.x}`) : L(`Dispersion de ${s.y}`, `Spread of ${s.y}`);
    default:
      return s.agg === "count"
        ? L(`Nombre de lignes par ${s.x}`, `Row count by ${s.x}`)
        : L(`${agg} de ${s.y} par ${s.x}`, `${agg} of ${s.y} by ${s.x}`).replace(/^./, (c) => c.toUpperCase());
  }
}

function subtitle(d: ChartData | null, L: Tr): string | undefined {
  if (!d) return undefined;
  const parts: string[] = [];
  if (d.type === "scatter") {
    parts.push(`${fmtInt(d.total)} points`);
    if (d.sampled) parts.push(L("échantillon de 3 000 affiché", "3,000-point sample shown"));
    if (d.correlation !== null && d.correlation !== undefined) parts.push(`r = ${fmtNum(d.correlation, 3)}`);
  }
  if (d.truncated) parts.push(L(`${fmtInt(d.truncated)} catégories moins fréquentes masquées`, `${fmtInt(d.truncated)} less frequent categories hidden`));
  if (d.freq)
    parts.push(
      L(
        `regroupement par ${({ D: "jour", W: "semaine", M: "mois", Y: "année" } as Record<string, string>)[d.freq] ?? d.freq}`,
        `grouped by ${({ D: "day", W: "week", M: "month", Y: "year" } as Record<string, string>)[d.freq] ?? d.freq}`,
      ),
    );
  return parts.join(" · ") || undefined;
}

function buildOption(d: ChartData, t: ChartTokens, spec: Spec, L: Tr) {
  const nameOf = (n: string) => (n === "count" ? L("Nombre", "Count") : n);
  const b = baseOption(t);
  const multi = (d.series?.length ?? 0) > 1;
  const legend = multi ? { ...b.legend, type: "scroll" } : { show: false };
  const grid = { ...b.grid, top: multi ? 36 : 16 };
  const xName = { name: d.x, nameLocation: "middle", nameGap: 30 };

  if (d.type === "histogram") {
    const cats = (d.counts ?? []).map((_, i) => `${fmtNum(d.edges![i])} – ${fmtNum(d.edges![i + 1])}`);
    return {
      ...b, grid,
      tooltip: { ...b.tooltip, trigger: "axis", axisPointer: { type: "shadow" } },
      xAxis: { type: "category", data: cats, ...b.xAxisCommon, ...xName, splitLine: { show: false }, axisLabel: { ...b.xAxisCommon.axisLabel, hideOverlap: true } },
      yAxis: { type: "value", name: L("Effectif", "Count"), ...b.yAxisCommon },
      series: [{ type: "bar", name: L("Effectif", "Count"), data: d.counts, barCategoryGap: "4%", itemStyle: { color: t.series[0], borderRadius: [4, 4, 0, 0] } }],
    };
  }
  if (d.type === "bar") {
    return {
      ...b, grid, legend,
      tooltip: { ...b.tooltip, trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: (v: number) => fmtNum(v) },
      xAxis: { type: "category", data: d.categories, ...b.xAxisCommon, splitLine: { show: false }, axisLabel: { ...b.xAxisCommon.axisLabel, rotate: (d.categories?.length ?? 0) > 8 ? 30 : 0, interval: 0, width: 110, overflow: "truncate" } },
      yAxis: { type: "value", ...b.yAxisCommon },
      series: (d.series ?? []).map((s, i) => ({
        type: "bar",
        name: nameOf(s.name),
        data: s.data,
        stack: multi ? "total" : undefined,
        barMaxWidth: 48,
        itemStyle: { color: t.series[i % 8], borderRadius: multi ? 0 : [4, 4, 0, 0], borderColor: multi ? t.surface : undefined, borderWidth: multi ? 1 : 0 },
      })),
    };
  }
  if (d.type === "line") {
    return {
      ...b, grid, legend,
      tooltip: { ...b.tooltip, trigger: "axis", valueFormatter: (v: number) => fmtNum(v) },
      xAxis: { type: "category", data: d.categories, boundaryGap: false, ...b.xAxisCommon, splitLine: { show: false } },
      yAxis: { type: "value", ...b.yAxisCommon },
      dataZoom: (d.categories?.length ?? 0) > 60 ? [{ type: "inside" }] : undefined,
      series: (d.series ?? []).map((s, i) => ({
        type: "line",
        name: nameOf(s.name),
        data: s.data,
        showSymbol: (d.categories?.length ?? 0) <= 40,
        symbolSize: 6,
        lineStyle: { width: 2, color: t.series[i % 8] },
        itemStyle: { color: t.series[i % 8] },
        areaStyle: multi ? undefined : { color: t.series[0], opacity: 0.07 },
      })),
    };
  }
  if (d.type === "scatter") {
    return {
      ...b, grid, legend,
      tooltip: { ...b.tooltip, trigger: "item", formatter: (p: { seriesName: string; value: number[] }) => `${multi ? `<b>${p.seriesName}</b><br/>` : ""}${d.x} : ${fmtNum(p.value[0])}<br/>${d.y} : ${fmtNum(p.value[1])}` },
      xAxis: { type: "value", scale: true, ...b.xAxisCommon, ...xName },
      yAxis: { type: "value", scale: true, name: d.y, ...b.yAxisCommon },
      series: (d.series ?? []).map((s, i) => ({
        type: "scatter",
        name: s.name,
        data: s.data,
        symbolSize: 8,
        itemStyle: { color: t.series[i % 8], opacity: 0.65, borderColor: t.surface, borderWidth: 1 },
        markLine:
          i === 0 && d.trend && !multi
            ? { silent: true, symbol: "none", lineStyle: { color: t.series[1], width: 2, type: "solid" }, label: { show: false }, data: [[{ coord: d.trend[0] }, { coord: d.trend[1] }]] }
            : undefined,
      })),
    };
  }
  if (d.type === "box") {
    return {
      ...b, grid,
      tooltip: { ...b.tooltip, trigger: "item" },
      xAxis: { type: "category", data: d.categories, ...b.xAxisCommon, splitLine: { show: false }, axisLabel: { ...b.xAxisCommon.axisLabel, rotate: (d.categories?.length ?? 0) > 8 ? 30 : 0, interval: 0 } },
      yAxis: { type: "value", scale: true, name: spec.y, ...b.yAxisCommon },
      series: [
        {
          type: "boxplot",
          name: spec.y,
          data: d.boxes,
          itemStyle: { color: t.sequential[0], borderColor: t.series[0], borderWidth: 2 },
          tooltip: {
            formatter: (p: { name: string; value: number[] }) =>
              `<b>${p.name}</b><br/>Max : ${fmtNum(p.value[5])}<br/>Q3 : ${fmtNum(p.value[4])}<br/>${L("Médiane", "Median")} : ${fmtNum(p.value[3])}<br/>Q1 : ${fmtNum(p.value[2])}<br/>Min : ${fmtNum(p.value[1])}`,
          },
        },
        { type: "scatter", name: L("Valeurs aberrantes", "Outliers"), data: d.outliers, symbolSize: 6, itemStyle: { color: t.series[1], opacity: 0.7, borderColor: t.surface, borderWidth: 1 } },
      ],
    };
  }
  // Secteurs (anneau)
  const pieData = (d.categories ?? []).map((c, i) => ({ name: c === "Autres" ? L("Autres", "Other") : String(c), value: d.series?.[0].data[i] as number }));
  return {
    ...b,
    tooltip: { ...b.tooltip, trigger: "item", formatter: (p: { name: string; value: number; percent: number }) => `<b>${p.name}</b><br/>${fmtNum(p.value)} · ${fmtNum(p.percent, 1)} %` },
    legend: { ...b.legend, type: "scroll", orient: "vertical", right: 0, top: "middle" },
    series: [
      {
        type: "pie",
        radius: ["45%", "72%"],
        center: ["40%", "52%"],
        data: pieData,
        itemStyle: { borderColor: t.surface, borderWidth: 2, borderRadius: 4 },
        label: { color: t.ink2, formatter: "{b}\n{d} %", fontSize: 11 },
        color: [...t.series.slice(0, 7), t.muted],
      },
    ],
  };
}

function DataTableView({ data, L }: { data: ChartData; L: Tr }) {
  let header: string[] = [];
  let rows: (string | number)[][] = [];
  if (data.type === "histogram") {
    header = [L("Intervalle", "Bin"), L("Effectif", "Count")];
    rows = (data.counts ?? []).map((c, i) => [`${fmtNum(data.edges![i])} – ${fmtNum(data.edges![i + 1])}`, fmtInt(c)]);
  } else if (data.type === "box") {
    header = [L("Groupe", "Group"), "Min", "Q1", L("Médiane", "Median"), "Q3", "Max"];
    rows = (data.categories ?? []).map((c, i) => [String(c), ...(data.boxes![i] ?? []).map((v) => fmtNum(v))]);
  } else if (data.type === "scatter") {
    header = [L("Série", "Series"), data.x ?? "x", data.y ?? "y"];
    rows = (data.series ?? []).flatMap((s) => (s.data as number[][]).slice(0, 200).map((p) => [s.name, fmtNum(p[0]), fmtNum(p[1])]));
  } else {
    header = [data.x ?? L("Catégorie", "Category"), ...(data.series ?? []).map((s) => (s.name === "count" ? L("Nombre", "Count") : s.name))];
    rows = (data.categories ?? []).map((c, i) => [String(c), ...(data.series ?? []).map((s) => fmtNum(s.data[i] as number))]);
  }
  return (
    <div className="max-h-[440px] overflow-auto rounded-xl border border-line">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead className="sticky top-0">
          <tr>
            {header.map((h) => (
              <th key={h} className="border-b border-line bg-surface-2 px-3 py-2 text-left text-xs font-semibold text-ink">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="hover:bg-surface-2">
              {r.map((v, j) => (
                <td key={j} className={clsx("tabular border-b border-line/60 px-3 py-1.5 text-ink-2", j > 0 && "text-right")}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
