import { Badge, Spinner } from "@/shared/ui";

import { PHASE_META } from "../config/phase-meta";
import type { PublicationPhase } from "../model/types";

export const PublicationStatusBadge = ({ phase }: { phase: PublicationPhase }) => {
  const meta = PHASE_META[phase];
  return (
    <Badge tone={meta.tone}>
      {meta.busy && <Spinner className="size-2.5 border-[1.5px]" />}
      {meta.label}
    </Badge>
  );
};
