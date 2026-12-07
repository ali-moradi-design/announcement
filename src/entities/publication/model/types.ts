import type { IRequestFailure, PublicationOperation } from "@/shared/api";

export type RequestStatus = "idle" | "pending" | "failed";

export interface IPublishRequestState {
  status: RequestStatus;
  failure: IRequestFailure | null;
  /** Incremented per request so a late answer to an older request cannot overwrite a newer one. */
  seq: number;
  startedAt: number | null;
  settledAt: number | null;
}

export interface IStatusCheckState {
  status: RequestStatus;
  failure: IRequestFailure | null;
  seq: number;
  settledAt: number | null;
  /** When a status read last succeeded: what "Last checked" means to the user. */
  succeededAt: number | null;
  /** Consecutive failed status reads; drives the polling backoff. */
  consecutiveFailures: number;
}

/**
 * Everything the workspace knows about one operation (one logical publication attempt).
 * `snapshot` is the only source of publication truth; the request states only describe
 * how the conversation with the service went.
 */
export interface IOperationRecord {
  operationId: string;
  announcementId: string;
  /** The newest snapshot seen. Replaced only by a snapshot of an equal or higher version. */
  snapshot: PublicationOperation | null;
  /** The service said it has no record of this operation ID. */
  notRecorded: boolean;
  /** When this tab started tracking the operation. */
  trackedAt: number;
  publish: IPublishRequestState;
  check: IStatusCheckState;
}

export type HistoryStatus = "loading" | "ready" | "failed";

export type PublicationPhase =
  | "restoring"
  | "unavailable"
  | "not-started"
  | "submitting"
  | "processing"
  | "published"
  | "rejected"
  | "unconfirmed";

export interface IPublicationView {
  phase: PublicationPhase;
  /** The operation the phase describes: the confirmed publication, or else the latest attempt. */
  current: IOperationRecord | null;
  /** All attempts for the announcement, oldest first. */
  attempts: IOperationRecord[];
  canPublish: boolean;
  canRetry: boolean;
  canCheck: boolean;
}
