import { useEffect } from "react";

import { type IOperationRecord, usePublicationStore } from "@/entities/publication";
import { useAnnouncementService } from "@/shared/api";

import { isCheckDue, needsFollowUp } from "../lib/schedule";
import { checkPublicationStatus } from "./check-status";

const TICK_MS = 500;

/**
 * Follows every unresolved operation — for all announcements, not only the selected
 * one — until the service reports a terminal result. Progress on the service depends
 * on elapsed time, so a simple timer is enough; failed reads back off.
 *
 * Polling pauses while the tab is hidden (nobody is looking, so the requests would be
 * wasted) and every unresolved operation is checked at once when the tab is shown again.
 */
export const usePublicationPolling = (): void => {
  const service = useAnnouncementService();

  useEffect(() => {
    const checkWhere = (shouldCheck: (record: IOperationRecord) => boolean) => {
      const { operations, history } = usePublicationStore.getState();
      // While the full history is loading, individual reads would only duplicate it.
      if (history.status === "loading") return;
      for (const record of Object.values(operations)) {
        if (shouldCheck(record)) void checkPublicationStatus(service, record.operationId);
      }
    };

    const tick = () => {
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      checkWhere((record) => isCheckDue(record, now));
    };

    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      // checkPublicationStatus skips operations that already have a read in flight.
      checkWhere(needsFollowUp);
    };

    const timer = setInterval(tick, TICK_MS);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [service]);
};
