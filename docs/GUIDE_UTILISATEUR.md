# Guide utilisateur DataVision

> La version complète et illustrée est intégrée à l'application : menu **Aide → Guide utilisateur**.

## 1. Démarrage rapide
1. Lancez `start.bat` puis ouvrez http://127.0.0.1:8000.
2. **Importer des données** : glissez un fichier, connectez une base, ou cliquez *Essayer avec un exemple*.
3. Lisez la **Vue d'ensemble** (taille, manquants, doublons, score qualité, insights).
4. Explorez **Colonnes**, **Qualité**, **Corrélations**, **Visualisation**, **Données & SQL**.
5. Cliquez **Demander à l'IA** pour une explication ou une question en langage naturel.
6. **Exporter** → rapport HTML à partager.

## 2. Formats pris en charge
CSV/TSV/TXT · Excel (.xlsx .xls .ods) · JSON/JSONL/GeoJSON · XML · Parquet · Feather · SQLite · Stata · SAS
Bases : PostgreSQL, MySQL/MariaDB, SQL Server (pilote ODBC), Oracle, SQLite, toute URL SQLAlchemy — en lecture seule.

## 3. Score de qualité
| Dimension | Poids | Contrôles |
|---|---|---|
| Complétude | 35 % | NULL et vides déguisés (« N/A », « - », « null »…) |
| Unicité | 20 % | Lignes dupliquées, clés non uniques |
| Validité | 25 % | Types mixtes, formats invalides, e-mails, âges > 120, négatifs inattendus |
| Cohérence | 20 % | Espaces superflus, variantes d'écriture, valeurs aberrantes |

Notes : A ≥ 90 · B ≥ 80 · C ≥ 70 · D ≥ 60 · E < 60.

## 4. SQL
Moteur DuckDB, table `data`, `Ctrl + Entrée` pour exécuter. Ex. : `SUMMARIZE data;`

## 5. Assistant IA
Clé API Anthropic dans *Paramètres*. L'IA reçoit le profil + un petit échantillon (désactivable) et exécute ses calculs SQL localement. Exemples : « Quelle région a le panier moyen le plus élevé ? », « Propose un plan de nettoyage », « Écris les mesures DAX de mes KPIs ».

## 6. Dépannage
- Accents mal affichés → réenregistrez en « CSV UTF-8 ».
- « Serveur injoignable » → relancez `start.bat`.
- Fichier volumineux → `DATAVISION_MAX_UPLOAD_MB` dans `backend/.env`.
