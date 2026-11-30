# DataVision — *Turning data into vision*

Application web d'**analyse exploratoire de données (EDA)** pour data analysts, développeurs BI et analystes qualité des données, avec un **assistant IA** (Claude) qui explique les données. **Bilingue FR / EN** (interface, analyses, rapports et réponses de l'IA).

> **EN** — Exploratory data analysis web app for data analysts, BI developers and data quality analysts, with an AI assistant (Claude) that explains your data. Fully bilingual French / English: switch with the FR / EN toggle. Run `start.bat`, then open http://127.0.0.1:8000.

## Démarrer

Double-cliquez sur **`start.bat`** (installe tout au premier lancement), puis ouvrez http://127.0.0.1:8000.

Pour l'assistant IA : *Paramètres* (en bas de la barre latérale) → collez votre clé API Anthropic, ou copiez `backend/.env.example` en `backend/.env`.

Mode développement (rechargement à chaud) : `dev.bat` → http://localhost:5173.

## Fonctionnalités

| Module | Contenu |
|---|---|
| Import | CSV/TSV/TXT (encodage + séparateur auto), Excel/ODS multi-feuilles, JSON/JSONL imbriqué, XML, Parquet, Feather, SQLite, Stata, SAS · PostgreSQL, MySQL, SQL Server, Oracle, URL SQLAlchemy |
| Vue d'ensemble | KPIs, score qualité, insights automatiques, types, valeurs manquantes |
| Données & SQL | Aperçu trié/filtré, éditeur SQL DuckDB (table `data`) |
| Colonnes | Type sémantique, statistiques, histogramme, boîte à moustaches, top valeurs, chronologie |
| Qualité | Score /100 (complétude, unicité, validité, cohérence), problèmes + recommandations, carte des manquants |
| Corrélations | Pearson, Spearman, V de Cramér, nuage de points avec tendance |
| Visualisation | Barres, histogramme, courbe, nuage, boîte, secteurs + vue tableau |
| Assistant IA | Explication du jeu, chat avec calculs SQL exécutés localement, plan de nettoyage, KPIs/DAX |
| Exports | Rapport HTML, profil JSON, CSV |
| Aide | Visite guidée, guide utilisateur intégré, info-bulles « ? » |

## Architecture

```
backend/   FastAPI + pandas + DuckDB + SQLAlchemy + SDK Anthropic
  app/loaders.py    lecteurs de formats et connexions BD
  app/profiler.py   profilage, qualité, corrélations
  app/insights.py   insights sans IA
  app/ai.py         assistant Claude (streaming, outil run_sql)
  app/main.py       API REST
frontend/  React + TypeScript + Vite + Tailwind CSS + Apache ECharts
samples/   fichiers d'exemple dans chaque format
docs/      guide utilisateur
```

Confidentialité : l'IA reçoit le profil statistique et (optionnellement) 10 lignes d'échantillon ; les requêtes SQL qu'elle demande s'exécutent sur votre machine. Le fichier complet n'est jamais envoyé.
