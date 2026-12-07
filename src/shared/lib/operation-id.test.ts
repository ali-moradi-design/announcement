import { describe, expect, it } from "vitest";

import { createOperationId } from "./operation-id";

describe("createOperationId", () => {
  it("creates unique IDs tied to the announcement and within the service limit", () => {
    const first = createOperationId("ann-101");
    expect(first).toMatch(/^op-ann-101-/);
    expect(first.length).toBeLessThanOrEqual(100);
    expect(createOperationId("ann-101")).not.toBe(first);
  });

  it("stays unique and within the limit for long announcement IDs", () => {
    const longId = "a".repeat(100);
    const first = createOperationId(longId);
    expect(first.length).toBeLessThanOrEqual(100);
    expect(createOperationId(longId)).not.toBe(first);
  });

  it("still works where crypto.randomUUID is unavailable", () => {
    const original = Object.getOwnPropertyDescriptor(crypto, "randomUUID");
    Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
    try {
      expect(createOperationId("ann-102")).toMatch(/^op-ann-102-[0-9a-f]{32}$/);
    } finally {
      if (original) Object.defineProperty(crypto, "randomUUID", original);
      else Reflect.deleteProperty(crypto, "randomUUID");
    }
    expect(typeof crypto.randomUUID).toBe("function");
  });
});
