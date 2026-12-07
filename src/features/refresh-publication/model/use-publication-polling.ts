import { useEffect } from "react";

import { usePublicationStore } from "@/entities/publication";
import { useAnnouncementService } from "@/shared/api";

import { isCheckDue } from "../lib/schedule";
import { checkPublicationStatus } from "./check-status";

const TICK_MS = 500;

/**
 * Follows every unresolved operation — for all announcements, not only the selected
 * one — until the service reports a terminal result. Progress on the service depends
 * on elapsed time, so a simple timer is enough; failed reads back off.
 */
export const usePublicationPolling = (): void => {
  const service = useAnnouncementService();

  useEffect(() => {
    const tick = () => {
      const { operations, history } = usePublicationStore.getState();
      // While the full history is loading, individual reads would only duplicate it.
      if (history.status === "loading") return;
      const now = Date.now();
      for (const record of Object.values(operations)) {
        if (isCheckDue(record, now)) void checkPublicationStatus(service, record.operationId);
      }
    };
    const timer = setInterval(tick, TICK_MS);
    return () => {
      clearInterval(timer);
    };
  }, [service]);
};
