import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { describeRequestFailure } from "./errors";
import type { IAnnouncementService, PublicationOperation } from "./mocks";
import { InvalidResponseError, withResponseValidation } from "./validated-service";

const processing: PublicationOperation = {
  operationId: "op-1",
  announcementId: "ann-101",
  createdAt: "2026-01-01T00:00:00.000Z",
  status: "processing",
  version: 1,
};

/** A service whose methods resolve to whatever the test hands it. */
const serviceReturning = (value: unknown): IAnnouncementService => ({
  getAnnouncements: vi.fn(() => Promise.resolve(value)) as IAnnouncementService["getAnnouncements"],
  listOperations: vi.fn(() => Promise.resolve(value)) as IAnnouncementService["listOperations"],
  publish: vi.fn(() => Promise.resolve(value)) as IAnnouncementService["publish"],
  getStatus: vi.fn(() => Promise.resolve(value)) as IAnnouncementService["getStatus"],
  setScenario: vi.fn(),
  getScenario: vi.fn(() => "success" as const),
  reset: vi.fn(),
});

describe("withResponseValidation", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs which part of a rejected response was wrong", async () => {
    await withResponseValidation(serviceReturning({ ...processing, version: 2 }))
      .publish("ann-101", "op-1")
      .catch(() => undefined);
    expect(console.warn).toHaveBeenCalledWith(
      "The service returned an invalid response to publish.",
      expect.arrayContaining([expect.objectContaining({ path: expect.any(Array) as unknown })]),
    );
  });

  it("passes valid responses through unchanged", async () => {
    await expect(
      withResponseValidation(serviceReturning(processing)).publish("ann-101", "op-1"),
    ).resolves.toEqual(processing);
    await expect(withResponseValidation(serviceReturning(null)).getStatus("op-1")).resolves.toBe(
      null,
    );
    const items = [{ id: "ann-101", title: "T", body: "B" }];
    await expect(
      withResponseValidation(serviceReturning(items)).getAnnouncements(),
    ).resolves.toEqual(items);
  });

  it.each([
    ["an unknown status", { ...processing, status: "queued" }],
    ["a version that does not match the status", { ...processing, version: 2 }],
    [
      "a published result without its publication ID",
      { ...processing, status: "published", version: 2, publishedAt: processing.createdAt },
    ],
    ["a malformed timestamp", { ...processing, createdAt: "yesterday" }],
    ["an empty operation ID", { ...processing, operationId: "" }],
    ["a non-object", "processing"],
  ])("turns %s into an INVALID_RESPONSE failure", async (_, response) => {
    const request = withResponseValidation(serviceReturning(response)).publish("ann-101", "op-1");
    await expect(request).rejects.toBeInstanceOf(InvalidResponseError);
    const failure = describeRequestFailure(await request.catch((error: unknown) => error));
    expect(failure.code).toBe("INVALID_RESPONSE");
  });

  it("rejects a valid answer about a different operation", async () => {
    const other = { ...processing, operationId: "op-9" };
    await expect(
      withResponseValidation(serviceReturning(other)).publish("ann-101", "op-1"),
    ).rejects.toBeInstanceOf(InvalidResponseError);
    await expect(
      withResponseValidation(serviceReturning(processing)).publish("ann-102", "op-1"),
    ).rejects.toBeInstanceOf(InvalidResponseError);
    await expect(
      withResponseValidation(serviceReturning(other)).getStatus("op-1"),
    ).rejects.toBeInstanceOf(InvalidResponseError);
  });

  it("rejects IDs that collide with Object.prototype", async () => {
    const response = { ...processing, operationId: "__proto__" };
    await expect(
      withResponseValidation(serviceReturning([response])).listOperations(),
    ).rejects.toBeInstanceOf(InvalidResponseError);
  });

  it("rejects a whole history if any entry is malformed", async () => {
    // Dropping the bad entry instead could make a real attempt look "never received".
    const history = [processing, { ...processing, operationId: "op-2", status: "unknown" }];
    await expect(
      withResponseValidation(serviceReturning(history)).listOperations(),
    ).rejects.toBeInstanceOf(InvalidResponseError);
  });

  it("rejects announcement lists with duplicate IDs", async () => {
    const item = { id: "ann-101", title: "T", body: "B" };
    await expect(
      withResponseValidation(serviceReturning([item, item])).getAnnouncements(),
    ).rejects.toBeInstanceOf(InvalidResponseError);
  });

  it("rejects malformed announcement lists", async () => {
    await expect(
      withResponseValidation(serviceReturning([{ id: "ann-101", title: 7 }])).getAnnouncements(),
    ).rejects.toBeInstanceOf(InvalidResponseError);
  });

  it("keeps request failures as they are", async () => {
    const service = serviceReturning(null);
    service.getStatus = () => Promise.reject(new Error("offline"));
    await expect(withResponseValidation(service).getStatus("op-1")).rejects.toThrow("offline");
  });

  it("forwards simulator controls", () => {
    const setScenario = vi.fn();
    const reset = vi.fn();
    const validated = withResponseValidation({ ...serviceReturning(null), setScenario, reset });
    validated.setScenario("lost-response");
    validated.reset();
    expect(validated.getScenario()).toBe("success");
    expect(setScenario).toHaveBeenCalledWith("lost-response");
    expect(reset).toHaveBeenCalled();
  });
});
