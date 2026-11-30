import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, RefreshCw, Upload, UploadCloud } from "lucide-react";
import Sidebar from "./components/Sidebar";
import TopBar from "./components/TopBar";
import SettingsModal from "./components/SettingsModal";
import OnboardingTour from "./components/OnboardingTour";
import Toasts from "./components/Toasts";
import { Button, EmptyState, PageSkeleton } from "./components/ui";
import { useL } from "./i18n";
import { useApp } from "./store";
import Home from "./pages/Home";
import Overview from "./pages/Overview";
import DataPage from "./pages/DataPage";
import Columns from "./pages/Columns";
import Quality from "./pages/Quality";
import Correlations from "./pages/Correlations";
import Visualize from "./pages/Visualize";
import Assistant from "./pages/Assistant";
import Guide from "./pages/Guide";

function DataGuard({ children }: { children: ReactNode }) {
  const { currentId, profile, profileLoading, profileError, setPage, loadProfile } = useApp();
  const { L } = useL();
  if (!currentId)
    return (
      <EmptyState icon={<Upload className="size-6" />} title={L("Aucun jeu de données chargé", "No dataset loaded")}>
        <p className="mb-4">{L("Importez un fichier ou connectez une base de données pour commencer l'analyse.", "Import a file or connect a database to start analysing.")}</p>
        <Button variant="primary" onClick={() => setPage("home")}>
          {L("Importer des données", "Import data")}
        </Button>
      </EmptyState>
    );
  if (profileError)
    return (
      <EmptyState icon={<AlertCircle className="size-6" />} title={L("Impossible d'analyser ce jeu de données", "Could not analyse this dataset")}>
        <p className="mb-4">{profileError}</p>
        <div className="flex justify-center gap-2">
          <Button icon={<RefreshCw className="size-4" />} onClick={() => void loadProfile()}>
            {L("Réessayer", "Retry")}
          </Button>
          <Button variant="primary" onClick={() => setPage("home")}>
            {L("Retour à l'import", "Back to import")}
          </Button>
        </div>
      </EmptyState>
    );
  if (!profile) return <PageSkeleton />;
  return <div className={profileLoading ? "pointer-events-none opacity-60 transition-opacity" : "transition-opacity"}>{children}</div>;
}

/** Glisser-déposer un fichier n'importe où dans l'application. */
function GlobalDrop() {
  const { setDroppedFile, setPage } = useApp();
  const { L } = useL();
  const [active, setActive] = useState(false);
  const depth = useRef(0);

  useEffect(() => {
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth.current++;
      setActive(true);
    };
    const leave = () => {
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setActive(false);
    };
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setActive(false);
      const f = e.dataTransfer?.files?.[0];
      if (f) {
        setDroppedFile(f);
        setPage("home");
      }
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, [setDroppedFile, setPage]);

  if (!active) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center bg-[#1b0609]/70 backdrop-blur-sm">
      <div className="animate-fade-up flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-[#ff4651] bg-[#1b0609]/80 px-14 py-12 text-white">
        <UploadCloud className="size-12 text-[#ff4651]" />
        <p className="text-lg font-semibold">{L("Déposez votre fichier pour l'analyser", "Drop your file to analyse it")}</p>
        <p className="text-sm text-white/60">CSV · Excel · JSON · XML · Parquet · SQLite…</p>
      </div>
    </div>
  );
}

export default function App() {
  const { init, page } = useApp();
  useEffect(() => {
    void init();
  }, [init]);

  let content: ReactNode;
  switch (page) {
    case "home":
      content = <Home />;
      break;
    case "guide":
      content = <Guide />;
      break;
    case "overview":
      content = <DataGuard><Overview /></DataGuard>;
      break;
    case "data":
      content = <DataGuard><DataPage /></DataGuard>;
      break;
    case "columns":
      content = <DataGuard><Columns /></DataGuard>;
      break;
    case "quality":
      content = <DataGuard><Quality /></DataGuard>;
      break;
    case "correlations":
      content = <DataGuard><Correlations /></DataGuard>;
      break;
    case "visualize":
      content = <DataGuard><Visualize /></DataGuard>;
      break;
    case "assistant":
      content = <DataGuard><Assistant /></DataGuard>;
      break;
  }

  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className={page === "assistant" ? "min-h-0 flex-1" : "min-h-0 flex-1 overflow-y-auto"}>
          <div key={page} className={page === "assistant" ? "animate-fade-up h-full" : "animate-fade-up mx-auto max-w-[1400px] p-4 sm:p-6"}>
            {content}
          </div>
        </main>
      </div>
      <SettingsModal />
      <OnboardingTour />
      <GlobalDrop />
      <Toasts />
    </div>
  );
}
