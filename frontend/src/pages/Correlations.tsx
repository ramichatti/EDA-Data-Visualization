import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { Network, Sparkles } from "lucide-react";
import { api, type ChartData } from "../api";
import EChart from "../components/EChart";
import { Button, Card, EmptyState, InfoTip, Segmented, Spinner } from "../components/ui";
import { baseOption, chartTokens, type ChartTokens } from "../lib/chartTheme";
import { fmtInt, fmtNum } from "../lib/format";
import { useL } from "../i18n";
import { useApp } from "../store";

export default function Correlations() {
  const { profile, theme, askAI } = useApp();
  const { L } = useL();
  const corr = profile!.correlations;
  const [method, setMethod] = useState<"pearson" | "spearman">("pearson");
  const t = chartTokens(theme);
  const [pair, setPair] = useState<{ a: string; b: string } | null>(corr.pairs[0] ? { a: corr.pairs[0].a, b: corr.pairs[0].b } : null);

  const matrix = corr[method];
  const cols = corr.numeric_columns;

  const heatOption = useMemo(() => {
    if (!matrix) return null;
    const b = baseOption(t);
    const data: [number, number, number | null][] = [];
    matrix.forEach((row, i) => row.forEach((v, j) => data.push([j, i, v])));
    const showLabels = cols.length <= 12;
    return {
      ...b,
      grid: { left: 8, right: 70, top: 8, bottom: 8, containLabel: true },
      tooltip: {
        ...b.tooltip,
        formatter: (p: { value: [number, number, number | null] }) =>
          `<b>${cols[p.value[1]]}</b> ↔ <b>${cols[p.value[0]]}</b><br/>${method === "pearson" ? "r" : "ρ"} = ${p.value[2] === null ? "—" : fmtNum(p.value[2], 3)}`,
      },
      xAxis: { type: "category", data: cols, ...b.xAxisCommon, splitLine: { show: false }, axisLabel: { ...b.xAxisCommon.axisLabel, rotate: 35, interval: 0 } },
      yAxis: { type: "category", data: cols, inverse: true, ...b.yAxisCommon, splitLine: { show: false }, axisLabel: { ...b.yAxisCommon.axisLabel, interval: 0 } },
      visualMap: {
        min: -1,
        max: 1,
        calculable: false,
        orient: "vertical",
        right: 0,
        top: "middle",
        itemHeight: 160,
        itemWidth: 10,
        text: ["+1", "−1"],
        textStyle: { color: t.muted, fontSize: 11 },
        inRange: { color: [t.divergingNeg, t.divergingMid, t.divergingPos] },
      },
      series: [
        {
          type: "heatmap",
          data,
          label: {
            show: showLabels,
            fontSize: 10,
            formatter: (p: { value: [number, number, number | null] }) => (p.value[2] === null ? "" : p.value[2].toFixed(2)),
            color: t.ink,
          },
          itemStyle: { borderColor: t.surface, borderWidth: 2, borderRadius: 3 },
          emphasis: { itemStyle: { borderColor: t.ink, borderWidth: 1 } },
        },
      ],
    };
  }, [matrix, cols, t, method]);

  const cat = corr.categorical;
  const catOption = useMemo(() => {
    if (!cat) return null;
    const b = baseOption(t);
    const data: [number, number, number | null][] = [];
    cat.matrix.forEach((row, i) => row.forEach((v, j) => data.push([j, i, v])));
    return {
      ...b,
      grid: { left: 8, right: 70, top: 8, bottom: 8, containLabel: true },
      tooltip: {
        ...b.tooltip,
        formatter: (p: { value: [number, number, number | null] }) =>
          `<b>${cat.columns[p.value[1]]}</b> ↔ <b>${cat.columns[p.value[0]]}</b><br/>${L("V de Cramér", "Cramér's V")} = ${p.value[2] === null ? "—" : fmtNum(p.value[2], 3)}`,
      },
      xAxis: { type: "category", data: cat.columns, ...b.xAxisCommon, splitLine: { show: false }, axisLabel: { ...b.xAxisCommon.axisLabel, rotate: 35, interval: 0 } },
      yAxis: { type: "category", data: cat.columns, inverse: true, ...b.yAxisCommon, splitLine: { show: false } },
      visualMap: {
        min: 0,
        max: 1,
        right: 0,
        top: "middle",
        itemHeight: 140,
        itemWidth: 10,
        text: ["1", "0"],
        textStyle: { color: t.muted, fontSize: 11 },
        inRange: { color: theme === "dark" ? [t.surface, ...t.sequential.slice(2)] : ["#f5f9fe", ...t.sequential] },
      },
      series: [
        {
          type: "heatmap",
          data,
          label: { show: cat.columns.length <= 10, fontSize: 10, formatter: (p: { value: [number, number, number | null] }) => (p.value[2] === null ? "" : p.value[2].toFixed(2)), color: t.ink },
          itemStyle: { borderColor: t.surface, borderWidth: 2, borderRadius: 3 },
        },
      ],
    };
  }, [cat, t, theme, L]);

  if (cols.length < 2 && !cat)
    return (
      <EmptyState icon={<Network className="size-6" />} title={L("Pas assez de variables à comparer", "Not enough variables to compare")}>
        {L(
          "Il faut au moins deux colonnes numériques (ou deux colonnes catégorielles) pour calculer des corrélations.",
          "At least two numeric (or two categorical) columns are needed to compute correlations.",
        )}
      </EmptyState>
    );

  return (
    <div className="space-y-6">
      {heatOption && (
        <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
          <Card
            title={<>{L("Matrice de corrélation", "Correlation matrix")} <InfoTip k={method} /></>}
            subtitle={L("Bleu = relation négative · gris = aucune relation · rouge = relation positive", "Blue = negative relationship · grey = none · red = positive relationship")}
            actions={
              <Segmented
                size="sm"
                value={method}
                onChange={setMethod}
                options={[
                  { value: "pearson", label: "Pearson" },
                  { value: "spearman", label: "Spearman" },
                ]}
              />
            }
          >
            <EChart
              option={heatOption}
              height={Math.max(320, cols.length * 34 + 90)}
              onClick={(p) => {
                const v = p.value as [number, number] | undefined;
                if (v && v[0] !== v[1]) setPair({ a: cols[v[1]], b: cols[v[0]] });
              }}
            />
          </Card>
          <Card title={L("Paires les plus corrélées", "Most correlated pairs")} subtitle={L("Cliquez pour afficher le nuage de points", "Click to show the scatter plot")}>
            <ul className="space-y-1.5">
              {corr.pairs.slice(0, 12).map((p) => {
                const v = method === "pearson" ? p.pearson : p.spearman;
                const active = pair?.a === p.a && pair?.b === p.b;
                return (
                  <li key={`${p.a}-${p.b}`}>
                    <button
                      onClick={() => setPair({ a: p.a, b: p.b })}
                      className={clsx("w-full rounded-xl border px-3 py-2 text-left", active ? "border-brand bg-brand-soft" : "border-line hover:bg-surface-2")}
                    >
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="min-w-0 truncate font-medium text-ink">
                          {p.a} <span className="text-muted">↔</span> {p.b}
                        </span>
                        <span className="tabular shrink-0 font-semibold text-ink">{v > 0 ? "+" : ""}{fmtNum(v, 2)}</span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                          <div className="h-full rounded-full" style={{ width: `${Math.abs(v) * 100}%`, background: v >= 0 ? t.divergingPos : t.divergingNeg }} />
                        </div>
                        <span className="w-20 text-right text-[11px] text-muted">{p.strength}</span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
            <Button
              size="sm"
              variant="ghost"
              className="mt-3"
              icon={<Sparkles className="size-3.5" />}
              onClick={() =>
                askAI(
                  L(
                    "Interprète les principales corrélations de ce jeu de données : quelles relations sont intéressantes métier, lesquelles peuvent être trompeuses (corrélation ≠ causalité, valeurs aberrantes) et quelles analyses mener ensuite ?",
                    "Interpret the main correlations in this dataset: which relationships matter for the business, which may be misleading (correlation ≠ causation, outliers) and what analyses to run next?",
                  ),
                )
              }
            >
              {L("Interpréter avec l'IA", "Interpret with AI")}
            </Button>
          </Card>
        </div>
      )}

      {pair && <ScatterCard a={pair.a} b={pair.b} t={t} />}

      {catOption && cat && (
        <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
          <Card title={<>{L("Associations entre catégories", "Associations between categories")} <InfoTip k="cramers" /></>} subtitle={L("V de Cramér : 0 = indépendantes, 1 = totalement liées", "Cramér's V: 0 = independent, 1 = fully related")}>
            <EChart option={catOption} height={Math.max(280, cat.columns.length * 34 + 90)} />
          </Card>
          <Card title={L("Associations les plus fortes", "Strongest associations")}>
            <ul className="space-y-1.5">
              {cat.pairs.slice(0, 10).map((p) => (
                <li key={`${p.a}-${p.b}`} className="rounded-xl border border-line px-3 py-2">
                  <div className="flex justify-between gap-2 text-sm">
                    <span className="truncate text-ink">
                      {p.a} <span className="text-muted">↔</span> {p.b}
                    </span>
                    <span className="tabular font-semibold text-ink">{fmtNum(p.cramers_v, 2)}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-muted">{L("Association", "Association")} {p.strength}</div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}

function ScatterCard({ a, b, t }: { a: string; b: string; t: ChartTokens }) {
  const { currentId } = useApp();
  const { L } = useL();
  const [data, setData] = useState<ChartData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!currentId) return;
    setLoading(true);
    api
      .chart(currentId, { type: "scatter", x: a, y: b })
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [currentId, a, b]);

  const option = useMemo(() => {
    if (!data?.series) return null;
    const base = baseOption(t);
    return {
      ...base,
      grid: { ...base.grid, top: 24 },
      tooltip: { ...base.tooltip, trigger: "item", formatter: (p: { value: number[] }) => `${a} : <b>${fmtNum(p.value[0])}</b><br/>${b} : <b>${fmtNum(p.value[1])}</b>` },
      xAxis: { type: "value", name: a, nameLocation: "middle", nameGap: 28, scale: true, ...base.xAxisCommon },
      yAxis: { type: "value", name: b, scale: true, ...base.yAxisCommon },
      series: [
        {
          type: "scatter",
          name: `${a} × ${b}`,
          data: data.series[0].data,
          symbolSize: 8,
          itemStyle: { color: t.series[0], opacity: 0.6, borderColor: t.surface, borderWidth: 1 },
          markLine: data.trend
            ? {
                silent: true,
                symbol: "none",
                lineStyle: { color: t.series[1], width: 2, type: "solid" },
                label: { show: true, formatter: L("Tendance", "Trend"), color: t.ink2, fontSize: 11 },
                data: [[{ coord: data.trend[0] }, { coord: data.trend[1] }]],
              }
            : undefined,
        },
      ],
    };
  }, [data, a, b, t, L]);

  return (
    <Card
      title={`${L("Nuage de points", "Scatter plot")} : ${a} × ${b}`}
      subtitle={
        data
          ? `r = ${fmtNum(data.correlation ?? null, 3)} · ${fmtInt(data.total)} points${data.sampled ? L(" (échantillon de 3 000 affiché)", " (3,000-point sample shown)") : ""} · ${L("ligne orange = tendance linéaire", "orange line = linear trend")}`
          : undefined
      }
    >
      {loading && !option ? <Spinner /> : option ? <EChart option={option} height={340} /> : <p className="text-sm text-muted">{L("Graphique indisponible.", "Chart unavailable.")}</p>}
    </Card>
  );
}
