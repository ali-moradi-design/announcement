import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { usePublicationView } from "./hooks";
import { resetPublicationStoreForTests, usePublicationStore } from "./store";

const store = () => usePublicationStore.getState();

/** Renders the hook for one announcement and counts how often it re-renders. */
const watch = (announcementId: string) => {
  let renders = 0;
  const hook = renderHook(() => {
    renders += 1;
    return usePublicationView(announcementId);
  });
  return { hook, renders: () => renders };
};

describe("usePublicationView rendering", () => {
  beforeEach(() => {
    resetPublicationStoreForTests();
    act(() => {
      store().historyLoaded(store().historyStarted(), []);
    });
  });

  it("does not re-render an announcement when another announcement changes", () => {
    const other = watch("ann-102");
    const before = other.renders();

    act(() => {
      store().startAttempt("ann-101", "op-1");
      store().publishStarted("op-1");
      store().checkStarted("op-1");
    });

    expect(other.renders()).toBe(before);
    expect(other.hook.result.current.phase).toBe("not-started");
  });

  it("re-renders when its own publication changes", () => {
    const own = watch("ann-101");
    const before = own.renders();

    act(() => {
      store().startAttempt("ann-101", "op-1");
    });

    expect(own.renders()).toBeGreaterThan(before);
    act(() => {
      store().publishStarted("op-1");
    });
    expect(own.hook.result.current.phase).toBe("submitting");
  });
});
