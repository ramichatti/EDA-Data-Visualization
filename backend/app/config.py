"""Configuration de l'application (variables d'environnement / fichier .env)."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
ENV_FILE = BACKEND_DIR / ".env"

load_dotenv(ENV_FILE)


def _int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, default))
    except (TypeError, ValueError):
        return default


def _bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "oui", "on"}


class Settings:
    # Modèle Claude utilisé par l'assistant IA
    ai_model: str = os.getenv("DATAVISION_AI_MODEL", "claude-opus-5-5")
    # Niveau d'effort de raisonnement : low | medium | high | xhigh | max
    ai_effort: str = os.getenv("DATAVISION_AI_EFFORT", "medium")
    # Envoyer un échantillon de lignes à l'IA (désactiver pour les données sensibles)
    ai_send_sample_rows: bool = _bool("DATAVISION_AI_SEND_SAMPLE_ROWS", True)
    ai_sample_rows: int = _int("DATAVISION_AI_SAMPLE_ROWS", 10)
    ai_max_tool_steps: int = _int("DATAVISION_AI_MAX_TOOL_STEPS", 8)

    # Limites de chargement
    max_upload_mb: int = _int("DATAVISION_MAX_UPLOAD_MB", 500)
    db_default_row_limit: int = _int("DATAVISION_DB_ROW_LIMIT", 200_000)
    max_datasets_in_memory: int = _int("DATAVISION_MAX_DATASETS", 12)

    # Dossiers
    upload_dir: Path = BACKEND_DIR / "uploads"
    frontend_dist: Path = ROOT_DIR / "frontend" / "dist"

    # Clé saisie depuis l'interface (en mémoire uniquement, sauf si enregistrée)
    runtime_api_key: str | None = None

    def api_key(self) -> str | None:
        return self.runtime_api_key or os.getenv("ANTHROPIC_API_KEY") or None

    def ai_configured(self) -> bool:
        return bool(self.api_key() or os.getenv("ANTHROPIC_AUTH_TOKEN"))


settings = Settings()
settings.upload_dir.mkdir(parents=True, exist_ok=True)
