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
const MAX_VISIBLE = 3;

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

interface IToastItemProps {
  toast: IToast;
  onView: () => void;
  onDismiss: () => void;
}

/** One notification. Its timer starts when it becomes visible, and again when it changes. */
const ToastItem = ({ toast, onView, onDismiss }: IToastItemProps) => {
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  });
  useEffect(() => {
    const timer = setTimeout(() => {
      dismissRef.current();
    }, DISMISS_AFTER_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [toast.kind]);

  return (
    <div
      className={cn(
        "pointer-events-auto flex w-full items-start gap-3 rounded-lg border p-3 text-sm shadow-md",
        STYLE[toast.kind],
      )}
    >
      <p className="flex-1">{message(toast)}</p>
      <button
        type="button"
        aria-label={`View ${toast.title}`}
        className="font-medium underline underline-offset-2 hover:no-underline focus-visible:outline-2 focus-visible:outline-sky-600"
        onClick={onView}
      >
        View
      </button>
      <button
        type="button"
        aria-label={`Dismiss notification about ${toast.title}`}
        className="leading-none opacity-70 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-sky-600"
        onClick={onDismiss}
      >
        ×
      </button>
    </div>
  );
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
      // Notifications beyond the visible ones wait in a queue. Only the newest one per
      // announcement is kept, so the queue is bounded by the number of announcements.
      if (fresh.length > 0) {
        setToasts((current) => {
          const next = [...current];
          for (const toast of fresh) {
            const index = next.findIndex((item) => item.announcementId === toast.announcementId);
            const existing = next[index];
            // Updated in place, keeping its id: the element (and any focus in it) survives.
            if (existing) next[index] = { ...toast, id: existing.id };
            else next.push(toast);
          }
          return next;
        });
      }
    });
  }, []);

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
      {toasts.slice(0, MAX_VISIBLE).map((toast) => (
        <ToastItem
          key={toast.id}
          toast={toast}
          onView={() => {
            onView(toast.announcementId);
            dismiss(toast.id);
          }}
          onDismiss={() => {
            dismiss(toast.id);
          }}
        />
      ))}
    </div>
  );
};
