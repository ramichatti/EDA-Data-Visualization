import { useState, type ReactNode } from "react";
import clsx from "clsx";
import {
  BarChart3,
  BookOpen,
  Columns3,
  Database,
  Download,
  GraduationCap,
  HelpCircle,
  Keyboard,
  LayoutDashboard,
  Network,
  Rocket,
  ShieldCheck,
  Sparkles,
  Table2,
  Upload,
} from "lucide-react";
import { Button, Card } from "../components/ui";
import { useL, type Lang } from "../i18n";
import { GLOSSARY } from "../lib/glossary";
import { useApp } from "../store";

type Tr = <T>(fr: T, en: T) => T;

interface Section {
  id: string;
  title: string;
  icon: ReactNode;
  body: ReactNode;
}

const Code = ({ children }: { children: ReactNode }) => (
  <code className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[0.8em]">{children}</code>
);

const Tip = ({ children }: { children: ReactNode }) => (
  <div className="my-3 rounded-xl border-l-4 border-brand bg-brand-soft px-4 py-3 text-sm text-ink-2">💡 {children}</div>
);

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="my-3 overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-sm">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} className="border-b border-line bg-surface-2 px-3 py-2 text-left text-xs font-semibold text-ink">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className="border-b border-line/60 px-3 py-2 align-top text-ink-2">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function sections(L: Tr, lang: Lang): Section[] {
  return [
    {
      id: "start",
      title: L("Démarrage rapide", "Quick start"),
      icon: <Rocket className="size-4" />,
      body: (
        <>
          <p>{L("DataVision vous fait passer d'un fichier brut à une compréhension claire de vos données en quatre étapes :", "DataVision takes you from a raw file to a clear understanding of your data in four steps:")}</p>
          <ol className="my-3 list-decimal space-y-2 pl-5">
            <li>
              <strong>{L("Importez", "Import")}</strong>{" "}
              {L(
                "un fichier (glisser-déposer n'importe où) ou connectez une base de données. Pas de fichier ? Cliquez sur « Essayer avec un exemple ».",
                "a file (drag & drop anywhere) or connect a database. No file? Click \"Try with a sample\".",
              )}
            </li>
            <li>
              <strong>{L("Lisez la Vue d'ensemble", "Read the Overview")}</strong> :{" "}
              {L("taille, valeurs manquantes, doublons, score de qualité et insights automatiques.", "size, missing values, duplicates, quality score and automatic insights.")}
            </li>
            <li>
              <strong>{L("Creusez", "Dig deeper")}</strong> :{" "}
              {L("profil de chaque colonne, qualité, corrélations, graphiques et SQL.", "column profiles, quality, correlations, charts and SQL.")}
            </li>
            <li>
              <strong>{L("Demandez à l'IA", "Ask the AI")}</strong>{" "}
              {L("d'expliquer les données ou de répondre à vos questions, puis exportez un rapport HTML.", "to explain the data or answer your questions, then export an HTML report.")}
            </li>
          </ol>
          <Tip>
            {L(
              "Survolez les icônes « ? » à côté des indicateurs : elles expliquent chaque notion statistique en une phrase. Changez de langue (FR/EN) à tout moment en haut à droite.",
              "Hover the \"?\" icons next to indicators: they explain each statistical notion in one sentence. Switch language (FR/EN) at any time, top right.",
            )}
          </Tip>
        </>
      ),
    },
    {
      id: "import",
      title: L("Importer des données", "Importing data"),
      icon: <Upload className="size-4" />,
      body: (
        <>
          <Table
            head={[L("Format", "Format"), L("Extensions", "Extensions"), L("Ce que fait DataVision", "What DataVision does")]}
            rows={[
              ["CSV", ".csv .tsv .txt .tab .dat", L("Détecte l'encodage (UTF-8, Windows-1252…) et le séparateur (, ; tabulation |). Avec « ; », la virgule est le séparateur décimal.", "Detects encoding (UTF-8, Windows-1252…) and delimiter (, ; tab |). With \";\", the comma is the decimal separator.")],
              ["Excel", ".xlsx .xlsm .xls .ods", L("Plusieurs feuilles ? Vous choisissez laquelle analyser. Lignes et colonnes vides retirées.", "Several sheets? You pick which one to analyse. Empty rows and columns removed.")],
              ["JSON", ".json .jsonl .ndjson .geojson", L("Trouve la liste d'enregistrements (même imbriquée) et aplatit les objets : client.email, produit.prix…", "Finds the record list (even nested) and flattens objects: customer.email, product.price…")],
              ["XML", ".xml", L("Repère l'élément répété et transforme attributs et sous-éléments en colonnes.", "Spots the repeated element and turns attributes and children into columns.")],
              ["Parquet / Feather", ".parquet .feather .arrow", L("Lecture native des types.", "Native type reading.")],
              ["SQLite", ".db .sqlite .sqlite3", L("Choix de la table si la base en contient plusieurs.", "Pick the table if the database has several.")],
              ["Stata / SAS", ".dta .sas7bdat", L("Lecture directe des fichiers statistiques.", "Direct reading of statistical files.")],
            ]}
          />
          <h4 className="mt-5 mb-1 font-semibold text-ink">{L("Bases de données", "Databases")}</h4>
          <p>
            {L(
              "Onglet « Base de données » : PostgreSQL, MySQL/MariaDB, SQL Server, Oracle, SQLite, ou toute URL SQLAlchemy. Connectez-vous, choisissez une table ou écrivez une requête SELECT, puis fixez le nombre maximum de lignes (200 000 par défaut).",
              "\"Database\" tab: PostgreSQL, MySQL/MariaDB, SQL Server, Oracle, SQLite, or any SQLAlchemy URL. Connect, pick a table or write a SELECT query, then set the maximum number of rows (200,000 by default).",
            )}
          </p>
          <Tip>
            {L(
              "Les connexions sont en lecture seule (SELECT / WITH uniquement) et les identifiants ne sont jamais enregistrés. SQL Server requiert le pilote « ODBC Driver 17/18 for SQL Server ».",
              "Connections are read-only (SELECT / WITH only) and credentials are never stored. SQL Server requires \"ODBC Driver 17/18 for SQL Server\".",
            )}
          </Tip>
        </>
      ),
    },
    {
      id: "overview",
      title: L("Vue d'ensemble", "Overview"),
      icon: <LayoutDashboard className="size-4" />,
      body: (
        <ul className="my-1 list-disc space-y-1.5 pl-5">
          <li>{L("Combien de lignes, de colonnes, quelle mémoire ?", "How many rows, columns, how much memory?")}</li>
          <li>{L("Quelle qualité ? Score sur 100, valeurs manquantes, doublons.", "What quality? Score out of 100, missing values, duplicates.")}</li>
          <li>{L("Quels types de colonnes : numériques, catégorielles, dates, texte, identifiants…", "Which column types: numeric, categorical, dates, text, identifiers…")}</li>
          <li>{L("Quoi regarder d'abord : les insights automatiques signalent asymétries, aberrations, corrélations fortes, catégories dominantes.", "What to look at first: automatic insights flag skewness, outliers, strong correlations, dominant categories.")}</li>
          <li>{L("« Expliquer ce jeu de données » génère une explication rédigée par l'IA.", "\"Explain this dataset\" generates a written AI explanation.")}</li>
        </ul>
      ),
    },
    {
      id: "sql",
      title: L("Données & SQL", "Data & SQL"),
      icon: <Table2 className="size-4" />,
      body: (
        <>
          <p>
            {L(
              "Aperçu : triez en cliquant sur un en-tête, recherchez une valeur dans toutes les colonnes. Requête SQL : moteur DuckDB, la table s'appelle toujours",
              "Preview: sort by clicking a header, search a value across all columns. SQL query: DuckDB engine, the table is always called",
            )}{" "}
            <Code>data</Code>. {L("Exécutez avec", "Run with")} <Code>Ctrl + Enter</Code>.
          </p>
          <pre className="my-3 overflow-x-auto rounded-xl border border-line bg-surface-2 p-3 font-mono text-xs text-ink">
            {lang === "fr"
              ? `-- Chiffre d'affaires par région et par mois
SELECT "region",
       date_trunc('month', "date_commande") AS mois,
       SUM("chiffre_affaires") AS ca
FROM data
GROUP BY ALL
ORDER BY mois, ca DESC;

-- Statistiques de toutes les colonnes
SUMMARIZE data;`
              : `-- Revenue by region and month
SELECT "region",
       date_trunc('month', "date_commande") AS month,
       SUM("chiffre_affaires") AS revenue
FROM data
GROUP BY ALL
ORDER BY month, revenue DESC;

-- Statistics for every column
SUMMARIZE data;`}
          </pre>
          <Tip>
            {L("Mettez entre guillemets doubles les noms de colonnes avec espaces, accents ou majuscules :", "Quote column names containing spaces, accents or capitals with double quotes:")}{" "}
            <Code>"Date de vente"</Code>.
          </Tip>
        </>
      ),
    },
    {
      id: "columns",
      title: L("Profil des colonnes", "Column profiles"),
      icon: <Columns3 className="size-4" />,
      body: (
        <>
          <p>{L("DataVision déduit le type sémantique de chaque colonne à partir de son contenu :", "DataVision infers each column's semantic type from its content:")}</p>
          <Table
            head={[L("Type", "Type"), L("Exemple", "Example"), L("Analyses", "Analyses")]}
            rows={[
              [L("Numérique", "Numeric"), L("prix, quantité, âge", "price, quantity, age"), L("Moyenne, médiane, quartiles, asymétrie, histogramme, boîte à moustaches, aberrations", "Mean, median, quartiles, skewness, histogram, box plot, outliers")],
              [L("Catégorielle", "Categorical"), L("région, statut", "region, status"), L("Valeurs fréquentes, variantes d'écriture, cardinalité", "Frequent values, spelling variants, cardinality")],
              [L("Date / heure", "Date / time"), L("date de commande", "order date"), L("Période, évolution, jour de la semaine, dates futures ou < 1900", "Span, trend, weekday, future or pre-1900 dates")],
              [L("Texte libre", "Free text"), L("commentaire, e-mail", "comment, e-mail"), L("Longueurs, motifs (e-mail, URL, téléphone), formats invalides", "Lengths, patterns (e-mail, URL, phone), invalid formats")],
              [L("Identifiant", "Identifier"), "id_client", L("Unicité de la clé", "Key uniqueness")],
              [L("Constante", "Constant"), L("pays = France partout", "country = France everywhere"), L("Signalée comme inutile", "Flagged as useless")],
            ]}
          />
          <p>{L("Les nombres ou dates stockés en texte (« 1 234,50 € », « 03/02/2024 ») sont reconnus et signalés pour conversion.", "Numbers or dates stored as text (\"1,234.50 €\", \"03/02/2024\") are recognised and flagged for conversion.")}</p>
        </>
      ),
    },
    {
      id: "quality",
      title: L("Qualité des données", "Data quality"),
      icon: <ShieldCheck className="size-4" />,
      body: (
        <>
          <Table
            head={[L("Dimension", "Dimension"), L("Poids", "Weight"), L("Contrôles", "Checks")]}
            rows={[
              [L("Complétude", "Completeness"), "35 %", L("Valeurs nulles et vides déguisées (« », « N/A », « null », « - »…)", "NULLs and disguised blanks (\"\", \"N/A\", \"null\", \"-\"…)")],
              [L("Unicité", "Uniqueness"), "20 %", L("Lignes dupliquées, identifiants non uniques", "Duplicate rows, non-unique identifiers")],
              [L("Validité", "Validity"), "25 %", L("Types mixtes, formats invalides, e-mails, âges > 120, négatifs inattendus, dates < 1900", "Mixed types, invalid formats, e-mails, ages > 120, unexpected negatives, dates < 1900")],
              [L("Cohérence", "Consistency"), "20 %", L("Espaces superflus, variantes d'écriture, valeurs aberrantes", "Extra spaces, spelling variants, outliers")],
            ]}
          />
          <p>
            {L(
              "Chaque problème a une sévérité, le nombre de lignes touchées et une recommandation. « Plan de nettoyage par l'IA » produit un plan priorisé avec le code SQL et pandas.",
              "Each issue has a severity, the number of affected rows and a recommendation. \"AI cleaning plan\" produces a prioritised plan with SQL and pandas code.",
            )}
          </p>
          <Tip>{L("Notes : A ≥ 90 · B ≥ 80 · C ≥ 70 · D ≥ 60 · E < 60.", "Grades: A ≥ 90 · B ≥ 80 · C ≥ 70 · D ≥ 60 · E < 60.")}</Tip>
        </>
      ),
    },
    {
      id: "correlations",
      title: L("Corrélations", "Correlations"),
      icon: <Network className="size-4" />,
      body: (
        <>
          <ul className="my-2 list-disc space-y-1.5 pl-5">
            <li><strong>Pearson (r)</strong> : {L("relation linéaire entre deux mesures.", "linear relationship between two measures.")}</li>
            <li><strong>Spearman (ρ)</strong> : {L("relation monotone, robuste aux aberrations.", "monotonic relationship, robust to outliers.")}</li>
            <li><strong>{L("V de Cramér", "Cramér's V")}</strong> : {L("association entre deux variables catégorielles.", "association between two categorical variables.")}</li>
          </ul>
          <Tip>{L("Une corrélation ne prouve pas une causalité. Si Pearson et Spearman diffèrent beaucoup, cherchez des aberrations ou une relation non linéaire.", "Correlation does not prove causation. If Pearson and Spearman differ a lot, look for outliers or a non-linear relationship.")}</Tip>
        </>
      ),
    },
    {
      id: "visualize",
      title: L("Visualisation", "Visualization"),
      icon: <BarChart3 className="size-4" />,
      body: (
        <Table
          head={[L("Votre question", "Your question"), L("Graphique", "Chart")]}
          rows={[
            [L("Quelle catégorie pèse le plus ?", "Which category weighs most?"), L("Barres", "Bars")],
            [L("Comment se répartissent les valeurs ?", "How are values distributed?"), L("Histogramme", "Histogram")],
            [L("Comment ça évolue dans le temps ?", "How does it change over time?"), L("Courbe", "Line")],
            [L("Deux mesures sont-elles liées ?", "Are two measures related?"), L("Nuage de points", "Scatter")],
            [L("La dispersion diffère-t-elle par groupe ?", "Does spread differ by group?"), L("Boîte à moustaches", "Box plot")],
            [L("Quelle part du total ?", "What share of the total?"), L("Secteurs (≤ 8 parts)", "Pie (≤ 8 slices)")],
          ]}
        />
      ),
    },
    {
      id: "ai",
      title: L("Assistant IA", "AI assistant"),
      icon: <Sparkles className="size-4" />,
      body: (
        <>
          <p>
            {L("L'assistant s'appuie sur Claude (Anthropic). Configurez votre clé dans Paramètres ou dans", "The assistant runs on Claude (Anthropic). Set your key in Settings or in")}{" "}
            <Code>backend/.env</Code>. {L("Il répond dans la langue de l'interface.", "It answers in the interface language.")}
          </p>
          <ul className="my-3 list-disc space-y-1.5 pl-5">
            <li>{L("Expliquer le jeu de données et le sens de chaque colonne.", "Explain the dataset and the meaning of each column.")}</li>
            <li>{L("Répondre avec des chiffres exacts grâce à des requêtes SQL (visibles et dépliables).", "Answer with exact figures through SQL queries (visible and expandable).")}</li>
            <li>{L("Plan de nettoyage, règles de qualité, KPIs et formules DAX/SQL, dictionnaire de données.", "Cleaning plan, quality rules, KPIs and DAX/SQL formulas, data dictionary.")}</li>
          </ul>
          <Tip>
            {L(
              "Confidentialité : l'IA reçoit le profil statistique et, si l'option est active, un petit échantillon de lignes. Les requêtes SQL s'exécutent sur votre machine ; le fichier complet n'est jamais envoyé.",
              "Privacy: the AI receives the statistical profile and, if enabled, a small row sample. SQL queries run on your machine; the full file is never sent.",
            )}
          </Tip>
        </>
      ),
    },
    {
      id: "export",
      title: L("Exports", "Exports"),
      icon: <Download className="size-4" />,
      body: (
        <ul className="list-disc space-y-1.5 pl-5">
          <li><strong>{L("Rapport HTML", "HTML report")}</strong> : {L("synthèse autonome à partager, dans la langue de l'interface.", "standalone summary to share, in the interface language.")}</li>
          <li><strong>{L("Profil JSON", "JSON profile")}</strong> : {L("toutes les statistiques, pour vos pipelines.", "every statistic, for your pipelines.")}</li>
          <li><strong>{L("Données CSV", "CSV data")}</strong> : {L("les données chargées.", "the loaded data.")}</li>
        </ul>
      ),
    },
    {
      id: "faq",
      title: L("FAQ & dépannage", "FAQ & troubleshooting"),
      icon: <HelpCircle className="size-4" />,
      body: (
        <div className="space-y-3">
          {[
            [L("Les accents s'affichent mal", "Accents look garbled"), L("Réenregistrez le fichier en « CSV UTF-8 » depuis Excel.", "Re-save the file as \"CSV UTF-8\" from Excel.")],
            [L("Mes nombres sont détectés comme texte", "My numbers are detected as text"), L("DataVision les analyse quand même et signale la colonne « stockée en texte ».", "DataVision still analyses them and flags the column as \"stored as text\".")],
            [L("« Serveur DataVision injoignable »", "\"DataVision server unreachable\""), L("Lancez start.bat à la racine du projet.", "Run start.bat at the project root.")],
            [L("L'assistant IA est inactif", "The AI assistant is inactive"), L("Ajoutez une clé API Anthropic dans Paramètres.", "Add an Anthropic API key in Settings.")],
            [L("Mon fichier est très gros", "My file is very large"), L("Limite : 500 Mo (DATAVISION_MAX_UPLOAD_MB). Corrélations calculées sur 100 000 lignes.", "Limit: 500 MB (DATAVISION_MAX_UPLOAD_MB). Correlations computed on 100,000 rows.")],
            [L("Où sont mes données ?", "Where is my data?"), L("En mémoire, sur votre machine, le temps de la session.", "In memory, on your machine, for the session.")],
          ].map(([q, a]) => (
            <details key={q} className="group rounded-xl border border-line px-4 py-3">
              <summary className="cursor-pointer text-sm font-medium text-ink">{q}</summary>
              <p className="mt-2 text-sm text-ink-2">{a}</p>
            </details>
          ))}
        </div>
      ),
    },
    {
      id: "glossary",
      title: L("Glossaire", "Glossary"),
      icon: <GraduationCap className="size-4" />,
      body: (
        <dl className="grid gap-3 sm:grid-cols-2">
          {Object.values(GLOSSARY[lang]).map((g) => (
            <div key={g.term} className="rounded-xl border border-line p-3">
              <dt className="text-sm font-semibold text-ink">{g.term}</dt>
              <dd className="mt-1 text-xs leading-relaxed text-ink-2">{g.def}</dd>
            </div>
          ))}
        </dl>
      ),
    },
    {
      id: "shortcuts",
      title: L("Raccourcis", "Shortcuts"),
      icon: <Keyboard className="size-4" />,
      body: (
        <Table
          head={[L("Action", "Action"), L("Raccourci", "Shortcut")]}
          rows={[
            [L("Exécuter une requête SQL", "Run an SQL query"), <Code>Ctrl + Enter</Code>],
            [L("Envoyer un message à l'IA", "Send a message to the AI"), <Code>Enter</Code>],
            [L("Saut de ligne", "New line"), <Code>Shift + Enter</Code>],
            [L("Fermer une fenêtre", "Close a dialog"), <Code>Esc</Code>],
          ]}
        />
      ),
    },
  ];
}

export default function Guide() {
  const { setTourOpen, setPage } = useApp();
  const { L, lang } = useL();
  const SECTIONS = sections(L, lang);
  const [active, setActive] = useState(SECTIONS[0].id);

  return (
    <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
      <nav className="lg:sticky lg:top-0 lg:self-start">
        <Card bodyClassName="p-2">
          <ul className="space-y-0.5">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a
                  href={`#guide-${s.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    setActive(s.id);
                    document.getElementById(`guide-${s.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                  className={clsx("flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm", active === s.id ? "bg-brand-soft font-medium text-brand-ink" : "text-ink-2 hover:bg-surface-2")}
                >
                  <span className={active === s.id ? "text-brand" : "text-muted"}>{s.icon}</span>
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </Card>
      </nav>
      <div className="space-y-6">
        <section className="rounded-3xl bg-gradient-to-br from-[#1b0609] to-[#5a0a10] p-7 text-white">
          <div className="flex flex-wrap items-center gap-5">
            <div className="rounded-2xl bg-white/10 p-3 text-[#ff4651]">
              <BookOpen className="size-7" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-2xl font-bold">{L("Guide utilisateur DataVision", "DataVision user guide")}</h2>
              <p className="mt-1 text-sm text-white/70">{L("Tout pour analyser, contrôler et expliquer vos données.", "Everything to analyse, check and explain your data.")}</p>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => setTourOpen(true)}>{L("Revoir la visite guidée", "Replay the guided tour")}</Button>
              <Button variant="primary" icon={<Database className="size-4" />} onClick={() => setPage("home")}>
                {L("Importer des données", "Import data")}
              </Button>
            </div>
          </div>
        </section>
        {SECTIONS.map((s) => (
          <section key={s.id} id={`guide-${s.id}`} className="scroll-mt-4">
            <Card
              title={
                <span className="flex items-center gap-2">
                  <span className="text-brand">{s.icon}</span>
                  {s.title}
                </span>
              }
            >
              <div className="text-sm leading-relaxed text-ink-2">{s.body}</div>
            </Card>
          </section>
        ))}
      </div>
    </div>
  );
}
