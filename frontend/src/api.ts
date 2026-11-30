import { getLang } from "./lib/lang";
import type { ChatMessage, DatasetInfo, Health, Profile, SqlResult } from "./types";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const offline = () =>
  getLang() === "fr"
    ? "Serveur DataVision injoignable. Vérifiez que le backend est démarré (start.bat)."
    : "DataVision server unreachable. Make sure the backend is running (start.bat).";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { ...(init?.headers ?? {}), "X-Lang": getLang() } });
  } catch {
    throw new ApiError(offline(), 0);
  }
  if (!res.ok) {
    let msg = `${getLang() === "fr" ? "Erreur" : "Error"} ${res.status}`;
    try {
      const body = await res.json();
      if (typeof body.detail === "string") msg = body.detail;
      else if (Array.isArray(body.detail)) msg = body.detail.map((d: { msg: string }) => d.msg).join(" · ");
    } catch {
      /* corps non JSON */
    }
    throw new ApiError(msg, res.status);
  }
  return res.json() as Promise<T>;
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export type LoadResponse =
  | { status: "loaded"; dataset: DatasetInfo }
  | { status: "choose"; upload_id: string; choice_kind: "sheet" | "table"; choices: string[]; filename: string };

export interface DBConnection {
  type?: string;
  url?: string;
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  password?: string;
  windows_auth?: boolean;
}

export interface AISettings {
  ai_configured: boolean;
  api_key_hint: string | null;
  ai_model: string;
  ai_effort: string;
  ai_send_sample_rows: boolean;
  ai_sample_rows: number;
}

export const api = {
  health: () => request<Health>("/api/health"),
  settings: () => request<AISettings>("/api/settings"),
  saveSettings: (body: Partial<AISettings> & { api_key?: string; remember?: boolean }) =>
    request<AISettings>("/api/settings", json(body)),

  upload: (file: File, opts: { delimiter?: string; encoding?: string } = {}, onProgress?: (p: number) => void) =>
    new Promise<LoadResponse>((resolve, reject) => {
      const form = new FormData();
      form.append("file", file);
      if (opts.delimiter) form.append("delimiter", opts.delimiter);
      if (opts.encoding) form.append("encoding", opts.encoding);
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/upload");
      xhr.setRequestHeader("X-Lang", getLang());
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
      xhr.onload = () => {
        let body: { detail?: string } & Record<string, unknown> = {};
        try {
          body = JSON.parse(xhr.responseText);
        } catch {
          /* ignore */
        }
        if (xhr.status >= 200 && xhr.status < 300) resolve(body as unknown as LoadResponse);
        else reject(new ApiError(typeof body.detail === "string" ? body.detail : `Error ${xhr.status}`, xhr.status));
      };
      xhr.onerror = () => reject(new ApiError(offline(), 0));
      xhr.send(form);
    }),
  choose: (uploadId: string, choice: string) => request<LoadResponse>(`/api/upload/${uploadId}/choose`, json({ choice })),
  demo: () => request<LoadResponse>("/api/samples/demo", { method: "POST" }),
  dbTables: (conn: DBConnection) => request<{ tables: string[] }>("/api/db/tables", json(conn)),
  dbLoad: (body: { connection: DBConnection; table?: string; query?: string; limit: number }) =>
    request<LoadResponse>("/api/db/load", json(body)),

  datasets: () => request<DatasetInfo[]>("/api/datasets"),
  deleteDataset: (id: string) => request(`/api/datasets/${id}`, { method: "DELETE" }),
  profile: (id: string) => request<Profile>(`/api/datasets/${id}/profile`),
  rows: (id: string, p: { offset: number; limit: number; sort?: string; desc?: boolean; search?: string }) => {
    const q = new URLSearchParams({ offset: String(p.offset), limit: String(p.limit) });
    if (p.sort) q.set("sort", p.sort);
    if (p.desc) q.set("desc", "true");
    if (p.search) q.set("search", p.search);
    return request<{ columns: string[]; rows: unknown[][]; index: number[]; total: number }>(
      `/api/datasets/${id}/rows?${q}`,
    );
  },
  sql: (id: string, query: string) => request<SqlResult>(`/api/datasets/${id}/sql`, json({ query })),
  chart: (id: string, spec: Record<string, unknown>) => request<ChartData>(`/api/datasets/${id}/chart`, json(spec)),
  chatLog: (id: string) => request<ChatMessage[]>(`/api/datasets/${id}/ai/chat`),
  resetChat: (id: string) => request(`/api/datasets/${id}/ai/chat`, { method: "DELETE" }),
  explanation: (id: string) => request<{ text: string | null; lang: string | null }>(`/api/datasets/${id}/ai/explain`),
  exportUrl: (id: string, kind: "report" | "profile" | "csv") => `/api/datasets/${id}/export/${kind}?lang=${getLang()}`,
};

export interface ChartData {
  type: string;
  categories?: (string | number)[];
  series?: { name: string; data: unknown[] }[];
  edges?: number[];
  counts?: number[];
  boxes?: number[][];
  outliers?: number[][];
  x?: string;
  y?: string;
  agg?: string;
  correlation?: number | null;
  trend?: number[][] | null;
  sampled?: boolean;
  total?: number;
  truncated?: number;
  freq?: string;
}

/** Événements diffusés par les routes IA (Server-Sent Events). */
export type StreamEvent =
  | { type: "status"; text: string }
  | { type: "text"; text: string }
  | { type: "tool_call"; id: string; query: string; purpose: string }
  | { type: "tool_result"; id: string; result: SqlResult }
  | { type: "done"; model?: string }
  | { type: "error"; message: string };

export async function streamPost(
  url: string,
  body: unknown,
  onEvent: (e: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Lang": getLang() },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") return;
    onEvent({ type: "error", message: offline() });
    return;
  }
  if (!res.ok || !res.body) {
    let msg = `Error ${res.status}`;
    try {
      const b = await res.json();
      if (typeof b.detail === "string") msg = b.detail;
    } catch {
      /* ignore */
    }
    onEvent({ type: "error", message: msg });
    return;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buffer.indexOf("\n\n")) >= 0) {
        const chunk = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        const line = chunk.split("\n").find((l) => l.startsWith("data: "));
        if (line) {
          try {
            onEvent(JSON.parse(line.slice(6)));
          } catch {
            /* fragment invalide */
          }
        }
      }
    }
  } catch (e) {
    if ((e as Error).name !== "AbortError") onEvent({ type: "error", message: getLang() === "fr" ? "Connexion interrompue." : "Connection interrupted." });
  }
}
