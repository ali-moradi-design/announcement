import { beforeEach, describe, expect, it } from "vitest";

import type { PublicationOperation } from "@/shared/api";

import { simulateReload } from "@/test/reload";

import {
  PUBLICATION_STORAGE_KEY,
  resetPublicationStoreForTests,
  usePublicationStore,
} from "./store";

const store = () => usePublicationStore.getState();

const processing = (operationId: string, announcementId = "ann-101"): PublicationOperation => ({
  operationId,
  announcementId,
  createdAt: "2026-01-01T00:00:00Z",
  status: "processing",
  version: 1,
});

const published = (operationId: string, announcementId = "ann-101"): PublicationOperation => ({
  ...processing(operationId, announcementId),
  status: "published",
  version: 2,
  publicationId: `pub-${operationId}`,
  publishedAt: "2026-01-01T00:00:03Z",
});

const ready = () => {
  store().historyLoaded(store().historyStarted(), []);
};

describe("publication store", () => {
  beforeEach(() => {
    resetPublicationStoreForTests();
  });

  it("does not allow publishing before the service history is loaded", () => {
    expect(store().startAttempt("ann-101", "op-1")).toBe(false);
    ready();
    expect(store().startAttempt("ann-101", "op-1")).toBe(true);
  });

  it("persists the operation ID synchronously, before any request is sent", () => {
    ready();
    store().startAttempt("ann-101", "op-1");
    const saved = JSON.parse(sessionStorage.getItem(PUBLICATION_STORAGE_KEY) ?? "{}") as {
      state: { attempts: Record<string, string[]> };
    };
    expect(saved.state.attempts).toEqual({ "ann-101": ["op-1"] });
  });

  it("refuses a second attempt while one is open (double click)", () => {
    ready();
    expect(store().startAttempt("ann-101", "op-1")).toBe(true);
    expect(store().startAttempt("ann-101", "op-2")).toBe(false);
    expect(store().attempts["ann-101"]).toEqual(["op-1"]);
  });

  it("keeps the newest snapshot when an older response arrives later", () => {
    ready();
    store().startAttempt("ann-101", "op-1");
    const publishSeq = store().publishStarted("op-1")!;
    const checkSeq = store().checkStarted("op-1")!;
    store().checkSettled("op-1", checkSeq, { ok: true, value: published("op-1") });
    store().publishSettled("op-1", publishSeq, { ok: true, value: processing("op-1") });
    expect(store().operations["op-1"]?.snapshot?.status).toBe("published");
  });

  it("does not let a failed status read erase a known outcome", () => {
    ready();
    store().startAttempt("ann-101", "op-1");
    const first = store().checkStarted("op-1")!;
    store().checkSettled("op-1", first, { ok: true, value: published("op-1") });
    const second = store().checkStarted("op-1")!;
    store().checkSettled("op-1", second, {
      ok: false,
      failure: { code: "STATUS_UNAVAILABLE", message: "unavailable" },
    });
    const record = store().operations["op-1"]!;
    expect(record.snapshot?.status).toBe("published");
    expect(record.check.consecutiveFailures).toBe(1);
  });

  it("ignores answers that arrive after a reset", () => {
    ready();
    store().startAttempt("ann-101", "op-1");
    const seq = store().publishStarted("op-1")!;
    const epoch = store().historyStarted();
    store().resetAll();
    store().publishSettled("op-1", seq, { ok: true, value: processing("op-1") });
    expect(store().historyLoaded(epoch, [published("op-9")])).toBe(false);
    expect(store().operations).toEqual({});
  });

  it("rebuilds attempts from the service history and flags IDs the service never received", () => {
    ready();
    store().startAttempt("ann-101", "op-local");
    store().historyLoaded(store().historyStarted(), [published("op-a", "ann-102")]);
    expect(store().attempts["ann-102"]).toEqual(["op-a"]);
    expect(store().operations["op-a"]?.snapshot?.status).toBe("published");
    expect(store().operations["op-local"]?.notRecorded).toBe(true);
  });

  it("restores only operation IDs after a refresh and re-reads their state", async () => {
    ready();
    store().startAttempt("ann-101", "op-1");
    store().publishSettled("op-1", store().publishStarted("op-1")!, {
      ok: true,
      value: processing("op-1"),
    });

    await simulateReload();

    expect(store().attempts).toEqual({ "ann-101": ["op-1"] });
    expect(store().operations["op-1"]?.snapshot).toBeNull();
    expect(store().history.status).toBe("loading");
  });
});

describe("publication store: operations the service did not record", () => {
  beforeEach(() => {
    resetPublicationStoreForTests();
  });

  const unrecorded = () => {
    ready();
    store().startAttempt("ann-101", "op-1");
    store().publishSettled("op-1", store().publishStarted("op-1")!, {
      ok: false,
      failure: { code: "TypeError", message: "bad" },
    });
    store().checkSettled("op-1", store().checkStarted("op-1")!, { ok: true, value: null });
    expect(store().operations["op-1"]?.notRecorded).toBe(true);
  };

  it("forgets 'not recorded' as soon as the attempt is sent again", () => {
    unrecorded();
    const seq = store().publishStarted("op-1")!;
    expect(store().operations["op-1"]?.notRecorded).toBe(false);
    store().publishSettled("op-1", seq, {
      ok: false,
      failure: { code: "RESPONSE_LOST", message: "lost" },
    });
    expect(store().operations["op-1"]?.notRecorded).toBe(false);
  });

  it("ignores a stale 'not recorded' answer once a snapshot is known", () => {
    unrecorded();
    const checkSeq = store().checkStarted("op-1")!; // read starts before the resend
    const publishSeq = store().publishStarted("op-1")!;
    store().publishSettled("op-1", publishSeq, { ok: true, value: processing("op-1") });
    store().checkSettled("op-1", checkSeq, { ok: true, value: null });
    expect(store().operations["op-1"]).toMatchObject({
      notRecorded: false,
      snapshot: { status: "processing" },
    });
  });

  it("never attaches a snapshot that belongs to another announcement", () => {
    ready();
    store().startAttempt("ann-101", "op-1");
    store().checkSettled("op-1", store().checkStarted("op-1")!, {
      ok: true,
      value: published("op-1", "ann-102"),
    });
    expect(store().operations["op-1"]?.snapshot).toBeNull();
  });
});

describe("history and foreign snapshots", () => {
  beforeEach(() => {
    resetPublicationStoreForTests();
  });

  it("stays failed while a retry after a failure runs, so nothing flickers", () => {
    const failure = { code: "STATUS_UNAVAILABLE", message: "Unavailable." };
    store().historyFailed(store().historyStarted(), failure);
    const epoch = store().historyStarted();
    expect(store().history).toEqual({ status: "failed", failure });
    store().historyLoaded(epoch, []);
    expect(store().history).toEqual({ status: "ready", failure: null });
  });

  it("does not file a tracked ID under a second announcement", () => {
    ready();
    store().startAttempt("ann-101", "op-1");
    store().historyLoaded(store().historyStarted(), [processing("op-1", "ann-102")]);
    expect(store().attempts).toEqual({ "ann-101": ["op-1"] });
    expect(store().operations["op-1"]?.snapshot).toBeNull();
    // The service knows the ID, so it must not be offered as a safe resend.
    expect(store().operations["op-1"]?.notRecorded).toBe(false);
  });
});

describe("restoring persisted attempts", () => {
  const restoreFrom = async (raw: string) => {
    resetPublicationStoreForTests();
    sessionStorage.setItem(PUBLICATION_STORAGE_KEY, raw);
    await usePublicationStore.persist.rehydrate();
    return store();
  };
  const wrap = (state: unknown) => JSON.stringify({ state, version: 1 });

  beforeEach(() => {
    sessionStorage.clear();
  });

  it("restores valid attempts as records to be read again", async () => {
    const state = await restoreFrom(wrap({ attempts: { "ann-101": ["op-1", "op-2"] } }));
    expect(state.attempts).toEqual({ "ann-101": ["op-1", "op-2"] });
    expect(Object.keys(state.operations)).toEqual(["op-1", "op-2"]);
    expect(state.operations["op-1"]?.snapshot).toBeNull();
  });

  it.each([
    ["a non-array attempt list", { attempts: { "ann-101": "op-1" } }],
    ["non-string IDs", { attempts: { "ann-101": [1, 2] } }],
    ["empty IDs", { attempts: { "ann-101": [""] } }],
    ["oversized IDs", { attempts: { "ann-101": ["x".repeat(501)] } }],
    ["IDs that collide with Object.prototype", { attempts: { "ann-101": ["constructor"] } }],
    [
      "a prototype-named announcement",
      JSON.parse('{"attempts":{"__proto__":["op-1"]}}') as unknown,
    ],
    ["a missing attempts field", { other: true }],
    ["a non-object", "attempts"],
  ])("discards %s", async (_, persisted) => {
    const state = await restoreFrom(wrap(persisted));
    expect(state.attempts).toEqual({});
    expect(state.operations).toEqual({});
  });

  it("survives storage that is not JSON at all", async () => {
    const state = await restoreFrom("{not json");
    expect(state.attempts).toEqual({});
  });

  it("keeps each ID once, for the first announcement that lists it", async () => {
    const state = await restoreFrom(
      wrap({ attempts: { "ann-101": ["op-1", "op-1"], "ann-102": ["op-1", "op-2"] } }),
    );
    expect(state.attempts).toEqual({ "ann-101": ["op-1"], "ann-102": ["op-2"] });
    expect(state.operations["op-1"]?.announcementId).toBe("ann-101");
  });
});
