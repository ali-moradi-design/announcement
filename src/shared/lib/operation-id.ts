const randomToken = (): string => {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // randomUUID needs a secure context; getRandomValues does not.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
};

/**
 * Creates the ID of one logical publication attempt. It is generated once,
 * stored before the request is sent, and reused for every retry of that attempt.
 */
export const createOperationId = (announcementId: string): string =>
  `op-${announcementId}-${randomToken()}`.slice(0, 100);
