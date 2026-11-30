import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { ChevronDown, Database, Download, FileCode2, FileJson, FileSpreadsheet, HelpCircle, Menu, Plus, Sparkles, X } from "lucide-react";
import { api } from "../api";
import { useL } from "../i18n";
import { fmtInt, timeAgo } from "../lib/format";
import { useApp } from "../store";
import type { PageId } from "../types";
import { Button, LangSwitch } from "./ui";

function useClickOutside(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose();
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [onClose]);
  return ref;
}

export default function TopBar() {
  const { page, datasets, currentId, openDataset, closeDataset, setPage, askAI, setTourOpen, setMobileNav, toast } = useApp();
  const { L } = useL();
  const current = datasets.find((d) => d.id === currentId);
  const [switcher, setSwitcher] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const switchRef = useClickOutside(() => setSwitcher(false));
  const exportRef = useClickOutside(() => setExportOpen(false));

  const TITLES: Record<PageId, { title: string; desc: string }> = {
    home: { title: L("Importer des données", "Import data"), desc: L("Fichiers, bases de données ou jeu de démonstration", "Files, databases or demo dataset") },
    overview: { title: L("Vue d'ensemble", "Overview"), desc: L("L'essentiel de votre jeu de données en un coup d'œil", "Your dataset at a glance") },
    data: { title: L("Données & SQL", "Data & SQL"), desc: L("Parcourez les lignes et interrogez-les en SQL", "Browse rows and query them with SQL") },
    columns: { title: L("Colonnes", "Columns"), desc: L("Profil détaillé de chaque variable", "Detailed profile of every variable") },
    quality: { title: L("Qualité des données", "Data quality"), desc: L("Score, problèmes détectés et recommandations", "Score, detected issues and recommendations") },
    correlations: { title: L("Corrélations", "Correlations"), desc: L("Relations entre variables numériques et catégorielles", "Relationships between numeric and categorical variables") },
    visualize: { title: L("Visualisation", "Visualize"), desc: L("Construisez vos graphiques en quelques clics", "Build charts in a few clicks") },
    assistant: { title: L("Assistant IA", "AI assistant"), desc: L("Posez vos questions sur les données en langage naturel", "Ask questions about your data in plain language") },
    guide: { title: L("Guide utilisateur", "User guide"), desc: L("Tout pour bien démarrer avec DataVision", "Everything you need to get started") },
  };
  const t = TITLES[page];

  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b border-line bg-surface/80 px-4 backdrop-blur sm:px-6">
      <button onClick={() => setMobileNav(true)} className="rounded-lg p-2 text-ink-2 hover:bg-surface-2 lg:hidden" aria-label={L("Menu", "Menu")}>
        <Menu className="size-5" />
      </button>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-lg font-semibold tracking-tight text-ink">{t.title}</h1>
        <p className="hidden truncate text-xs text-muted sm:block">{t.desc}</p>
      </div>

      {current && (
        <div className="relative" ref={switchRef}>
          <button
            onClick={() => setSwitcher((v) => !v)}
            aria-expanded={switcher}
            className="flex max-w-[16rem] items-center gap-2.5 rounded-xl border border-line bg-surface-2 py-1.5 pr-2.5 pl-2 text-left transition-colors hover:border-line-strong"
          >
            <span className="rounded-lg bg-brand-soft p-1.5 text-brand">
              <Database className="size-3.5" />
            </span>
            <span className="hidden min-w-0 md:block">
              <span className="block truncate text-sm font-medium text-ink">{current.name}</span>
              <span className="block text-[11px] text-muted">
                {fmtInt(current.rows)} {L("lignes", "rows")} · {fmtInt(current.columns)} {L("colonnes", "columns")}
              </span>
            </span>
            <ChevronDown className="size-4 text-muted" />
          </button>
          {switcher && (
            <div className="animate-fade-up absolute right-0 z-40 mt-2 w-80 rounded-2xl border border-line bg-surface p-2 shadow-2xl">
              <div className="px-2 py-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase">{L("Jeux de données ouverts", "Open datasets")}</div>
              <ul className="max-h-72 overflow-y-auto">
                {datasets.map((d) => (
                  <li key={d.id} className="group flex items-center gap-1">
                    <button
                      onClick={() => {
                        setSwitcher(false);
                        void openDataset(d, page === "home" || page === "guide" ? "overview" : page);
                      }}
                      className={clsx("min-w-0 flex-1 rounded-xl px-2.5 py-2 text-left hover:bg-surface-2", d.id === currentId && "bg-brand-soft")}
                    >
                      <span className="block truncate text-sm font-medium text-ink">{d.name}</span>
                      <span className="block text-[11px] text-muted">
                        {d.source.kind_label} · {fmtInt(d.rows)} × {fmtInt(d.columns)} · {timeAgo(d.created_at)}
                      </span>
                    </button>
                    <button
                      onClick={() => {
                        void closeDataset(d.id);
                        toast("info", L(`« ${d.name} » fermé`, `"${d.name}" closed`));
                      }}
                      className="rounded-lg p-1.5 text-muted opacity-0 group-hover:opacity-100 hover:bg-surface-2 hover:text-brand focus:opacity-100"
                      title={L("Fermer ce jeu de données", "Close this dataset")}
                    >
                      <X className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
              <button
                onClick={() => {
                  setSwitcher(false);
                  setPage("home");
                }}
                className="mt-1 flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-medium text-brand hover:bg-brand-soft"
              >
                <Plus className="size-4" /> {L("Importer un autre jeu de données", "Import another dataset")}
              </button>
            </div>
          )}
        </div>
      )}

      {current && (
        <div className="relative" ref={exportRef}>
          <Button icon={<Download className="size-4" />} onClick={() => setExportOpen((v) => !v)} aria-expanded={exportOpen}>
            <span className="hidden md:inline">{L("Exporter", "Export")}</span>
          </Button>
          {exportOpen && (
            <div className="animate-fade-up absolute right-0 z-40 mt-2 w-72 rounded-2xl border border-line bg-surface p-2 shadow-2xl">
              {[
                { kind: "report" as const, icon: <FileCode2 className="size-4" />, label: L("Rapport HTML", "HTML report"), desc: L("Synthèse complète à partager", "Full summary to share") },
                { kind: "profile" as const, icon: <FileJson className="size-4" />, label: L("Profil JSON", "JSON profile"), desc: L("Toutes les statistiques calculées", "Every computed statistic") },
                { kind: "csv" as const, icon: <FileSpreadsheet className="size-4" />, label: L("Données CSV", "CSV data"), desc: L("Les données chargées (UTF-8)", "The loaded data (UTF-8)") },
              ].map((o) => (
                <a
                  key={o.kind}
                  href={api.exportUrl(current.id, o.kind)}
                  onClick={() => {
                    setExportOpen(false);
                    toast("success", L("Téléchargement lancé", "Download started"));
                  }}
                  className="flex items-start gap-3 rounded-xl px-2.5 py-2 hover:bg-surface-2"
                >
                  <span className="mt-0.5 text-brand">{o.icon}</span>
                  <span>
                    <span className="block text-sm font-medium text-ink">{o.label}</span>
                    <span className="block text-[11px] text-muted">{o.desc}</span>
                  </span>
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {current && page !== "assistant" && (
        <Button variant="primary" icon={<Sparkles className="size-4" />} onClick={() => askAI("")}>
          <span className="hidden sm:inline">{L("Demander à l'IA", "Ask AI")}</span>
        </Button>
      )}
      <div className="hidden lg:block">
        <LangSwitch />
      </div>
      <button
        onClick={() => setTourOpen(true)}
        className="rounded-xl p-2 text-muted hover:bg-surface-2 hover:text-ink"
        title={L("Visite guidée", "Guided tour")}
        aria-label={L("Visite guidée", "Guided tour")}
      >
        <HelpCircle className="size-5" />
      </button>
    </header>
  );
}
