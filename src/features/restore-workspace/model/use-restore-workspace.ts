import { useCallback, useEffect, useRef } from "react";

import { useAnnouncementStore } from "@/entities/announcement";
import { usePublicationStore } from "@/entities/publication";
import { describeRequestFailure, useAnnouncementService } from "@/shared/api";
import { backoffDelay } from "@/shared/lib";

const RETRY_BACKOFF = { baseMs: 1_000, maxMs: 10_000 };

interface IRestoreControls {
  /** Skips the remaining backoff and reads the service history again immediately. */
  retryHistoryNow: () => void;
  retryAnnouncementsNow: () => void;
}

/** Runs `task` until it succeeds, waiting longer after each failure. */
const createRetryingTask = (task: () => Promise<boolean>) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let disposed = false;

  const run = async (): Promise<void> => {
    clearTimeout(timer);
    const succeeded = await task();
    if (disposed || succeeded) {
      failures = 0;
      return;
    }
    failures += 1;
    timer = setTimeout(() => void run(), backoffDelay(failures, RETRY_BACKOFF));
  };

  return {
    run: () => void run(),
    dispose: () => {
      disposed = true;
      clearTimeout(timer);
    },
    isDisposed: () => disposed,
  };
};

/**
 * Loads the announcements and rebuilds publication state from `listOperations()`.
 * Both retry automatically with backoff: a failed history read is temporary
 * (`STATUS_UNAVAILABLE`) and says nothing about any publication outcome.
 */
export const useRestoreWorkspace = (): IRestoreControls => {
  const service = useAnnouncementService();
  const historyRun = useRef<() => void>(() => undefined);
  const announcementsRun = useRef<() => void>(() => undefined);

  useEffect(() => {
    const history = createRetryingTask(async () => {
      const epoch = usePublicationStore.getState().historyStarted();
      try {
        const snapshots = await service.listOperations();
        if (!history.isDisposed()) usePublicationStore.getState().historyLoaded(epoch, snapshots);
        return true;
      } catch (error) {
        if (history.isDisposed()) return true;
        const accepted = usePublicationStore
          .getState()
          .historyFailed(epoch, describeRequestFailure(error));
        // Not accepted: the workspace was reset meanwhile, so there is nothing to restore.
        return !accepted;
      }
    });

    const announcements = createRetryingTask(async () => {
      useAnnouncementStore.getState().loadStarted();
      try {
        const items = await service.getAnnouncements();
        if (!announcements.isDisposed()) useAnnouncementStore.getState().loaded(items);
        return true;
      } catch (error) {
        if (announcements.isDisposed()) return true;
        useAnnouncementStore.getState().loadFailed(describeRequestFailure(error));
        return false;
      }
    });

    historyRun.current = history.run;
    announcementsRun.current = announcements.run;
    announcements.run();
    history.run();

    return () => {
      history.dispose();
      announcements.dispose();
    };
  }, [service]);

  const retryHistoryNow = useCallback(() => {
    historyRun.current();
  }, []);
  const retryAnnouncementsNow = useCallback(() => {
    announcementsRun.current();
  }, []);

  return { retryHistoryNow, retryAnnouncementsNow };
};
