import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import {
  ArrowRight,
  Braces,
  CheckCircle2,
  Clock,
  Code2,
  Database,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  Layers,
  Plug,
  Server,
  Sheet,
  Table2,
  UploadCloud,
  X,
} from "lucide-react";
import { api, type DBConnection, type LoadResponse } from "../api";
import Modal from "../components/Modal";
import { Button, Card, Field, inputCls, Segmented } from "../components/ui";
import { useL } from "../i18n";
import { fmtInt, timeAgo } from "../lib/format";
import { useApp } from "../store";

const FORMATS = [
  { label: "CSV / TSV / TXT", icon: <FileText className="size-4" />, ext: ".csv .tsv .txt" },
  { label: "Excel / ODS", icon: <FileSpreadsheet className="size-4" />, ext: ".xlsx .xls .ods" },
  { label: "JSON / JSONL", icon: <Braces className="size-4" />, ext: ".json .jsonl .geojson" },
  { label: "XML", icon: <Code2 className="size-4" />, ext: ".xml" },
  { label: "Parquet / Feather", icon: <Layers className="size-4" />, ext: ".parquet .feather" },
  { label: "SQLite / Stata / SAS", icon: <Database className="size-4" />, ext: ".db .sqlite .dta .sas7bdat" },
];

const ACCEPT =
  ".csv,.tsv,.txt,.tab,.dat,.xlsx,.xlsm,.xls,.ods,.json,.jsonl,.ndjson,.geojson,.xml,.parquet,.pq,.feather,.arrow,.db,.sqlite,.sqlite3,.dta,.sas7bdat";

export default function Home() {
  const { datasets, openDataset, health, droppedFile, setDroppedFile, toast } = useApp();
  const { L } = useL();
  const [mode, setMode] = useState<"file" | "db">("file");
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [choice, setChoice] = useState<Extract<LoadResponse, { status: "choose" }> | null>(null);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleResponse = useCallback(
    async (res: LoadResponse) => {
      if (res.status === "choose") setChoice(res);
      else {
        toast("success", L(`« ${res.dataset.name} » chargé : ${fmtInt(res.dataset.rows)} lignes`, `"${res.dataset.name}" loaded: ${fmtInt(res.dataset.rows)} rows`));
        await openDataset(res.dataset, "overview");
      }
    },
    [openDataset, toast, L],
  );

  const onFile = useCallback(
    async (file: File) => {
      setError(null);
      setMode("file");
      setBusy(L(`Import de « ${file.name} »…`, `Uploading "${file.name}"…`));
      setProgress(0);
      try {
        const res = await api.upload(file, {}, (p) => {
          setProgress(p);
          if (p >= 1) setBusy(L(`Lecture et analyse de « ${file.name} »…`, `Reading and analysing "${file.name}"…`));
        });
        await handleResponse(res);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(null);
      }
    },
    [handleResponse, L],
  );

  // Fichier déposé ailleurs dans l'application
  useEffect(() => {
    if (droppedFile) {
      const f = droppedFile;
      setDroppedFile(null);
      void onFile(f);
    }
  }, [droppedFile, setDroppedFile, onFile]);

  const onDemo = async () => {
    setError(null);
    setBusy(L("Chargement du jeu de démonstration…", "Loading the demo dataset…"));
    try {
      await handleResponse(await api.demo());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1b0609] via-[#3a070c] to-[#6b0a12] p-6 text-white sm:p-8">
        <div className="pointer-events-none absolute -top-24 -right-24 size-80 rotate-45 bg-gradient-to-b from-[#ff2a36]/25 to-transparent" />
        <div className="pointer-events-none absolute -right-10 -bottom-32 size-72 rotate-45 border border-[#ff2a36]/30" />
        <div className="relative flex flex-wrap items-center gap-6 sm:gap-8">
          <img src="/logo-mark.png" alt="DataVision" className="size-20 rounded-3xl shadow-2xl ring-1 ring-white/15 sm:size-24" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold tracking-[0.25em] text-white/50 uppercase">Turning data into vision</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              {L("Comprenez vos données", "Understand your data")}{" "}
              <span className="text-[#ff4651]">{L("en quelques minutes", "in minutes")}</span>
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-white/70">
              {L(
                "Importez un fichier ou une table : DataVision profile chaque colonne, mesure la qualité, révèle les corrélations, et son assistant IA vous explique ce que racontent les données.",
                "Import a file or a table: DataVision profiles every column, measures quality, reveals correlations, and its AI assistant explains what the data is telling you.",
              )}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Button variant="primary" size="lg" icon={<FlaskConical className="size-4" />} onClick={onDemo} disabled={!!busy}>
              {L("Essayer avec un exemple", "Try with a sample")}
            </Button>
            <span className="text-center text-[11px] text-white/45">{L("Ventes fictives avec défauts de qualité", "Fictional sales with quality defects")}</span>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card
          title={L("Nouvelle source de données", "New data source")}
          actions={
            <Segmented
              value={mode}
              onChange={setMode}
              size="sm"
              options={[
                { value: "file", label: <><UploadCloud className="size-3.5" /> {L("Fichier", "File")}</> },
                { value: "db", label: <><Server className="size-3.5" /> {L("Base de données", "Database")}</> },
              ]}
            />
          }
        >
          {mode === "file" ? (
            <>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDrag(true);
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={() => setDrag(false)}
                onClick={() => !busy && inputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
                className={clsx(
                  "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-14 text-center transition-all",
                  drag ? "scale-[1.01] border-brand bg-brand-soft" : "border-line-strong hover:border-brand/60 hover:bg-surface-2",
                  busy && "pointer-events-none opacity-80",
                )}
              >
                <div className={clsx("mb-4 rounded-2xl bg-brand-soft p-4 text-brand", busy && "animate-pulse")}>
                  <UploadCloud className="size-8" />
                </div>
                {busy ? (
                  <>
                    <p className="font-medium text-ink">{busy}</p>
                    <div className="mt-4 h-1.5 w-64 overflow-hidden rounded-full bg-line">
                      <div
                        className={clsx("h-full rounded-full bg-brand transition-all", progress >= 1 && "animate-pulse")}
                        style={{ width: `${Math.max(5, progress * 100)}%` }}
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-base font-semibold text-ink">{L("Glissez-déposez votre fichier ici", "Drag & drop your file here")}</p>
                    <p className="mt-1 text-sm text-muted">
                      {L("ou", "or")}{" "}
                      <span className="font-medium text-brand underline-offset-2 hover:underline">{L("parcourez votre ordinateur", "browse your computer")}</span> ·{" "}
                      {L("jusqu'à", "up to")} {health?.max_upload_mb ?? 500} {L("Mo", "MB")}
                    </p>
                  </>
                )}
                <input
                  ref={inputRef}
                  type="file"
                  accept={ACCEPT}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void onFile(f);
                    e.target.value = "";
                  }}
                />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {FORMATS.map((f) => (
                  <div key={f.label} className="flex items-center gap-2.5 rounded-xl border border-line px-3 py-2">
                    <span className="text-brand">{f.icon}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-medium text-ink">{f.label}</span>
                      <span className="block truncate text-[10px] text-muted">{f.ext}</span>
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-muted">
                {L(
                  "Encodage et séparateur détectés automatiquement · Excel multi-feuilles et SQLite multi-tables : vous choisissez · JSON imbriqué aplati automatiquement · Astuce : déposez un fichier n'importe où dans l'application.",
                  "Encoding and delimiter detected automatically · Multi-sheet Excel and multi-table SQLite: you choose · Nested JSON flattened automatically · Tip: drop a file anywhere in the app.",
                )}
              </p>
            </>
          ) : (
            <DatabaseForm onLoaded={handleResponse} setError={setError} />
          )}
          {error && (
            <div className="animate-fade-up mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
              <X className="mt-0.5 size-4 shrink-0" />
              <span className="flex-1">{error}</span>
              <button onClick={() => setError(null)} className="text-xs underline">
                OK
              </button>
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <Card title={L("Jeux de données ouverts", "Open datasets")} subtitle={L("Conservés en mémoire pendant la session", "Kept in memory during the session")}>
            {datasets.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted">{L("Aucun pour l'instant.", "None yet.")}</p>
            ) : (
              <ul className="-mx-2 space-y-1">
                {datasets.map((d) => (
                  <li key={d.id}>
                    <button onClick={() => void openDataset(d, "overview")} className="group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-surface-2">
                      <span className="rounded-lg bg-brand-soft p-2 text-brand">
                        <Table2 className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">{d.name}</span>
                        <span className="flex items-center gap-1 text-[11px] text-muted">
                          {fmtInt(d.rows)} × {fmtInt(d.columns)} · <Clock className="size-3" /> {timeAgo(d.created_at)}
                        </span>
                      </span>
                      <ArrowRight className="size-4 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title={L("Ce que DataVision analyse", "What DataVision analyses")}>
            <ul className="space-y-2.5 text-sm text-ink-2">
              {[
                L("Profil de chaque colonne : type, statistiques, distribution", "Profile of every column: type, statistics, distribution"),
                L("Score de qualité : complétude, unicité, validité, cohérence", "Quality score: completeness, uniqueness, validity, consistency"),
                L("Valeurs manquantes, doublons, aberrations, formats invalides", "Missing values, duplicates, outliers, invalid formats"),
                L("Corrélations numériques et associations catégorielles", "Numeric correlations and categorical associations"),
                L("Explications et réponses de l'assistant IA", "Explanations and answers from the AI assistant"),
              ].map((t) => (
                <li key={t} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" />
                  {t}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <ChoiceModal
        choice={choice}
        onClose={() => setChoice(null)}
        onPick={async (c) => {
          if (!choice) return;
          setBusy(L("Chargement…", "Loading…"));
          try {
            const res = await api.choose(choice.upload_id, c);
            setChoice(null);
            await handleResponse(res);
          } catch (e) {
            setError((e as Error).message);
            setChoice(null);
          } finally {
            setBusy(null);
          }
        }}
      />
    </div>
  );
}

function ChoiceModal({
  choice,
  onClose,
  onPick,
}: {
  choice: Extract<LoadResponse, { status: "choose" }> | null;
  onClose: () => void;
  onPick: (c: string) => void;
}) {
  const { L } = useL();
  const [filter, setFilter] = useState("");
  if (!choice) return null;
  const isSheet = choice.choice_kind === "sheet";
  const items = choice.choices.filter((c) => c.toLowerCase().includes(filter.toLowerCase()));
  return (
    <Modal open onClose={onClose} title={isSheet ? L("Choisissez une feuille", "Choose a sheet") : L("Choisissez une table", "Choose a table")}>
      <div className="px-6 pt-2 pb-6">
        <p className="mb-3 text-sm text-muted">
          {L(
            `« ${choice.filename} » contient ${choice.choices.length} ${isSheet ? "feuilles" : "tables"}. Laquelle voulez-vous analyser ?`,
            `"${choice.filename}" contains ${choice.choices.length} ${isSheet ? "sheets" : "tables"}. Which one do you want to analyse?`,
          )}
        </p>
        {choice.choices.length > 8 && (
          <input className={clsx(inputCls, "mb-3")} placeholder={L("Filtrer…", "Filter…")} value={filter} onChange={(e) => setFilter(e.target.value)} />
        )}
        <ul className="max-h-80 space-y-1 overflow-y-auto">
          {items.map((c) => (
            <li key={c}>
              <button
                onClick={() => onPick(c)}
                className="flex w-full items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-left text-sm font-medium text-ink hover:border-brand hover:bg-brand-soft"
              >
                {isSheet ? <Sheet className="size-4 text-brand" /> : <Table2 className="size-4 text-brand" />}
                {c}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}

function DatabaseForm({ onLoaded, setError }: { onLoaded: (r: LoadResponse) => Promise<void>; setError: (e: string | null) => void }) {
  const { health } = useApp();
  const { L } = useL();
  const dbs = health?.databases ?? {
    postgresql: { label: "PostgreSQL", port: 5432 },
    mysql: { label: "MySQL / MariaDB", port: 3306 },
    mssql: { label: "SQL Server", port: 1433 },
    oracle: { label: "Oracle", port: 1521 },
    sqlite: { label: "SQLite", port: null },
  };
  const [useUrl, setUseUrl] = useState(false);
  const [conn, setConn] = useState<DBConnection>({ type: "postgresql", host: "localhost", port: 5432 });
  const [tables, setTables] = useState<string[] | null>(null);
  const [table, setTable] = useState("");
  const [source, setSource] = useState<"table" | "query">("table");
  const [query, setQuery] = useState("SELECT *\nFROM my_table\nWHERE 1 = 1");
  const [limit, setLimit] = useState(200000);
  const [loading, setLoading] = useState<"test" | "load" | null>(null);

  const set = (patch: Partial<DBConnection>) => {
    setConn((c) => ({ ...c, ...patch }));
    setTables(null);
  };
  const payload = (): DBConnection => (useUrl ? { url: conn.url } : { ...conn, url: undefined });

  const test = async () => {
    setError(null);
    setLoading("test");
    try {
      const r = await api.dbTables(payload());
      setTables(r.tables);
      setTable(r.tables[0] ?? "");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(null);
    }
  };

  const load = async () => {
    setError(null);
    setLoading("load");
    try {
      const r = await api.dbLoad({
        connection: payload(),
        table: source === "table" ? table : undefined,
        query: source === "query" ? query : undefined,
        limit,
      });
      await onLoaded(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(null);
    }
  };

  const isSqlite = conn.type === "sqlite";
  const chip = (active: boolean) =>
    clsx(
      "rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors",
      active ? "border-brand bg-brand-soft text-brand-ink" : "border-line text-ink-2 hover:border-line-strong",
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {Object.entries(dbs).map(([k, v]) => (
          <button
            key={k}
            onClick={() => {
              setUseUrl(false);
              set({ type: k, port: v.port ?? undefined });
            }}
            className={chip(!useUrl && conn.type === k)}
          >
            {k === "sqlite" ? L("SQLite (chemin local)", "SQLite (local path)") : v.label}
          </button>
        ))}
        <button
          onClick={() => {
            setUseUrl(true);
            setTables(null);
          }}
          className={chip(useUrl)}
        >
          {L("URL SQLAlchemy", "SQLAlchemy URL")}
        </button>
      </div>

      {useUrl ? (
        <Field label={L("URL de connexion", "Connection URL")} hint={L("Ex. postgresql+psycopg2://user:motdepasse@serveur:5432/base", "e.g. postgresql+psycopg2://user:password@server:5432/db")}>
          <input className={inputCls} value={conn.url ?? ""} onChange={(e) => set({ url: e.target.value })} placeholder="dialect+driver://…" />
        </Field>
      ) : isSqlite ? (
        <Field label={L("Chemin du fichier SQLite", "SQLite file path")} hint={L("Ou importez simplement le fichier .db depuis l'onglet Fichier.", "Or simply import the .db file from the File tab.")}>
          <input className={inputCls} value={conn.database ?? ""} onChange={(e) => set({ database: e.target.value })} placeholder="C:\\data\\base.db" />
        </Field>
      ) : (
        <div className="grid gap-3 sm:grid-cols-6">
          <div className="sm:col-span-4">
            <Field label={L("Serveur", "Host")}>
              <input className={inputCls} value={conn.host ?? ""} onChange={(e) => set({ host: e.target.value })} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Port">
              <input className={inputCls} type="number" value={conn.port ?? ""} onChange={(e) => set({ port: Number(e.target.value) || undefined })} />
            </Field>
          </div>
          <div className="sm:col-span-6">
            <Field label={conn.type === "oracle" ? L("Service (service_name)", "Service (service_name)") : L("Base de données", "Database")}>
              <input className={inputCls} value={conn.database ?? ""} onChange={(e) => set({ database: e.target.value })} />
            </Field>
          </div>
          {conn.type === "mssql" && (
            <label className="flex items-center gap-2 text-xs text-ink-2 sm:col-span-6">
              <input type="checkbox" className="accent-[var(--brand)]" checked={!!conn.windows_auth} onChange={(e) => set({ windows_auth: e.target.checked })} />
              {L("Authentification Windows (sans identifiant)", "Windows authentication (no credentials)")}
            </label>
          )}
          {!(conn.type === "mssql" && conn.windows_auth) && (
            <>
              <div className="sm:col-span-3">
                <Field label={L("Utilisateur", "Username")}>
                  <input className={inputCls} autoComplete="off" value={conn.username ?? ""} onChange={(e) => set({ username: e.target.value })} />
                </Field>
              </div>
              <div className="sm:col-span-3">
                <Field label={L("Mot de passe", "Password")}>
                  <input className={inputCls} type="password" autoComplete="off" value={conn.password ?? ""} onChange={(e) => set({ password: e.target.value })} />
                </Field>
              </div>
            </>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button icon={<Plug className="size-4" />} onClick={test} loading={loading === "test"}>
          {L("Se connecter & lister les tables", "Connect & list tables")}
        </Button>
        {tables && (
          <span className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="size-4" /> {L("Connexion réussie", "Connected")} · {tables.length} table(s)
          </span>
        )}
      </div>

      {tables && (
        <div className="animate-fade-up space-y-3 rounded-2xl border border-line bg-surface-2 p-4">
          <Segmented
            size="sm"
            value={source}
            onChange={setSource}
            options={[
              { value: "table", label: L("Table complète", "Whole table") },
              { value: "query", label: L("Requête SQL", "SQL query") },
            ]}
          />
          {source === "table" ? (
            <Field label={L("Table ou vue", "Table or view")}>
              <select className={inputCls} value={table} onChange={(e) => setTable(e.target.value)}>
                {tables.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
          ) : (
            <Field label={L("Requête (lecture seule : SELECT / WITH)", "Query (read-only: SELECT / WITH)")}>
              <textarea className={clsx(inputCls, "h-28 py-2 font-mono text-xs")} value={query} onChange={(e) => setQuery(e.target.value)} spellCheck={false} />
            </Field>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <Field label={L("Nombre maximum de lignes", "Maximum rows")}>
              <input className={clsx(inputCls, "w-40")} type="number" min={1} value={limit} onChange={(e) => setLimit(Number(e.target.value) || 1)} />
            </Field>
            <Button variant="primary" icon={<ArrowRight className="size-4" />} onClick={load} loading={loading === "load"}>
              {L("Charger & analyser", "Load & analyse")}
            </Button>
          </div>
        </div>
      )}
      <p className="text-[11px] text-muted">
        {L(
          "Les identifiants servent uniquement à la connexion et ne sont pas enregistrés. SQL Server nécessite le pilote « ODBC Driver for SQL Server ».",
          "Credentials are only used to connect and are never stored. SQL Server requires the \"ODBC Driver for SQL Server\".",
        )}
      </p>
    </div>
  );
}
