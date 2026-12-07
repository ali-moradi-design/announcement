import { useId, useState } from "react";

import { usePublicationStore } from "@/entities/publication";
import {
  ANNOUNCEMENT_SCENARIOS,
  type AnnouncementScenario,
  useAnnouncementService,
} from "@/shared/api";
import { Button } from "@/shared/ui";

const DESCRIPTIONS: Record<AnnouncementScenario, string> = {
  success: "Publication processes, then succeeds.",
  "explicit-rejection": "The service rejects the publication with a reason.",
  "lost-response": "Publication continues, but the first publish response is lost.",
  "status-check-failure": "Response lost, and the first status read fails temporarily.",
  overlapping: "Each announcement has different timings; results arrive out of order.",
  "slow-response": "The publish response is delayed; publication may finish first.",
};

/**
 * Development utility for exercising the mock's scenarios. It changes how the
 * simulator treats *new* operations; it is never used to decide an outcome.
 */
export const SimulationPanel = () => {
  const service = useAnnouncementService();
  const [scenario, setScenario] = useState<AnnouncementScenario>(() => service.getScenario());
  const selectId = useId();

  const changeScenario = (next: AnnouncementScenario) => {
    service.setScenario(next);
    setScenario(service.getScenario());
  };

  const reset = () => {
    if (!window.confirm("Clear all simulated service records and restart from scratch?")) return;
    service.reset();
    usePublicationStore.getState().resetAll();
    setScenario(service.getScenario());
  };

  return (
    <section
      aria-labelledby={`${selectId}-title`}
      className="rounded-lg border border-dashed border-slate-300 bg-white/60 p-4"
    >
      <h2 id={`${selectId}-title`} className="text-sm font-semibold text-slate-900">
        Simulation controls
        <span className="ml-2 text-xs font-normal text-slate-500">development utility</span>
      </h2>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="flex min-w-56 flex-col gap-1">
          <label htmlFor={selectId} className="text-xs font-medium text-slate-600">
            Scenario for new publications
          </label>
          <select
            id={selectId}
            value={scenario}
            onChange={(event) => {
              changeScenario(event.target.value as AnnouncementScenario);
            }}
            className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            {ANNOUNCEMENT_SCENARIOS.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <Button variant="ghost" size="sm" onClick={reset}>
          Reset simulator
        </Button>
      </div>
      <p className="mt-2 text-xs text-slate-600">{DESCRIPTIONS[scenario]}</p>
    </section>
  );
};
