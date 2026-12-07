import type { ReactNode } from "react";

import {
  type IOperationRecord,
  type IPublicationView,
  PHASE_META,
  PublicationStatusBadge,
} from "@/entities/publication";
import { formatDateTime, formatTime } from "@/shared/lib";

import { needsFollowUp, nextCheckAt } from "@/features/refresh-publication";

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
const PhaseExplanation = ({ view }: { view: IPublicationView }) => {
  const { phase, current } = view;
  if (!current) return null;
  const { snapshot, publish, check } = current;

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
        {current.notRecorded ? (
          <p>
            The service has no record of this attempt, so it never received it. Resending is safe:
            it reuses the same operation ID.
          </p>
        ) : (
          <>
            <p>
              {publish.failure?.message ?? "No reply was received."} The service may still have
              accepted the request.
            </p>
            {check.status === "failed" && (
              <p className="mt-2">
                The latest status check failed too ({check.failure?.message ?? "unknown error"}).
                That is a temporary communication problem, not a rejection.
              </p>
            )}
            <p className="mt-2">
              The workspace keeps checking automatically (next check around{" "}
              {formatTime(nextCheckAt(current))}). You can also check now, or resend the same
              request — it reuses this attempt’s operation ID, so it cannot publish twice.
            </p>
          </>
        )}
      </Notice>
    );
  }

  if (check.status === "failed" && needsFollowUp(current)) {
    return (
      <Notice tone="warning">
        <p>
          The latest status check failed ({check.failure?.message ?? "unknown error"}). This does
          not change the publication. Retrying automatically around{" "}
          {formatTime(nextCheckAt(current))}.
        </p>
      </Notice>
    );
  }

  return null;
};

const AttemptHistory = ({
  attempts,
  current,
}: {
  attempts: IOperationRecord[];
  current: IOperationRecord | null;
}) => {
  const earlier = attempts.filter((attempt) => attempt !== current);
  if (earlier.length === 0) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-slate-600 hover:text-slate-900">
        Earlier attempts ({earlier.length})
      </summary>
      <ul className="mt-2 flex flex-col gap-2">
        {earlier.map((attempt) => (
          <li key={attempt.operationId} className="flex flex-wrap items-center gap-2">
            <PublicationStatusBadge phase={attempt.snapshot?.status ?? "unconfirmed"} />
            <span className="font-mono text-xs break-all text-slate-500">
              {attempt.operationId}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
};

export const PublicationDetails = ({ view }: { view: IPublicationView }) => {
  const { phase, current } = view;
  const meta = PHASE_META[phase];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <PublicationStatusBadge phase={phase} />
        {/* Announced to screen readers whenever the state changes. */}
        <p aria-live="polite" className="text-sm text-slate-700">
          {meta.summary}
        </p>
      </div>

      <PhaseExplanation view={view} />

      {current && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs text-slate-500">
          <dt>Operation ID</dt>
          <dd className="font-mono break-all">{current.operationId}</dd>
          {current.snapshot && (
            <>
              <dt>Submitted</dt>
              <dd>{formatDateTime(current.snapshot.createdAt)}</dd>
            </>
          )}
          {current.check.settledAt !== null && (
            <>
              <dt>Last checked</dt>
              <dd>{formatTime(current.check.settledAt)}</dd>
            </>
          )}
        </dl>
      )}

      <AttemptHistory attempts={view.attempts} current={current} />
    </div>
  );
};
