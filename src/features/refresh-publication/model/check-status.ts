import { usePublicationStore } from "@/entities/publication";
import {
  describeRequestFailure,
  type IAnnouncementService,
  InvalidResponseError,
} from "@/shared/api";

/** Reads one operation's status. A failed read never changes the publication outcome. */
export const checkPublicationStatus = async (
  service: IAnnouncementService,
  operationId: string,
): Promise<void> => {
  const seq = usePublicationStore.getState().checkStarted(operationId);
  if (seq === null) return; // Already reading this operation.

  try {
    const snapshot = await service.getStatus(operationId);
    const record = usePublicationStore.getState().operations[operationId];
    // `getStatus` takes only the operation ID, so the announcement is checked here: an
    // answer about another announcement is unusable and must back off, not poll forever.
    if (snapshot && record && snapshot.announcementId !== record.announcementId) {
      throw new InvalidResponseError("getStatus", [
        `Expected ${record.announcementId}, got ${snapshot.announcementId}.`,
      ]);
    }
    usePublicationStore.getState().checkSettled(operationId, seq, { ok: true, value: snapshot });
  } catch (error) {
    usePublicationStore
      .getState()
      .checkSettled(operationId, seq, { ok: false, failure: describeRequestFailure(error) });
  }
};
