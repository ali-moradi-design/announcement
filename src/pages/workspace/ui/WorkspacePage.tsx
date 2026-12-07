import { useRef } from "react";

import { useAnnouncementStore } from "@/entities/announcement";
import { usePublicationHistory } from "@/entities/publication";
import { isNarrowViewport, prefersReducedMotion } from "@/shared/lib";
import { Button, Spinner } from "@/shared/ui";

import { usePublicationPolling } from "@/features/refresh-publication";
import { useRestoreWorkspace } from "@/features/restore-workspace";
import { SimulationPanel } from "@/features/simulation-controls";
import { AnnouncementDetails } from "@/widgets/announcement-details";
import { AnnouncementList } from "@/widgets/announcement-list";
import { PublicationToasts } from "@/widgets/publication-toasts";

/** Fixed-size indicator, so showing or hiding it never shifts the layout. */
const HistorySyncIndicator = () => {
  const { status } = usePublicationHistory();
  return (
    <p role="status" className="flex h-5 items-center gap-2 text-xs text-slate-600">
      {status === "loading" && (
        <>
          <Spinner className="size-3" /> Syncing with the publishing service…
        </>
      )}
    </p>
  );
};

const HistoryBanner = ({ onRetry }: { onRetry: () => void }) => {
  const history = usePublicationHistory();
  // Only a failure takes space in the layout: the short loading state is shown in the
  // header instead, so the page does not jump when the history arrives.
  if (history.status !== "failed") return null;

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-950"
    >
      <span>
        Publication history is temporarily unavailable (
        {history.failure?.message ?? "unknown error"}
        ). New publications are paused until it loads, so nothing is submitted twice. Retrying
        automatically.
      </span>
      <Button size="sm" variant="secondary" onClick={onRetry}>
        Retry now
      </Button>
    </div>
  );
};

export const WorkspacePage = () => {
  const { retryHistoryNow, retryAnnouncementsNow } = useRestoreWorkspace();
  usePublicationPolling();
  const detailsRef = useRef<HTMLDivElement>(null);

  // On narrow screens the details sit below the list, so picking an announcement
  // would otherwise look like nothing happened. Reveal the details and move focus there.
  // Coming from a notification, focus always moves: the notification disappears.
  const revealDetails = ({ always = false }: { always?: boolean } = {}) => {
    const details = detailsRef.current;
    if (!details) return;
    const narrow = isNarrowViewport();
    if (!narrow && !always) return;
    if (narrow) {
      details.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "start",
      });
    }
    details.focus({ preventScroll: true });
  };

  const viewAnnouncement = (id: string) => {
    useAnnouncementStore.getState().select(id);
    revealDetails({ always: true });
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Announcement publishing
        </h1>
        <p className="text-sm text-slate-600">
          Choose a prepared announcement, publish it, and follow the result.
        </p>
        <HistorySyncIndicator />
      </header>

      <HistoryBanner onRetry={retryHistoryNow} />

      <main className="grid flex-1 items-start gap-6 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <AnnouncementList
          onRetry={retryAnnouncementsNow}
          onSelected={() => {
            revealDetails();
          }}
        />
        <div
          ref={detailsRef}
          role="region"
          tabIndex={-1}
          aria-label="Announcement details"
          className="scroll-mt-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm focus:outline-none"
        >
          <AnnouncementDetails />
        </div>
      </main>

      <footer>
        <SimulationPanel />
      </footer>

      <PublicationToasts onView={viewAnnouncement} />
    </div>
  );
};
