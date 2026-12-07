import { type PublicationPhase, usePublicationView } from "@/entities/publication";
import { useAnnouncementService } from "@/shared/api";
import { Button } from "@/shared/ui";

import { checkPublicationStatus } from "../model/check-status";

const OPEN_PHASES = new Set<PublicationPhase>([
  "restoring",
  "submitting",
  "processing",
  "unconfirmed",
]);

export const CheckStatusButton = ({ announcementId }: { announcementId: string }) => {
  const service = useAnnouncementService();
  const { canCheck, current, phase } = usePublicationView(announcementId);
  if (!current || current.notRecorded) return null;
  // Only while the outcome is still open: never next to a final result.
  const open = OPEN_PHASES.has(phase);
  const checking = current.check.status === "pending";
  if (!open || (!canCheck && !checking)) return null;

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
