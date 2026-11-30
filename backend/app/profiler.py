"""Moteur EDA de DataVision : profilage, qualité des données, corrélations."""

from __future__ import annotations

import math
import re
from typing import Any

import numpy as np
import pandas as pd

from .utils import human_bytes, to_jsonable

MAX_SAMPLE = 200_000  # lignes max pour les calculs lourds (corrélations, regex...)

PLACEHOLDERS = {
    "na", "n/a", "nan", "null", "none", "nil", "-", "--", "---", "?", "missing", "unknown",
    "inconnu", "vide", "#n/a", "n.a.", "nd", "n.d.", "nr", "non renseigné", "undefined", "#null!", "#value!",
}
EMAIL_RE = re.compile(r"^[\w.+'-]+@[\w-]+(\.[\w-]+)+$")
URL_RE = re.compile(r"^(https?://|www\.)\S+$", re.IGNORECASE)
PHONE_RE = re.compile(r"^\+?[\d\s().-]{8,20}$")
DATE_LIKE_RE = re.compile(
    r"^\s*(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})"
    r"([ T]\d{1,2}:\d{2}(:\d{2})?(\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?\s*$"
)
ID_NAME_RE = re.compile(
    r"(^id$|^id[_\s-]|[_\s-]id$|uuid|guid|^code[_\s-]|[_\s-]code$|^ref[_\s-]|^num[_\s-]|"
    r"matricule|^key$|[_\s-]key$|^pk$|identifiant)",
    re.IGNORECASE,
)
CAMEL_ID_RE = re.compile(r"[a-z](Id|ID|Key|Code)$")
NON_NEGATIVE_RE = re.compile(
    r"(age|âge|prix|price|qt|quant|montant|amount|stock|nb_|nombre|count|salaire|salary|poids|weight|taille|duree|durée)",
    re.IGNORECASE,
)
AGE_RE = re.compile(r"(^|_|\s)(age|âge)($|_|\s)", re.IGNORECASE)

TYPE_LABELS = {
    "numeric": "Numérique",
    "categorical": "Catégorielle",
    "boolean": "Booléen",
    "datetime": "Date / Heure",
    "text": "Texte libre",
    "identifier": "Identifiant",
    "constant": "Constante",
    "empty": "Vide",
}

SEVERITY_ORDER = {"high": 0, "medium": 1, "low": 2}


# ----------------------------------------------------------------------------
# Helpers
# ----------------------------------------------------------------------------

def _f(x: Any, nd: int = 4) -> float | None:
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    if math.isnan(v) or math.isinf(v):
        return None
    return round(v, nd)


def _pct(part: float, total: float) -> float:
    return round(100.0 * part / total, 2) if total else 0.0


def _sample(s: pd.Series, n: int = MAX_SAMPLE) -> pd.Series:
    return s.sample(n, random_state=0) if len(s) > n else s


def text_to_numeric(s: pd.Series) -> pd.Series:
    """Convertit du texte numérique (formats FR/EN, devises, %) en nombres."""
    t = s.astype(str).str.strip()
    t = t.str.replace(r"[\s  €$£%]", "", regex=True)
    has_comma = t.str.contains(",", regex=False)
    has_dot = t.str.contains(".", regex=False)
    t = t.where(~(has_comma & ~has_dot), t.str.replace(",", ".", regex=False))
    t = t.where(~(has_comma & has_dot), t.str.replace(",", "", regex=False))
    return pd.to_numeric(t, errors="coerce")


def text_to_datetime(s: pd.Series) -> pd.Series:
    t = s.astype(str).str.strip()
    iso_ratio = t.str.match(r"^\d{4}-").mean() if len(t) else 0
    try:
        out = pd.to_datetime(t, errors="coerce", format="mixed", dayfirst=iso_ratio < 0.5)
    except (TypeError, ValueError):
        out = pd.to_datetime(t, errors="coerce", dayfirst=iso_ratio < 0.5)
    if getattr(out.dt, "tz", None) is not None:
        out = out.dt.tz_convert(None)
    return out


def _is_identifier_name(name: str) -> bool:
    return bool(ID_NAME_RE.search(name) or CAMEL_ID_RE.search(name))


def _issue(column: str | None, code: str, severity: str, message: str, recommendation: str,
           count: int = 0, pct: float = 0.0, **params: Any) -> dict[str, Any]:
    """Problème de qualité. message/recommandation (FR) servent de repli ; le texte
    affiché est rendu dans la langue de l'utilisateur par i18n.render_issue."""
    return {
        "column": column, "code": code, "severity": severity, "message": message,
        "recommendation": recommendation, "count": int(count), "pct": float(pct),
        "params": {"n": int(count), "pct": round(float(pct), 1), **params},
    }


# ----------------------------------------------------------------------------
# Profil d'une colonne
# ----------------------------------------------------------------------------

def _numeric_stats(x: pd.Series) -> dict[str, Any]:
    x = x.dropna().astype(float)
    x = x[np.isfinite(x)]
    n = len(x)
    if n == 0:
        return {}
    q = x.quantile([0.01, 0.05, 0.25, 0.5, 0.75, 0.95, 0.99])
    q1, q3 = float(q[0.25]), float(q[0.75])
    iqr = q3 - q1
    lo, hi = q1 - 1.5 * iqr, q3 + 1.5 * iqr
    out_mask = (x < lo) | (x > hi)
    n_out = int(out_mask.sum())
    mean = float(x.mean())
    std = float(x.std(ddof=1)) if n > 1 else 0.0
    n_unique = int(x.nunique())

    # Histogramme (barres discrètes si peu de valeurs entières distinctes)
    is_int = bool(np.all(np.mod(x.values[: min(n, 50_000)], 1) == 0))
    if n_unique <= 25 and is_int:
        vc = x.value_counts().sort_index()
        hist = {"type": "discrete", "labels": [_f(v, 6) for v in vc.index], "counts": [int(c) for c in vc.values]}
    else:
        lo_h, hi_h = float(q[0.01]), float(q[0.99])
        if hi_h <= lo_h:
            lo_h, hi_h = float(x.min()), float(x.max())
        bins = int(min(40, max(8, math.sqrt(n))))
        clipped = x[(x >= lo_h) & (x <= hi_h)]
        counts, edges = np.histogram(clipped, bins=bins) if len(clipped) else (np.array([n]), np.array([lo_h, hi_h]))
        hist = {
            "type": "continuous",
            "edges": [_f(e, 6) for e in edges],
            "counts": [int(c) for c in counts],
            "clipped": int(n - len(clipped)),
        }

    whisk_lo = float(x[x >= lo].min()) if (x >= lo).any() else float(x.min())
    whisk_hi = float(x[x <= hi].max()) if (x <= hi).any() else float(x.max())
    out_vals = x[out_mask]
    outlier_sample = sorted({_f(v, 6) for v in pd.concat([out_vals.nsmallest(15), out_vals.nlargest(15)])}) if n_out else []

    return {
        "mean": _f(mean), "std": _f(std), "min": _f(x.min()), "max": _f(x.max()),
        "sum": _f(x.sum(), 2), "median": _f(q[0.5]), "q1": _f(q1), "q3": _f(q3),
        "p5": _f(q[0.05]), "p95": _f(q[0.95]), "iqr": _f(iqr),
        "skew": _f(x.skew()) if n > 2 else None,
        "kurtosis": _f(x.kurt()) if n > 3 else None,
        "cv": _f(std / mean) if mean else None,
        "zeros": int((x == 0).sum()), "negatives": int((x < 0).sum()),
        "outliers": n_out, "outliers_pct": _pct(n_out, n),
        "outlier_bounds": [_f(lo), _f(hi)], "outlier_sample": outlier_sample,
        "is_integer": is_int,
        "histogram": hist,
        "box": {"min": _f(whisk_lo), "q1": _f(q1), "median": _f(q[0.5]), "q3": _f(q3), "max": _f(whisk_hi)},
    }


def _datetime_stats(d: pd.Series) -> dict[str, Any]:
    d = d.dropna()
    if d.empty:
        return {}
    dmin, dmax = d.min(), d.max()
    span = (dmax - dmin).days
    if span <= 62:
        freq, label = "D", "day"
    elif span <= 2 * 365:
        freq, label = "W", "week"
    elif span <= 12 * 365:
        freq, label = "M", "month"
    else:
        freq, label = "Y", "year"
    per = d.dt.to_period(freq).value_counts().sort_index()
    if len(per) > 400:
        per = per.iloc[-400:]
    now = pd.Timestamp.now()
    weekday = d.dt.dayofweek.value_counts().reindex(range(7), fill_value=0)
    has_time = bool((d.dt.hour.ne(0) | d.dt.minute.ne(0)).any())
    return {
        "min": to_jsonable(dmin), "max": to_jsonable(dmax), "span_days": int(span),
        "future": int((d > now).sum()),
        "before_1900": int((d < pd.Timestamp("1900-01-01")).sum()),
        "has_time": has_time,
        "timeline": {
            "granularity": label,
            "labels": [str(p) for p in per.index],
            "counts": [int(c) for c in per.values],
        },
        "weekday": [int(v) for v in weekday.values],
    }


def _top_values(s: pd.Series, n_non_null: int, k: int = 15) -> dict[str, Any]:
    vc = s.value_counts(dropna=True)
    top = vc.head(k)
    return {
        "values": [
            {"value": to_jsonable(v), "count": int(c), "pct": _pct(c, n_non_null)} for v, c in top.items()
        ],
        "others": int(vc.iloc[k:].sum()) if len(vc) > k else 0,
    }


def profile_column(s: pd.Series, n_rows: int) -> tuple[dict[str, Any], list[dict[str, Any]], dict[str, Any]]:
    """Retourne (profil, problèmes de qualité, compteurs pour le score)."""
    name = str(s.name)
    issues: list[dict[str, Any]] = []
    counters = {"missing": 0, "invalid": 0, "inconsistent": 0}

    is_obj = s.dtype == object or pd.api.types.is_string_dtype(s)
    stripped = s.astype(str).str.strip() if is_obj else None

    n_missing = int(s.isna().sum())
    empty_str = 0
    placeholder = 0
    if is_obj:
        nn = s.notna()
        empty_str = int((nn & (stripped == "")).sum())
        placeholder = int((nn & stripped.str.lower().isin(PLACEHOLDERS)).sum())
    disguised = empty_str + placeholder
    n_non_null = n_rows - n_missing

    try:
        n_unique = int(s.nunique(dropna=True))
    except TypeError:
        n_unique = int(s.astype(str).nunique(dropna=True))

    profile: dict[str, Any] = {
        "name": name,
        "dtype": str(s.dtype),
        "count": n_non_null,
        "missing": n_missing,
        "missing_pct": _pct(n_missing, n_rows),
        "empty_strings": empty_str,
        "placeholders": placeholder,
        "unique": n_unique,
        "unique_pct": _pct(n_unique, n_non_null),
        "memory": int(s.memory_usage(deep=True)),
        "stored_as_text": False,
        "patterns": {},
    }
    counters["missing"] = n_missing + disguised

    # --- Détermination du type sémantique ---
    semantic = "categorical"
    numeric_values: pd.Series | None = None
    datetime_values: pd.Series | None = None
    valid = s.dropna()
    if is_obj and len(valid):
        valid = valid[~stripped[valid.index].str.lower().isin(PLACEHOLDERS) & (stripped[valid.index] != "")]

    if n_non_null == 0 or len(valid) == 0:
        semantic = "empty"
    elif pd.api.types.is_bool_dtype(s):
        semantic = "boolean"
    elif pd.api.types.is_datetime64_any_dtype(s):
        semantic = "datetime"
        datetime_values = s.dt.tz_convert(None) if getattr(s.dt, "tz", None) is not None else s
    elif pd.api.types.is_numeric_dtype(s):
        numeric_values = s.astype(float)
        if n_unique == 2 and set(pd.unique(valid)) <= {0, 1}:
            semantic = "boolean"
        elif n_unique == 1:
            semantic = "constant"
        elif n_unique == n_non_null and _is_identifier_name(name) and n_non_null > 20:
            semantic = "identifier"
        else:
            semantic = "numeric"
    else:
        sv = _sample(valid, 50_000)
        sv_str = sv.astype(str).str.strip()
        lower_vals = set(sv_str.str.lower().unique()[:5])
        bool_sets = [{"true", "false"}, {"oui", "non"}, {"yes", "no"}, {"y", "n"}, {"vrai", "faux"}, {"o", "n"}]
        num_conv = text_to_numeric(sv)
        num_ratio = float(num_conv.notna().mean()) if len(sv) else 0.0
        date_like_ratio = float(sv_str.str.match(DATE_LIKE_RE).mean()) if len(sv) else 0.0

        if n_unique <= 2 and any(lower_vals <= bs for bs in bool_sets) and len(lower_vals) == 2:
            semantic = "boolean"
        elif n_unique == 1:
            semantic = "constant"
        elif num_ratio >= 0.9:
            semantic = "numeric"
            profile["stored_as_text"] = True
            numeric_values = text_to_numeric(s.where(s.notna()))
            bad = int(numeric_values.isna().sum() - n_missing - disguised)
            if bad > 0:
                counters["invalid"] += bad
                issues.append(_issue(
                    name, "mixed_types", "medium",
                    f"{bad} valeur(s) non numérique(s) dans une colonne numérique",
                    "Corriger ou remplacer ces valeurs, puis convertir la colonne en type numérique.",
                    bad, _pct(bad, n_rows),
                ))
            issues.append(_issue(
                name, "numeric_as_text", "medium",
                "Nombres stockés sous forme de texte",
                "Convertir la colonne en type numérique (attention aux séparateurs décimaux , / .).",
                n_non_null, _pct(n_non_null, n_rows),
            ))
        elif date_like_ratio >= 0.9:
            parsed = text_to_datetime(s.where(s.notna()))
            if parsed.notna().sum() >= 0.9 * len(valid):
                semantic = "datetime"
                profile["stored_as_text"] = True
                datetime_values = parsed
                bad = int(parsed.isna().sum() - n_missing - disguised)
                if bad > 0:
                    counters["invalid"] += bad
                    issues.append(_issue(
                        name, "invalid_dates", "medium", f"{bad} date(s) invalide(s) ou au mauvais format",
                        "Uniformiser le format des dates (ex. AAAA-MM-JJ).", bad, _pct(bad, n_rows),
                    ))
                issues.append(_issue(
                    name, "date_as_text", "low", "Dates stockées sous forme de texte",
                    "Convertir la colonne en type date pour permettre les analyses temporelles.",
                    n_non_null, _pct(n_non_null, n_rows),
                ))
        if semantic == "categorical":
            if 0.1 <= num_ratio < 0.9:
                minority = int(round(min(num_ratio, 1 - num_ratio) * len(valid)))
                counters["invalid"] += minority
                issues.append(_issue(
                    name, "mixed_types_ratio", "medium",
                    f"Types mixtes : {round(num_ratio * 100)} % de valeurs numériques et le reste en texte",
                    "Vérifier la cohérence de saisie ; séparer ou nettoyer les valeurs hétérogènes.",
                    minority, _pct(minority, n_rows), ratio=round(num_ratio * 100),
                ))
            lengths = sv_str.str.len()
            avg_len = float(lengths.mean()) if len(lengths) else 0
            uniq_ratio = n_unique / max(len(valid), 1)
            wordy = sv_str.str.contains(r"\s\S+\s", regex=True).mean() > 0.5
            contact_like = sv_str.str.match(EMAIL_RE).mean() > 0.5 or sv_str.str.match(URL_RE).mean() > 0.5
            id_like = (uniq_ratio == 1.0 and avg_len <= 40) or (uniq_ratio >= 0.95 and _is_identifier_name(name))
            if id_like and len(valid) > 20 and not wordy and not contact_like:
                semantic = "identifier"
            elif contact_like or avg_len > 40 or (uniq_ratio > 0.5 and n_unique > 100):
                semantic = "text"
            else:
                semantic = "categorical"

    profile["semantic_type"] = semantic
    profile["semantic_label"] = TYPE_LABELS.get(semantic, semantic)

    # --- Statistiques selon le type ---
    if semantic in ("numeric",) and numeric_values is not None:
        profile["numeric"] = _numeric_stats(numeric_values)
    elif semantic == "identifier" and numeric_values is not None:
        profile["numeric"] = _numeric_stats(numeric_values)
    if semantic == "datetime" and datetime_values is not None:
        profile["datetime"] = _datetime_stats(datetime_values)
    if semantic in ("categorical", "boolean", "constant", "text", "identifier") or (semantic == "numeric" and n_unique <= 25):
        profile["top"] = _top_values(s if not is_obj else s.where(~stripped.str.lower().isin(PLACEHOLDERS)), max(n_non_null, 1))

    if is_obj and semantic in ("categorical", "text", "identifier", "constant") and len(valid):
        sv = _sample(valid.astype(str), 100_000)
        lengths = sv.str.len()
        profile["text"] = {
            "min_length": int(lengths.min()), "max_length": int(lengths.max()),
            "mean_length": _f(lengths.mean(), 1),
        }
        # Espaces superflus
        ws = int((valid.astype(str) != valid.astype(str).str.strip()).sum())
        if ws:
            counters["inconsistent"] += ws
            issues.append(_issue(
                name, "whitespace", "low", f"{ws} valeur(s) avec des espaces en début/fin",
                "Appliquer un TRIM sur la colonne.", ws, _pct(ws, n_rows),
            ))
        # Variantes de casse / d'espaces (ex. « Paris », « PARIS », « paris »)
        if semantic == "categorical" and n_unique <= 5000:
            vc = valid.astype(str).value_counts()
            norm = vc.index.str.strip().str.lower()
            groups = pd.Series(vc.values, index=vc.index).groupby(norm)
            variants = []
            affected = 0
            for key, grp in groups:
                if len(grp) > 1:
                    variants.append({"normalized": key, "variants": [str(v) for v in grp.index[:6]]})
                    affected += int(grp.sum() - grp.max())
            if variants:
                profile["variants"] = variants[:20]
                counters["inconsistent"] += affected
                issues.append(_issue(
                    name, "case_variants", "medium",
                    f"{len(variants)} catégorie(s) écrite(s) de plusieurs façons (casse/espaces)",
                    "Normaliser la casse et les espaces (ex. MAJUSCULES → Titre) pour unifier les catégories.",
                    affected, _pct(affected, n_rows), groups=len(variants),
                ))
        # Motifs reconnus
        sample_str = _sample(valid.astype(str).str.strip(), 20_000)
        email_ratio = float(sample_str.str.match(EMAIL_RE).mean())
        url_ratio = float(sample_str.str.match(URL_RE).mean())
        phone_ratio = float(sample_str.str.match(PHONE_RE).mean())
        if email_ratio > 0.3 or "mail" in name.lower():
            n_bad = int((~valid.astype(str).str.strip().str.match(EMAIL_RE)).sum())
            profile["patterns"]["email"] = round(email_ratio * 100, 1)
            if n_bad:
                counters["invalid"] += n_bad
                issues.append(_issue(
                    name, "invalid_email", "medium", f"{n_bad} adresse(s) e-mail invalide(s)",
                    "Valider le format des e-mails à la source (regex) et corriger les saisies.",
                    n_bad, _pct(n_bad, n_rows),
                ))
        if url_ratio > 0.3:
            profile["patterns"]["url"] = round(url_ratio * 100, 1)
        if phone_ratio > 0.5 and semantic != "numeric":
            profile["patterns"]["phone"] = round(phone_ratio * 100, 1)

    # --- Problèmes généraux ---
    mp = profile["missing_pct"]
    if n_missing:
        sev = "high" if mp > 50 else "medium" if mp > 20 else "low"
        issues.append(_issue(
            name, "missing_high" if mp > 50 else "missing", sev, f"{mp:.1f} % de valeurs manquantes ({n_missing:,})".replace(",", " "),
            "Supprimer la colonne si > 50 %, sinon imputer (médiane, mode) ou documenter la cause."
            if mp > 50 else "Imputer (médiane / mode / valeur métier) ou exclure les lignes concernées.",
            n_missing, mp,
        ))
    if disguised:
        issues.append(_issue(
            name, "disguised_missing", "medium",
            f"{disguised} valeur(s) manquante(s) déguisée(s) (« », « N/A », « null », « - »…)",
            "Remplacer ces marqueurs par de vraies valeurs nulles (NULL) avant l'analyse.",
            disguised, _pct(disguised, n_rows),
        ))
    if semantic == "constant":
        issues.append(_issue(
            name, "constant", "low", "Colonne constante (une seule valeur)",
            "Colonne sans information analytique : peut être retirée du modèle.",
        ))
    if semantic == "empty":
        issues.append(_issue(
            name, "empty_column", "high", "Colonne entièrement vide",
            "Supprimer la colonne ou vérifier l'extraction des données.", n_rows, 100.0,
        ))
    if _is_identifier_name(name) and semantic in ("identifier", "categorical", "numeric", "text") and n_non_null:
        dup_keys = n_non_null - n_unique
        if 0 < dup_keys and n_unique / n_non_null > 0.5:
            counters["invalid"] += dup_keys
            issues.append(_issue(
                name, "duplicate_keys", "high", f"Identifiant non unique : {dup_keys} doublon(s) de clé",
                "Vérifier l'unicité de la clé (doublons d'import, jointures multiples).",
                dup_keys, _pct(dup_keys, n_rows),
            ))

    num = profile.get("numeric")
    if num and semantic == "numeric":
        if num.get("outliers"):
            pct = num["outliers_pct"]
            counters["inconsistent"] += int(num["outliers"] * 0.5)
            issues.append(_issue(
                name, "outliers", "medium" if pct > 5 else "low",
                f"{num['outliers']} valeur(s) aberrante(s) selon la règle IQR ({pct:.1f} %)",
                "Vérifier s'il s'agit d'erreurs de saisie ou de cas réels ; envisager un plafonnement (winsorisation).",
                num["outliers"], pct,
            ))
        if num.get("negatives") and NON_NEGATIVE_RE.search(name):
            counters["invalid"] += num["negatives"]
            issues.append(_issue(
                name, "unexpected_negative", "medium", f"{num['negatives']} valeur(s) négative(s) inattendue(s)",
                "Une valeur négative semble incohérente pour cette mesure : contrôler la saisie.",
                num["negatives"], _pct(num["negatives"], n_rows),
            ))
        if AGE_RE.search(name) and numeric_values is not None:
            too_old = int((numeric_values > 120).sum())
            if too_old:
                counters["invalid"] += too_old
                issues.append(_issue(
                    name, "out_of_range", "medium", f"{too_old} âge(s) supérieur(s) à 120 ans",
                    "Valeurs hors plage plausible : corriger ou remplacer par NULL.", too_old, _pct(too_old, n_rows),
                ))
    dts = profile.get("datetime")
    if dts:
        if dts.get("future"):
            issues.append(_issue(
                name, "future_dates", "low", f"{dts['future']} date(s) dans le futur",
                "Vérifier s'il s'agit de dates prévisionnelles ou d'erreurs de saisie.",
                dts["future"], _pct(dts["future"], n_rows),
            ))
        if dts.get("before_1900"):
            counters["invalid"] += dts["before_1900"]
            issues.append(_issue(
                name, "old_dates", "medium", f"{dts['before_1900']} date(s) antérieure(s) à 1900",
                "Souvent des valeurs par défaut (01/01/1900) : remplacer par NULL.",
                dts["before_1900"], _pct(dts["before_1900"], n_rows),
            ))

    # Score de qualité de la colonne (0-100)
    completeness = 1 - min(1.0, counters["missing"] / n_rows) if n_rows else 1.0
    validity = 1 - min(1.0, counters["invalid"] / n_rows) if n_rows else 1.0
    consistency = 1 - min(1.0, counters["inconsistent"] / n_rows) if n_rows else 1.0
    profile["quality"] = {
        "completeness": round(completeness * 100, 1),
        "validity": round(validity * 100, 1),
        "consistency": round(consistency * 100, 1),
        "score": round((0.45 * completeness + 0.3 * validity + 0.25 * consistency) * 100, 1),
        "issues": len(issues),
    }
    return profile, issues, counters


# ----------------------------------------------------------------------------
# Corrélations
# ----------------------------------------------------------------------------

def _cramers_v(a: pd.Series, b: pd.Series) -> float | None:
    ct = pd.crosstab(a, b)
    if ct.shape[0] < 2 or ct.shape[1] < 2:
        return None
    obs = ct.values.astype(float)
    n = obs.sum()
    expected = np.outer(obs.sum(axis=1), obs.sum(axis=0)) / n
    with np.errstate(divide="ignore", invalid="ignore"):
        chi2 = np.nansum((obs - expected) ** 2 / expected)
    r, k = obs.shape
    # Correction de biais (Bergsma 2013)
    phi2 = chi2 / n
    phi2corr = max(0.0, phi2 - ((k - 1) * (r - 1)) / (n - 1))
    rcorr = r - ((r - 1) ** 2) / (n - 1)
    kcorr = k - ((k - 1) ** 2) / (n - 1)
    denom = min(kcorr - 1, rcorr - 1)
    if denom <= 0:
        return None
    return float(np.sqrt(phi2corr / denom))


def _strength(r: float) -> str:
    a = abs(r)
    if a >= 0.9:
        return "very_strong"
    if a >= 0.7:
        return "strong"
    if a >= 0.5:
        return "moderate"
    if a >= 0.3:
        return "weak"
    return "very_weak"


def compute_correlations(df: pd.DataFrame, columns: list[dict[str, Any]]) -> dict[str, Any]:
    sample = df.sample(min(len(df), 100_000), random_state=0) if len(df) > 100_000 else df
    num_cols = [c["name"] for c in columns if c["semantic_type"] == "numeric"][:30]
    out: dict[str, Any] = {"numeric_columns": num_cols, "pearson": None, "spearman": None, "pairs": [], "categorical": None}

    if len(num_cols) >= 2:
        data = {}
        for c in num_cols:
            col = sample[c]
            is_text = col.dtype == object or pd.api.types.is_string_dtype(col)
            data[c] = text_to_numeric(col) if is_text else col.astype(float)
        num_df = pd.DataFrame(data)
        pearson = num_df.corr(method="pearson", min_periods=10)
        spearman = num_df.corr(method="spearman", min_periods=10)
        out["pearson"] = [[_f(v, 3) for v in row] for row in pearson.values]
        out["spearman"] = [[_f(v, 3) for v in row] for row in spearman.values]
        pairs = []
        for i, a in enumerate(num_cols):
            for j in range(i + 1, len(num_cols)):
                r = pearson.iloc[i, j]
                rho = spearman.iloc[i, j]
                if pd.notna(r):
                    pairs.append({
                        "a": a, "b": num_cols[j], "pearson": _f(r, 3), "spearman": _f(rho, 3),
                        "strength": _strength(r), "direction": "positive" if r > 0 else "negative",
                    })
        pairs.sort(key=lambda p: abs(p["pearson"] or 0), reverse=True)
        out["pairs"] = pairs[:25]

    cat_cols = [
        c["name"] for c in columns
        if c["semantic_type"] in ("categorical", "boolean") and 2 <= c["unique"] <= 50
    ][:12]
    if len(cat_cols) >= 2:
        cat_sample = sample.sample(min(len(sample), 50_000), random_state=0) if len(sample) > 50_000 else sample
        matrix = []
        cat_pairs = []
        for i, a in enumerate(cat_cols):
            row = []
            for j, b in enumerate(cat_cols):
                if i == j:
                    row.append(1.0)
                elif j < i:
                    row.append(matrix[j][i])
                else:
                    sub = cat_sample[[a, b]].dropna().astype(str)
                    v = _cramers_v(sub[a], sub[b]) if len(sub) > 10 else None
                    row.append(_f(v, 3))
                    if v is not None:
                        cat_pairs.append({"a": a, "b": b, "cramers_v": _f(v, 3), "strength": _strength(v)})
            matrix.append(row)
        cat_pairs.sort(key=lambda p: p["cramers_v"] or 0, reverse=True)
        out["categorical"] = {"columns": cat_cols, "matrix": matrix, "pairs": cat_pairs[:15]}
    return out


# ----------------------------------------------------------------------------
# Profil complet du jeu de données
# ----------------------------------------------------------------------------

def _missing_matrix(df: pd.DataFrame, max_rows: int = 120, max_cols: int = 40) -> dict[str, Any]:
    cols = [c for c in df.columns if df[c].isna().any()][:max_cols]
    if not cols:
        return {"columns": [], "rows": []}
    step = max(1, len(df) // max_rows)
    sub = df[cols].iloc[::step].head(max_rows)
    return {
        "columns": cols,
        "row_index": [int(i) for i in sub.index],
        "rows": sub.isna().astype(int).values.tolist(),
    }


def profile_dataset(df: pd.DataFrame) -> dict[str, Any]:
    n_rows, n_cols = df.shape
    columns: list[dict[str, Any]] = []
    issues: list[dict[str, Any]] = []
    totals = {"missing": 0, "invalid": 0, "inconsistent": 0}
    for col in df.columns:
        prof, col_issues, counters = profile_column(df[col], n_rows)
        columns.append(prof)
        issues.extend(col_issues)
        for k in totals:
            totals[k] += counters[k]

    try:
        dup_rows = int(df.duplicated().sum())
    except TypeError:
        dup_rows = int(df.astype(str).duplicated().sum())
    empty_rows = int(df.isna().all(axis=1).sum()) if n_cols else 0
    missing_cells = int(df.isna().sum().sum())
    total_cells = n_rows * n_cols

    if dup_rows:
        pct = _pct(dup_rows, n_rows)
        issues.append(_issue(
            None, "duplicate_rows", "high" if pct > 5 else "medium",
            f"{dup_rows} ligne(s) entièrement dupliquée(s) ({pct:.1f} %)",
            "Supprimer les doublons exacts (DISTINCT / drop_duplicates) après vérification.", dup_rows, pct,
        ))
    if empty_rows:
        issues.append(_issue(
            None, "empty_rows", "medium", f"{empty_rows} ligne(s) entièrement vide(s)",
            "Supprimer les lignes vides (souvent issues d'exports Excel).", empty_rows, _pct(empty_rows, n_rows),
        ))

    # Scores de qualité (moyenne des colonnes, pondérée)
    if columns:
        completeness = float(np.mean([c["quality"]["completeness"] for c in columns]))
        validity = float(np.mean([c["quality"]["validity"] for c in columns]))
        consistency = float(np.mean([c["quality"]["consistency"] for c in columns]))
    else:
        completeness = validity = consistency = 100.0
    uniqueness = 100.0 * (1 - dup_rows / n_rows) if n_rows else 100.0
    if any(i["code"] == "duplicate_keys" for i in issues):
        uniqueness = min(uniqueness, 85.0)
    overall = 0.35 * completeness + 0.2 * uniqueness + 0.25 * validity + 0.2 * consistency
    grade = "A" if overall >= 90 else "B" if overall >= 80 else "C" if overall >= 70 else "D" if overall >= 60 else "E"
    label = grade

    issues.sort(key=lambda i: (SEVERITY_ORDER[i["severity"]], -i["count"]))
    type_counts: dict[str, int] = {}
    for c in columns:
        type_counts[c["semantic_type"]] = type_counts.get(c["semantic_type"], 0) + 1

    memory = int(df.memory_usage(deep=True).sum())
    return {
        "overview": {
            "rows": n_rows, "columns": n_cols, "cells": total_cells,
            "missing_cells": missing_cells, "missing_pct": _pct(missing_cells, total_cells),
            "duplicate_rows": dup_rows, "duplicate_pct": _pct(dup_rows, n_rows),
            "empty_rows": empty_rows,
            "memory": memory, "memory_human": human_bytes(memory),
            "type_counts": type_counts,
            "type_labels": {k: TYPE_LABELS.get(k, k) for k in type_counts},
        },
        "quality": {
            "score": round(overall, 1), "grade": grade, "label": label,
            "dimensions": {
                "completeness": round(completeness, 1), "uniqueness": round(uniqueness, 1),
                "validity": round(validity, 1), "consistency": round(consistency, 1),
            },
            "issues": issues,
            "issue_counts": {
                sev: sum(1 for i in issues if i["severity"] == sev) for sev in ("high", "medium", "low")
            },
        },
        "columns": columns,
        "correlations": compute_correlations(df, columns),
        "missing_matrix": _missing_matrix(df),
    }
