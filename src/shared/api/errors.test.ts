import { describe, expect, it } from "vitest";

import { describeRequestFailure } from "./errors";
import { AnnouncementMockError } from "./mocks";

describe("describeRequestFailure", () => {
  it("maps service errors to their code and a readable message", () => {
    expect(describeRequestFailure(new AnnouncementMockError("RESPONSE_LOST", "r-1"))).toEqual({
      code: "RESPONSE_LOST",
      message: "The response from the publishing service was lost.",
    });
  });

  it("keeps other errors usable", () => {
    expect(describeRequestFailure(new TypeError("bad id"))).toEqual({
      code: "TypeError",
      message: "bad id",
    });
    expect(describeRequestFailure("nope").code).toBe("UNKNOWN");
  });
});
