import { type PublicationPhase, usePublicationSelector } from "@/entities/publication";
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
  const { canCheck, phase, operationId, notRecorded, checking } = usePublicationSelector(
    announcementId,
    (view) => ({
      canCheck: view.canCheck,
      phase: view.phase,
      operationId: view.current?.operationId,
      notRecorded: view.current?.notRecorded ?? false,
      checking: view.current?.check.status === "pending",
    }),
  );
  if (!operationId || notRecorded) return null;
  // Only while the outcome is still open: never next to a final result.
  if (!OPEN_PHASES.has(phase) || (!canCheck && !checking)) return null;

  return (
    <Button
      variant="secondary"
      busy={checking}
      onClick={() => void checkPublicationStatus(service, operationId)}
    >
      {checking ? "Checking…" : "Check status now"}
    </Button>
  );
};
