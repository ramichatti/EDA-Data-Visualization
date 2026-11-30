import clsx from "clsx";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { useApp } from "../store";

/** Notifications éphémères (coin inférieur droit). */
export default function Toasts() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-80 flex-col gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="animate-fade-up pointer-events-auto flex items-start gap-3 rounded-2xl border border-line bg-surface p-3 shadow-2xl"
        >
          <span
            className={clsx(
              "mt-0.5",
              t.kind === "success" && "text-emerald-600 dark:text-emerald-400",
              t.kind === "error" && "text-red-600 dark:text-red-400",
              t.kind === "info" && "text-blue-600 dark:text-blue-400",
            )}
          >
            {t.kind === "success" ? <CircleCheck className="size-4" /> : t.kind === "error" ? <CircleAlert className="size-4" /> : <Info className="size-4" />}
          </span>
          <p className="flex-1 text-sm text-ink">{t.text}</p>
          <button onClick={() => dismissToast(t.id)} className="text-muted hover:text-ink" aria-label="OK">
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
