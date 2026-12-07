import { act, render } from "@testing-library/react";
import { Profiler } from "react";
import { beforeEach, describe, expect, it } from "vitest";

import { useAnnouncementStore } from "@/entities/announcement";
import { resetPublicationStoreForTests, usePublicationStore } from "@/entities/publication";
import type { PublicationOperation } from "@/shared/api";
import { resetStores } from "@/test/reload";

import { AnnouncementList } from "./AnnouncementList";

const store = () => usePublicationStore.getState();

const processing: PublicationOperation = {
  operationId: "op-1",
  announcementId: "ann-101",
  createdAt: "2026-01-01T00:00:00Z",
  status: "processing",
  version: 1,
};

/** Renders the list inside a Profiler and counts commits that touched it. */
const renderCounted = () => {
  let commits = 0;
  render(
    <Profiler
      id="list"
      onRender={() => {
        commits += 1;
      }}
    >
      <AnnouncementList onRetry={() => undefined} />
    </Profiler>,
  );
  return () => commits;
};

describe("AnnouncementList rendering", () => {
  beforeEach(() => {
    resetStores();
    resetPublicationStoreForTests();
    useAnnouncementStore.getState().loaded([
      { id: "ann-101", title: "One", body: "First" },
      { id: "ann-102", title: "Two", body: "Second" },
    ]);
    store().historyLoaded(store().historyStarted(), []);
    store().startAttempt("ann-101", "op-1");
    const seq = store().publishStarted("op-1")!;
    store().publishSettled("op-1", seq, { ok: true, value: processing });
  });

  it("does not re-render while status reads only confirm the same phase", () => {
    const commits = renderCounted();
    const before = commits();

    // Ten polling rounds that each start and finish a read returning 'processing'.
    for (let round = 0; round < 10; round += 1) {
      act(() => {
        const seq = store().checkStarted("op-1")!;
        store().checkSettled("op-1", seq, { ok: true, value: processing });
      });
    }

    expect(commits() - before).toBe(0);
  });

  it("re-renders when an announcement's phase actually changes", () => {
    const commits = renderCounted();
    const before = commits();
    act(() => {
      const seq = store().checkStarted("op-1")!;
      store().checkSettled("op-1", seq, {
        ok: true,
        value: {
          ...processing,
          status: "published",
          version: 2,
          publicationId: "p",
          publishedAt: "2026-01-01T00:00:03Z",
        },
      });
    });
    expect(commits() - before).toBeGreaterThan(0);
  });
});
