"""Couche de traduction FR / EN des messages générés par le backend."""

from __future__ import annotations

import copy
from typing import Any

DEFAULT_LANG = "fr"


def norm_lang(lang: str | None) -> str:
    return "en" if (lang or "").lower().startswith("en") else "fr"


def fmt_num(v: Any, lang: str, nd: int = 1) -> str:
    """Formate un nombre selon la langue (1 234,5 en FR / 1,234.5 en EN)."""
    if isinstance(v, bool) or v is None:
        return str(v)
    if isinstance(v, int) or (isinstance(v, float) and v.is_integer() and abs(v) < 1e15):
        s = f"{int(v):,}"
        return s.replace(",", " ") if lang == "fr" else s
    if isinstance(v, float):
        s = f"{v:,.{nd}f}"
        return s.replace(",", " ").replace(".", ",") if lang == "fr" else s
    return str(v)


def _fmt_params(params: dict[str, Any], lang: str) -> dict[str, Any]:
    out = {}
    for k, v in params.items():
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            nd = 2 if k in ("r", "v", "rho") else 1
            out[k] = fmt_num(v, lang, nd)
        else:
            out[k] = v
    return out


def _render(template: str, params: dict[str, Any], lang: str) -> str:
    try:
        return template.format(**_fmt_params(params, lang))
    except (KeyError, ValueError, IndexError):
        return template


# ----------------------------------------------------------------------------
# Libellés
# ----------------------------------------------------------------------------

TYPE_LABELS = {
    "fr": {
        "numeric": "Numérique", "categorical": "Catégorielle", "boolean": "Booléen", "datetime": "Date / Heure",
        "text": "Texte libre", "identifier": "Identifiant", "constant": "Constante", "empty": "Vide",
    },
    "en": {
        "numeric": "Numeric", "categorical": "Categorical", "boolean": "Boolean", "datetime": "Date / Time",
        "text": "Free text", "identifier": "Identifier", "constant": "Constant", "empty": "Empty",
    },
}

STRENGTH = {
    "fr": {"very_strong": "très forte", "strong": "forte", "moderate": "modérée", "weak": "faible", "very_weak": "très faible"},
    "en": {"very_strong": "very strong", "strong": "strong", "moderate": "moderate", "weak": "weak", "very_weak": "very weak"},
}
DIRECTION = {"fr": {"positive": "positive", "negative": "négative"}, "en": {"positive": "positive", "negative": "negative"}}
GRANULARITY = {
    "fr": {"day": "jour", "week": "semaine", "month": "mois", "year": "année"},
    "en": {"day": "day", "week": "week", "month": "month", "year": "year"},
}
QUALITY_LABEL = {
    "fr": {"A": "Excellente", "B": "Bonne", "C": "Moyenne", "D": "Faible", "E": "Critique"},
    "en": {"A": "Excellent", "B": "Good", "C": "Fair", "D": "Poor", "E": "Critical"},
}

# ----------------------------------------------------------------------------
# Problèmes de qualité : code -> (message, recommandation)
# ----------------------------------------------------------------------------

ISSUES: dict[str, dict[str, tuple[str, str]]] = {
    "mixed_types": {
        "fr": ("{n} valeur(s) non numérique(s) dans une colonne numérique",
               "Corriger ou remplacer ces valeurs, puis convertir la colonne en type numérique."),
        "en": ("{n} non-numeric value(s) in a numeric column",
               "Fix or replace these values, then convert the column to a numeric type."),
    },
    "mixed_types_ratio": {
        "fr": ("Types mixtes : {ratio} % de valeurs numériques, le reste en texte",
               "Vérifier la cohérence de saisie ; séparer ou nettoyer les valeurs hétérogènes."),
        "en": ("Mixed types: {ratio}% numeric values, the rest text",
               "Check data entry consistency; split or clean the heterogeneous values."),
    },
    "numeric_as_text": {
        "fr": ("Nombres stockés sous forme de texte",
               "Convertir la colonne en type numérique (attention aux séparateurs décimaux , / .)."),
        "en": ("Numbers stored as text",
               "Convert the column to a numeric type (watch decimal separators , / .)."),
    },
    "invalid_dates": {
        "fr": ("{n} date(s) invalide(s) ou au mauvais format", "Uniformiser le format des dates (ex. AAAA-MM-JJ)."),
        "en": ("{n} invalid or badly formatted date(s)", "Standardise the date format (e.g. YYYY-MM-DD)."),
    },
    "date_as_text": {
        "fr": ("Dates stockées sous forme de texte", "Convertir la colonne en type date pour permettre les analyses temporelles."),
        "en": ("Dates stored as text", "Convert the column to a date type to enable time-based analysis."),
    },
    "whitespace": {
        "fr": ("{n} valeur(s) avec des espaces en début/fin", "Appliquer un TRIM sur la colonne."),
        "en": ("{n} value(s) with leading/trailing spaces", "Apply a TRIM to the column."),
    },
    "case_variants": {
        "fr": ("{groups} catégorie(s) écrite(s) de plusieurs façons (casse/espaces)",
               "Normaliser la casse et les espaces pour unifier les catégories."),
        "en": ("{groups} category(ies) written in several ways (case/spaces)",
               "Normalise case and spacing to merge the categories."),
    },
    "invalid_email": {
        "fr": ("{n} adresse(s) e-mail invalide(s)", "Valider le format des e-mails à la source et corriger les saisies."),
        "en": ("{n} invalid e-mail address(es)", "Validate e-mail format at the source and fix the entries."),
    },
    "missing": {
        "fr": ("{pct} % de valeurs manquantes ({n})",
               "Imputer (médiane / mode / valeur métier) ou exclure les lignes concernées."),
        "en": ("{pct}% missing values ({n})",
               "Impute (median / mode / business value) or exclude the affected rows."),
    },
    "missing_high": {
        "fr": ("{pct} % de valeurs manquantes ({n})",
               "Supprimer la colonne ou documenter la cause : au-delà de 50 % elle est rarement exploitable."),
        "en": ("{pct}% missing values ({n})",
               "Drop the column or document the cause: above 50% it is rarely usable."),
    },
    "disguised_missing": {
        "fr": ("{n} valeur(s) manquante(s) déguisée(s) (« », « N/A », « null », « - »…)",
               "Remplacer ces marqueurs par de vraies valeurs nulles (NULL) avant l'analyse."),
        "en": ("{n} disguised missing value(s) (\"\", \"N/A\", \"null\", \"-\"…)",
               "Replace these markers with real NULL values before analysis."),
    },
    "constant": {
        "fr": ("Colonne constante (une seule valeur)", "Colonne sans information analytique : peut être retirée."),
        "en": ("Constant column (single value)", "Carries no analytical information: can be removed."),
    },
    "empty_column": {
        "fr": ("Colonne entièrement vide", "Supprimer la colonne ou vérifier l'extraction des données."),
        "en": ("Completely empty column", "Drop the column or check the data extraction."),
    },
    "duplicate_keys": {
        "fr": ("Identifiant non unique : {n} doublon(s) de clé", "Vérifier l'unicité de la clé (doublons d'import, jointures multiples)."),
        "en": ("Non-unique identifier: {n} duplicate key(s)", "Check key uniqueness (duplicate imports, fan-out joins)."),
    },
    "outliers": {
        "fr": ("{n} valeur(s) aberrante(s) selon la règle IQR ({pct} %)",
               "Vérifier s'il s'agit d'erreurs ou de cas réels ; envisager un plafonnement (winsorisation)."),
        "en": ("{n} outlier(s) by the IQR rule ({pct}%)",
               "Check whether they are errors or genuine cases; consider capping (winsorisation)."),
    },
    "unexpected_negative": {
        "fr": ("{n} valeur(s) négative(s) inattendue(s)", "Une valeur négative semble incohérente pour cette mesure : contrôler la saisie."),
        "en": ("{n} unexpected negative value(s)", "A negative value looks inconsistent for this measure: check the entry."),
    },
    "out_of_range": {
        "fr": ("{n} âge(s) supérieur(s) à 120 ans", "Valeurs hors plage plausible : corriger ou remplacer par NULL."),
        "en": ("{n} age(s) above 120", "Values outside a plausible range: fix or replace with NULL."),
    },
    "future_dates": {
        "fr": ("{n} date(s) dans le futur", "Vérifier s'il s'agit de dates prévisionnelles ou d'erreurs de saisie."),
        "en": ("{n} date(s) in the future", "Check whether these are planned dates or entry errors."),
    },
    "old_dates": {
        "fr": ("{n} date(s) antérieure(s) à 1900", "Souvent des valeurs par défaut (01/01/1900) : remplacer par NULL."),
        "en": ("{n} date(s) before 1900", "Often default values (1900-01-01): replace with NULL."),
    },
    "duplicate_rows": {
        "fr": ("{n} ligne(s) entièrement dupliquée(s) ({pct} %)", "Supprimer les doublons exacts (DISTINCT / drop_duplicates) après vérification."),
        "en": ("{n} fully duplicated row(s) ({pct}%)", "Remove exact duplicates (DISTINCT / drop_duplicates) after review."),
    },
    "empty_rows": {
        "fr": ("{n} ligne(s) entièrement vide(s)", "Supprimer les lignes vides (souvent issues d'exports Excel)."),
        "en": ("{n} completely empty row(s)", "Remove empty rows (often left by Excel exports)."),
    },
}

# ----------------------------------------------------------------------------
# Insights : clé -> (titre, détail)
# ----------------------------------------------------------------------------

INSIGHTS: dict[str, dict[str, tuple[str, str]]] = {
    "quality_great": {
        "fr": ("Données de très bonne qualité", "Score {score}/100 : peu de corrections nécessaires avant l'analyse."),
        "en": ("Very good data quality", "Score {score}/100: few fixes needed before analysis."),
    },
    "quality_poor": {
        "fr": ("Qualité des données à améliorer", "Score {score}/100 avec {high} problème(s) critique(s). Consultez l'onglet Qualité avant toute analyse."),
        "en": ("Data quality needs work", "Score {score}/100 with {high} critical issue(s). Review the Quality tab before any analysis."),
    },
    "duplicates": {
        "fr": ("Lignes dupliquées", "{n} ligne(s) identique(s) ({pct} %) risquent de fausser totaux et moyennes."),
        "en": ("Duplicated rows", "{n} identical row(s) ({pct}%) may distort totals and averages."),
    },
    "missing": {
        "fr": ("Valeurs manquantes", "{count} colonne(s) incomplète(s). La plus touchée : « {col} » ({pct} % manquants)."),
        "en": ("Missing values", "{count} incomplete column(s). Most affected: \"{col}\" ({pct}% missing)."),
    },
    "no_missing": {
        "fr": ("Aucune valeur manquante", "Toutes les colonnes sont entièrement renseignées."),
        "en": ("No missing values", "Every column is fully populated."),
    },
    "correlation": {
        "fr": ("Corrélation {strength} : {a} ↔ {b}",
               "r de Pearson = {r} (relation {direction}). Attention à la multicolinéarité si les deux variables entrent dans un modèle."),
        "en": ("{strength_cap} correlation: {a} ↔ {b}",
               "Pearson r = {r} ({direction} relationship). Watch for multicollinearity if both go into a model."),
    },
    "association": {
        "fr": ("Association {strength} : {a} ↔ {b}", "V de Cramér = {v} : ces deux variables catégorielles sont liées."),
        "en": ("{strength_cap} association: {a} ↔ {b}", "Cramér's V = {v}: these two categorical variables are related."),
    },
    "skewed": {
        "fr": ("Distribution très asymétrique : {col}",
               "Asymétrie = {skew}. La médiane ({median}) est plus représentative que la moyenne ({mean}) ; une transformation log peut aider."),
        "en": ("Highly skewed distribution: {col}",
               "Skewness = {skew}. The median ({median}) is more representative than the mean ({mean}); a log transform may help."),
    },
    "outliers": {
        "fr": ("Valeurs aberrantes : {col}", "{n} valeur(s) hors de l'intervalle [{lo} ; {hi}]."),
        "en": ("Outliers: {col}", "{n} value(s) outside the range [{lo}; {hi}]."),
    },
    "identifier": {
        "fr": ("Identifiant détecté : {col}", "Valeurs uniques par ligne : à utiliser comme clé, pas comme variable d'analyse."),
        "en": ("Identifier detected: {col}", "Unique per row: use it as a key, not as an analysis variable."),
    },
    "constant": {
        "fr": ("Colonne constante : {col}", "Une seule valeur : elle n'apporte aucune information."),
        "en": ("Constant column: {col}", "A single value: it carries no information."),
    },
    "stored_as_text": {
        "fr": ("Type à corriger : {col}", "Valeurs de type {type} stockées en texte : convertissez-les pour les calculs."),
        "en": ("Type to fix: {col}", "{type} values stored as text: convert them for calculations."),
    },
    "dominant": {
        "fr": ("Catégorie dominante : {col}", "« {value} » représente {pct} % des valeurs (déséquilibre)."),
        "en": ("Dominant category: {col}", "\"{value}\" accounts for {pct}% of values (imbalance)."),
    },
    "period": {
        "fr": ("Période couverte : {col}", "Du {start} au {end} ({days} jours)."),
        "en": ("Time span: {col}", "From {start} to {end} ({days} days)."),
    },
}

SUMMARY = {
    "fr": "« {name} » contient {rows} lignes et {cols} colonnes ({parts}). Score de qualité : {score}/100 ({label}).",
    "en": "\"{name}\" has {rows} rows and {cols} columns ({parts}). Quality score: {score}/100 ({label}).",
}
SUMMARY_TYPES = {
    "fr": {"numeric": ("numérique", "numériques"), "categorical": ("catégorielle", "catégorielles"), "datetime": ("date", "dates"),
           "boolean": ("booléenne", "booléennes"), "text": ("texte libre", "texte libre"), "identifier": ("identifiant", "identifiants"),
           "constant": ("constante", "constantes"), "empty": ("vide", "vides")},
    "en": {"numeric": ("numeric", "numeric"), "categorical": ("categorical", "categorical"), "datetime": ("date", "dates"),
           "boolean": ("boolean", "boolean"), "text": ("free text", "free text"), "identifier": ("identifier", "identifiers"),
           "constant": ("constant", "constant"), "empty": ("empty", "empty")},
}

# ----------------------------------------------------------------------------
# Erreurs API
# ----------------------------------------------------------------------------

ERRORS: dict[str, dict[str, str]] = {
    "unsupported_format": {"fr": "Format « {ext} » non pris en charge. Formats acceptés : {supported}",
                           "en": "Format \"{ext}\" is not supported. Accepted formats: {supported}"},
    "read_failed": {"fr": "Impossible de lire le fichier ({kind}) : {detail}", "en": "Could not read the file ({kind}): {detail}"},
    "empty_file": {"fr": "Le fichier est vide.", "en": "The file is empty."},
    "sheet_not_found": {"fr": "Feuille « {name} » introuvable.", "en": "Sheet \"{name}\" not found."},
    "invalid_json": {"fr": "JSON invalide : {detail} (ligne {line}, colonne {col})", "en": "Invalid JSON: {detail} (line {line}, column {col})"},
    "invalid_xml": {"fr": "XML invalide : {detail}", "en": "Invalid XML: {detail}"},
    "read_only": {"fr": "Seules les requêtes de lecture (SELECT / WITH) sont autorisées.",
                  "en": "Only read queries (SELECT / WITH) are allowed."},
    "choose_table": {"fr": "Choisissez une table ou saisissez une requête SQL.", "en": "Pick a table or enter an SQL query."},
    "table_not_found": {"fr": "Table « {name} » introuvable.", "en": "Table \"{name}\" not found."},
    "no_tables": {"fr": "La base SQLite ne contient aucune table.", "en": "The SQLite database has no tables."},
    "unknown_db": {"fr": "Type de base de données inconnu.", "en": "Unknown database type."},
    "sqlite_not_found": {"fr": "Fichier SQLite introuvable : {path}", "en": "SQLite file not found: {path}"},
    "connect_failed": {"fr": "Connexion impossible : {detail}", "en": "Connection failed: {detail}"},
    "db_read_failed": {"fr": "Erreur de lecture : {detail}", "en": "Read error: {detail}"},
    "dataset_not_found": {"fr": "Jeu de données introuvable (peut-être expiré). Rechargez-le.",
                          "en": "Dataset not found (it may have expired). Please reload it."},
    "too_large": {"fr": "Fichier trop volumineux (limite {mb} Mo).", "en": "File too large (limit {mb} MB)."},
    "upload_expired": {"fr": "Import expiré : renvoyez le fichier.", "en": "Upload expired: please send the file again."},
    "invalid_choice": {"fr": "Choix invalide.", "en": "Invalid choice."},
    "no_table_data": {"fr": "Aucune donnée tabulaire trouvée dans ce fichier.", "en": "No tabular data found in this file."},
    "no_columns": {"fr": "La requête n'a renvoyé aucune colonne.", "en": "The query returned no columns."},
    "ai_not_configured": {"fr": "Assistant IA non configuré : ajoutez votre clé API Anthropic dans Paramètres.",
                          "en": "AI assistant not configured: add your Anthropic API key in Settings."},
    "chart_failed": {"fr": "Graphique impossible avec ces colonnes : {detail}", "en": "Cannot build this chart with these columns: {detail}"},
    "pick_column": {"fr": "Choisissez la colonne {axis}.", "en": "Pick the {axis} column."},
    "column_not_found": {"fr": "Colonne « {name} » introuvable.", "en": "Column \"{name}\" not found."},
    "no_numeric": {"fr": "La colonne ne contient aucune valeur numérique.", "en": "The column has no numeric values."},
    "no_dates": {"fr": "Aucune date exploitable.", "en": "No usable dates."},
    "bad_agg": {"fr": "Agrégation invalide.", "en": "Invalid aggregation."},
    "unknown_chart": {"fr": "Type de graphique inconnu : {kind}", "en": "Unknown chart type: {kind}"},
    "empty_query": {"fr": "Requête vide.", "en": "Empty query."},
    "query_timeout": {"fr": "Requête interrompue : délai de {s} s dépassé.", "en": "Query stopped: {s} s timeout exceeded."},
}


def err(key: str, lang: str, **params: Any) -> str:
    entry = ERRORS.get(key)
    if not entry:
        return key
    return _render(entry[norm_lang(lang)], params, lang)


class AppError(Exception):
    """Erreur traduisible : clé + paramètres."""

    def __init__(self, key: str, **params: Any) -> None:
        super().__init__(key)
        self.key = key
        self.params = params

    def message(self, lang: str) -> str:
        return err(self.key, lang, **self.params)


# ----------------------------------------------------------------------------
# Localisation d'un profil complet
# ----------------------------------------------------------------------------

def render_issue(issue: dict[str, Any], lang: str) -> dict[str, Any]:
    tpl = ISSUES.get(issue["code"], {}).get(lang)
    out = dict(issue)
    if tpl:
        out["message"] = _render(tpl[0], issue.get("params", {}), lang)
        out["recommendation"] = _render(tpl[1], issue.get("params", {}), lang)
    out["code"] = issue["code"].replace("_high", "").replace("_ratio", "")
    return out


def render_insight(ins: dict[str, Any], lang: str) -> dict[str, Any]:
    params = dict(ins.get("params", {}))
    for k in ("strength", "direction"):
        if k in params:
            table = STRENGTH if k == "strength" else DIRECTION
            params[k] = table[lang].get(params[k], params[k])
    if "strength" in params:
        params["strength_cap"] = params["strength"][:1].upper() + params["strength"][1:]
    if "type" in params:
        params["type"] = TYPE_LABELS[lang].get(params["type"], params["type"]).lower()
    tpl = INSIGHTS.get(ins["key"], {}).get(lang)
    out = {"level": ins["level"], "column": ins.get("column"), "key": ins["key"]}
    out["title"] = _render(tpl[0], params, lang) if tpl else ins["key"]
    out["detail"] = _render(tpl[1], params, lang) if tpl else ""
    return out


def summary_sentence(profile: dict[str, Any], name: str, lang: str) -> str:
    ov = profile["overview"]
    parts = []
    for key in ["numeric", "categorical", "datetime", "boolean", "text", "identifier", "constant", "empty"]:
        n = ov["type_counts"].get(key)
        if n:
            sing, plur = SUMMARY_TYPES[lang][key]
            parts.append(f"{n} {plur if n > 1 else sing}")
    q = profile["quality"]
    return SUMMARY[lang].format(
        name=name, rows=fmt_num(ov["rows"], lang), cols=fmt_num(ov["columns"], lang), parts=", ".join(parts),
        score=round(q["score"]), label=QUALITY_LABEL[lang][q["grade"]].lower(),
    )


def localize_profile(profile: dict[str, Any], lang: str, name: str) -> dict[str, Any]:
    lang = norm_lang(lang)
    p = copy.copy(profile)
    labels = TYPE_LABELS[lang]
    p["columns"] = []
    for c in profile["columns"]:
        c2 = dict(c)
        c2["semantic_label"] = labels.get(c["semantic_type"], c["semantic_type"])
        if c.get("datetime"):
            d = dict(c["datetime"])
            tl = dict(d["timeline"])
            tl["granularity"] = GRANULARITY[lang].get(tl["granularity"], tl["granularity"])
            d["timeline"] = tl
            c2["datetime"] = d
        p["columns"].append(c2)
    ov = dict(profile["overview"])
    ov["type_labels"] = {k: labels.get(k, k) for k in ov["type_counts"]}
    p["overview"] = ov
    q = dict(profile["quality"])
    q["label"] = QUALITY_LABEL[lang][q["grade"]]
    q["issues"] = [render_issue(i, lang) for i in profile["quality"]["issues"]]
    p["quality"] = q
    corr = dict(profile["correlations"])
    corr["pairs"] = [
        {**pr, "strength": STRENGTH[lang][pr["strength"]], "direction": DIRECTION[lang][pr["direction"]]}
        for pr in profile["correlations"]["pairs"]
    ]
    if corr.get("categorical"):
        cat = dict(corr["categorical"])
        cat["pairs"] = [{**pr, "strength": STRENGTH[lang][pr["strength"]]} for pr in cat["pairs"]]
        corr["categorical"] = cat
    p["correlations"] = corr
    p["insights"] = [render_insight(i, lang) for i in profile.get("insights", [])]
    p["summary"] = summary_sentence(profile, name, lang)
    p["lang"] = lang
    return p
