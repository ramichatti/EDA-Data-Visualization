import { getLang, locale } from "./lang";

export function fmtInt(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat(locale()).format(Math.round(n));
}

export function fmtNum(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const abs = Math.abs(n);
  if (abs !== 0 && (abs >= 1e9 || abs < 1e-3)) {
    const s = n.toExponential(2);
    return getLang() === "fr" ? s.replace(".", ",") : s;
  }
  if (Number.isInteger(n)) return new Intl.NumberFormat(locale()).format(n);
  return new Intl.NumberFormat(locale(), { maximumFractionDigits: abs >= 100 ? 1 : digits }).format(n);
}

export function fmtPct(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const v = new Intl.NumberFormat(locale(), { maximumFractionDigits: digits }).format(n);
  return getLang() === "fr" ? `${v} %` : `${v}%`;
}

export function fmtBytes(n: number | null | undefined): string {
  if (!n) return "—";
  const units = getLang() === "fr" ? ["o", "Ko", "Mo", "Go"] : ["B", "KB", "MB", "GB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${fmtNum(v, 1)} ${units[i]}`;
}

export function fmtValue(v: unknown): string {
  if (v === null || v === undefined) return "∅";
  if (typeof v === "number") return fmtNum(v, 4);
  if (typeof v === "boolean") return getLang() === "fr" ? (v ? "Vrai" : "Faux") : v ? "True" : "False";
  return String(v);
}

export function timeAgo(ts: number): string {
  const s = Math.floor(Date.now() / 1000 - ts);
  const fr = getLang() === "fr";
  if (s < 60) return fr ? "à l'instant" : "just now";
  if (s < 3600) return fr ? `il y a ${Math.floor(s / 60)} min` : `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return fr ? `il y a ${Math.floor(s / 3600)} h` : `${Math.floor(s / 3600)} h ago`;
  return fr ? `il y a ${Math.floor(s / 86400)} j` : `${Math.floor(s / 86400)} d ago`;
}
