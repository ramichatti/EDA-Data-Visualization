import { useEffect, useState } from "react";
import { CheckCircle2, Globe, KeyRound, ShieldAlert } from "lucide-react";
import { api, type AISettings } from "../api";
import { useL } from "../i18n";
import { useApp } from "../store";
import Modal from "./Modal";
import { Button, Field, LangSwitch, inputCls, Segmented } from "./ui";

export default function SettingsModal() {
  const { settingsOpen, setSettingsOpen, refreshHealth, toast } = useApp();
  const { L } = useL();
  const [s, setS] = useState<AISettings | null>(null);
  const [key, setKey] = useState("");
  const [remember, setRemember] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settingsOpen) {
      setKey("");
      api.settings().then(setS).catch(() => setS(null));
    }
  }, [settingsOpen]);

  const save = async (patch: Parameters<typeof api.saveSettings>[0]) => {
    setSaving(true);
    try {
      const next = await api.saveSettings(patch);
      setS(next);
      await refreshHealth();
      return next;
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title={L("Paramètres", "Settings")} width="max-w-xl">
      <div className="space-y-6 px-6 pt-4 pb-6">
        <section className="flex items-center justify-between gap-4 rounded-2xl border border-line p-4">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Globe className="size-4 text-brand" /> {L("Langue", "Language")}
            </h3>
            <p className="text-xs text-muted">{L("Interface, analyses et réponses de l'IA.", "Interface, analyses and AI answers.")}</p>
          </div>
          <LangSwitch />
        </section>

        <section>
          <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-ink">
            <KeyRound className="size-4 text-brand" /> {L("Assistant IA (Claude d'Anthropic)", "AI assistant (Anthropic's Claude)")}
          </h3>
          <p className="mb-3 text-xs text-muted">
            {L("L'assistant utilise le modèle", "The assistant uses the model")}{" "}
            <code className="rounded bg-surface-2 px-1">{s?.ai_model ?? "…"}</code>.{" "}
            {L("Créez une clé sur console.anthropic.com, puis collez-la ci-dessous.", "Create a key at console.anthropic.com, then paste it below.")}
          </p>
          {s?.ai_configured ? (
            <div className="mb-3 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
              <CheckCircle2 className="size-4" /> {L("Clé configurée", "Key configured")} {s.api_key_hint ? `(${s.api_key_hint})` : ""}
            </div>
          ) : (
            <div className="mb-3 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
              <ShieldAlert className="size-4" />
              {L(
                "Aucune clé : les analyses automatiques fonctionnent, mais pas l'assistant IA.",
                "No key: automatic analyses work, but not the AI assistant.",
              )}
            </div>
          )}
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!key.trim()) return;
              const r = await save({ api_key: key.trim(), remember });
              if (r) {
                setKey("");
                toast("success", L("Clé API enregistrée", "API key saved"));
              }
            }}
          >
            <input
              type="password"
              autoComplete="off"
              className={inputCls}
              placeholder="sk-ant-…"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              aria-label={L("Clé API Anthropic", "Anthropic API key")}
            />
            <Button type="submit" variant="primary" loading={saving} disabled={!key.trim()}>
              {L("Enregistrer", "Save")}
            </Button>
          </form>
          <label className="mt-2 flex items-center gap-2 text-xs text-ink-2">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="accent-[var(--brand)]" />
            {L("Mémoriser dans", "Remember in")} <code>backend/.env</code>{" "}
            {L("(sinon, valable jusqu'au redémarrage du serveur)", "(otherwise valid until the server restarts)")}
          </label>
        </section>

        {s && (
          <section className="space-y-4 border-t border-line pt-5">
            <h3 className="text-sm font-semibold text-ink">{L("Confidentialité & comportement", "Privacy & behaviour")}</h3>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 hover:bg-surface-2">
              <input
                type="checkbox"
                className="mt-0.5 accent-[var(--brand)]"
                checked={s.ai_send_sample_rows}
                onChange={(e) => void save({ ai_send_sample_rows: e.target.checked })}
              />
              <span>
                <span className="block text-sm font-medium text-ink">{L("Envoyer un échantillon de lignes à l'IA", "Send a row sample to the AI")}</span>
                <span className="block text-xs text-muted">
                  {L(
                    `Les ${s.ai_sample_rows} premières lignes aident l'IA à comprendre le sens des colonnes. Désactivez pour des données sensibles : seules les statistiques agrégées seront envoyées, et les calculs SQL restent exécutés localement.`,
                    `The first ${s.ai_sample_rows} rows help the AI understand what columns mean. Turn off for sensitive data: only aggregated statistics are sent, and SQL computations still run locally.`,
                  )}
                </span>
              </span>
            </label>
            <Field
              label={L("Profondeur de raisonnement", "Reasoning depth")}
              hint={L("Plus élevé = réponses plus approfondies mais plus lentes et coûteuses.", "Higher = deeper answers, but slower and more costly.")}
            >
              <Segmented
                size="sm"
                value={s.ai_effort}
                onChange={(v) => void save({ ai_effort: v })}
                options={[
                  { value: "low", label: L("Rapide", "Fast") },
                  { value: "medium", label: L("Équilibré", "Balanced") },
                  { value: "high", label: L("Approfondi", "Thorough") },
                ]}
              />
            </Field>
          </section>
        )}
      </div>
    </Modal>
  );
}
