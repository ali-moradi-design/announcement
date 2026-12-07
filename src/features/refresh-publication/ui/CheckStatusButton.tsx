import { usePublicationView } from "@/entities/publication";
import { useAnnouncementService } from "@/shared/api";
import { Button } from "@/shared/ui";

import { checkPublicationStatus } from "../model/check-status";

export const CheckStatusButton = ({ announcementId }: { announcementId: string }) => {
  const service = useAnnouncementService();
  const { canCheck, current } = usePublicationView(announcementId);
  if (!current || current.notRecorded) return null;
  const checking = current.check.status === "pending";
  if (!canCheck && !checking) return null;

  return (
    <Button
      variant="secondary"
      busy={checking}
      onClick={() => void checkPublicationStatus(service, current.operationId)}
    >
      {checking ? "Checking…" : "Check status now"}
    </Button>
  );
};
