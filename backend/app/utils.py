"""Fonctions utilitaires : conversion JSON sûre des objets pandas / numpy."""

from __future__ import annotations

import datetime as dt
import decimal
import math
import uuid
from typing import Any

import numpy as np
import pandas as pd


def to_jsonable(value: Any) -> Any:
    """Convertit récursivement une valeur en type sérialisable JSON (NaN -> None)."""
    if value is None:
        return None
    if isinstance(value, dict):
        return {str(k): to_jsonable(v) for k, v in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [to_jsonable(v) for v in value]
    if isinstance(value, np.ndarray):
        return [to_jsonable(v) for v in value.tolist()]
    if isinstance(value, (bool, np.bool_)):
        return bool(value)
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (float, np.floating)):
        f = float(value)
        return None if math.isnan(f) or math.isinf(f) else f
    if isinstance(value, int):
        return value
    if isinstance(value, decimal.Decimal):
        return float(value)
    if isinstance(value, (pd.Timestamp, dt.datetime, dt.date, dt.time)):
        if value is pd.NaT:
            return None
        try:
            return value.isoformat()
        except Exception:  # noqa: BLE001
            return str(value)
    if isinstance(value, pd.Timedelta):
        return str(value)
    if isinstance(value, (bytes, bytearray)):
        return f"<{len(value)} octets>"
    if isinstance(value, uuid.UUID):
        return str(value)
    try:
        if pd.isna(value):
            return None
    except (TypeError, ValueError):
        pass
    return value if isinstance(value, str) else str(value)


def cell_to_display(value: Any, max_len: int = 500) -> Any:
    """Valeur de cellule pour l'aperçu des données."""
    v = to_jsonable(value)
    if isinstance(v, str) and len(v) > max_len:
        return v[:max_len] + "…"
    return v


def human_bytes(n: float) -> str:
    for unit in ["o", "Ko", "Mo", "Go"]:
        if abs(n) < 1024:
            return f"{n:.1f} {unit}" if unit != "o" else f"{int(n)} {unit}"
        n /= 1024
    return f"{n:.1f} To"


def new_id() -> str:
    return uuid.uuid4().hex[:12]
