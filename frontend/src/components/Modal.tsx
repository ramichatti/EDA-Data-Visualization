import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import clsx from "clsx";
import { useL } from "../i18n";

export default function Modal({
  open,
  onClose,
  title,
  children,
  width = "max-w-lg",
  hideClose,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  width?: string;
  hideClose?: boolean;
}) {
  const { L } = useL();
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
        className={clsx("animate-fade-up w-full overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl", width)}
      >
        {(title || !hideClose) && (
          <div className="flex items-center justify-between px-6 pt-5">
            <h2 className="text-lg font-semibold text-ink">{title}</h2>
            {!hideClose && (
              <button onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-ink" aria-label={L("Fermer", "Close")}>
                <X className="size-4" />
              </button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
