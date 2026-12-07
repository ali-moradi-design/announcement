import type { HistoryStatus, IOperationRecord, IPublicationView, PublicationPhase } from "./types";

interface IDeriveInput {
  attemptIds: readonly string[];
  operations: Readonly<Record<string, IOperationRecord>>;
  historyStatus: HistoryStatus;
}

const phaseOf = (
  record: IOperationRecord | null,
  historyStatus: HistoryStatus,
): PublicationPhase => {
  if (record === null) {
    // Without the service history we cannot say whether anything was submitted.
    if (historyStatus === "failed") return "unavailable";
    return historyStatus === "ready" ? "not-started" : "restoring";
  }

  const { snapshot, publish, check, notRecorded } = record;
  if (snapshot) return snapshot.status;
  if (publish.status === "pending") return "submitting";

  // An attempt remembered from before a refresh whose outcome is still being read.
  const stillRestoring =
    historyStatus === "loading" &&
    !notRecorded &&
    publish.status === "idle" &&
    check.status !== "failed";
  if (stillRestoring) return "restoring";

  // We asked for something but have no snapshot: the outcome is unknown.
  return "unconfirmed";
};

/** Pure projection of the store onto what one announcement should show. */
export const derivePublicationView = ({
  attemptIds,
  operations,
  historyStatus,
}: IDeriveInput): IPublicationView => {
  const attempts = attemptIds
    .map((id) => operations[id])
    .filter((record): record is IOperationRecord => record !== undefined);

  // A confirmed publication always wins: nothing later can hide it.
  const published = attempts.find((record) => record.snapshot?.status === "published");
  const current = published ?? attempts.at(-1) ?? null;

  const historyReady = historyStatus === "ready";
  const phase = phaseOf(current, historyStatus);

  const isOpen =
    phase === "submitting" ||
    phase === "processing" ||
    phase === "unconfirmed" ||
    phase === "restoring";

  return {
    phase,
    current,
    attempts,
    // A new operation ID is only created when nothing is in flight or unknown,
    // and the service history is loaded, so a refresh can never cause a duplicate.
    canPublish: historyReady && (phase === "not-started" || phase === "rejected"),
    // Retrying reuses the same operation ID, so it can never create a second publication;
    // that is why, unlike a new attempt, it does not wait for the service history.
    canRetry: phase === "unconfirmed" && current?.publish.status !== "pending",
    canCheck: current !== null && isOpen && current.check.status !== "pending",
  };
};
