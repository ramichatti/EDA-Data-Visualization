import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Code2, Loader2, Play, Search, Table2 } from "lucide-react";
import { api } from "../api";
import { Button, Card, Segmented, inputCls } from "../components/ui";
import { useL } from "../i18n";
import { fmtInt, fmtNum } from "../lib/format";
import { getLang } from "../lib/lang";
import { useApp } from "../store";
import type { SqlResult } from "../types";

export default function DataPage() {
  const { L } = useL();
  const [tab, setTab] = useState<"preview" | "sql">("preview");
  return (
    <div className="space-y-4">
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "preview", label: <><Table2 className="size-4" /> {L("Aperçu des données", "Data preview")}</> },
          { value: "sql", label: <><Code2 className="size-4" /> {L("Requête SQL", "SQL query")}</> },
        ]}
      />
      {tab === "preview" ? <Preview /> : <SqlEditor />}
    </div>
  );
}

export function Cell({ v }: { v: unknown }) {
  if (v === null || v === undefined) return <span className="text-muted/70 italic">∅</span>;
  if (typeof v === "number") return <span className="tabular">{fmtNum(v, 6)}</span>;
  if (typeof v === "boolean") return <span>{getLang() === "fr" ? (v ? "Vrai" : "Faux") : v ? "True" : "False"}</span>;
  const s = String(v);
  if (s.trim() === "") return <span className="rounded bg-amber-100 px-1 text-[10px] text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">{getLang() === "fr" ? "vide" : "empty"}</span>;
  return <span title={s.length > 60 ? s : undefined}>{s.length > 80 ? s.slice(0, 80) + "…" : s}</span>;
}

function Preview() {
  const { currentId, profile, showColumn } = useApp();
  const { L } = useL();
  const [data, setData] = useState<{ columns: string[]; rows: unknown[][]; index: number[]; total: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const [limit, setLimit] = useState(50);
  const [sort, setSort] = useState<string | undefined>();
  const [desc, setDesc] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const types = useMemo(() => Object.fromEntries((profile?.columns ?? []).map((c) => [c.name, c])), [profile]);

  useEffect(() => {
    const id = setTimeout(() => {
      setQuery(search);
      setOffset(0);
    }, 350);
    return () => clearTimeout(id);
  }, [search]);

  useEffect(() => {
    if (!currentId) return;
    setLoading(true);
    api
      .rows(currentId, { offset, limit, sort, desc, search: query || undefined })
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [currentId, offset, limit, sort, desc, query]);

  const total = data?.total ?? 0;
  const page = Math.floor(offset / limit) + 1;
  const pages = Math.max(1, Math.ceil(total / limit));

  return (
    <Card
      title={L("Aperçu des données", "Data preview")}
      subtitle={data ? `${fmtInt(total)} ${L("ligne(s)", "row(s)")}${query ? L(" correspondant à la recherche", " matching the search") : ""} · ${L("cliquez sur un en-tête pour trier", "click a header to sort")}` : undefined}
      actions={
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted" />
          <input className={clsx(inputCls, "w-64 pl-9")} placeholder={L("Rechercher dans toutes les colonnes…", "Search all columns…")} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      }
      bodyClassName="px-0 pb-0"
    >
      {error && <p className="px-5 pb-3 text-sm text-brand-ink">{error}</p>}
      <div className={clsx("relative max-h-[calc(100vh-290px)] overflow-auto border-t border-line", loading && "opacity-60")}>
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="sticky left-0 z-20 border-b border-line bg-surface-2 px-3 py-2 text-right text-[11px] font-medium text-muted">#</th>
              {data?.columns.map((c) => {
                const col = types[c];
                return (
                  <th
                    key={c}
                    onClick={() => {
                      if (sort === c) setDesc(!desc);
                      else {
                        setSort(c);
                        setDesc(false);
                      }
                      setOffset(0);
                    }}
                    className="cursor-pointer border-b border-line bg-surface-2 px-3 py-2 text-left whitespace-nowrap select-none hover:bg-line/40"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                      {c}
                      {sort === c && (desc ? <ArrowDown className="size-3 text-brand" /> : <ArrowUp className="size-3 text-brand" />)}
                    </div>
                    {col && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          showColumn(c);
                        }}
                        className="text-[10px] font-normal text-muted hover:text-brand"
                      >
                        {col.semantic_label}
                        {col.missing_pct > 0 ? ` · ${col.missing_pct.toFixed(0)} % ${L("vides", "empty")}` : ""}
                      </button>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((r, i) => (
              <tr key={data.index[i]} className="hover:bg-surface-2">
                <td className="tabular sticky left-0 border-b border-line/60 bg-surface px-3 py-1.5 text-right text-[11px] text-muted">{data.index[i] + 1}</td>
                {r.map((v, j) => (
                  <td key={j} className="max-w-72 truncate border-b border-line/60 px-3 py-1.5 text-ink-2">
                    <Cell v={v} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {loading && !data && (
          <div className="flex justify-center py-16">
            <Loader2 className="size-5 animate-spin text-brand" />
          </div>
        )}
      </div>
      <div className="flex items-center justify-between border-t border-line px-5 py-3 text-xs text-muted">
        <div className="flex items-center gap-2">
          {L("Lignes par page", "Rows per page")}
          <select className="rounded-lg border border-line bg-surface px-2 py-1 text-ink" value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setOffset(0); }}>
            {[25, 50, 100, 250].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <span>
            {L("Page", "Page")} {fmtInt(page)} / {fmtInt(pages)}
          </span>
          <Button size="sm" variant="secondary" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - limit))} aria-label={L("Page précédente", "Previous page")}>
            <ChevronLeft className="size-4" />
          </Button>
          <Button size="sm" variant="secondary" disabled={offset + limit >= total} onClick={() => setOffset(offset + limit)} aria-label={L("Page suivante", "Next page")}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
    </Card>
  );
}

export function ResultTable({ result, maxHeight = 420 }: { result: SqlResult; maxHeight?: number }) {
  if (result.error) {
    return <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 font-mono text-xs text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">{result.error}</div>;
  }
  return (
    <div className="overflow-auto rounded-xl border border-line" style={{ maxHeight }}>
      <table className="w-full border-separate border-spacing-0 text-xs">
        <thead className="sticky top-0">
          <tr>
            {result.columns?.map((c) => (
              <th key={c} className="border-b border-line bg-surface-2 px-3 py-1.5 text-left font-semibold whitespace-nowrap text-ink">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {result.rows?.map((r, i) => (
            <tr key={i} className="hover:bg-surface-2">
              {r.map((v, j) => (
                <td key={j} className="max-w-64 truncate border-b border-line/60 px-3 py-1 text-ink-2">
                  <Cell v={v} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {result.rows?.length === 0 && <p className="p-3 text-xs text-muted">{getLang() === "fr" ? "Aucune ligne." : "No rows."}</p>}
    </div>
  );
}

function SqlEditor() {
  const { currentId, profile } = useApp();
  const { L } = useL();
  const firstCat = profile?.columns.find((c) => c.semantic_type === "categorical")?.name;
  const firstNum = profile?.columns.find((c) => c.semantic_type === "numeric" && !c.stored_as_text)?.name;
  const examples = useMemo(() => {
    const ex: { label: string; sql: string }[] = [{ label: L("100 premières lignes", "First 100 rows"), sql: "SELECT *\nFROM data\nLIMIT 100" }];
    if (firstCat)
      ex.push({ label: L(`Répartition par ${firstCat}`, `Breakdown by ${firstCat}`), sql: `SELECT "${firstCat}", COUNT(*) AS n\nFROM data\nGROUP BY 1\nORDER BY n DESC` });
    if (firstCat && firstNum)
      ex.push({
        label: L(`${firstNum} par ${firstCat}`, `${firstNum} by ${firstCat}`),
        sql: `SELECT "${firstCat}",\n       COUNT(*) AS n,\n       ROUND(AVG("${firstNum}"), 2) AS average,\n       ROUND(SUM("${firstNum}"), 2) AS total\nFROM data\nGROUP BY 1\nORDER BY total DESC`,
      });
    ex.push({ label: L("Résumé statistique", "Statistical summary"), sql: "SUMMARIZE data" });
    return ex;
  }, [firstCat, firstNum, L]);

  const [sql, setSql] = useState(examples[1]?.sql ?? examples[0].sql);
  const [result, setResult] = useState<SqlResult | null>(null);
  const [running, setRunning] = useState(false);

  const run = async () => {
    if (!currentId) return;
    setRunning(true);
    try {
      setResult(await api.sql(currentId, sql));
    } catch (e) {
      setResult({ error: (e as Error).message });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_280px]">
      <Card
        title={L("Éditeur SQL", "SQL editor")}
        subtitle={<>{L("Dialecte DuckDB · la table s'appelle", "DuckDB dialect · the table is called")} <code className="rounded bg-surface-2 px-1">data</code> · {L("Ctrl + Entrée pour exécuter", "Ctrl + Enter to run")}</>}
        actions={
          <Button variant="primary" icon={<Play className="size-4" />} loading={running} onClick={run}>
            {L("Exécuter", "Run")}
          </Button>
        }
      >
        <textarea
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              void run();
            }
          }}
          spellCheck={false}
          className="h-44 w-full resize-y rounded-xl border border-line-strong bg-surface-2 p-3 font-mono text-[13px] leading-relaxed text-ink focus:border-brand focus:ring-2 focus:ring-brand/15 focus:outline-none"
        />
        {result && (
          <div className="mt-4">
            {!result.error && (
              <p className="mb-2 text-xs text-muted">
                {fmtInt(result.row_count)} {L("ligne(s)", "row(s)")}{result.truncated ? L(" (limité à 1 000)", " (limited to 1,000)") : ""} · {result.elapsed_ms} ms
              </p>
            )}
            <ResultTable result={result} maxHeight={460} />
          </div>
        )}
      </Card>
      <Card title={L("Exemples", "Examples")} subtitle={L("Cliquez pour insérer", "Click to insert")}>
        <ul className="space-y-1.5">
          {examples.map((e) => (
            <li key={e.label}>
              <button onClick={() => setSql(e.sql)} className="w-full rounded-xl border border-line px-3 py-2 text-left text-xs text-ink-2 hover:border-brand hover:bg-brand-soft">
                {e.label}
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-4 border-t border-line pt-4 text-xs text-muted">
          <p className="mb-1 font-medium text-ink-2">{L("Colonnes", "Columns")}</p>
          <div className="flex max-h-60 flex-wrap gap-1 overflow-y-auto">
            {profile?.columns.map((c) => (
              <button
                key={c.name}
                onClick={() => setSql((s) => `${s}${s.endsWith(" ") || s.endsWith("\n") ? "" : " "}"${c.name}"`)}
                className="rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink-2 hover:bg-brand-soft hover:text-brand-ink"
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
