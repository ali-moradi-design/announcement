import { describe, expect, it } from "vitest";

import type { IOperationRecord } from "@/entities/publication";

import { isCheckDue, needsFollowUp, nextCheckAt, POLL_INTERVAL_MS } from "./schedule";

const record = (overrides: Partial<IOperationRecord> = {}): IOperationRecord => ({
  operationId: "op-1",
  announcementId: "ann-101",
  snapshot: null,
  notRecorded: false,
  trackedAt: 1_000,
  publish: { status: "idle", failure: null, seq: 0, startedAt: null, settledAt: null },
  check: {
    status: "idle",
    failure: null,
    seq: 0,
    settledAt: null,
    succeededAt: null,
    consecutiveFailures: 0,
  },
  ...overrides,
});

describe("status polling schedule", () => {
  it("follows unknown and processing operations, but not terminal or unrecorded ones", () => {
    expect(needsFollowUp(record())).toBe(true);
    expect(needsFollowUp(record({ notRecorded: true }))).toBe(false);
    expect(
      needsFollowUp(
        record({
          snapshot: {
            operationId: "op-1",
            announcementId: "ann-101",
            createdAt: "",
            status: "rejected",
            version: 2,
            reason: "x",
          },
        }),
      ),
    ).toBe(false);
  });

  it("checks at a steady interval after the last activity", () => {
    expect(nextCheckAt(record())).toBe(1_000 + POLL_INTERVAL_MS);
    expect(isCheckDue(record(), 1_000 + POLL_INTERVAL_MS - 1)).toBe(false);
    expect(isCheckDue(record(), 1_000 + POLL_INTERVAL_MS)).toBe(true);
  });

  it("backs off after failed status reads", () => {
    const failing = (failures: number) =>
      record({
        check: {
          status: "failed",
          failure: null,
          seq: failures,
          settledAt: 10_000,
          succeededAt: null,
          consecutiveFailures: failures,
        },
      });
    expect(nextCheckAt(failing(1))).toBe(12_000);
    expect(nextCheckAt(failing(2))).toBe(14_000);
    expect(nextCheckAt(failing(10))).toBe(25_000);
  });

  it("never starts a second read while one is in flight", () => {
    const pending = record({
      check: {
        status: "pending",
        failure: null,
        seq: 1,
        settledAt: null,
        succeededAt: null,
        consecutiveFailures: 0,
      },
    });
    expect(isCheckDue(pending, Number.MAX_SAFE_INTEGER)).toBe(false);
  });
});
