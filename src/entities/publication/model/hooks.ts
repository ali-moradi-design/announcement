import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";

import { derivePublicationView } from "./derive-view";
import { type PublicationStore, usePublicationStore } from "./store";
import type { IOperationRecord, IPublicationView, PublicationPhase } from "./types";

const NO_ATTEMPTS: readonly string[] = [];

const viewOf = (state: PublicationStore, announcementId: string): IPublicationView =>
  derivePublicationView({
    attemptIds: state.attempts[announcementId] ?? NO_ATTEMPTS,
    operations: state.operations,
    historyStatus: state.history.status,
  });

/**
 * Subscribes to a *projection* of one announcement's view. The component re-renders
 * only when the selected values change (shallow comparison), not on every store update:
 * e.g. a status read that confirms the same phase does not re-render a list row.
 * Select primitives or stable references (records, snapshots), not fresh arrays.
 */
export const usePublicationSelector = <T>(
  announcementId: string,
  select: (view: IPublicationView) => T,
): T => usePublicationStore(useShallow((state) => select(viewOf(state, announcementId))));

/** Only the phase: what a status badge needs. */
export const usePublicationPhase = (announcementId: string): PublicationPhase =>
  usePublicationSelector(announcementId, (view) => view.phase);

/**
 * The full view of one announcement. Re-renders when any of its own operation records
 * changes (records are replaced immutably), never for other announcements.
 */
export const usePublicationView = (announcementId: string): IPublicationView => {
  const records = usePublicationStore(
    useShallow((state) =>
      (state.attempts[announcementId] ?? NO_ATTEMPTS)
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
