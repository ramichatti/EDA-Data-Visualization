import type { Lang } from "./lang";

type Entry = { term: string; def: string };

/** Définitions simples (info-bulles « ? » et guide), en FR et EN. */
export const GLOSSARY: Record<Lang, Record<string, Entry>> = {
  fr: {
    quality: { term: "Score de qualité", def: "Note globale sur 100 : 35 % complétude, 20 % unicité, 25 % validité, 20 % cohérence. A ≥ 90, B ≥ 80, C ≥ 70, D ≥ 60, E en dessous." },
    completeness: { term: "Complétude", def: "Part des valeurs renseignées. Les valeurs vides déguisées (« N/A », « - », « null »…) comptent comme manquantes." },
    uniqueness: { term: "Unicité", def: "Part des lignes qui ne sont pas des doublons exacts. Pénalisée si un identifiant contient des doublons." },
    validity: { term: "Validité", def: "Part des valeurs au bon format : nombres lisibles, dates valides, e-mails corrects, âges plausibles, pas de négatifs inattendus." },
    consistency: { term: "Cohérence", def: "Uniformité de saisie : espaces superflus, catégories écrites de plusieurs façons (« Paris » / « PARIS »), valeurs aberrantes." },
    missing: { term: "Valeurs manquantes", def: "Cellules vides (NULL). Au-delà de 20 %, la colonne doit être traitée ; au-delà de 50 %, elle est souvent inexploitable." },
    duplicates: { term: "Doublons", def: "Lignes strictement identiques sur toutes les colonnes. Elles gonflent les totaux et faussent les moyennes." },
    mean: { term: "Moyenne", def: "Somme des valeurs divisée par leur nombre. Sensible aux valeurs extrêmes." },
    median: { term: "Médiane", def: "Valeur du milieu : 50 % des valeurs sont en dessous. Robuste aux valeurs extrêmes." },
    std: { term: "Écart-type (σ)", def: "Dispersion moyenne autour de la moyenne. Plus il est grand, plus les valeurs sont étalées." },
    iqr: { term: "IQR (écart interquartile)", def: "Écart entre Q3 et Q1 : il contient les 50 % de valeurs centrales." },
    outliers: { term: "Valeurs aberrantes (règle IQR)", def: "Valeurs sous Q1 − 1,5 × IQR ou au-dessus de Q3 + 1,5 × IQR. Erreurs possibles ou cas réels exceptionnels." },
    skew: { term: "Asymétrie (skewness)", def: "0 = symétrique. > 0 : longue traîne vers les grandes valeurs. Au-delà de |1|, préférez la médiane à la moyenne." },
    kurtosis: { term: "Aplatissement (kurtosis)", def: "Poids des extrêmes. > 0 : plus de valeurs extrêmes qu'une loi normale ; < 0 : distribution plus plate." },
    pearson: { term: "Corrélation de Pearson (r)", def: "Force de la relation linéaire entre deux mesures, de −1 à +1. |r| ≥ 0,7 : forte. Corrélation ≠ causalité." },
    spearman: { term: "Corrélation de Spearman (ρ)", def: "Comme Pearson mais sur les rangs : détecte les relations monotones et résiste aux valeurs aberrantes." },
    cramers: { term: "V de Cramér", def: "Force d'association entre deux variables catégorielles, de 0 (indépendantes) à 1 (totalement liées)." },
    cardinality: { term: "Cardinalité", def: "Nombre de valeurs distinctes. Très élevée pour un identifiant, faible pour une catégorie." },
    semantic: { term: "Type détecté", def: "Type déduit du contenu : numérique, catégorielle, date, texte libre, booléen, identifiant, constante." },
  },
  en: {
    quality: { term: "Quality score", def: "Overall score out of 100: 35% completeness, 20% uniqueness, 25% validity, 20% consistency. A ≥ 90, B ≥ 80, C ≥ 70, D ≥ 60, E below." },
    completeness: { term: "Completeness", def: "Share of populated values. Disguised blanks (\"N/A\", \"-\", \"null\"…) count as missing." },
    uniqueness: { term: "Uniqueness", def: "Share of rows that are not exact duplicates. Penalised when an identifier has duplicates." },
    validity: { term: "Validity", def: "Share of values in the right format: readable numbers, valid dates, correct e-mails, plausible ages, no unexpected negatives." },
    consistency: { term: "Consistency", def: "Uniform data entry: extra spaces, categories written several ways (\"Paris\" / \"PARIS\"), outliers." },
    missing: { term: "Missing values", def: "Empty cells (NULL). Above 20% the column needs treatment; above 50% it is often unusable." },
    duplicates: { term: "Duplicates", def: "Rows identical on every column. They inflate totals and bias averages." },
    mean: { term: "Mean", def: "Sum of values divided by their count. Sensitive to extreme values." },
    median: { term: "Median", def: "The middle value: 50% of values are below it. Robust to extremes." },
    std: { term: "Standard deviation (σ)", def: "Average spread around the mean. The larger it is, the more spread out the values." },
    iqr: { term: "IQR (interquartile range)", def: "Q3 minus Q1: the range holding the middle 50% of values." },
    outliers: { term: "Outliers (IQR rule)", def: "Values below Q1 − 1.5 × IQR or above Q3 + 1.5 × IQR. Possible errors or genuine exceptional cases." },
    skew: { term: "Skewness", def: "0 = symmetric. > 0: long tail towards large values. Beyond |1|, prefer the median to the mean." },
    kurtosis: { term: "Kurtosis", def: "Weight of the extremes. > 0: more extreme values than a normal distribution; < 0: flatter distribution." },
    pearson: { term: "Pearson correlation (r)", def: "Strength of the linear relationship between two measures, from −1 to +1. |r| ≥ 0.7: strong. Correlation ≠ causation." },
    spearman: { term: "Spearman correlation (ρ)", def: "Like Pearson but on ranks: catches monotonic relationships and resists outliers." },
    cramers: { term: "Cramér's V", def: "Strength of association between two categorical variables, from 0 (independent) to 1 (fully related)." },
    cardinality: { term: "Cardinality", def: "Number of distinct values. Very high for an identifier, low for a category." },
    semantic: { term: "Detected type", def: "Type inferred from content: numeric, categorical, date, free text, boolean, identifier, constant." },
  },
};
