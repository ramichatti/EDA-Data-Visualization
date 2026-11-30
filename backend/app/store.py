"""Stockage en mémoire des jeux de données chargés (session locale)."""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import pandas as pd

from .config import settings
from .i18n import localize_profile, norm_lang
from .insights import build_insights
from .profiler import profile_dataset
from .utils import new_id


@dataclass
class Dataset:
    id: str
    name: str
    df: pd.DataFrame
    source: dict[str, Any]
    created_at: float = field(default_factory=time.time)
    _profile: dict[str, Any] | None = None
    _localized: dict[str, dict[str, Any]] = field(default_factory=dict)
    ai_explanation: str | None = None
    ai_explanation_lang: str | None = None
    chat_history: list[dict[str, Any]] = field(default_factory=list)  # messages API (append-only)
    chat_log: list[dict[str, Any]] = field(default_factory=list)  # messages affichés dans l'UI
    lock: threading.Lock = field(default_factory=threading.Lock)
    ai_lock: threading.Lock = field(default_factory=threading.Lock)

    def profile(self) -> dict[str, Any]:
        with self.lock:
            if self._profile is None:
                started = time.perf_counter()
                prof = profile_dataset(self.df)
                prof["insights"] = build_insights(prof)
                prof["elapsed_ms"] = round((time.perf_counter() - started) * 1000)
                self._profile = prof
            return self._profile

    def localized(self, lang: str | None) -> dict[str, Any]:
        """Profil traduit (FR/EN), mis en cache par langue."""
        lang = norm_lang(lang)
        raw = self.profile()
        if lang not in self._localized:
            self._localized[lang] = localize_profile(raw, lang, self.name)
        out = dict(self._localized[lang])
        out["dataset"] = self.info()
        return out

    def info(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "rows": int(len(self.df)),
            "columns": int(self.df.shape[1]),
            "source": self.source,
            "created_at": self.created_at,
            "has_ai_explanation": self.ai_explanation is not None,
        }


@dataclass
class PendingUpload:
    id: str
    path: Path
    filename: str
    choices: list[str]
    choice_kind: str
    options: dict[str, Any]


class Store:
    def __init__(self) -> None:
        self._datasets: dict[str, Dataset] = {}
        self._pending: dict[str, PendingUpload] = {}
        self._lock = threading.Lock()

    def add(self, name: str, df: pd.DataFrame, source: dict[str, Any]) -> Dataset:
        ds = Dataset(id=new_id(), name=name, df=df, source=source)
        with self._lock:
            self._datasets[ds.id] = ds
            while len(self._datasets) > settings.max_datasets_in_memory:
                oldest = min(self._datasets.values(), key=lambda d: d.created_at)
                del self._datasets[oldest.id]
        return ds

    def get(self, ds_id: str) -> Dataset | None:
        return self._datasets.get(ds_id)

    def list(self) -> list[Dataset]:
        return sorted(self._datasets.values(), key=lambda d: d.created_at, reverse=True)

    def delete(self, ds_id: str) -> bool:
        with self._lock:
            return self._datasets.pop(ds_id, None) is not None

    def add_pending(self, path: Path, filename: str, choices: list[str], kind: str, options: dict[str, Any]) -> PendingUpload:
        p = PendingUpload(new_id(), path, filename, choices, kind, options)
        self._pending[p.id] = p
        return p

    def pop_pending(self, pid: str) -> PendingUpload | None:
        return self._pending.pop(pid, None)

    def get_pending(self, pid: str) -> PendingUpload | None:
        return self._pending.get(pid)


store = Store()
