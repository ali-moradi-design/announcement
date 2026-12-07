import type { PublicationOperation } from "@/shared/api";

/**
 * Snapshots may be delivered late and out of order. For one operation, version 1 is
 * `processing` and version 2 is terminal, so the version is a total order: a snapshot
 * never replaces a newer one. This single rule keeps the displayed state consistent
 * whatever order publish, getStatus and listOperations responses arrive in.
 */
export const mergeSnapshot = (
  current: PublicationOperation | null,
  incoming: PublicationOperation,
): PublicationOperation => {
  if (current === null) return incoming;
  if (current.operationId !== incoming.operationId) return current;
  return incoming.version >= current.version ? incoming : current;
};
