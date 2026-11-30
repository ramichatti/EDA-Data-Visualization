/**
 * Palette des graphiques — palette catégorielle validée (daltonisme, contraste)
 * contre les surfaces de DataVision (#ffffff clair / #171213 sombre).
 * L'ordre des teintes est fixe : la couleur suit l'entité, jamais son rang.
 * Le rouge de la marque reste réservé à l'interface (boutons, navigation).
 */
export interface ChartTokens {
  series: string[];
  surface: string;
  ink: string;
  ink2: string;
  muted: string;
  grid: string;
  axis: string;
  tooltipBg: string;
  tooltipBorder: string;
  divergingNeg: string;
  divergingMid: string;
  divergingPos: string;
  sequential: string[];
  missing: string;
  present: string;
  status: { good: string; warning: string; serious: string; critical: string };
}

const LIGHT: ChartTokens = {
  series: ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"],
  surface: "#ffffff",
  ink: "#1d1416",
  ink2: "#4a3f41",
  muted: "#7d7173",
  grid: "#ece7e7",
  axis: "#c9bfc0",
  tooltipBg: "#ffffff",
  tooltipBorder: "rgba(29,20,22,0.12)",
  divergingNeg: "#184f95",
  divergingMid: "#f0efec",
  divergingPos: "#b8121d",
  sequential: ["#cde2fb", "#9ec5f4", "#6da7ec", "#3987e5", "#256abf", "#184f95", "#0d366b"],
  missing: "#d90f1d",
  present: "#f1ecec",
  status: { good: "#0ca30c", warning: "#fab219", serious: "#ec835a", critical: "#d03b3b" },
};

const DARK: ChartTokens = {
  series: ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#0ca30c", "#9085e9", "#e66767"],
  surface: "#171213",
  ink: "#f3eeee",
  ink2: "#d4cbcc",
  muted: "#a39698",
  grid: "#2b2224",
  axis: "#433638",
  tooltipBg: "#1f191a",
  tooltipBorder: "rgba(255,255,255,0.12)",
  divergingNeg: "#3987e5",
  divergingMid: "#383835",
  divergingPos: "#ef3b45",
  sequential: ["#0d366b", "#104281", "#184f95", "#1c5cab", "#256abf", "#3987e5", "#86b6ef"],
  missing: "#ef2b37",
  present: "#251d1f",
  status: { good: "#0ca30c", warning: "#fab219", serious: "#ec835a", critical: "#d03b3b" },
};

export const chartTokens = (theme: "light" | "dark"): ChartTokens => (theme === "dark" ? DARK : LIGHT);

/** Options communes : grille et axes discrets, info-bulles. */
export function baseOption(t: ChartTokens) {
  const axisCommon = {
    axisLine: { lineStyle: { color: t.axis } },
    axisTick: { show: false },
    axisLabel: { color: t.muted, fontSize: 11 },
    splitLine: { lineStyle: { color: t.grid, type: "solid" as const } },
    nameTextStyle: { color: t.muted, fontSize: 11 },
  };
  return {
    backgroundColor: "transparent",
    textStyle: { fontFamily: "Segoe UI, system-ui, sans-serif", color: t.ink2 },
    color: t.series,
    animationDuration: 350,
    grid: { left: 12, right: 18, top: 28, bottom: 8, containLabel: true },
    tooltip: {
      backgroundColor: t.tooltipBg,
      borderColor: t.tooltipBorder,
      borderWidth: 1,
      padding: [8, 12],
      textStyle: { color: t.ink, fontSize: 12 },
      extraCssText: "border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.12);",
    },
    legend: { textStyle: { color: t.ink2, fontSize: 12 }, icon: "roundRect", itemWidth: 12, itemHeight: 8, top: 0 },
    xAxisCommon: axisCommon,
    yAxisCommon: axisCommon,
  };
}
