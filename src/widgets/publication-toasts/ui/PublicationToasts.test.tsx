import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resetPublicationStoreForTests, usePublicationStore } from "@/entities/publication";
import type { PublicationOperation } from "@/shared/api";
import { resetStores } from "@/test/reload";

import { PublicationToasts } from "./PublicationToasts";

const store = () => usePublicationStore.getState();

const published = (announcementId: string): PublicationOperation => ({
  operationId: `op-${announcementId}`,
  announcementId,
  createdAt: "2026-01-01T00:00:00Z",
  status: "published",
  version: 2,
  publicationId: `pub-${announcementId}`,
  publishedAt: "2026-01-01T00:00:03Z",
});

/** Starts an attempt for each announcement, so each one is 'submitting'. */
const submit = (...announcementIds: string[]) => {
  act(() => {
    for (const id of announcementIds) {
      store().startAttempt(id, `op-${id}`);
      store().publishStarted(`op-${id}`);
    }
  });
};

const complete = (announcementId: string) => {
  act(() => {
    store().publishSettled(`op-${announcementId}`, 1, {
      ok: true,
      value: published(announcementId),
    });
  });
};

const region = () => screen.getByRole("status", { name: "Publication notifications" });
const visible = () =>
  within(region())
    .queryAllByText(/was published/)
    .map((node) => node.textContent);

describe("PublicationToasts", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetStores();
    resetPublicationStoreForTests();
    store().historyLoaded(store().historyStarted(), []);
    render(<PublicationToasts onView={vi.fn()} />);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("queues notifications beyond the visible three instead of dropping them", () => {
    submit("a", "b", "c", "d");
    for (const id of ["a", "b", "c", "d"]) complete(id);
    expect(visible()).toEqual(["“a” was published.", "“b” was published.", "“c” was published."]);

    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification about a" }));
    expect(visible()).toEqual(["“b” was published.", "“c” was published.", "“d” was published."]);
  });

  it("keeps only the newest notification per announcement", () => {
    submit("a");
    act(() => {
      store().publishSettled("op-a", 1, {
        ok: false,
        failure: { code: "RESPONSE_LOST", message: "Lost." },
      });
    });
    expect(within(region()).getByText(/outcome of “a” is unknown/)).toBeInTheDocument();

    act(() => {
      const seq = store().checkStarted("op-a")!;
      store().checkSettled("op-a", seq, { ok: true, value: published("a") });
    });
    expect(within(region()).queryByText(/outcome of “a” is unknown/)).not.toBeInTheDocument();
    expect(visible()).toEqual(["“a” was published."]);
  });

  it("updates a notification in place, so keyboard focus inside it survives", () => {
    submit("a");
    act(() => {
      store().publishSettled("op-a", 1, {
        ok: false,
        failure: { code: "RESPONSE_LOST", message: "Lost." },
      });
    });
    const dismiss = screen.getByRole("button", { name: "Dismiss notification about a" });
    dismiss.focus();

    act(() => {
      const seq = store().checkStarted("op-a")!;
      store().checkSettled("op-a", seq, { ok: true, value: published("a") });
    });
    expect(visible()).toEqual(["“a” was published."]);
    expect(document.activeElement).toBe(dismiss);
  });

  it("dismisses each notification 8 seconds after it appeared", () => {
    submit("a", "b");
    complete("a");
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    complete("b");
    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(visible()).toEqual(["“b” was published."]);
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(visible()).toEqual([]);
  });
});
