import { describe, expect, it } from "vitest";

import type { PublicationOperation } from "@/shared/api";

import { derivePublicationView } from "./derive-view";
import type { IOperationRecord } from "./types";

const record = (
  operationId: string,
  overrides: Partial<IOperationRecord> = {},
): IOperationRecord => ({
  operationId,
  announcementId: "ann-101",
  snapshot: null,
  notRecorded: false,
  trackedAt: 0,
  publish: { status: "idle", failure: null, seq: 0, startedAt: null, settledAt: null },
  check: {
    status: "idle",
    failure: null,
    seq: 0,
    settledAt: null,
    succeededAt: null,
    consecutiveFailures: 0,
  },
  ...overrides,
});

const snapshot = (
  operationId: string,
  status: PublicationOperation["status"],
): PublicationOperation => ({
  operationId,
  announcementId: "ann-101",
  createdAt: "2026-01-01T00:00:00Z",
  ...(status === "processing"
    ? { status, version: 1 }
    : status === "published"
      ? { status, version: 2, publicationId: "pub", publishedAt: "2026-01-01T00:00:03Z" }
      : { status, version: 2, reason: "Declined" }),
});

const view = (
  records: IOperationRecord[],
  historyStatus: "loading" | "ready" | "failed" = "ready",
) =>
  derivePublicationView({
    attemptIds: records.map((r) => r.operationId),
    operations: Object.fromEntries(records.map((r) => [r.operationId, r])),
    historyStatus,
  });

describe("derivePublicationView", () => {
  it("is 'not-started' with no attempts and allows publishing once history is loaded", () => {
    expect(view([])).toMatchObject({ phase: "not-started", canPublish: true });
    expect(view([], "loading")).toMatchObject({ phase: "restoring", canPublish: false });
  });

  it("shows 'submitting' while the first publish request is in flight", () => {
    const pending = record("op-1", {
      publish: { status: "pending", failure: null, seq: 1, startedAt: 1, settledAt: null },
    });
    expect(view([pending])).toMatchObject({
      phase: "submitting",
      canPublish: false,
      canRetry: false,
    });
  });

  it("treats a failed request without a snapshot as unconfirmed, never as rejected", () => {
    const lost = record("op-1", {
      publish: {
        status: "failed",
        failure: { code: "RESPONSE_LOST", message: "lost" },
        seq: 1,
        startedAt: 1,
        settledAt: 2,
      },
    });
    expect(view([lost])).toMatchObject({ phase: "unconfirmed", canPublish: false, canRetry: true });
  });

  it("prefers the snapshot over a failed request", () => {
    const known = record("op-1", {
      snapshot: snapshot("op-1", "processing"),
      publish: {
        status: "failed",
        failure: { code: "RESPONSE_LOST", message: "lost" },
        seq: 1,
        startedAt: 1,
        settledAt: 2,
      },
    });
    expect(view([known]).phase).toBe("processing");
  });

  it("allows a new attempt only after a confirmed rejection", () => {
    expect(view([record("op-1", { snapshot: snapshot("op-1", "rejected") })])).toMatchObject({
      phase: "rejected",
      canPublish: true,
    });
    expect(view([record("op-1", { snapshot: snapshot("op-1", "published") })])).toMatchObject({
      phase: "published",
      canPublish: false,
    });
  });

  it("keeps a confirmed publication visible whatever happens to other attempts", () => {
    const published = record("op-1", { snapshot: snapshot("op-1", "published") });
    const laterLost = record("op-2", {
      publish: { status: "failed", failure: null, seq: 1, startedAt: 1, settledAt: 2 },
    });
    expect(view([published, laterLost])).toMatchObject({ phase: "published", current: published });
  });

  it("follows the latest attempt after an earlier rejection", () => {
    const rejected = record("op-1", { snapshot: snapshot("op-1", "rejected") });
    const retry = record("op-2", { snapshot: snapshot("op-2", "processing") });
    expect(view([rejected, retry])).toMatchObject({ phase: "processing", current: retry });
  });

  it("says the status is unavailable, not restoring, while the history keeps failing", () => {
    expect(view([], "failed")).toMatchObject({ phase: "unavailable", canPublish: false });
    // Resending reuses the same ID, so it stays available without the history.
    expect(view([record("op-1")], "failed")).toMatchObject({
      phase: "unconfirmed",
      canRetry: true,
      canPublish: false,
    });
  });

  it("is still restoring a remembered attempt until the history loads", () => {
    expect(view([record("op-1")], "loading").phase).toBe("restoring");
    expect(view([record("op-1", { notRecorded: true })]).phase).toBe("unconfirmed");
  });
});
