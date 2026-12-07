import { act, render, screen } from "@testing-library/react";
import { Profiler } from "react";
import { beforeEach, describe, expect, it } from "vitest";

import { resetPublicationStoreForTests, usePublicationStore } from "@/entities/publication";
import type { PublicationOperation } from "@/shared/api";
import { resetStores } from "@/test/reload";

import { PublicationDetails } from "./PublicationDetails";

const store = () => usePublicationStore.getState();

const processing: PublicationOperation = {
  operationId: "op-1",
  announcementId: "ann-101",
  createdAt: "2026-01-01T00:00:00Z",
  status: "processing",
  version: 1,
};

const renderCounted = () => {
  let commits = 0;
  render(
    <Profiler
      id="details"
      onRender={() => {
        commits += 1;
      }}
    >
      <PublicationDetails announcementId="ann-101" />
    </Profiler>,
  );
  return () => commits;
};

describe("PublicationDetails rendering", () => {
  beforeEach(() => {
    resetStores();
    resetPublicationStoreForTests();
    store().historyLoaded(store().historyStarted(), []);
    store().startAttempt("ann-101", "op-1");
    const seq = store().publishStarted("op-1")!;
    store().publishSettled("op-1", seq, { ok: true, value: processing });
  });

  it("does not re-render when a status read merely starts", () => {
    const commits = renderCounted();
    const before = commits();
    act(() => {
      store().checkStarted("op-1");
    });
    expect(commits() - before).toBe(0);
  });

  it("does not re-render for changes to other announcements", () => {
    const commits = renderCounted();
    const before = commits();
    act(() => {
      store().startAttempt("ann-102", "op-2");
      store().publishStarted("op-2");
    });
    expect(commits() - before).toBe(0);
  });

  it("re-renders when a displayed value changes", () => {
    const commits = renderCounted();
    const before = commits();
    act(() => {
      const seq = store().checkStarted("op-1")!;
      store().checkSettled("op-1", seq, { ok: true, value: processing });
    });
    // 'Last checked' changed.
    expect(commits() - before).toBe(1);
  });

  it("lists earlier attempts whose IDs contain spaces or line breaks", () => {
    const odd = "op with spaces\nand a line break";
    act(() => {
      resetPublicationStoreForTests();
      store().historyLoaded(store().historyStarted(), []);
      store().startAttempt("ann-101", odd);
      const seq = store().publishStarted(odd)!;
      store().publishSettled(odd, seq, {
        ok: true,
        value: { ...processing, operationId: odd, status: "rejected", version: 2, reason: "No" },
      });
      store().startAttempt("ann-101", "op-2");
    });
    render(<PublicationDetails announcementId="ann-101" />);
    expect(screen.getByText("Earlier attempts (1)")).toBeInTheDocument();
    expect(screen.getByText(/op with spaces/)).toBeInTheDocument();
  });
});
