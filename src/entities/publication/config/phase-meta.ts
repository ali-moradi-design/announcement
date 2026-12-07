import type { Tone } from "@/shared/ui";

import type { PublicationPhase } from "../model/types";

interface IPhaseMeta {
  label: string;
  tone: Tone;
  /** What the user should understand in this situation. */
  summary: string;
  /** Shows a spinner: the workspace is waiting on the service. */
  busy: boolean;
}

export const PHASE_META: Record<PublicationPhase, IPhaseMeta> = {
  restoring: {
    label: "Restoring",
    tone: "neutral",
    summary: "Reading earlier publication work from the publishing service…",
    busy: true,
  },
  unavailable: {
    label: "Status unavailable",
    tone: "neutral",
    summary:
      "Earlier publication work could not be read from the service yet. Retrying automatically.",
    busy: false,
  },
  "not-started": {
    label: "Not published",
    tone: "neutral",
    summary: "This announcement has not been submitted for publication yet.",
    busy: false,
  },
  submitting: {
    label: "Submitting",
    tone: "info",
    summary: "Sending the publication request to the publishing service…",
    busy: true,
  },
  processing: {
    label: "Processing",
    tone: "info",
    summary: "The service accepted the request. Publication is not finished yet.",
    busy: true,
  },
  published: {
    label: "Published",
    tone: "success",
    summary: "The service confirmed this announcement is published.",
    busy: false,
  },
  rejected: {
    label: "Rejected",
    tone: "danger",
    summary: "The service declined to publish this announcement.",
    busy: false,
  },
  unconfirmed: {
    label: "Outcome unknown",
    tone: "warning",
    summary:
      "Communication with the service failed. This alone does not mean publication failed or succeeded.",
    busy: false,
  },
};
