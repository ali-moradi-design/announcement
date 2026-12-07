import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";

import { derivePublicationView } from "./derive-view";
import { usePublicationStore } from "./store";
import type { IPublicationView } from "./types";

const NO_ATTEMPTS: readonly string[] = [];

/** What one announcement should show, independent of which announcement is selected. */
export const usePublicationView = (announcementId: string): IPublicationView => {
  const { attemptIds, operations, historyStatus } = usePublicationStore(
    useShallow((state) => ({
      attemptIds: state.attempts[announcementId] ?? NO_ATTEMPTS,
      operations: state.operations,
      historyStatus: state.history.status,
    })),
  );
  return useMemo(
    () => derivePublicationView({ attemptIds, operations, historyStatus }),
    [attemptIds, operations, historyStatus],
  );
};

export const usePublicationHistory = () => usePublicationStore((state) => state.history);
