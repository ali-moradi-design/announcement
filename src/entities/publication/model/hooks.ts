import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";

import { derivePublicationView } from "./derive-view";
import { usePublicationStore } from "./store";
import type { IOperationRecord, IPublicationView } from "./types";

/**
 * What one announcement should show, independent of which announcement is selected.
 *
 * The component subscribes only to this announcement's own operation records. Records
 * are replaced immutably, so `useShallow` sees a change only when one of *these*
 * records changes: a status update for another announcement does not re-render it.
 */
export const usePublicationView = (announcementId: string): IPublicationView => {
  const records = usePublicationStore(
    useShallow((state) =>
      (state.attempts[announcementId] ?? [])
        .map((id) => state.operations[id])
        .filter((record): record is IOperationRecord => record !== undefined),
    ),
  );
  const historyStatus = usePublicationStore((state) => state.history.status);

  return useMemo(
    () =>
      derivePublicationView({
        attemptIds: records.map((record) => record.operationId),
        operations: Object.fromEntries(records.map((record) => [record.operationId, record])),
        historyStatus,
      }),
    [records, historyStatus],
  );
};

export const usePublicationHistory = () => usePublicationStore((state) => state.history);
