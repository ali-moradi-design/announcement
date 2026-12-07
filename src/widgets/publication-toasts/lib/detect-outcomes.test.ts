import { describe, expect, it } from "vitest";

import type { PublicationPhase } from "@/entities/publication";

import { detectOutcomeChanges } from "./detect-outcomes";

const phases = (entries: Record<string, PublicationPhase>) => new Map(Object.entries(entries));

describe("detectOutcomeChanges", () => {
  it("reports announcements that became published or rejected", () => {
    expect(
      detectOutcomeChanges(
        phases({ a: "processing", b: "submitting", c: "processing" }),
        phases({ a: "published", b: "rejected", c: "processing" }),
      ),
    ).toEqual([
      { announcementId: "a", kind: "published" },
      { announcementId: "b", kind: "rejected" },
    ]);
  });

  it("reports an unknown outcome only right after a request went unanswered", () => {
    expect(detectOutcomeChanges(phases({ a: "submitting" }), phases({ a: "unconfirmed" }))).toEqual(
      [{ announcementId: "a", kind: "unconfirmed" }],
    );
    expect(detectOutcomeChanges(phases({ a: "processing" }), phases({ a: "unconfirmed" }))).toEqual(
      [],
    );
  });

  it("ignores state that was only restored after a refresh", () => {
    expect(detectOutcomeChanges(phases({ a: "restoring" }), phases({ a: "published" }))).toEqual(
      [],
    );
    expect(detectOutcomeChanges(phases({}), phases({ a: "published" }))).toEqual([]);
  });
});
