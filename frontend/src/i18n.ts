import { useApp } from "./store";
export type { Lang } from "./lib/lang";

/** Hook de traduction : L("texte FR", "English text"). */
export function useL() {
  const lang = useApp((s) => s.lang);
  const L = <T,>(fr: T, en: T): T => (lang === "en" ? en : fr);
  return { lang, L };
}
