import { useShallow } from "zustand/react/shallow";

import { useAnnouncementStore } from "@/entities/announcement";
import { PublicationStatusBadge, usePublicationView } from "@/entities/publication";
import type { IAnnouncement } from "@/shared/api";
import { cn } from "@/shared/lib";
import { Button, Skeleton } from "@/shared/ui";

/** The workspace always has three prepared announcements. */
const SKELETON_ROWS = [1, 2, 3];

interface IItemProps {
  announcement: IAnnouncement;
  selected: boolean;
  onSelect: (id: string) => void;
}

const AnnouncementListItem = ({ announcement, selected, onSelect }: IItemProps) => {
  // Each row reads its own publication state, so outcomes show up for every
  // announcement no matter which one is selected.
  const { phase } = usePublicationView(announcement.id);
  return (
    <li>
      <button
        type="button"
        aria-current={selected ? "true" : undefined}
        aria-labelledby={`${announcement.id}-title ${announcement.id}-status`}
        onClick={() => {
          onSelect(announcement.id);
        }}
        className={cn(
          "flex w-full flex-col gap-2 rounded-lg border p-4 text-left transition-colors",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600",
          selected
            ? "border-slate-900 bg-white shadow-sm"
            : "border-slate-200 bg-white/70 hover:border-slate-300 hover:bg-white",
        )}
      >
        <span className="flex items-start justify-between gap-3">
          <span id={`${announcement.id}-title`} className="font-medium text-slate-900">
            {announcement.title}
          </span>
          <span id={`${announcement.id}-status`}>
            <PublicationStatusBadge phase={phase} />
          </span>
        </span>
        <span className="line-clamp-2 text-sm text-slate-600">{announcement.body}</span>
        <span className="font-mono text-xs text-slate-500">{announcement.id}</span>
      </button>
    </li>
  );
};

interface IAnnouncementListProps {
  onRetry: () => void;
  /** Called after the user picks an announcement, e.g. to reveal its details. */
  onSelected?: (id: string) => void;
}

export const AnnouncementList = ({ onRetry, onSelected }: IAnnouncementListProps) => {
  const { items, status, failure, selectedId, select } = useAnnouncementStore(
    useShallow((state) => ({
      items: state.items,
      status: state.status,
      failure: state.failure,
      selectedId: state.selectedId,
      select: state.select,
    })),
  );
  const handleSelect = (id: string) => {
    select(id);
    onSelected?.(id);
  };

  if (items.length === 0 && status === "failed") {
    return (
      <div
        role="alert"
        className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600"
      >
        <span>
          Could not load announcements{failure ? ` (${failure.message})` : ""}. Retrying
          automatically.
        </span>
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }

  if (items.length === 0) {
    // Placeholders with the size of the real cards keep the layout stable while loading.
    return (
      <div role="status" aria-label="Loading announcements">
        <ul className="flex flex-col gap-3" aria-hidden="true">
          {SKELETON_ROWS.map((row) => (
            <li
              key={row}
              className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white/70 p-4"
            >
              <span className="flex items-start justify-between gap-3">
                <Skeleton className="h-6 w-2/3" />
                <Skeleton className="h-5 w-24 rounded-full" />
              </span>
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-4/5" />
              <Skeleton className="h-4 w-16" />
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <section aria-label="Announcements">
      <ul className="flex flex-col gap-3">
        {items.map((announcement) => (
          <AnnouncementListItem
            key={announcement.id}
            announcement={announcement}
            selected={announcement.id === selectedId}
            onSelect={handleSelect}
          />
        ))}
      </ul>
    </section>
  );
};
