import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resetPublicationStoreForTests, usePublicationStore } from "@/entities/publication";
import type { IAnnouncementService, PublicationOperation } from "@/shared/api";

import { checkPublicationStatus } from "./check-status";

const store = () => usePublicationStore.getState();

const snapshot = (announcementId: string): PublicationOperation => ({
  operationId: "op-1",
  announcementId,
  createdAt: "2026-01-01T00:00:00Z",
  status: "processing",
  version: 1,
});

const answering = (value: PublicationOperation | null) =>
  ({ getStatus: () => Promise.resolve(value) }) as unknown as IAnnouncementService;

describe("checkPublicationStatus", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    resetPublicationStoreForTests();
    store().historyLoaded(store().historyStarted(), []);
    store().startAttempt("ann-101", "op-1");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("applies a snapshot for the tracked announcement", async () => {
    await checkPublicationStatus(answering(snapshot("ann-101")), "op-1");
    const record = store().operations["op-1"];
    expect(record?.snapshot?.status).toBe("processing");
    expect(record?.check.succeededAt).not.toBeNull();
  });

  it("treats a snapshot about another announcement as a failed read that backs off", async () => {
    await checkPublicationStatus(answering(snapshot("ann-102")), "op-1");
    const record = store().operations["op-1"];
    expect(record?.snapshot).toBeNull();
    expect(record?.check.status).toBe("failed");
    expect(record?.check.failure?.code).toBe("INVALID_RESPONSE");
    expect(record?.check.consecutiveFailures).toBe(1);
    // A failed read is not a check the user can rely on.
    expect(record?.check.succeededAt).toBeNull();
  });
});
