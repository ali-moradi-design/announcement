import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  type AnnouncementScenario,
  AnnouncementServiceProvider,
  createAnnouncementMock,
  type IAnnouncementService,
  type PublicationOperation,
} from "@/shared/api";

import { resetStores, simulateReload } from "@/test/reload";

import { WorkspacePage } from "./WorkspacePage";

const TITLES = {
  "ann-101": "Service Maintenance Notice",
  "ann-102": "New Feature Launch",
  "ann-103": "Support Hours Update",
} as const;
type AnnouncementId = keyof typeof TITLES;

const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

/** Simulates a page refresh: in-memory state is gone, session storage remains. */
const refresh = async (unmount: () => void) => {
  unmount();
  await simulateReload();
};

const renderWorkspace = async (service: IAnnouncementService = createAnnouncementMock()) => {
  const view = render(
    <AnnouncementServiceProvider service={service}>
      <WorkspacePage />
    </AnnouncementServiceProvider>,
  );
  await advance(250); // announcements + history load
  return { service, ...view };
};

const listItem = (id: AnnouncementId) =>
  within(screen.getByRole("region", { name: "Announcements" })).getByRole("button", {
    name: new RegExp(`^${TITLES[id]}`),
  });

/** The status label shown for an announcement in the list. */
const statusOf = (id: AnnouncementId) =>
  within(listItem(id)).getByText(
    /Not published|Submitting|Processing|Published|Rejected|Outcome unknown|Restoring/,
  ).textContent;

const select = (id: AnnouncementId) => {
  fireEvent.click(listItem(id));
};

const click = (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
};

const publish = (id: AnnouncementId) => {
  select(id);
  click("Publish");
};

/** Reads the service records directly; the mock answers after a (fake) delay. */
const operationsFor = async (service: IAnnouncementService, id: AnnouncementId) => {
  const request = service.listOperations();
  await advance(200);
  return (await request).filter((operation) => operation.announcementId === id);
};

const useScenario = (service: IAnnouncementService, scenario: AnnouncementScenario) => {
  service.setScenario(scenario);
};

describe("WorkspacePage", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
    });
    resetStores();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("lists the announcements with their content and an initial state", async () => {
    await renderWorkspace();
    for (const id of Object.keys(TITLES) as AnnouncementId[]) {
      expect(statusOf(id)).toBe("Not published");
    }
    select("ann-102");
    expect(screen.getByRole("heading", { name: TITLES["ann-102"] })).toBeInTheDocument();
    expect(
      within(screen.getByRole("article")).getByText(/The new workspace search is ready/),
    ).toBeInTheDocument();
  });

  it("treats a malformed publish response as an unknown outcome, never as a result", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const mock = createAnnouncementMock();
    const service: IAnnouncementService = {
      ...mock,
      // The service accepts the request, but its answer does not match the contract.
      publish: async (announcementId, operationId) => {
        await mock.publish(announcementId, operationId);
        return { status: "done" } as unknown as PublicationOperation;
      },
    };
    await renderWorkspace(service);
    publish("ann-101");
    await advance(200);
    expect(statusOf("ann-101")).toBe("Outcome unknown");
    expect(screen.getByText(/could not read/)).toBeInTheDocument();

    // Valid status reads then resolve it, without a second operation.
    await advance(5_000);
    expect(statusOf("ann-101")).toBe("Published");
    expect(await operationsFor(mock, "ann-101")).toHaveLength(1);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("publishes successfully: submitting → processing → published", async () => {
    await renderWorkspace();
    publish("ann-101");
    expect(statusOf("ann-101")).toBe("Submitting");
    await advance(200);
    expect(statusOf("ann-101")).toBe("Processing");
    await advance(5_000);
    expect(statusOf("ann-101")).toBe("Published");
    expect(screen.getByText(/^publication-g/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument();
  });

  it("keeps overlapping publications on the right announcements", async () => {
    const { service } = await renderWorkspace();
    useScenario(service, "overlapping");
    publish("ann-101");
    publish("ann-102");
    publish("ann-103");
    // Durations: ann-102 2s, ann-103 6s, ann-101 10s. Polling notices within ~2s.
    // ann-102 finishes first although it was started second.
    await advance(4_500);
    expect(statusOf("ann-102")).toBe("Published");
    expect(statusOf("ann-101")).toBe("Processing");
    expect(statusOf("ann-103")).toBe("Processing");
    await advance(4_000);
    expect(statusOf("ann-103")).toBe("Published");
    expect(statusOf("ann-101")).toBe("Processing");
    await advance(4_500);
    expect(statusOf("ann-101")).toBe("Published");
    // The details panel still shows the selected announcement only.
    expect(screen.getByRole("heading", { name: TITLES["ann-103"] })).toBeInTheDocument();
  });

  it("notifies about outcomes of announcements that are not selected", async () => {
    const { service } = await renderWorkspace();
    useScenario(service, "overlapping");
    publish("ann-102");
    publish("ann-103");
    const notifications = screen.getByRole("status", { name: "Publication notifications" });
    await advance(4_500);
    expect(notifications).toHaveTextContent("“New Feature Launch” was published.");

    fireEvent.click(within(notifications).getByRole("button", { name: "View New Feature Launch" }));
    expect(screen.getByRole("heading", { name: TITLES["ann-102"] })).toBeInTheDocument();
    // Focus moves to the details instead of falling back to the page body.
    expect(screen.getByRole("region", { name: "Announcement details" })).toHaveFocus();
    expect(notifications).toBeEmptyDOMElement();

    // ann-103 finishes while it is not selected: notified. Selected ones are not,
    // because their own panel already announces the change.
    await advance(4_500);
    expect(notifications).toHaveTextContent("“Support Hours Update” was published.");
    await advance(8_000);
    expect(notifications).toBeEmptyDOMElement();
  });

  it("pauses polling in a hidden tab and catches up when it is shown again", async () => {
    let visibility: DocumentVisibilityState = "visible";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
    await renderWorkspace();
    publish("ann-101");
    await advance(200);
    expect(statusOf("ann-101")).toBe("Processing");

    visibility = "hidden";
    await advance(6_000); // publication finished on the service meanwhile
    expect(statusOf("ann-101")).toBe("Processing");

    visibility = "visible";
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await advance(200);
    expect(statusOf("ann-101")).toBe("Published");
  });

  it("ignores answers to requests made before a simulator reset", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const { service } = await renderWorkspace();
    useScenario(service, "slow-response");
    publish("ann-101"); // its response is delivered only after 4.5s
    await advance(200);
    click("Reset simulator");
    expect(statusOf("ann-101")).toBe("Not published");

    // The old, delayed response arrives now and must not resurrect the attempt.
    await advance(6_000);
    expect(statusOf("ann-101")).toBe("Not published");
    expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();
    expect(await operationsFor(service, "ann-101")).toHaveLength(0);
  });

  it("shows a rejection with its reason and allows a deliberate new attempt", async () => {
    const { service } = await renderWorkspace();
    useScenario(service, "explicit-rejection");
    publish("ann-103");
    await advance(300);
    expect(statusOf("ann-103")).toBe("Rejected");
    expect(
      screen.getByText("This announcement was declined by the publication service."),
    ).toBeInTheDocument();

    useScenario(service, "success");
    click("Start a new attempt");
    await advance(5_000);
    expect(statusOf("ann-103")).toBe("Published");
    expect(await operationsFor(service, "ann-103")).toHaveLength(2);
    expect(screen.getByText("Earlier attempts (1)")).toBeInTheDocument();
  });

  it("recovers a lost response by resending the same operation, without a duplicate", async () => {
    const { service } = await renderWorkspace();
    useScenario(service, "lost-response");
    publish("ann-101");
    await advance(200);
    expect(statusOf("ann-101")).toBe("Outcome unknown");
    expect(
      screen.getByText(/The response from the publishing service was lost/),
    ).toBeInTheDocument();

    click("Resend same request");
    await advance(200);
    expect(statusOf("ann-101")).toBe("Processing");
    await advance(5_000);
    expect(statusOf("ann-101")).toBe("Published");
    expect(await operationsFor(service, "ann-101")).toHaveLength(1);
  });

  it("treats a failed status read as temporary, never as a rejection", async () => {
    const { service } = await renderWorkspace();
    useScenario(service, "status-check-failure");
    publish("ann-102");
    await advance(200);
    expect(statusOf("ann-102")).toBe("Outcome unknown");
    // First automatic status read fails.
    await advance(2_300);
    expect(screen.getByText(/The latest status check failed too/)).toBeInTheDocument();
    expect(statusOf("ann-102")).toBe("Outcome unknown");
    // Backed-off retry succeeds and the publication completes.
    await advance(6_000);
    expect(statusOf("ann-102")).toBe("Published");
    expect(await operationsFor(service, "ann-102")).toHaveLength(1);
  });

  it("does not let a late, older publish response overwrite a confirmed result", async () => {
    const { service } = await renderWorkspace();
    useScenario(service, "slow-response");
    publish("ann-101");
    expect(statusOf("ann-101")).toBe("Submitting");
    // Publication finishes after 1.5s; the publish response only arrives after 4.5s.
    // Status reads made while the publish request is still in flight confirm it first.
    await advance(2_300);
    expect(statusOf("ann-101")).toBe("Published");
    // The delayed response (a 'processing' snapshot taken at call time) is ignored.
    await advance(3_000);
    expect(statusOf("ann-101")).toBe("Published");
  });

  it("keeps other announcements usable while one is in trouble", async () => {
    const { service } = await renderWorkspace();
    useScenario(service, "lost-response");
    publish("ann-101");
    await advance(200);
    useScenario(service, "success");
    publish("ann-102");
    await advance(5_000);
    expect(statusOf("ann-102")).toBe("Published");
    expect(statusOf("ann-101")).toBe("Published");
  });

  it("restores unfinished work after a refresh and follows it to its outcome", async () => {
    const { service, unmount } = await renderWorkspace();
    useScenario(service, "lost-response");
    publish("ann-101");
    await advance(200);
    expect(statusOf("ann-101")).toBe("Outcome unknown");

    await refresh(unmount);
    await renderWorkspace(createAnnouncementMock());
    expect(statusOf("ann-101")).toBe("Processing");
    // No new publication was started by the refresh.
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument();
    await advance(5_000);
    expect(statusOf("ann-101")).toBe("Published");
    expect(await operationsFor(service, "ann-101")).toHaveLength(1);
  });

  it("resends an attempt the service never recorded and follows it even if the reply is lost", async () => {
    const { service, unmount } = await renderWorkspace();
    publish("ann-101");
    await advance(200);
    // The service loses its records (e.g. reset elsewhere); the workspace still remembers op-1.
    service.reset();
    await refresh(unmount);
    await renderWorkspace(createAnnouncementMock());
    expect(statusOf("ann-101")).toBe("Outcome unknown");
    expect(screen.getByText(/The service has no record of this attempt/)).toBeInTheDocument();

    useScenario(service, "lost-response");
    click("Resend same request");
    await advance(200);
    expect(statusOf("ann-101")).toBe("Outcome unknown");
    expect(screen.queryByText(/The service has no record/)).not.toBeInTheDocument();
    await advance(6_000);
    expect(statusOf("ann-101")).toBe("Published");
    expect(await operationsFor(service, "ann-101")).toHaveLength(1);
  });

  it("pauses new publications while the history cannot be read after a refresh", async () => {
    const { service, unmount } = await renderWorkspace();
    useScenario(service, "status-check-failure");
    publish("ann-101");
    await advance(150);

    await refresh(unmount);
    await renderWorkspace(createAnnouncementMock());
    // The first list request consumes the pending status failure.
    expect(screen.getByRole("alert")).toHaveTextContent(/history is temporarily unavailable/);
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument();
    await advance(1_500);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await advance(5_000);
    expect(statusOf("ann-101")).toBe("Published");
    expect(await operationsFor(service, "ann-101")).toHaveLength(1);
  });

  it("keeps the load error visible while retrying, then shows the announcements", async () => {
    const real = createAnnouncementMock();
    const service: IAnnouncementService = {
      ...real,
      getAnnouncements: vi
        .fn<IAnnouncementService["getAnnouncements"]>()
        .mockRejectedValueOnce(new Error("Network down"))
        .mockImplementation(() => real.getAnnouncements()),
    };
    await renderWorkspace(service);
    expect(screen.getByRole("alert")).toHaveTextContent(/Could not load announcements/);

    await advance(790); // 1.04 s after the first failure: the automatic retry is in flight
    expect(screen.getByRole("alert")).toHaveTextContent(/Retrying automatically/);
    expect(screen.queryByRole("status", { name: "Loading announcements" })).not.toBeInTheDocument();

    await advance(200);
    expect(statusOf("ann-101")).toBe("Not published");
  });

  it("restores the selected announcement after a refresh", async () => {
    const { unmount } = await renderWorkspace();
    select("ann-103");
    await refresh(unmount);
    await renderWorkspace();
    expect(screen.getByRole("heading", { name: TITLES["ann-103"] })).toBeInTheDocument();
  });
});
