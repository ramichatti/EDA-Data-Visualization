"""API FastAPI de DataVision."""

from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Any

import pandas as pd
from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import __version__
from .ai import reset_chat, stream_chat, stream_explanation
from .charts import ChartError, build_chart
from .config import ENV_FILE, settings
from .i18n import AppError, err, norm_lang
from .loaders import DB_TYPES, FILE_KINDS, KIND_LABELS, LoadError, db_list_tables, db_load, demo_dataset, load_file
from .report import build_report
from .sqlengine import run_sql
from .store import Dataset, store
from .utils import cell_to_display, new_id, to_jsonable

app = FastAPI(title="DataVision API", version=__version__)

# Remove orphan upload files from a previous session
for _old in settings.upload_dir.glob("*"):
    try:
        _old.unlink()
    except OSError:
        pass
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ----------------------------------------------------------------------------
# Helpers
# ----------------------------------------------------------------------------

def lang_of(request: Request) -> str:
    """UI language: X-Lang header or ?lang= query parameter."""
    return norm_lang(request.headers.get("x-lang") or request.query_params.get("lang"))


@app.exception_handler(AppError)
async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    status = 404 if exc.key in ("dataset_not_found", "upload_expired") else 422
    return JSONResponse({"detail": exc.message(lang_of(request)), "code": exc.key}, status_code=status)


def _get(ds_id: str) -> Dataset:
    ds = store.get(ds_id)
    if ds is None:
        raise AppError("dataset_not_found")
    return ds


def _loaded(ds: Dataset) -> dict[str, Any]:
    return {"status": "loaded", "dataset": ds.info()}


def _safe_name(filename: str) -> str:
    base = Path(filename).name
    return re.sub(r"[^\w.\- ]", "_", base)[:120] or "fichier"


def _sse_response(gen: Any) -> StreamingResponse:
    return StreamingResponse(
        gen, media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# ----------------------------------------------------------------------------
# Santé & paramètres
# ----------------------------------------------------------------------------

@app.get("/api/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "version": __version__,
        "ai_configured": settings.ai_configured(),
        "ai_model": settings.ai_model,
        "formats": sorted(FILE_KINDS),
        "kinds": KIND_LABELS,
        "databases": {k: {"label": v["label"], "port": v["port"]} for k, v in DB_TYPES.items()},
        "max_upload_mb": settings.max_upload_mb,
    }


@app.get("/api/settings")
def get_settings() -> dict[str, Any]:
    key = settings.api_key()
    return {
        "ai_configured": settings.ai_configured(),
        "api_key_hint": f"…{key[-4:]}" if key else None,
        "ai_model": settings.ai_model,
        "ai_effort": settings.ai_effort,
        "ai_send_sample_rows": settings.ai_send_sample_rows,
        "ai_sample_rows": settings.ai_sample_rows,
    }


class SettingsIn(BaseModel):
    api_key: str | None = None
    remember: bool = False
    ai_effort: str | None = None
    ai_send_sample_rows: bool | None = None
    ai_sample_rows: int | None = Field(default=None, ge=0, le=100)


def _write_env(key: str, value: str) -> None:
    lines = ENV_FILE.read_text(encoding="utf-8").splitlines() if ENV_FILE.exists() else []
    lines = [ln for ln in lines if not ln.startswith(f"{key}=")]
    lines.append(f"{key}={value}")
    ENV_FILE.write_text("\n".join(lines) + "\n", encoding="utf-8")


@app.post("/api/settings")
def update_settings(body: SettingsIn) -> dict[str, Any]:
    if body.api_key is not None:
        key = body.api_key.strip()
        settings.runtime_api_key = key or None
        if body.remember and key:
            _write_env("ANTHROPIC_API_KEY", key)
            os.environ["ANTHROPIC_API_KEY"] = key
    if body.ai_effort in {"low", "medium", "high", "xhigh", "max"}:
        settings.ai_effort = body.ai_effort
    if body.ai_send_sample_rows is not None:
        settings.ai_send_sample_rows = body.ai_send_sample_rows
    if body.ai_sample_rows is not None:
        settings.ai_sample_rows = body.ai_sample_rows
    return get_settings()


# ----------------------------------------------------------------------------
# Chargement des données
# ----------------------------------------------------------------------------

@app.post("/api/upload")
async def upload(
    request: Request,
    file: UploadFile = File(...),
    delimiter: str | None = Form(None),
    encoding: str | None = Form(None),
) -> dict[str, Any]:
    filename = file.filename or "fichier"
    try:
        from .loaders import detect_kind

        detect_kind(filename)
    except LoadError:
        raise

    path = settings.upload_dir / f"{new_id()}_{_safe_name(filename)}"
    max_bytes = settings.max_upload_mb * 1024 * 1024
    size = 0
    with open(path, "wb") as out:
        while chunk := await file.read(1024 * 1024):
            size += len(chunk)
            if size > max_bytes:
                out.close()
                path.unlink(missing_ok=True)
                raise HTTPException(413, err("too_large", lang_of(request), mb=settings.max_upload_mb))
            out.write(chunk)

    options = {"delimiter": delimiter or None, "encoding": encoding or None}
    try:
        result = load_file(path, filename, options)
    except LoadError:
        path.unlink(missing_ok=True)
        raise

    if result.choices:
        pending = store.add_pending(path, filename, result.choices, result.choice_kind or "", options)
        return {"status": "choose", "upload_id": pending.id, "choice_kind": result.choice_kind,
                "choices": result.choices, "filename": filename}

    path.unlink(missing_ok=True)
    return _finish_load(result.df, filename, result.meta, size)


def _finish_load(df: pd.DataFrame | None, filename: str, meta: dict[str, Any], size: int | None) -> dict[str, Any]:
    if df is None or df.shape[1] == 0:
        raise AppError("no_table_data")
    name = Path(filename).stem
    if meta.get("sheet") and len(meta.get("sheets", [])) > 1:
        name += f" · {meta['sheet']}"
    if meta.get("table") and meta.get("kind") == "sqlite":
        name += f" · {meta['table']}"
    source = {**to_jsonable(meta), "filename": filename, "size": size}
    ds = store.add(name, df, source)
    return _loaded(ds)


class ChoiceIn(BaseModel):
    choice: str


@app.post("/api/upload/{upload_id}/choose")
def choose(upload_id: str, body: ChoiceIn) -> dict[str, Any]:
    pending = store.get_pending(upload_id)
    if pending is None:
        raise AppError("upload_expired")
    if body.choice not in pending.choices:
        raise AppError("invalid_choice")
    result = load_file(pending.path, pending.filename, {**pending.options, "choice": body.choice})
    size = pending.path.stat().st_size if pending.path.exists() else None
    return _finish_load(result.df, pending.filename, result.meta, size)


@app.post("/api/samples/demo")
def load_demo() -> dict[str, Any]:
    df = demo_dataset()
    ds = store.add("ventes_demo", df, {"kind": "sample", "kind_label": KIND_LABELS["sample"], "filename": "ventes_demo.csv"})
    return _loaded(ds)


class DBConn(BaseModel):
    type: str | None = None
    url: str | None = None
    host: str | None = None
    port: int | None = None
    database: str | None = None
    username: str | None = None
    password: str | None = None
    windows_auth: bool = False


class DBLoadIn(BaseModel):
    connection: DBConn
    table: str | None = None
    query: str | None = None
    limit: int = Field(default=settings.db_default_row_limit, ge=1, le=5_000_000)


@app.post("/api/db/tables")
def db_tables(conn: DBConn) -> dict[str, Any]:
    return {"tables": db_list_tables(conn.model_dump())}


@app.post("/api/db/load")
def db_load_route(body: DBLoadIn) -> dict[str, Any]:
    result = db_load(body.connection.model_dump(), body.table, body.query, body.limit)
    df = result.df
    if df is None or df.shape[1] == 0:
        raise AppError("no_columns")
    db_name = body.connection.database or body.connection.type or "base"
    name = body.table or "requête SQL"
    source = {**to_jsonable(result.meta), "filename": f"{Path(str(db_name)).name} · {name}", "size": None}
    ds = store.add(name, df, source)
    return _loaded(ds)


# ----------------------------------------------------------------------------
# Jeux de données
# ----------------------------------------------------------------------------

@app.get("/api/datasets")
def list_datasets() -> list[dict[str, Any]]:
    return [d.info() for d in store.list()]


@app.delete("/api/datasets/{ds_id}")
def delete_dataset(ds_id: str) -> dict[str, Any]:
    if not store.delete(ds_id):
        raise AppError("dataset_not_found")
    return {"deleted": ds_id}


@app.get("/api/datasets/{ds_id}/profile")
def get_profile(ds_id: str, request: Request) -> JSONResponse:
    ds = _get(ds_id)
    return JSONResponse(to_jsonable(ds.localized(lang_of(request))))


@app.get("/api/datasets/{ds_id}/rows")
def get_rows(
    ds_id: str,
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    sort: str | None = None,
    desc: bool = False,
    search: str | None = None,
) -> dict[str, Any]:
    ds = _get(ds_id)
    df = ds.df
    if search:
        term = search.strip().lower()
        mask = pd.Series(False, index=df.index)
        for col in df.columns:
            mask |= df[col].astype(str).str.lower().str.contains(term, regex=False, na=False)
        df = df[mask]
    if sort and sort in df.columns:
        try:
            df = df.sort_values(sort, ascending=not desc, na_position="last", kind="stable")
        except TypeError:
            df = df.iloc[df[sort].astype(str).argsort(kind="stable")[:: -1 if desc else 1]]
    page = df.iloc[offset: offset + limit]
    return {
        "columns": list(map(str, df.columns)),
        "rows": [[cell_to_display(v) for v in row] for row in page.itertuples(index=False, name=None)],
        "index": [int(i) for i in page.index],
        "total": int(len(df)),
        "offset": offset,
    }


class SQLIn(BaseModel):
    query: str


@app.post("/api/datasets/{ds_id}/sql")
def sql_query(ds_id: str, body: SQLIn, request: Request) -> dict[str, Any]:
    ds = _get(ds_id)
    return run_sql(ds.df, body.query, max_rows=1000, lang=lang_of(request))


@app.post("/api/datasets/{ds_id}/chart")
def chart(ds_id: str, spec: dict[str, Any], request: Request) -> JSONResponse:
    ds = _get(ds_id)
    try:
        return JSONResponse(to_jsonable(build_chart(ds.df, spec)))
    except ChartError:
        raise
    except (KeyError, ValueError, TypeError) as exc:
        raise HTTPException(400, err("chart_failed", lang_of(request), detail=str(exc)[:200])) from exc


# ----------------------------------------------------------------------------
# IA
# ----------------------------------------------------------------------------

def _require_ai(request: Request) -> None:
    if not settings.ai_configured():
        raise HTTPException(412, err("ai_not_configured", lang_of(request)))


@app.post("/api/datasets/{ds_id}/ai/explain")
def ai_explain(ds_id: str, request: Request) -> StreamingResponse:
    ds = _get(ds_id)
    _require_ai(request)
    ds.profile()
    return _sse_response(stream_explanation(ds, lang_of(request)))


@app.get("/api/datasets/{ds_id}/ai/explain")
def ai_explain_cached(ds_id: str) -> dict[str, Any]:
    ds = _get(ds_id)
    return {"text": ds.ai_explanation, "lang": ds.ai_explanation_lang}


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=8000)


@app.post("/api/datasets/{ds_id}/ai/chat")
def ai_chat(ds_id: str, body: ChatIn, request: Request) -> StreamingResponse:
    ds = _get(ds_id)
    _require_ai(request)
    ds.profile()
    return _sse_response(stream_chat(ds, body.message.strip(), lang_of(request)))


@app.get("/api/datasets/{ds_id}/ai/chat")
def ai_chat_log(ds_id: str) -> JSONResponse:
    return JSONResponse(to_jsonable(_get(ds_id).chat_log))


@app.delete("/api/datasets/{ds_id}/ai/chat")
def ai_chat_reset(ds_id: str) -> dict[str, Any]:
    reset_chat(_get(ds_id))
    return {"reset": True}


# ----------------------------------------------------------------------------
# Exports
# ----------------------------------------------------------------------------

def _download_name(ds: Dataset, ext: str) -> str:
    base = re.sub(r"[^\w\-]+", "_", ds.name).strip("_") or "dataset"
    return f"DataVision_{base}.{ext}"


@app.get("/api/datasets/{ds_id}/export/report")
def export_report(ds_id: str, request: Request) -> HTMLResponse:
    ds = _get(ds_id)
    return HTMLResponse(
        build_report(ds, lang_of(request)),
        headers={"Content-Disposition": f'attachment; filename="{_download_name(ds, "html")}"'},
    )


@app.get("/api/datasets/{ds_id}/export/profile")
def export_profile(ds_id: str, request: Request) -> JSONResponse:
    ds = _get(ds_id)
    return JSONResponse(
        to_jsonable(ds.localized(lang_of(request))),
        headers={"Content-Disposition": f'attachment; filename="{_download_name(ds, "json")}"'},
    )


@app.get("/api/datasets/{ds_id}/export/csv")
def export_csv(ds_id: str) -> Response:
    ds = _get(ds_id)
    data = ds.df.to_csv(index=False).encode("utf-8-sig")
    return Response(
        data, media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{_download_name(ds, "csv")}"'},
    )


# ----------------------------------------------------------------------------
# Interface web (build de production)
# ----------------------------------------------------------------------------

if settings.frontend_dist.exists():
    app.mount("/assets", StaticFiles(directory=settings.frontend_dist / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str) -> FileResponse:
        if full_path.startswith("api/"):
            raise HTTPException(404, "Unknown API route.")
        candidate = (settings.frontend_dist / full_path).resolve()
        if full_path and candidate.is_file() and candidate.is_relative_to(settings.frontend_dist.resolve()):
            return FileResponse(candidate)
        return FileResponse(settings.frontend_dist / "index.html")
