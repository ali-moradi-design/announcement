import { describe, expect, it } from "vitest";

import type { PublicationOperation } from "@/shared/api";

import { mergeSnapshot } from "./merge-snapshot";

const base = { operationId: "op-1", announcementId: "ann-101", createdAt: "2026-01-01T00:00:00Z" };
const processing: PublicationOperation = { ...base, status: "processing", version: 1 };
const published: PublicationOperation = {
  ...base,
  status: "published",
  version: 2,
  publicationId: "pub-1",
  publishedAt: "2026-01-01T00:00:03Z",
};

describe("mergeSnapshot", () => {
  it("accepts the first snapshot", () => {
    expect(mergeSnapshot(null, processing)).toBe(processing);
  });

  it("accepts a newer version", () => {
    expect(mergeSnapshot(processing, published)).toBe(published);
  });

  it("ignores an older snapshot that arrives late", () => {
    expect(mergeSnapshot(published, processing)).toBe(published);
  });

  it("never mixes snapshots of different operations", () => {
    const other = { ...published, operationId: "op-2" };
    expect(mergeSnapshot(processing, other)).toBe(processing);
  });
});
