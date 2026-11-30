import clsx from "clsx";
import {
  BarChart3,
  BookOpen,
  ChevronsLeft,
  ChevronsRight,
  Columns3,
  LayoutDashboard,
  Moon,
  Network,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Table2,
  Upload,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { useL } from "../i18n";
import { useApp } from "../store";
import type { PageId } from "../types";
import { LangSwitch } from "./ui";

export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <img
      src="/logo-mark.png"
      alt=""
      width={size}
      height={size}
      className="shrink-0 rounded-xl shadow-lg shadow-black/30 ring-1 ring-white/10"
      style={{ width: size, height: size }}
    />
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={clsx("font-bold tracking-tight", className)}>
      <span className="text-white">Data</span>
      <span className="text-[#ff2a36]">Vision</span>
    </span>
  );
}

export function useNav() {
  const { L } = useL();
  const nav: { group: string; items: { id: PageId; label: string; icon: ReactNode; needsData?: boolean; tag?: string }[] }[] = [
    { group: L("Démarrer", "Start"), items: [{ id: "home", label: L("Importer des données", "Import data"), icon: <Upload className="size-4" /> }] },
    {
      group: L("Explorer", "Explore"),
      items: [
        { id: "overview", label: L("Vue d'ensemble", "Overview"), icon: <LayoutDashboard className="size-4" />, needsData: true },
        { id: "data", label: L("Données & SQL", "Data & SQL"), icon: <Table2 className="size-4" />, needsData: true },
        { id: "columns", label: L("Colonnes", "Columns"), icon: <Columns3 className="size-4" />, needsData: true },
        { id: "quality", label: L("Qualité des données", "Data quality"), icon: <ShieldCheck className="size-4" />, needsData: true },
        { id: "correlations", label: L("Corrélations", "Correlations"), icon: <Network className="size-4" />, needsData: true },
        { id: "visualize", label: L("Visualisation", "Visualize"), icon: <BarChart3 className="size-4" />, needsData: true },
      ],
    },
    {
      group: L("Intelligence", "Intelligence"),
      items: [{ id: "assistant", label: L("Assistant IA", "AI assistant"), icon: <Sparkles className="size-4" />, needsData: true, tag: L("IA", "AI") }],
    },
    { group: L("Aide", "Help"), items: [{ id: "guide", label: L("Guide utilisateur", "User guide"), icon: <BookOpen className="size-4" /> }] },
  ];
  return nav;
}

export default function Sidebar() {
  const { page, setPage, currentId, theme, toggleTheme, setSettingsOpen, health, profile, sidebarCollapsed, toggleSidebar, mobileNav, setMobileNav } =
    useApp();
  const { L } = useL();
  const nav = useNav();
  const issuesHigh = profile?.quality.issue_counts.high ?? 0;
  // Sur mobile, le tiroir est toujours déplié
  const collapsed = sidebarCollapsed && !mobileNav;

  return (
    <>
      {mobileNav && <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden" onClick={() => setMobileNav(false)} />}
      <aside
        className={clsx(
          "z-50 flex shrink-0 flex-col bg-gradient-to-b from-[#1b0609] via-[#16070a] to-[#100608] text-white/80 transition-[width,transform] duration-200",
          "fixed inset-y-0 left-0 lg:static",
          mobileNav ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
          collapsed ? "w-[72px]" : "w-64",
        )}
      >
        <div className={clsx("flex items-center gap-3 pt-5 pb-6", collapsed ? "justify-center px-2" : "px-5")}>
          <button onClick={() => setPage("home")} className="flex min-w-0 items-center gap-3 text-left" aria-label={L("DataVision — accueil", "DataVision — home")}>
            <BrandMark size={40} />
            {!collapsed && (
              <div className="min-w-0 leading-tight">
                <Wordmark className="text-xl" />
                <div className="truncate text-[9px] font-medium tracking-[0.16em] text-white/45 uppercase">Turning data into vision</div>
              </div>
            )}
          </button>
          {mobileNav && (
            <button onClick={() => setMobileNav(false)} className="ml-auto rounded-lg p-1.5 text-white/60 hover:bg-white/10 lg:hidden" aria-label={L("Fermer", "Close")}>
              <X className="size-4" />
            </button>
          )}
        </div>

        <nav className={clsx("flex-1 space-y-5 overflow-y-auto", collapsed ? "px-2" : "px-3")}>
          {nav.map((g) => (
            <div key={g.group}>
              {!collapsed ? (
                <div className="px-3 pb-1.5 text-[10px] font-semibold tracking-[0.14em] text-white/35 uppercase">{g.group}</div>
              ) : (
                <div className="mx-auto mb-2 h-px w-6 bg-white/10" />
              )}
              <ul className="space-y-0.5">
                {g.items.map((it) => {
                  const disabled = it.needsData && !currentId;
                  const active = page === it.id;
                  return (
                    <li key={it.id}>
                      <button
                        disabled={disabled}
                        onClick={() => setPage(it.id)}
                        title={disabled ? L("Importez d'abord un jeu de données", "Import a dataset first") : collapsed ? it.label : undefined}
                        aria-current={active ? "page" : undefined}
                        className={clsx(
                          "group relative flex w-full items-center gap-3 rounded-xl py-2 text-sm transition-colors",
                          collapsed ? "justify-center px-0" : "px-3",
                          active ? "bg-white/10 font-medium text-white" : "text-white/70 hover:bg-white/5 hover:text-white",
                          disabled && "cursor-not-allowed opacity-35 hover:bg-transparent hover:text-white/70",
                        )}
                      >
                        {active && <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-[#ff2a36]" />}
                        <span className={clsx(active ? "text-[#ff4651]" : "text-white/55 group-hover:text-white/80")}>{it.icon}</span>
                        {!collapsed && <span className="flex-1 truncate text-left">{it.label}</span>}
                        {!collapsed && it.tag && (
                          <span className="rounded-md bg-gradient-to-r from-[#d90f1d] to-[#ff4651] px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white">
                            {it.tag}
                          </span>
                        )}
                        {it.id === "quality" && currentId && issuesHigh > 0 && (
                          <span
                            className={clsx(
                              "rounded-full bg-[#ff2a36] text-[10px] font-semibold text-white",
                              collapsed ? "absolute top-1 right-2 size-2 p-0 text-[0px]" : "px-1.5",
                            )}
                          >
                            {issuesHigh}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className={clsx("space-y-1 border-t border-white/5", collapsed ? "p-2" : "p-3")}>
          <button
            onClick={() => setSettingsOpen(true)}
            title={collapsed ? L("Paramètres", "Settings") : undefined}
            className={clsx("flex w-full items-center gap-3 rounded-xl py-2 text-sm text-white/70 hover:bg-white/5 hover:text-white", collapsed ? "justify-center" : "px-3")}
          >
            <span className="relative">
              <Settings className="size-4 text-white/55" />
              {collapsed && <span className={clsx("absolute -top-0.5 -right-0.5 size-1.5 rounded-full", health?.ai_configured ? "bg-emerald-400" : "bg-amber-400")} />}
            </span>
            {!collapsed && (
              <>
                <span className="flex-1 text-left">{L("Paramètres", "Settings")}</span>
                <span
                  className={clsx("flex items-center gap-1.5 text-[10px]", health?.ai_configured ? "text-emerald-300" : "text-amber-300")}
                  title={health?.ai_configured ? L("Assistant IA prêt", "AI assistant ready") : L("Clé API à configurer", "API key needed")}
                >
                  <span className={clsx("size-1.5 rounded-full", health?.ai_configured ? "bg-emerald-400" : "bg-amber-400")} />
                  {L("IA", "AI")}
                </span>
              </>
            )}
          </button>
          <button
            onClick={toggleTheme}
            title={collapsed ? (theme === "dark" ? L("Thème clair", "Light theme") : L("Thème sombre", "Dark theme")) : undefined}
            className={clsx("flex w-full items-center gap-3 rounded-xl py-2 text-sm text-white/70 hover:bg-white/5 hover:text-white", collapsed ? "justify-center" : "px-3")}
          >
            {theme === "dark" ? <Sun className="size-4 text-white/55" /> : <Moon className="size-4 text-white/55" />}
            {!collapsed && <span>{theme === "dark" ? L("Thème clair", "Light theme") : L("Thème sombre", "Dark theme")}</span>}
          </button>
          <div className={clsx("flex items-center gap-2 pt-2", collapsed ? "flex-col" : "justify-between px-3")}>
            {!collapsed && <LangSwitch dark />}
            <button
              onClick={toggleSidebar}
              className="hidden rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white lg:block"
              title={collapsed ? L("Déplier le menu", "Expand menu") : L("Réduire le menu", "Collapse menu")}
              aria-label={collapsed ? L("Déplier le menu", "Expand menu") : L("Réduire le menu", "Collapse menu")}
            >
              {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
            </button>
          </div>
          {!collapsed && <div className="px-3 pt-1 text-[10px] text-white/30">DataVision v{health?.version ?? "1.1.0"}</div>}
        </div>
      </aside>
    </>
  );
}
