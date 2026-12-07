import type { PublicationPhase } from "@/entities/publication";

export type OutcomeKind = "published" | "rejected" | "unconfirmed";

export interface IOutcomeChange {
  announcementId: string;
  kind: OutcomeKind;
}

/**
 * Finds announcements whose phase just became an outcome worth telling the user about.
 * Changes that only come from restoring state after a refresh are not news, and an
 * unconfirmed state is only reported when a request we just made went unanswered.
 */
export const detectOutcomeChanges = (
  previous: ReadonlyMap<string, PublicationPhase>,
  next: ReadonlyMap<string, PublicationPhase>,
): IOutcomeChange[] => {
  const changes: IOutcomeChange[] = [];
  for (const [announcementId, phase] of next) {
    const before = previous.get(announcementId);
    const restored = before === "restoring" || before === "unavailable";
    if (before === undefined || before === phase || restored) continue;
    if (phase === "published" || phase === "rejected") {
      changes.push({ announcementId, kind: phase });
    } else if (phase === "unconfirmed" && before === "submitting") {
      changes.push({ announcementId, kind: phase });
    }
  }
  return changes;
};
