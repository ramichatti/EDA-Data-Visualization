"""Exécution SQL (DuckDB) en lecture seule sur un jeu de données chargé."""

from __future__ import annotations

import threading
import time
from typing import Any

import duckdb
import pandas as pd

from .i18n import err
from .utils import cell_to_display

TABLE_NAME = "data"


def run_sql(df: pd.DataFrame, query: str, max_rows: int = 200, timeout_s: float = 20.0, lang: str = "fr") -> dict[str, Any]:
    """Exécute une requête DuckDB SQL sur la table `data`. Accès fichiers/réseau désactivé."""
    query = (query or "").strip().rstrip(";")
    if not query:
        return {"error": err("empty_query", lang)}
    con = duckdb.connect(database=":memory:")
    timer = threading.Timer(timeout_s, con.interrupt)
    started = time.perf_counter()
    try:
        con.register(TABLE_NAME, df)
        con.execute("SET enable_external_access = false")
        con.execute("SET lock_configuration = true")
        timer.start()
        rel = con.execute(query)
        if rel.description is None:
            return {"columns": [], "rows": [], "row_count": 0, "truncated": False,
                    "elapsed_ms": round((time.perf_counter() - started) * 1000)}
        columns = [d[0] for d in rel.description]
        rows = rel.fetchmany(max_rows + 1)
        truncated = len(rows) > max_rows
        rows = rows[:max_rows]
        return {
            "columns": columns,
            "rows": [[cell_to_display(v, 300) for v in r] for r in rows],
            "row_count": len(rows),
            "truncated": truncated,
            "elapsed_ms": round((time.perf_counter() - started) * 1000),
        }
    except duckdb.InterruptException:
        return {"error": err("query_timeout", lang, s=int(timeout_s))}
    except duckdb.Error as exc:
        msg = str(exc).strip().splitlines()
        return {"error": " ".join(msg[:3])[:600]}
    finally:
        timer.cancel()
        con.close()
