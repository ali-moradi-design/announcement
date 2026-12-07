import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import * as z from "zod/mini";

import { idSchema, type IRequestFailure, type PublicationOperation } from "@/shared/api";

import { mergeSnapshot } from "../lib/merge-snapshot";
import { derivePublicationView } from "./derive-view";
import type { HistoryStatus, IOperationRecord } from "./types";

export const PUBLICATION_STORAGE_KEY = "announcement-workspace:publications:v1";

/**
 * Session storage can hold anything: an older app version, a manual edit or a browser
 * extension may have written it. Anything that does not match is discarded; the service
 * history (`listOperations`) restores every attempt the service knows about.
 */
const persistedSchema = z.object({
  attempts: z.record(idSchema, z.array(idSchema).check(z.maxLength(500))),
});

type Settlement<T> = { ok: true; value: T } | { ok: false; failure: IRequestFailure };

interface IPublicationState {
  /**
   * Operation IDs per announcement, oldest first. This is the only frontend-owned
   * publication data that is persisted: an ID is written *before* its publish request
   * is sent, so after a refresh the attempt can be followed or retried with the same ID.
   */
  attempts: Record<string, string[]>;
  /** Runtime knowledge per operation ID, rebuilt from the service after a refresh. */
  operations: Record<string, IOperationRecord>;
  history: { status: HistoryStatus; failure: IRequestFailure | null };
  /** Bumped by `resetAll` so answers to requests made before a reset are ignored. */
  epoch: number;
}

interface IPublicationActions {
  /** Records a new attempt. Returns false (and does nothing) if a new attempt is not allowed. */
  startAttempt: (announcementId: string, operationId: string) => boolean;
  /** Returns the request sequence number, or null if a publish request is already in flight. */
  publishStarted: (operationId: string) => number | null;
  publishSettled: (
    operationId: string,
    seq: number,
    result: Settlement<PublicationOperation>,
  ) => void;
  /** Returns the request sequence number, or null if a status read is already in flight. */
  checkStarted: (operationId: string) => number | null;
  checkSettled: (
    operationId: string,
    seq: number,
    result: Settlement<PublicationOperation | null>,
  ) => void;
  /** Returns the epoch the history request belongs to. */
  historyStarted: () => number;
  historyLoaded: (epoch: number, snapshots: PublicationOperation[]) => boolean;
  historyFailed: (epoch: number, failure: IRequestFailure) => boolean;
  resetAll: () => void;
}

export type PublicationStore = IPublicationState & IPublicationActions;

const createRecord = (operationId: string, announcementId: string): IOperationRecord => ({
  operationId,
  announcementId,
  snapshot: null,
  notRecorded: false,
  trackedAt: Date.now(),
  publish: { status: "idle", failure: null, seq: 0, startedAt: null, settledAt: null },
  check: {
    status: "idle",
    failure: null,
    seq: 0,
    settledAt: null,
    succeededAt: null,
    consecutiveFailures: 0,
  },
});

const withSnapshot = (
  record: IOperationRecord,
  snapshot: PublicationOperation,
): IOperationRecord => {
  // A snapshot for another operation, or for the same ID on another announcement,
  // must never be shown as this attempt's outcome.
  if (
    snapshot.operationId !== record.operationId ||
    snapshot.announcementId !== record.announcementId
  ) {
    return record;
  }
  return { ...record, snapshot: mergeSnapshot(record.snapshot, snapshot), notRecorded: false };
};

const createdAtOf = (record: IOperationRecord | undefined): number =>
  record?.snapshot ? Date.parse(record.snapshot.createdAt) : Number.POSITIVE_INFINITY;

const initialState = (): IPublicationState => ({
  attempts: {},
  operations: {},
  history: { status: "loading", failure: null },
  epoch: 0,
});

export const usePublicationStore = create<PublicationStore>()(
  persist(
    (set, get) => ({
      ...initialState(),

      startAttempt: (announcementId, operationId) => {
        const state = get();
        const view = derivePublicationView({
          attemptIds: state.attempts[announcementId] ?? [],
          operations: state.operations,
          historyStatus: state.history.status,
        });
        if (!view.canPublish || operationId in state.operations) return false;

        set({
          attempts: {
            ...state.attempts,
            [announcementId]: [...(state.attempts[announcementId] ?? []), operationId],
          },
          operations: {
            ...state.operations,
            [operationId]: createRecord(operationId, announcementId),
          },
        });
        return true;
      },

      publishStarted: (operationId) => {
        const record = get().operations[operationId];
        if (!record || record.publish.status === "pending") return null;
        const seq = record.publish.seq + 1;
        set((state) => ({
          operations: {
            ...state.operations,
            [operationId]: {
              ...record,
              // Sending the attempt makes the service record it, so "not recorded" is over.
              notRecorded: false,
              publish: { ...record.publish, status: "pending", seq, startedAt: Date.now() },
            },
          },
        }));
        return seq;
      },

      publishSettled: (operationId, seq, result) => {
        set((state) => {
          const record = state.operations[operationId];
          // Unknown after a reset: the answer belongs to records that no longer exist.
          if (!record) return state;
          let next = result.ok ? withSnapshot(record, result.value) : record;
          if (seq === record.publish.seq) {
            next = {
              ...next,
              publish: {
                ...next.publish,
                status: result.ok ? "idle" : "failed",
                failure: result.ok ? null : result.failure,
                settledAt: Date.now(),
              },
            };
          }
          return { operations: { ...state.operations, [operationId]: next } };
        });
      },

      checkStarted: (operationId) => {
        const record = get().operations[operationId];
        if (!record || record.check.status === "pending") return null;
        const seq = record.check.seq + 1;
        set((state) => ({
          operations: {
            ...state.operations,
            [operationId]: { ...record, check: { ...record.check, status: "pending", seq } },
          },
        }));
        return seq;
      },

      checkSettled: (operationId, seq, result) => {
        set((state) => {
          const record = state.operations[operationId];
          if (!record) return state;
          let next = record;
          if (result.ok && result.value) next = withSnapshot(record, result.value);
          // `null` means the service had no record of this ID when the read was made. Once a
          // snapshot is known that answer is stale (the service did record it), and while a
          // publish is in flight the read may predate it; ignore it in both cases.
          if (
            result.ok &&
            result.value === null &&
            !record.snapshot &&
            record.publish.status !== "pending"
          ) {
            next = { ...record, notRecorded: true };
          }
          if (seq === record.check.seq) {
            next = {
              ...next,
              check: {
                ...next.check,
                status: result.ok ? "idle" : "failed",
                failure: result.ok ? null : result.failure,
                settledAt: Date.now(),
                succeededAt: result.ok ? Date.now() : next.check.succeededAt,
                consecutiveFailures: result.ok ? 0 : next.check.consecutiveFailures + 1,
              },
            };
          }
          return { operations: { ...state.operations, [operationId]: next } };
        });
      },

      historyStarted: () => {
        // A retry after a failure keeps the "failed" state until it succeeds, so the
        // banner and the phases do not flicker on every automatic retry.
        if (get().history.status !== "failed") {
          set((state) => ({ history: { ...state.history, status: "loading" } }));
        }
        return get().epoch;
      },

      historyLoaded: (epoch, snapshots) => {
        if (epoch !== get().epoch) return false;
        set((state) => {
          const operations = { ...state.operations };
          const attempts: Record<string, string[]> = {};
          for (const [announcementId, ids] of Object.entries(state.attempts)) {
            attempts[announcementId] = [...ids];
          }

          const listed = new Set<string>();
          for (const snapshot of snapshots) {
            listed.add(snapshot.operationId);
            const known = operations[snapshot.operationId];
            // Tracked locally for another announcement: the snapshot is not about that
            // attempt, and filing the ID under a second announcement would duplicate it.
            if (known && known.announcementId !== snapshot.announcementId) continue;
            const record = known ?? createRecord(snapshot.operationId, snapshot.announcementId);
            operations[snapshot.operationId] = withSnapshot(record, snapshot);
            const ids = (attempts[snapshot.announcementId] ??= []);
            if (!ids.includes(snapshot.operationId)) ids.push(snapshot.operationId);
          }

          // Remembered IDs the service does not list were never received by it
          // (or its records were reset), so re-sending them cannot create a duplicate.
          for (const record of Object.values(operations)) {
            if (
              !listed.has(record.operationId) &&
              !record.snapshot &&
              record.publish.status !== "pending"
            ) {
              operations[record.operationId] = { ...record, notRecorded: true };
            }
          }

          for (const ids of Object.values(attempts)) {
            // Stable sort: attempts the service does not know keep their local order, last.
            ids.sort((a, b) => {
              const left = createdAtOf(operations[a]);
              const right = createdAtOf(operations[b]);
              return left === right ? 0 : left < right ? -1 : 1;
            });
          }

          return { attempts, operations, history: { status: "ready", failure: null } };
        });
        return true;
      },

      historyFailed: (epoch, failure) => {
        if (epoch !== get().epoch) return false;
        set({ history: { status: "failed", failure } });
        return true;
      },

      resetAll: () => {
        set((state) => ({
          attempts: {},
          operations: {},
          history: { status: "ready", failure: null },
          epoch: state.epoch + 1,
        }));
      },
    }),
    {
      name: PUBLICATION_STORAGE_KEY,
      storage: createJSONStorage(() => sessionStorage),
      version: 1,
      partialize: (state) => ({ attempts: state.attempts }),
      // Only IDs are restored; their state is read again from the service.
      merge: (persisted, current) => {
        const parsed = persistedSchema.safeParse(persisted);
        const attempts: Record<string, string[]> = {};
        const operations: Record<string, IOperationRecord> = {};
        for (const [announcementId, ids] of Object.entries(
          parsed.success ? parsed.data.attempts : {},
        )) {
          // An ID belongs to one announcement only; later duplicates are ignored.
          const own: string[] = [];
          for (const id of ids) {
            if (Object.hasOwn(operations, id)) continue;
            operations[id] = createRecord(id, announcementId);
            own.push(id);
          }
          if (own.length > 0) attempts[announcementId] = own;
        }
        return { ...current, attempts, operations };
      },
    },
  ),
);

/** Restores the store's initial state; used by tests and on the first load. */
export const resetPublicationStoreForTests = (): void => {
  usePublicationStore.setState(initialState());
};
