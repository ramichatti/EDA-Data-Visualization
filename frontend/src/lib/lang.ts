export type Lang = "fr" | "en";

/** Langue courante, lisible hors React (requêtes API, formatage des nombres). */
let current: Lang =
  (localStorage.getItem("dv-lang") as Lang | null) ?? (navigator.language?.toLowerCase().startsWith("fr") ? "fr" : "en");
document.documentElement.lang = current;

export const getLang = (): Lang => current;
export const locale = (): string => (current === "en" ? "en-US" : "fr-FR");
export function setLangGlobal(l: Lang) {
  current = l;
  localStorage.setItem("dv-lang", l);
  document.documentElement.lang = l;
}
