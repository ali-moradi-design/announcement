import { usePublicationView } from "@/entities/publication";
import { useAnnouncementService } from "@/shared/api";
import { Button } from "@/shared/ui";

import { retryPublication } from "../model/publish";

export const RetryPublishButton = ({ announcementId }: { announcementId: string }) => {
  const service = useAnnouncementService();
  const { canRetry, current } = usePublicationView(announcementId);
  if (!canRetry || !current) return null;

  return (
    <Button variant="secondary" onClick={() => void retryPublication(service, current.operationId)}>
      Resend same request
    </Button>
  );
};
