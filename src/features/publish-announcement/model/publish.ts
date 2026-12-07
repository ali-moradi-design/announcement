import { usePublicationStore } from "@/entities/publication";
import { describeRequestFailure, type IAnnouncementService } from "@/shared/api";
import { createOperationId } from "@/shared/lib";

const send = async (service: IAnnouncementService, operationId: string): Promise<void> => {
  const store = usePublicationStore.getState();
  const record = store.operations[operationId];
  if (!record) return;
  const seq = store.publishStarted(operationId);
  if (seq === null) return; // A publish request for this operation is already in flight.

  try {
    const snapshot = await service.publish(record.announcementId, operationId);
    usePublicationStore.getState().publishSettled(operationId, seq, { ok: true, value: snapshot });
  } catch (error) {
    usePublicationStore
      .getState()
      .publishSettled(operationId, seq, { ok: false, failure: describeRequestFailure(error) });
  }
};

/**
 * Starts a new logical attempt. The operation ID is created and persisted *before*
 * the request goes out, so a lost response or a refresh can always be followed up
 * with the same ID instead of creating a second publication.
 */
export const publishAnnouncement = async (
  service: IAnnouncementService,
  announcementId: string,
): Promise<void> => {
  const operationId = createOperationId(announcementId);
  // Re-checks eligibility atomically, so double clicks cannot create two attempts.
  if (!usePublicationStore.getState().startAttempt(announcementId, operationId)) return;
  await send(service, operationId);
};

/** Repeats an existing attempt with the same operation ID: safe, never a duplicate. */
export const retryPublication = (
  service: IAnnouncementService,
  operationId: string,
): Promise<void> => send(service, operationId);
