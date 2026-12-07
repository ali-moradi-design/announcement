import { usePublicationSelector } from "@/entities/publication";
import { useAnnouncementService } from "@/shared/api";
import { Button } from "@/shared/ui";

import { retryPublication } from "../model/publish";

export const RetryPublishButton = ({ announcementId }: { announcementId: string }) => {
  const service = useAnnouncementService();
  const { canRetry, operationId } = usePublicationSelector(announcementId, (view) => ({
    canRetry: view.canRetry,
    operationId: view.current?.operationId,
  }));
  if (!canRetry || !operationId) return null;

  return (
    <Button variant="secondary" onClick={() => void retryPublication(service, operationId)}>
      Resend same request
    </Button>
  );
};
