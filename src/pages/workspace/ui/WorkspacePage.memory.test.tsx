import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAnnouncementStore } from "@/entities/announcement";
import { usePublicationStore } from "@/entities/publication";
import { AnnouncementServiceProvider, createAnnouncementMock } from "@/shared/api";
import { resetStores } from "@/test/reload";

import { WorkspacePage } from "./WorkspacePage";

const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

/** Counts the store subscriptions that are currently open (made outside React hooks). */
const trackSubscriptions = <S,>(
  subscribe: (listener: (state: S, prev: S) => void) => () => void,
) => {
  let open = 0;
  const spy = vi.fn((listener: (state: S, prev: S) => void) => {
    open += 1;
    const unsubscribe = subscribe(listener);
    return () => {
      open -= 1;
      unsubscribe();
    };
  });
  return { spy, open: () => open };
};

/** Counts document 'visibilitychange' listeners that were added and not removed. */
const trackVisibilityListeners = () => {
  const listeners = new Set<EventListenerOrEventListenerObject>();
  const add = document.addEventListener.bind(document);
  const remove = document.removeEventListener.bind(document);
  vi.spyOn(document, "addEventListener").mockImplementation((type, listener, options) => {
    if (type === "visibilitychange") listeners.add(listener);
    add(type, listener, options);
  });
  vi.spyOn(document, "removeEventListener").mockImplementation((type, listener, options) => {
    if (type === "visibilitychange") listeners.delete(listener);
    remove(type, listener, options);
  });
  return () => listeners.size;
};

describe("WorkspacePage resource cleanup", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
    });
    resetStores();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("leaves no timers, listeners or subscriptions behind after repeated mounts", async () => {
    const publicationSubs = trackSubscriptions(usePublicationStore.subscribe);
    const announcementSubs = trackSubscriptions(useAnnouncementStore.subscribe);
    vi.spyOn(usePublicationStore, "subscribe").mockImplementation(publicationSubs.spy);
    vi.spyOn(useAnnouncementStore, "subscribe").mockImplementation(announcementSubs.spy);
    const visibilityListeners = trackVisibilityListeners();

    const service = createAnnouncementMock();
    // Failing reads exercise the retry timers as well.
    service.setScenario("status-check-failure");

    for (let cycle = 0; cycle < 5; cycle += 1) {
      const view = render(
        <AnnouncementServiceProvider service={service}>
          <WorkspacePage />
        </AnnouncementServiceProvider>,
      );
      await advance(250);
      fireEvent.click(
        within(screen.getByRole("region", { name: "Announcements" })).getAllByRole("button")[0]!,
      );
      const publish = screen.queryByRole("button", { name: /Publish|Start a new attempt/ });
      if (publish) fireEvent.click(publish);
      // Unmount while requests, polling and retries are in flight.
      await advance(cycle * 700);
      view.unmount();
    }

    // Let every request that was already sent settle. Nothing may schedule new work.
    await advance(30_000);

    expect(vi.getTimerCount()).toBe(0);
    expect(visibilityListeners()).toBe(0);
    expect(publicationSubs.spy).toHaveBeenCalled();
    expect(publicationSubs.open()).toBe(0);
    expect(announcementSubs.open()).toBe(0);
  });
});
