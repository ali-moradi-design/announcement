import type { IOperationRecord } from "@/entities/publication";
import { backoffDelay } from "@/shared/lib";

export const POLL_INTERVAL_MS = 1_500;
export const FAILURE_BACKOFF = { baseMs: 2_000, maxMs: 15_000 };

/** An operation is followed until the service gives a terminal answer for it. */
export const needsFollowUp = (record: IOperationRecord): boolean =>
  !record.notRecorded && (record.snapshot === null || record.snapshot.status === "processing");

/** Next time an automatic status read is due; failed reads back off exponentially. */
export const nextCheckAt = (record: IOperationRecord): number => {
  const lastActivity = Math.max(
    record.trackedAt,
    record.publish.startedAt ?? 0,
    record.publish.settledAt ?? 0,
    record.check.settledAt ?? 0,
  );
  const failures = record.check.consecutiveFailures;
  const delay = failures > 0 ? backoffDelay(failures, FAILURE_BACKOFF) : POLL_INTERVAL_MS;
  return lastActivity + delay;
};

export const isCheckDue = (record: IOperationRecord, now: number): boolean =>
  needsFollowUp(record) && record.check.status !== "pending" && now >= nextCheckAt(record);
