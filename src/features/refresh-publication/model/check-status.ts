import { usePublicationStore } from "@/entities/publication";
import { describeRequestFailure, type IAnnouncementService } from "@/shared/api";

/** Reads one operation's status. A failed read never changes the publication outcome. */
export const checkPublicationStatus = async (
  service: IAnnouncementService,
  operationId: string,
): Promise<void> => {
  const seq = usePublicationStore.getState().checkStarted(operationId);
  if (seq === null) return; // Already reading this operation.

  try {
    const snapshot = await service.getStatus(operationId);
    usePublicationStore.getState().checkSettled(operationId, seq, { ok: true, value: snapshot });
  } catch (error) {
    usePublicationStore
      .getState()
      .checkSettled(operationId, seq, { ok: false, failure: describeRequestFailure(error) });
  }
};
