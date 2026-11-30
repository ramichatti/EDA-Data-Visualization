import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import clsx from "clsx";
import {
  AlertOctagon,
  AlertTriangle,
  Binary,
  Calendar,
  CircleHelp,
  Fingerprint,
  Hash,
  Info,
  Loader2,
  Minus,
  Square,
  Tag,
  Type,
} from "lucide-react";
import { GLOSSARY } from "../lib/glossary";
import { useL } from "../i18n";
import { useApp } from "../store";
import type { SemanticType, Severity } from "../types";

export function Card({
  title,
  subtitle,
  actions,
  children,
  className,
  bodyClassName,
  info,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  info?: string;
}) {
  return (
    <section className={clsx("rounded-2xl border border-line bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.03)]", className)}>
      {(title || actions) && (
        <header className="flex items-start justify-between gap-3 px-5 pt-4">
          <div className="min-w-0">
            {title && (
              <h3 className="flex items-center gap-1.5 text-[0.95rem] font-semibold text-ink">
                {title}
                {info && <InfoTip k={info} />}
              </h3>
            )}
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={clsx("px-5 pb-5", title || actions ? "pt-3" : "pt-5", bodyClassName)}>{children}</div>
    </section>
  );
}

type Variant = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  variant = "secondary",
  size = "md",
  icon,
  loading,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: "sm" | "md" | "lg";
  icon?: ReactNode;
  loading?: boolean;
}) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
        size === "sm" && "h-8 px-3 text-xs",
        size === "md" && "h-9 px-4 text-sm",
        size === "lg" && "h-11 px-5 text-[0.95rem]",
        variant === "primary" && "bg-brand text-white hover:bg-brand-hover shadow-sm shadow-brand/20",
        variant === "secondary" && "border border-line-strong bg-surface text-ink hover:bg-surface-2",
        variant === "ghost" && "text-ink-2 hover:bg-surface-2 hover:text-ink",
        variant === "danger" && "border border-line-strong bg-surface text-brand-ink hover:bg-brand-soft",
        className,
      )}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}

export function Spinner({ label, className }: { label?: string; className?: string }) {
  return (
    <div className={clsx("flex items-center justify-center gap-3 py-10 text-sm text-muted", className)}>
      <Loader2 className="size-5 animate-spin text-brand" />
      {label}
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      {icon && <div className="mb-2 rounded-2xl bg-brand-soft p-3 text-brand">{icon}</div>}
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {children && <div className="max-w-md text-sm text-muted">{children}</div>}
    </div>
  );
}

export function InfoTip({ k, text }: { k?: string; text?: string }) {
  const { lang, L } = useL();
  const entry = k ? GLOSSARY[lang][k] : undefined;
  const content = text ?? entry?.def;
  const [open, setOpen] = useState(false);
  if (!content) return null;
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label={entry ? `${L("Définition", "Definition")} : ${entry.term}` : L("Aide", "Help")}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="text-muted transition-colors hover:text-brand focus-visible:text-brand"
      >
        <CircleHelp className="size-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute top-5 left-1/2 z-50 w-64 -translate-x-1/2 rounded-xl border border-line bg-surface p-3 text-left text-xs leading-relaxed font-normal text-ink-2 shadow-xl"
        >
          {entry && <strong className="mb-1 block text-ink">{entry.term}</strong>}
          {content}
        </span>
      )}
    </span>
  );
}

export function Stat({
  label,
  value,
  hint,
  icon,
  info,
  tone,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  info?: string;
  tone?: "warn" | "ok";
}) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between text-xs font-medium text-muted">
        <span className="flex items-center gap-1.5">
          {label}
          {info && <InfoTip k={info} />}
        </span>
        {icon && <span className="text-muted">{icon}</span>}
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight text-ink">{value}</div>
      {hint && (
        <div
          className={clsx(
            "mt-1 text-xs",
            tone === "warn" ? "text-amber-700 dark:text-amber-400" : tone === "ok" ? "text-emerald-700 dark:text-emerald-400" : "text-muted",
          )}
        >
          {hint}
        </div>
      )}
    </div>
  );
}

const TYPE_STYLE: Record<SemanticType, { icon: ReactNode; cls: string }> = {
  numeric: { icon: <Hash className="size-3" />, cls: "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300" },
  categorical: { icon: <Tag className="size-3" />, cls: "bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300" },
  datetime: { icon: <Calendar className="size-3" />, cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" },
  text: { icon: <Type className="size-3" />, cls: "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300" },
  boolean: { icon: <Binary className="size-3" />, cls: "bg-pink-50 text-pink-700 dark:bg-pink-500/10 dark:text-pink-300" },
  identifier: { icon: <Fingerprint className="size-3" />, cls: "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300" },
  constant: { icon: <Minus className="size-3" />, cls: "bg-stone-100 text-stone-600 dark:bg-stone-500/15 dark:text-stone-300" },
  empty: { icon: <Square className="size-3" />, cls: "bg-stone-100 text-stone-500 dark:bg-stone-500/15 dark:text-stone-400" },
};

export function TypeBadge({ type, label }: { type: SemanticType; label: string }) {
  const s = TYPE_STYLE[type] ?? TYPE_STYLE.categorical;
  return (
    <span className={clsx("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap", s.cls)}>
      {s.icon}
      {label}
    </span>
  );
}

export const SEVERITY_LABEL: Record<"fr" | "en", Record<Severity, string>> = {
  fr: { high: "Haute", medium: "Moyenne", low: "Basse" },
  en: { high: "High", medium: "Medium", low: "Low" },
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  const { lang } = useL();
  const icon =
    severity === "high" ? <AlertOctagon className="size-3" /> : severity === "medium" ? <AlertTriangle className="size-3" /> : <Info className="size-3" />;
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
        severity === "high" && "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
        severity === "medium" && "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
        severity === "low" && "bg-sky-50 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
      )}
    >
      {icon}
      {SEVERITY_LABEL[lang][severity]}
    </span>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = "md",
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  size?: "sm" | "md";
}) {
  return (
    <div className="inline-flex rounded-xl border border-line bg-surface-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={clsx(
            "inline-flex items-center gap-1.5 rounded-[10px] font-medium transition-all",
            size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm",
            value === o.value ? "bg-surface text-ink shadow-sm ring-1 ring-line" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  // <div> (et non <label>) : un label englobant des boutons déclencherait le premier au clic
  return (
    <div className="block">
      <span className="mb-1.5 block text-xs font-medium text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
    </div>
  );
}

export const inputCls =
  "h-9 w-full rounded-xl border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-muted focus:border-brand focus:ring-2 focus:ring-brand/15 focus:outline-none";

/** Anneau de score (0-100) avec la note au centre. */
export function ScoreRing({ score, size = 132, grade }: { score: number; size?: number; grade?: string }) {
  const { L } = useL();
  const r = size / 2 - 9;
  const c = 2 * Math.PI * r;
  const color = score >= 80 ? "#0ca30c" : score >= 60 ? "#e09400" : "#d03b3b";
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={9} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={9}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0, Math.min(100, score)) / 100)}
          style={{ transition: "stroke-dashoffset .8s ease" }}
        />
      </svg>
      <div className="absolute text-center">
        <div className="text-3xl font-bold tracking-tight text-ink">{Math.round(score)}</div>
        <div className="text-[11px] font-medium text-muted">{grade ? `${L("Note", "Grade")} ${grade}` : "/ 100"}</div>
      </div>
    </div>
  );
}

/** Barre de progression fine (complétude, scores...). */
export function Meter({ value, tone }: { value: number; tone?: "auto" | "brand" | "neutral" }) {
  const v = Math.max(0, Math.min(100, value));
  const color =
    tone === "brand" ? "var(--brand)" : tone === "neutral" ? "var(--muted)" : v >= 90 ? "#0ca30c" : v >= 70 ? "#e09400" : "#d03b3b";
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${v}%`, background: color }} />
    </div>
  );
}

/** Bloc de chargement (squelette). */
export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("animate-pulse rounded-2xl bg-line/60", className)} />;
}

export function PageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}

/** Sélecteur de langue FR / EN. */
export function LangSwitch({ dark }: { dark?: boolean }) {
  const lang = useApp((s) => s.lang);
  const setLang = useApp((s) => s.setLang);
  return (
    <div
      role="group"
      aria-label="Language"
      className={clsx("inline-flex rounded-lg p-0.5 text-[11px] font-semibold", dark ? "bg-white/10" : "border border-line bg-surface-2")}
    >
      {(["fr", "en"] as const).map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          className={clsx(
            "rounded-md px-2 py-1 uppercase transition-colors",
            lang === l
              ? dark
                ? "bg-white text-[#1b0609]"
                : "bg-surface text-ink shadow-sm ring-1 ring-line"
              : dark
                ? "text-white/60 hover:text-white"
                : "text-muted hover:text-ink",
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
