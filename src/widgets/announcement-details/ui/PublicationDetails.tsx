import type { ReactNode } from "react";

import {
  type IPublicationView,
  PHASE_META,
  type PublicationPhase,
  PublicationStatusBadge,
  usePublicationSelector,
} from "@/entities/publication";
import { formatDateTime, formatTime } from "@/shared/lib";

import { needsFollowUp } from "@/features/refresh-publication";

type EarlierAttempt = [operationId: string, phase: PublicationPhase];

/**
 * Exactly what the panel displays. Every field is a primitive or a reference that only
 * changes with its content (snapshots and failures are replaced, never mutated), so the
 * panel does not re-render when, for example, a status read merely starts.
 */
const toDisplayModel = ({ phase, current, attempts }: IPublicationView) => ({
  phase,
  operationId: current?.operationId ?? null,
  snapshot: current?.snapshot ?? null,
  notRecorded: current?.notRecorded ?? false,
  publishFailure: current?.publish.failure ?? null,
  checkFailed: current?.check.status === "failed",
  checkFailure: current?.check.failure ?? null,
  lastCheckedAt: current?.check.succeededAt ?? null,
  followingUp: current ? needsFollowUp(current) : false,
  // Serialised so an unchanged history compares equal; JSON keeps any ID intact.
  earlierAttempts: JSON.stringify(
    attempts
      .filter((attempt) => attempt !== current)
      .map((attempt): EarlierAttempt => [
        attempt.operationId,
        attempt.snapshot?.status ?? "unconfirmed",
      ]),
  ),
});

type DisplayModel = ReturnType<typeof toDisplayModel>;

const Notice = ({ tone, children }: { tone: "warning" | "danger"; children: ReactNode }) => (
  <div
    className={
      tone === "danger"
        ? "rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900"
        : "rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"
    }
  >
    {children}
  </div>
);

/** Explains the current situation in more detail than the one-line summary. */
const PhaseExplanation = ({ model }: { model: DisplayModel }) => {
  const { phase, snapshot, operationId } = model;
  if (!operationId) return null;

  if (snapshot?.status === "published") {
    return (
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-slate-500">Publication ID</dt>
        <dd className="font-mono break-all text-slate-800">{snapshot.publicationId}</dd>
        <dt className="text-slate-500">Published at</dt>
        <dd className="text-slate-800">{formatDateTime(snapshot.publishedAt)}</dd>
      </dl>
    );
  }

  if (snapshot?.status === "rejected") {
    return (
      <Notice tone="danger">
        <p className="font-medium">Reason given by the service</p>
        <p className="mt-1">{snapshot.reason}</p>
        <p className="mt-2 text-rose-800">
          You can start a new attempt. It gets a new operation ID; this rejection stays final.
        </p>
      </Notice>
    );
  }

  if (phase === "unconfirmed") {
    return (
      <Notice tone="warning">
        {model.notRecorded ? (
          <p>
            The service has no record of this attempt, so it never received it. Resending is safe:
            it reuses the same operation ID.
          </p>
        ) : (
          <>
            <p>
              {model.publishFailure
                ? `${model.publishFailure.message} The service may still have accepted the request.`
                : "The outcome of this attempt has not been confirmed by the service yet."}
            </p>
            {model.checkFailed && (
              <p className="mt-2">
                The latest status check failed too ({model.checkFailure?.message ?? "unknown error"}
                ). That is a temporary communication problem, not a rejection.
              </p>
            )}
            <p className="mt-2">
              The workspace keeps checking automatically. You can also check now, or resend the same
              request — it reuses this attempt’s operation ID, so it cannot publish twice.
            </p>
          </>
        )}
      </Notice>
    );
  }

  if (model.checkFailed && model.followingUp) {
    return (
      <Notice tone="warning">
        <p>
          The latest status check failed ({model.checkFailure?.message ?? "unknown error"}). This
          does not change the publication. Retrying automatically.
        </p>
      </Notice>
    );
  }

  return null;
};

const AttemptHistory = ({ encoded }: { encoded: string }) => {
  const earlier = (JSON.parse(encoded) as EarlierAttempt[]).map(([operationId, phase]) => ({
    operationId,
    phase,
  }));
  if (earlier.length === 0) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-slate-600 hover:text-slate-900">
        Earlier attempts ({earlier.length})
      </summary>
      <ul className="mt-2 flex flex-col gap-2">
        {earlier.map((attempt) => (
          <li key={attempt.operationId} className="flex flex-wrap items-center gap-2">
            <PublicationStatusBadge phase={attempt.phase} />
            <span className="font-mono text-xs break-all text-slate-500">
              {attempt.operationId}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
};

export const PublicationDetails = ({ announcementId }: { announcementId: string }) => {
  const model = usePublicationSelector(announcementId, toDisplayModel);
  const meta = PHASE_META[model.phase];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <PublicationStatusBadge phase={model.phase} />
        {/* Announced to screen readers whenever the state changes. */}
        <p aria-live="polite" className="text-sm text-slate-700">
          {meta.summary}
        </p>
      </div>

      <PhaseExplanation model={model} />

      {model.operationId && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs text-slate-500">
          <dt>Operation ID</dt>
          <dd className="font-mono break-all">{model.operationId}</dd>
          {model.snapshot && (
            <>
              <dt>Submitted</dt>
              <dd>{formatDateTime(model.snapshot.createdAt)}</dd>
            </>
          )}
          {model.lastCheckedAt !== null && (
            <>
              <dt>Last checked</dt>
              <dd>{formatTime(model.lastCheckedAt)}</dd>
            </>
          )}
        </dl>
      )}

      <AttemptHistory encoded={model.earlierAttempts} />
    </div>
  );
};
