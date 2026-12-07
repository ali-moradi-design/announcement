import { useEffect, useRef, useState } from "react";

import { useAnnouncementStore } from "@/entities/announcement";
import {
  derivePublicationView,
  type PublicationPhase,
  usePublicationStore,
} from "@/entities/publication";
import { cn } from "@/shared/lib";

import { detectOutcomeChanges, type OutcomeKind } from "../lib/detect-outcomes";

const DISMISS_AFTER_MS = 8_000;

interface IToast {
  id: number;
  announcementId: string;
  kind: OutcomeKind;
  title: string;
}

const STYLE: Record<OutcomeKind, string> = {
  published: "border-emerald-300 bg-emerald-50 text-emerald-950",
  rejected: "border-rose-300 bg-rose-50 text-rose-950",
  unconfirmed: "border-amber-300 bg-amber-50 text-amber-950",
};

const message = ({ kind, title }: IToast): string => {
  if (kind === "published") return `“${title}” was published.`;
  if (kind === "rejected") return `“${title}” was rejected by the service.`;
  return `The outcome of “${title}” is unknown. Checking automatically.`;
};

const phasesOf = (state: ReturnType<typeof usePublicationStore.getState>) => {
  const phases = new Map<string, PublicationPhase>();
  for (const [announcementId, attemptIds] of Object.entries(state.attempts)) {
    const { phase } = derivePublicationView({
      attemptIds,
      operations: state.operations,
      historyStatus: state.history.status,
    });
    phases.set(announcementId, phase);
  }
  return phases;
};

interface IPublicationToastsProps {
  /** Opens the announcement a notification is about. */
  onView: (announcementId: string) => void;
}

/**
 * Reports outcomes of announcements that are *not* selected: the selected one already
 * announces changes in its own panel. The container is a persistent live region, so
 * screen readers hear outcomes that happen in the background too.
 */
export const PublicationToasts = ({ onView }: IPublicationToastsProps) => {
  const [toasts, setToasts] = useState<IToast[]>([]);
  const nextId = useRef(0);

  useEffect(() => {
    let previous = phasesOf(usePublicationStore.getState());
    return usePublicationStore.subscribe((state) => {
      const next = phasesOf(state);
      const changes = detectOutcomeChanges(previous, next);
      previous = next;

      const { items, selectedId } = useAnnouncementStore.getState();
      const fresh = changes
        .filter((change) => change.announcementId !== selectedId)
        .map((change) => ({
          ...change,
          id: (nextId.current += 1),
          title:
            items.find((item) => item.id === change.announcementId)?.title ?? change.announcementId,
        }));
      if (fresh.length > 0) setToasts((current) => [...current, ...fresh].slice(-3));
    });
  }, []);

  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = setTimeout(() => {
      setToasts((current) => current.slice(1));
    }, DISMISS_AFTER_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [toasts]);

  const dismiss = (id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  };

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Publication notifications"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-10 flex flex-col items-end gap-2 sm:left-auto sm:w-96"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={cn(
            "pointer-events-auto flex w-full items-start gap-3 rounded-lg border p-3 text-sm shadow-md",
            STYLE[toast.kind],
          )}
        >
          <p className="flex-1">{message(toast)}</p>
          <button
            type="button"
            className="font-medium underline underline-offset-2 hover:no-underline focus-visible:outline-2 focus-visible:outline-sky-600"
            onClick={() => {
              onView(toast.announcementId);
              dismiss(toast.id);
            }}
          >
            View
          </button>
          <button
            type="button"
            aria-label="Dismiss notification"
            className="leading-none opacity-70 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-sky-600"
            onClick={() => {
              dismiss(toast.id);
            }}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
};
