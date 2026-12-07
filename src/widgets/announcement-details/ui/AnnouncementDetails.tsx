import { useSelectedAnnouncement } from "@/entities/announcement";
import { usePublicationView } from "@/entities/publication";
import type { IAnnouncement } from "@/shared/api";

import { PublishButton, RetryPublishButton } from "@/features/publish-announcement";
import { CheckStatusButton } from "@/features/refresh-publication";

import { PublicationDetails } from "./PublicationDetails";

const Details = ({ announcement }: { announcement: IAnnouncement }) => {
  const view = usePublicationView(announcement.id);
  return (
    <article aria-labelledby="announcement-title" className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <p className="font-mono text-xs text-slate-400">{announcement.id}</p>
        <h2 id="announcement-title" className="text-xl font-semibold text-slate-900">
          {announcement.title}
        </h2>
      </header>

      <section aria-label="Prepared content">
        <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          Prepared content
        </h3>
        <p className="mt-2 max-w-prose leading-relaxed text-slate-800">{announcement.body}</p>
      </section>

      <section
        aria-labelledby="publication-title"
        className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-slate-50/60 p-4"
      >
        <h3 id="publication-title" className="text-sm font-semibold text-slate-900">
          Publication
        </h3>
        <PublicationDetails view={view} />
        <div className="flex flex-wrap gap-2">
          <PublishButton announcementId={announcement.id} />
          <RetryPublishButton announcementId={announcement.id} />
          <CheckStatusButton announcementId={announcement.id} />
        </div>
      </section>
    </article>
  );
};

export const AnnouncementDetails = () => {
  const announcement = useSelectedAnnouncement();
  if (!announcement) {
    return <p className="text-sm text-slate-500">Select an announcement to see its details.</p>;
  }
  // Keyed so nothing local leaks from one announcement to another.
  return <Details key={announcement.id} announcement={announcement} />;
};
