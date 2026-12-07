import { usePublicationSelector } from "@/entities/publication";
import { useAnnouncementService } from "@/shared/api";
import { Button } from "@/shared/ui";

import { publishAnnouncement } from "../model/publish";

export const PublishButton = ({ announcementId }: { announcementId: string }) => {
  const service = useAnnouncementService();
  const { canPublish, phase } = usePublicationSelector(announcementId, (view) => ({
    canPublish: view.canPublish,
    phase: view.phase,
  }));
  if (!canPublish) return null;

  return (
    <Button onClick={() => void publishAnnouncement(service, announcementId)}>
      {phase === "rejected" ? "Start a new attempt" : "Publish"}
    </Button>
  );
};
