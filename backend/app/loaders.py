"""Lecteurs de données : CSV, Excel, JSON, XML, Parquet, SQLite, bases SQL..."""

from __future__ import annotations

import csv
import io
import json
import re
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from charset_normalizer import from_bytes
from defusedxml import ElementTree as DET
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import URL, Engine

from .i18n import AppError


class LoadError(AppError):
    """Erreur lisible par l'utilisateur lors du chargement (traduisible)."""


# Extension -> type de source
FILE_KINDS: dict[str, str] = {
    ".csv": "csv", ".tsv": "csv", ".txt": "csv", ".tab": "csv", ".dat": "csv",
    ".xlsx": "excel", ".xlsm": "excel", ".xls": "excel", ".ods": "excel",
    ".json": "json", ".jsonl": "json", ".ndjson": "json", ".geojson": "json",
    ".xml": "xml",
    ".parquet": "parquet", ".pq": "parquet",
    ".feather": "feather", ".arrow": "feather",
    ".db": "sqlite", ".sqlite": "sqlite", ".sqlite3": "sqlite",
    ".dta": "stata",
    ".sas7bdat": "sas",
}

KIND_LABELS = {
    "csv": "CSV / Texte délimité",
    "excel": "Excel / Tableur",
    "json": "JSON",
    "xml": "XML",
    "parquet": "Parquet",
    "feather": "Feather / Arrow",
    "sqlite": "Base SQLite",
    "stata": "Stata",
    "sas": "SAS",
    "database": "Base de données",
    "sample": "Jeu de démonstration",
}


@dataclass
class LoadResult:
    df: pd.DataFrame | None = None
    choices: list[str] | None = None  # feuilles Excel ou tables SQLite à choisir
    choice_kind: str | None = None  # "sheet" | "table"
    meta: dict[str, Any] = field(default_factory=dict)


def detect_kind(filename: str) -> str:
    ext = Path(filename).suffix.lower()
    if ext not in FILE_KINDS:
        supported = ", ".join(sorted(FILE_KINDS))
        raise LoadError("unsupported_format", ext=ext or "?", supported=supported)
    return FILE_KINDS[ext]


def load_file(path: Path, filename: str, options: dict[str, Any] | None = None) -> LoadResult:
    options = options or {}
    kind = detect_kind(filename)
    try:
        if kind == "csv":
            result = _read_csv(path, options)
        elif kind == "excel":
            result = _read_excel(path, options)
        elif kind == "json":
            result = _read_json(path)
        elif kind == "xml":
            result = _read_xml(path)
        elif kind == "parquet":
            result = LoadResult(pd.read_parquet(path))
        elif kind == "feather":
            result = LoadResult(pd.read_feather(path))
        elif kind == "sqlite":
            result = _read_sqlite(path, options)
        elif kind == "stata":
            result = LoadResult(pd.read_stata(path))
        elif kind == "sas":
            result = LoadResult(pd.read_sas(path, encoding="latin-1"))
        else:  # pragma: no cover
            raise LoadError("unsupported_format", ext=kind, supported="")
    except LoadError:
        raise
    except Exception as exc:  # noqa: BLE001
        raise LoadError("read_failed", kind=kind, detail=str(exc)[:300]) from exc

    result.meta.setdefault("kind", kind)
    result.meta.setdefault("kind_label", KIND_LABELS.get(kind, kind))
    if result.df is not None:
        result.df = finalize_dataframe(result.df)
    return result


# ----------------------------------------------------------------------------
# Normalisation commune
# ----------------------------------------------------------------------------

def finalize_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    """Noms de colonnes uniques et lisibles, cellules hashables."""
    df = df.copy()
    names: list[str] = []
    seen: Counter[str] = Counter()
    for i, col in enumerate(df.columns):
        name = str(col).strip() if col is not None else ""
        if not name or name.lower().startswith("unnamed:"):
            name = f"colonne_{i + 1}"
        seen[name] += 1
        if seen[name] > 1:
            name = f"{name}_{seen[name]}"
        names.append(name)
    df.columns = names

    for col in df.columns:
        s = df[col]
        if s.dtype == object:
            sample = s.dropna().head(200)
            if len(sample) and sample.map(lambda v: isinstance(v, (list, dict))).any():
                df[col] = s.map(
                    lambda v: json.dumps(v, ensure_ascii=False, default=str) if isinstance(v, (list, dict)) else v
                )
            elif len(sample) and sample.map(lambda v: isinstance(v, (bytes, bytearray))).any():
                df[col] = s.map(lambda v: f"<binaire {len(v)} octets>" if isinstance(v, (bytes, bytearray)) else v)
    df = df.reset_index(drop=True)
    return df


def auto_cast(df: pd.DataFrame) -> pd.DataFrame:
    """Convertit en numérique les colonnes texte 100 % numériques (XML, JSON...)."""
    for col in df.columns:
        s = df[col]
        if not (s.dtype == object or pd.api.types.is_string_dtype(s)):
            continue
        non_null = s.dropna()
        non_null = non_null[non_null.astype(str).str.strip() != ""]
        if non_null.empty:
            continue
        converted = pd.to_numeric(non_null.astype(str).str.strip(), errors="coerce")
        if converted.notna().all():
            df[col] = pd.to_numeric(s.astype(str).str.strip().replace({"": None, "None": None, "nan": None}), errors="coerce")
    return df


# ----------------------------------------------------------------------------
# CSV / texte délimité
# ----------------------------------------------------------------------------

def _detect_encoding(raw: bytes) -> str:
    try:
        raw.decode("utf-8")
        return "utf-8-sig" if raw.startswith(b"\xef\xbb\xbf") else "utf-8"
    except UnicodeDecodeError as exc:
        # Coupure d'un caractère multi-octets en fin d'échantillon
        if exc.start >= len(raw) - 4:
            return "utf-8"
    best = from_bytes(raw[:100_000]).best()
    latin_like = {"cp1250", "cp1252", "latin_1", "iso8859_1", "iso8859_15", "iso8859_2", "mac_roman", "cp850", "cp437"}
    if best and best.encoding and best.encoding.lower() not in latin_like:
        return best.encoding
    # Europe de l'Ouest : Windows-1252 est le cas le plus fréquent (exports Excel FR)
    try:
        raw.decode("cp1252")
        return "cp1252"
    except UnicodeDecodeError:
        return best.encoding if best and best.encoding else "latin-1"


def _detect_delimiter(sample: str) -> str:
    lines = [ln for ln in sample.splitlines() if ln.strip()][:50]
    if not lines:
        return ","
    try:
        return csv.Sniffer().sniff("\n".join(lines), delimiters=",;\t|").delimiter
    except csv.Error:
        candidates = [",", ";", "\t", "|"]
        return max(candidates, key=lambda d: lines[0].count(d))


def _read_csv(path: Path, options: dict[str, Any]) -> LoadResult:
    with open(path, "rb") as fh:
        raw = fh.read(400_000)
    if not raw.strip():
        raise LoadError("empty_file")
    encoding = options.get("encoding") or _detect_encoding(raw)
    sample = raw.decode(encoding, errors="replace")
    sep = options.get("delimiter") or _detect_delimiter(sample)
    decimal = "," if sep == ";" else "."

    meta: dict[str, Any] = {"encoding": encoding, "delimiter": "TAB" if sep == "\t" else sep}
    try:
        df = pd.read_csv(path, sep=sep, encoding=encoding, decimal=decimal, low_memory=False)
    except pd.errors.ParserError:
        bad_lines: list[int] = []

        def _on_bad(line: list[str]) -> None:
            bad_lines.append(1)
            return None

        df = pd.read_csv(
            path, sep=sep, encoding=encoding, decimal=decimal, engine="python", on_bad_lines=_on_bad
        )
        meta["bad_lines"] = len(bad_lines)
    except UnicodeDecodeError:
        df = pd.read_csv(path, sep=sep, encoding="latin-1", decimal=decimal, low_memory=False)
        meta["encoding"] = "latin-1"
    return LoadResult(df, meta=meta)


# ----------------------------------------------------------------------------
# Excel
# ----------------------------------------------------------------------------

def _read_excel(path: Path, options: dict[str, Any]) -> LoadResult:
    with pd.ExcelFile(path) as xls:
        sheets = [str(s) for s in xls.sheet_names]
        choice = options.get("choice")
        if choice is None:
            # Ignore les feuilles vides pour décider
            non_empty = []
            for sheet in sheets:
                preview = xls.parse(sheet, nrows=5)
                if not preview.dropna(how="all").empty or len(preview.columns):
                    non_empty.append(sheet)
            if len(non_empty) > 1:
                return LoadResult(choices=non_empty, choice_kind="sheet", meta={"sheets": sheets})
            choice = non_empty[0] if non_empty else sheets[0]
        if choice not in sheets:
            raise LoadError("sheet_not_found", name=choice)
        df = xls.parse(choice)
    df = df.dropna(how="all").dropna(axis=1, how="all")
    return LoadResult(df, meta={"sheet": choice, "sheets": sheets})


# ----------------------------------------------------------------------------
# JSON
# ----------------------------------------------------------------------------

def _find_records(obj: Any) -> tuple[Any, str]:
    """Trouve la liste d'enregistrements la plus pertinente dans un document JSON."""
    if isinstance(obj, list):
        if obj and all(isinstance(x, dict) for x in obj[:100]):
            return obj, "$"
        return [{"valeur": x} if not isinstance(x, dict) else x for x in obj], "$"
    if isinstance(obj, dict):
        # GeoJSON
        if obj.get("type") == "FeatureCollection" and isinstance(obj.get("features"), list):
            return [
                {**(f.get("properties") or {}), "geometry_type": (f.get("geometry") or {}).get("type")}
                for f in obj["features"]
            ], "$.features"
        # Recherche récursive de la plus grande liste de dictionnaires
        best: tuple[int, Any, str] | None = None

        def walk(node: Any, path: str, depth: int) -> None:
            nonlocal best
            if depth > 4:
                return
            if isinstance(node, list) and node and all(isinstance(x, dict) for x in node[:50]):
                if best is None or len(node) > best[0]:
                    best = (len(node), node, path)
            elif isinstance(node, dict):
                for k, v in node.items():
                    walk(v, f"{path}.{k}", depth + 1)

        walk(obj, "$", 0)
        if best is not None and best[0] > 1:
            return best[1], best[2]
        values = list(obj.values())
        # Dictionnaire de dictionnaires {id: {...}}
        if values and all(isinstance(v, dict) for v in values):
            return [{"cle": k, **v} for k, v in obj.items()], "$"
        # Format colonnes {col: [..], col2: [..]}
        if values and all(isinstance(v, list) for v in values) and len({len(v) for v in values}) == 1:
            return pd.DataFrame(obj).to_dict(orient="records"), "$"
        if best is not None:
            return best[1], best[2]
        return [obj], "$"
    return [{"valeur": obj}], "$"


def _read_json(path: Path) -> LoadResult:
    raw = path.read_bytes()
    encoding = _detect_encoding(raw[:400_000])
    content = raw.decode(encoding, errors="replace").strip()
    if not content:
        raise LoadError("empty_file")
    fmt = "json"
    try:
        obj = json.loads(content)
    except json.JSONDecodeError:
        # JSON Lines (un objet par ligne)
        try:
            obj = [json.loads(line) for line in content.splitlines() if line.strip()]
            fmt = "json-lines"
        except json.JSONDecodeError as exc:
            raise LoadError("invalid_json", detail=exc.msg, line=exc.lineno, col=exc.colno) from exc
    records, json_path = _find_records(obj)
    df = pd.json_normalize(records, max_level=3, sep=".")
    return LoadResult(df, meta={"json_format": fmt, "json_path": json_path, "encoding": encoding})


# ----------------------------------------------------------------------------
# XML
# ----------------------------------------------------------------------------

def _strip_ns(tag: str) -> str:
    return tag.split("}", 1)[1] if "}" in tag else tag


def _flatten_xml(el: Any, prefix: str = "", depth: int = 0) -> dict[str, Any]:
    rec: dict[str, Any] = {}
    for k, v in el.attrib.items():
        rec[f"{prefix}{_strip_ns(k)}"] = v
    children = list(el)
    if not children:
        txt = (el.text or "").strip()
        if txt or not el.attrib:
            rec[prefix.rstrip(".") or "valeur"] = txt or None
        return rec
    counts = Counter(_strip_ns(c.tag) for c in children)
    index: Counter[str] = Counter()
    for child in children:
        tag = _strip_ns(child.tag)
        index[tag] += 1
        key = tag if counts[tag] == 1 else f"{tag}_{index[tag]}"
        if len(child) == 0 and not child.attrib:
            rec[f"{prefix}{key}"] = (child.text or "").strip() or None
        elif depth < 3:
            rec.update(_flatten_xml(child, f"{prefix}{key}.", depth + 1))
        else:
            rec[f"{prefix}{key}"] = DET.tostring(child, encoding="unicode")[:500]
    return rec


def _read_xml(path: Path) -> LoadResult:
    try:
        tree = DET.parse(str(path))
    except DET.ParseError as exc:
        raise LoadError("invalid_xml", detail=str(exc)) from exc
    root = tree.getroot()
    best: tuple[Any, str, int] | None = None
    for el in root.iter():
        counts = Counter(_strip_ns(c.tag) for c in el)
        for tag, n in counts.items():
            if best is None or n > best[2]:
                best = (el, tag, n)
    if best is None:
        records = [_flatten_xml(root)]
        record_tag = _strip_ns(root.tag)
    else:
        parent, record_tag, _ = best
        records = [_flatten_xml(c) for c in parent if _strip_ns(c.tag) == record_tag]
    df = auto_cast(pd.DataFrame(records))
    return LoadResult(df, meta={"xml_root": _strip_ns(root.tag), "xml_record": record_tag})


# ----------------------------------------------------------------------------
# Bases de données (SQLite fichier + serveurs SQL)
# ----------------------------------------------------------------------------

READ_ONLY_RE = re.compile(r"^\s*(select|with)\b", re.IGNORECASE | re.DOTALL)


def _list_tables(engine: Engine) -> list[str]:
    insp = inspect(engine)
    tables = list(insp.get_table_names())
    try:
        tables += [v for v in insp.get_view_names() if v not in tables]
    except Exception:  # noqa: BLE001
        pass
    return sorted(tables, key=str.lower)


def _read_table(engine: Engine, table: str | None, query: str | None, limit: int) -> pd.DataFrame:
    if query:
        if not READ_ONLY_RE.match(query):
            raise LoadError("read_only")
        with engine.connect() as conn:
            result = conn.execute(text(query))
            rows = result.fetchmany(limit)
            return pd.DataFrame(rows, columns=list(result.keys()))
    if not table:
        raise LoadError("choose_table")
    if table not in _list_tables(engine):
        raise LoadError("table_not_found", name=table)
    from sqlalchemy import MetaData, Table, select

    md = MetaData()
    tbl = Table(table, md, autoload_with=engine)
    stmt = select(tbl).limit(limit)
    with engine.connect() as conn:
        result = conn.execute(stmt)
        return pd.DataFrame(result.fetchall(), columns=list(result.keys()))


def _read_sqlite(path: Path, options: dict[str, Any]) -> LoadResult:
    engine = create_engine(f"sqlite:///{path.as_posix()}")
    try:
        tables = _list_tables(engine)
        if not tables:
            raise LoadError("no_tables")
        choice = options.get("choice")
        if choice is None and len(tables) > 1:
            return LoadResult(choices=tables, choice_kind="table")
        choice = choice or tables[0]
        limit = int(options.get("limit") or 1_000_000)
        df = _read_table(engine, choice, None, limit)
        return LoadResult(df, meta={"table": choice, "tables": tables})
    finally:
        engine.dispose()


DB_TYPES = {
    "postgresql": {"label": "PostgreSQL", "driver": "postgresql+psycopg2", "port": 5432},
    "mysql": {"label": "MySQL / MariaDB", "driver": "mysql+pymysql", "port": 3306},
    "mssql": {"label": "SQL Server", "driver": "mssql+pyodbc", "port": 1433},
    "oracle": {"label": "Oracle", "driver": "oracle+oracledb", "port": 1521},
    "sqlite": {"label": "SQLite (chemin local)", "driver": "sqlite", "port": None},
}


def _odbc_driver() -> str:
    try:
        import pyodbc

        drivers = [d for d in pyodbc.drivers() if "SQL Server" in d]
        odbc = sorted([d for d in drivers if d.startswith("ODBC Driver")], reverse=True)
        if odbc:
            return odbc[0]
        if drivers:
            return drivers[0]
    except Exception:  # noqa: BLE001
        pass
    return "ODBC Driver 17 for SQL Server"


def build_engine(conn: dict[str, Any]) -> Engine:
    """Crée un moteur SQLAlchemy à partir des paramètres de connexion du formulaire."""
    if conn.get("url"):
        return create_engine(conn["url"], pool_pre_ping=True)
    db_type = conn.get("type")
    if db_type not in DB_TYPES:
        raise LoadError("unknown_db")
    if db_type == "sqlite":
        p = Path(str(conn.get("database") or "")).expanduser()
        if not p.exists():
            raise LoadError("sqlite_not_found", path=str(p))
        return create_engine(f"sqlite:///{p.as_posix()}")

    info = DB_TYPES[db_type]
    port = conn.get("port") or info["port"]
    query: dict[str, str] = {}
    database = conn.get("database") or None
    username = conn.get("username") or None
    password = conn.get("password") or None
    if db_type == "mssql":
        query["driver"] = _odbc_driver()
        query["TrustServerCertificate"] = "yes"
        if conn.get("windows_auth"):
            query["trusted_connection"] = "yes"
            username = password = None
    if db_type == "oracle":
        query["service_name"] = database or "XE"
        database = None
    url = URL.create(
        info["driver"],
        username=username,
        password=password,
        host=conn.get("host") or "localhost",
        port=int(port) if port else None,
        database=database,
        query=query,
    )
    return create_engine(url, pool_pre_ping=True)


def db_list_tables(conn: dict[str, Any]) -> list[str]:
    engine = build_engine(conn)
    try:
        return _list_tables(engine)
    except LoadError:
        raise
    except Exception as exc:  # noqa: BLE001
        raise LoadError("connect_failed", detail=_short_error(exc)) from exc
    finally:
        engine.dispose()


def db_load(conn: dict[str, Any], table: str | None, query: str | None, limit: int) -> LoadResult:
    engine = build_engine(conn)
    try:
        df = _read_table(engine, table, query, limit)
    except LoadError:
        raise
    except Exception as exc:  # noqa: BLE001
        raise LoadError("db_read_failed", detail=_short_error(exc)) from exc
    finally:
        engine.dispose()
    label = DB_TYPES.get(conn.get("type", ""), {}).get("label", "Base de données")
    meta = {"kind": "database", "kind_label": label, "table": table, "query": query, "limit": limit}
    return LoadResult(finalize_dataframe(df), meta=meta)


def _short_error(exc: Exception) -> str:
    msg = str(getattr(exc, "orig", None) or exc)
    return msg.splitlines()[0][:300]


# ----------------------------------------------------------------------------
# Jeu de démonstration (avec défauts de qualité volontaires)
# ----------------------------------------------------------------------------

def demo_dataset(seed: int = 42, n: int = 1500) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    regions = ["Île-de-France", "Auvergne-Rhône-Alpes", "Occitanie", "Nouvelle-Aquitaine", "Hauts-de-France", "Grand Est"]
    categories = ["Électronique", "Maison", "Sport", "Mode", "Livres", "Beauté"]
    canaux = ["Web", "Magasin", "Mobile", "Partenaire"]
    dates = pd.Timestamp("2024-01-01") + pd.to_timedelta(rng.integers(0, 700, n), unit="D")
    qty = rng.poisson(3, n) + 1
    price = np.round(rng.lognormal(3.4, 0.7, n), 2)
    discount = np.round(rng.choice([0, 0, 0, 0.05, 0.1, 0.15, 0.2], n), 2)
    revenue = np.round(qty * price * (1 - discount), 2)
    age = rng.normal(41, 13, n).round().astype(float)
    satisfaction = np.clip(np.round(rng.normal(3.8, 0.9, n) + (discount * 3), 1), 1, 5)
    df = pd.DataFrame({
        "id_commande": [f"CMD-{100000 + i}" for i in range(n)],
        "date_commande": dates,
        "region": rng.choice(regions, n, p=[0.3, 0.2, 0.15, 0.15, 0.1, 0.1]),
        "categorie": rng.choice(categories, n),
        "canal": rng.choice(canaux, n, p=[0.45, 0.3, 0.2, 0.05]),
        "quantite": qty,
        "prix_unitaire": price,
        "remise": discount,
        "chiffre_affaires": revenue,
        "age_client": age,
        "satisfaction": satisfaction,
        "email_client": [f"client{rng.integers(1, 900)}@exemple.fr" for _ in range(n)],
        "pays": "France",
    })
    # Défauts de qualité volontaires (pour la démonstration)
    df.loc[rng.choice(n, 120, replace=False), "age_client"] = np.nan
    df.loc[rng.choice(n, 40, replace=False), "satisfaction"] = np.nan
    df.loc[rng.choice(n, 6, replace=False), "age_client"] = rng.choice([-1, 150, 199], 6)
    df.loc[rng.choice(n, 8, replace=False), "chiffre_affaires"] = round(df["chiffre_affaires"].quantile(0.99) * 2.5, 2)
    idx = rng.choice(n, 30, replace=False)
    df.loc[idx, "region"] = df.loc[idx, "region"].str.upper() + " "
    idx = rng.choice(n, 15, replace=False)
    df.loc[idx, "email_client"] = "email-invalide"
    df = pd.concat([df, df.sample(12, random_state=seed)], ignore_index=True)
    return df
