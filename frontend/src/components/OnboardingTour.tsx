import { useState } from "react";
import clsx from "clsx";
import { ArrowRight, BarChart3, ShieldCheck, Sparkles, Upload } from "lucide-react";
import { useL } from "../i18n";
import { useApp } from "../store";
import Modal from "./Modal";
import { Button, LangSwitch } from "./ui";

export default function OnboardingTour() {
  const { tourOpen, setTourOpen, setPage } = useApp();
  const { L } = useL();
  const [i, setI] = useState(0);

  const STEPS = [
    {
      icon: <img src="/logo-mark.png" alt="" className="size-16 rounded-2xl shadow-lg" />,
      title: L("Bienvenue sur DataVision", "Welcome to DataVision"),
      text: L(
        "L'application d'analyse exploratoire (EDA) pensée pour les data analysts, développeurs BI et analystes qualité. Comprenez n'importe quel jeu de données en quelques minutes.",
        "The exploratory data analysis (EDA) app built for data analysts, BI developers and data quality analysts. Understand any dataset in minutes.",
      ),
    },
    {
      icon: <Upload className="size-8" />,
      title: L("1. Importez vos données", "1. Import your data"),
      text: L(
        "Glissez un fichier CSV, Excel, JSON, XML, Parquet, SQLite… ou connectez PostgreSQL, MySQL, SQL Server, Oracle. Pas de données sous la main ? Essayez le jeu de démonstration.",
        "Drop a CSV, Excel, JSON, XML, Parquet, SQLite… file or connect PostgreSQL, MySQL, SQL Server, Oracle. No data at hand? Try the demo dataset.",
      ),
    },
    {
      icon: <ShieldCheck className="size-8" />,
      title: L("2. Explorez et contrôlez la qualité", "2. Explore and check quality"),
      text: L(
        "DataVision profile chaque colonne, calcule un score de qualité sur 100, détecte manquants, doublons, aberrations et incohérences, et propose des corrections.",
        "DataVision profiles every column, computes a quality score out of 100, detects missing values, duplicates, outliers and inconsistencies, and suggests fixes.",
      ),
    },
    {
      icon: <BarChart3 className="size-8" />,
      title: L("3. Visualisez et interrogez", "3. Visualize and query"),
      text: L(
        "Corrélations, distributions, graphiques en quelques clics et requêtes SQL sur vos données. Exportez un rapport HTML à partager.",
        "Correlations, distributions, charts in a few clicks and SQL queries on your data. Export an HTML report to share.",
      ),
    },
    {
      icon: <Sparkles className="size-8" />,
      title: L("4. Laissez l'IA vous expliquer", "4. Let the AI explain"),
      text: L(
        "L'assistant IA explique vos données, répond en langage naturel et calcule les chiffres exacts en SQL. Survolez les icônes « ? » pour les définitions.",
        "The AI assistant explains your data, answers in plain language and computes exact figures with SQL. Hover the \"?\" icons for definitions.",
      ),
    },
  ];
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  const close = () => {
    setTourOpen(false);
    setI(0);
  };

  return (
    <Modal open={tourOpen} onClose={close} width="max-w-md" hideClose>
      <div className="relative bg-gradient-to-br from-[#1b0609] to-[#4a0a10] px-8 pt-10 pb-8 text-center text-white">
        <div className="absolute top-3 right-3">
          <LangSwitch dark />
        </div>
        <div className="mx-auto mb-5 flex size-20 items-center justify-center rounded-3xl bg-white/10 text-[#ff4651]">{step.icon}</div>
        <h2 className="text-xl font-semibold">{step.title}</h2>
      </div>
      <div className="px-8 pt-5 pb-6">
        <p className="min-h-24 text-center text-sm leading-relaxed text-ink-2">{step.text}</p>
        <div className="my-5 flex justify-center gap-1.5">
          {STEPS.map((_, k) => (
            <button
              key={k}
              onClick={() => setI(k)}
              aria-label={`${L("Étape", "Step")} ${k + 1}`}
              className={clsx("h-1.5 rounded-full transition-all", k === i ? "w-6 bg-brand" : "w-1.5 bg-line-strong")}
            />
          ))}
        </div>
        <div className="flex items-center justify-between">
          <Button variant="ghost" onClick={close}>
            {L("Passer", "Skip")}
          </Button>
          <div className="flex gap-2">
            {i > 0 && !last && <Button onClick={() => setI(i - 1)}>{L("Retour", "Back")}</Button>}
            {last && (
              <Button
                onClick={() => {
                  close();
                  setPage("guide");
                }}
              >
                {L("Lire le guide", "Read the guide")}
              </Button>
            )}
            <Button variant="primary" icon={!last ? <ArrowRight className="size-4" /> : undefined} onClick={() => (last ? close() : setI(i + 1))}>
              {last ? L("Commencer", "Get started") : L("Suivant", "Next")}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
