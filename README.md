# Announcement Publishing Workspace

A small React + TypeScript workspace where a communications team publishes three prepared
announcements through a simulated publishing service and follows each result. It also
recovers safely from lost responses, out-of-order answers, failed status reads and page
refreshes.

The original assignment is in [`TASK.md`](TASK.md). The supplied mocks are copied
**unchanged** into [`src/shared/api/mocks`](src/shared/api/mocks). Git records them as a
100 % rename of the original `mocks/` folder.

## Quick start

Requirements: Node.js ≥ 20.19 (see `.nvmrc`) and pnpm 10 (`corepack enable` installs the
pinned version).

```bash
pnpm install
pnpm dev          # http://localhost:5173
```

Production build and preview (also enables the PWA service worker):

```bash
pnpm build
pnpm preview      # http://localhost:4173
```

### Checks

| Command                | What it does                                                           |
| ---------------------- | ---------------------------------------------------------------------- |
| `pnpm check`           | Everything below except e2e: types, lint, FSD lint, format, coverage   |
| `pnpm typecheck`       | `tsc -b` in strict mode                                                |
| `pnpm lint`            | ESLint (typescript-eslint strict, React Hooks, jsx-a11y)               |
| `pnpm lint:fsd`        | [Steiger](https://github.com/feature-sliced/steiger): FSD layer rules  |
| `pnpm format:check`    | Prettier (with the Tailwind class sorter); `pnpm format` fixes         |
| `pnpm test`            | Vitest unit and integration tests (jsdom, fake timers)                 |
| `pnpm test:coverage`   | The same with v8 coverage; fails below the thresholds in `vite.config` |
| `pnpm test:e2e`        | Playwright in Chromium against a production build, with real reloads   |
| `pnpm size`            | Bundle size budget (size-limit); run after `pnpm build`                |
| `pnpm perf:lighthouse` | Lighthouse CI budgets on `dist/`; run after `pnpm build`               |
| `pnpm analyze`         | Builds and writes a bundle treemap to `.analyze/bundle-stats.html`     |

For e2e on a fresh machine, run `pnpm exec playwright install chromium` once. Lighthouse
needs a Chrome or Chromium; if it is not found, point `CHROME_PATH` at one. CI
(`.github/workflows/ci.yml`) runs `pnpm check`, the size and Lighthouse budgets, and the
e2e suite.

### Trying the scenarios

Use **Simulation controls** at the bottom of the page. The scenario applies to _new_
publications only, as the mock specifies. **Reset simulator** clears the service records
and the workspace's own state. These controls are a development utility. The app never
uses them to decide an outcome.

## Tech stack

- **Vite 8 + React 19 + TypeScript 6** (strict, `noUncheckedIndexedAccess`)
- **Zustand** for state, with its `persist` middleware on `sessionStorage`
- **Zod** (`zod/mini`) to validate service responses and stored data at runtime
- **Tailwind CSS v4** via `@tailwindcss/vite`
- **vite-plugin-pwa**: manifest and a Workbox service worker that caches the app shell
- **ESLint 9** (flat config), **Prettier**, **Steiger** (FSD linter)
- **Vitest + Testing Library**, **Playwright**

TypeScript is pinned to 6.0 and ESLint to 9 because `typescript-eslint` and
`eslint-plugin-jsx-a11y` do not support TypeScript 7 or ESLint 10 yet.

## Architecture: Feature-Sliced Design

```
src/
  app/                       entry point, service provider, error boundary, global styles
  pages/workspace/           the single page; starts restore and polling
  widgets/
    announcement-list/       list with a live status badge per announcement
    announcement-details/    prepared content and the publication panel
    publication-toasts/      notifications for outcomes of non-selected announcements
  features/
    publish-announcement/    publish (new operation ID) and resend (same ID)
    refresh-publication/     automatic polling with backoff, manual check
    restore-workspace/       rebuild state from listOperations() on load
    simulation-controls/     scenario picker and reset (dev utility)
  entities/
    announcement/            announcements and the current selection
    publication/             publication store, version merge rule, derived view, status UI
  shared/
    api/                     service context and error mapping; mocks/ (unchanged)
    lib/                     operation IDs, backoff, formatting
    ui/                      Button, Badge, Spinner
```

Layers import only from layers below them, and every slice is consumed through its
`index.ts`. Both rules are enforced: Steiger checks the layers, and ESLint's
`no-restricted-imports` blocks deep imports. The domain rules live in `entities/publication`
as pure functions with no React or I/O. Features do the service I/O. Widgets only render.
I picked FSD to keep the publication logic apart from the UI and easy to test. For a
single page it is deliberately light: there are only the slices that carry a real
responsibility.

## How publication works

### State model

The publication store (`entities/publication/model/store.ts`) keeps state **per operation
ID**, never per selected item:

```ts
attempts:   Record<announcementId, operationId[]>   // persisted to sessionStorage
operations: Record<operationId, {
  snapshot: PublicationOperation | null             // the only source of truth
  notRecorded: boolean                              // getStatus said "unknown ID"
  publish: { status, failure, seq, … }              // how the publish call went
  check:   { status, failure, seq, consecutiveFailures, … }
}>
history:    { status: "loading" | "ready" | "failed" }
```

What each announcement shows is a **pure projection** (`derivePublicationView`) of this
store. Because the list and the details panel both read the same projection, outcomes
always land on the right announcement whatever is selected.

### The rules that keep it consistent

1. **Snapshots merge by version** (`mergeSnapshot`). Version 1 is `processing` and version 2
   is terminal, so an incoming snapshot is accepted only if its version is ≥ the stored one.
   A late `processing` answer can never overwrite `published` or `rejected`, whichever of
   `publish`, `getStatus` or `listOperations` delivered it.
2. **Request bookkeeping is sequenced.** Each publish or status request gets a sequence
   number. Only the latest request may update the "pending/failed" flags, so an old failure
   arriving late cannot mark a newer success as failed. Snapshot data is always merged.
3. **Failures never change the outcome.** A failed request only changes the request flags.
   A confirmed result is never erased, and a failed status read is never shown as a
   rejection.
4. **A confirmed publication wins.** If an announcement has a `published` operation, that is
   what it shows.

### Lifecycle of one announcement

```mermaid
stateDiagram-v2
    direction LR
    [*] --> NotPublished
    NotPublished --> Submitting: Publish (new operation ID, saved first)
    Submitting --> Processing: snapshot v1
    Submitting --> Unknown: request failed / response lost
    Unknown --> Processing: status read or resend (same ID)
    Processing --> Published: snapshot v2
    Processing --> Rejected: snapshot v2
    Submitting --> Rejected: snapshot v2
    Rejected --> Submitting: Start a new attempt (new ID)
    Published --> [*]
```

A failed status read never moves an announcement backwards: it only adds a warning and
schedules a retry.

### Example: a lost response, recovered without a duplicate

```mermaid
sequenceDiagram
    actor User
    participant App as Workspace
    participant Storage as sessionStorage
    participant Service as Publishing service

    User->>App: Publish
    App->>Storage: save operation ID op-1 (before sending)
    App->>Service: publish(ann-101, op-1)
    Service--xApp: RESPONSE_LOST (the operation was recorded anyway)
    App->>User: "Outcome unknown" + Check status / Resend
    Note over App: polling continues in the background
    App->>Service: getStatus(op-1)
    Service-->>App: processing (v1)
    App->>User: "Processing"
    opt User resends instead, or the page is refreshed
        App->>Storage: read op-1
        App->>Service: publish(ann-101, op-1) — same ID
        Service-->>App: current snapshot of op-1, no new operation
    end
    App->>Service: getStatus(op-1)
    Service-->>App: published (v2)
    App->>User: "Published" (late v1 answers are ignored)
```

### Operation IDs and duplicates

- **Publish** creates a new ID (`op-<announcementId>-<uuid>`). The ID is written to
  `sessionStorage` _synchronously, before_ the request is sent. `startAttempt` checks
  eligibility inside the store, so a double click cannot create two attempts.
- A new attempt is allowed only when the announcement has none, or its latest attempt was
  **confirmed rejected**. Nothing can be published twice after a success, and nothing new
  starts while an outcome is unknown.
- **Resend same request** repeats `publish` with the _same_ ID. The service treats that as
  the same operation and returns its current snapshot, so it cannot create a duplicate.
- New publications are paused until the service history has loaded. That way a refresh
  cannot lead to a second attempt for work the service already has.

### The five situations

| Situation                | Shown as                    | Available actions                     |
| ------------------------ | --------------------------- | ------------------------------------- |
| No publication started   | **Not published**           | Publish                               |
| Request in flight        | **Submitting**              | Check status now                      |
| `processing`             | **Processing**              | Check status now (also polled)        |
| `published`              | **Published** + ID and time | –                                     |
| `rejected`               | **Rejected** + reason       | Start a new attempt (new ID)          |
| Request failed / unknown | **Outcome unknown**         | Check status now, Resend same request |

When the latest status read failed while an operation is processing, the panel keeps
**Processing** and adds a warning that it is retrying automatically. Two more labels cover
loading: **Restoring** while the service history is being read after a refresh, and
**Status unavailable** for announcements without known attempts while that read keeps
failing (nothing can be said about them until it succeeds).

### Getting updates

`usePublicationPolling` follows every unresolved operation, across all announcements, with
`getStatus`: every 1.5 s, or with exponential backoff after failures (2 s, 4 s, 8 s … max
15 s). It also polls while a slow publish request is still in flight, so an outcome can be
confirmed before the delayed response arrives. That delayed response is then ignored by the
version rule. **Check status now** triggers a read on demand. Only one read per operation
runs at a time. Polling pauses while the tab is hidden, and every unresolved operation is
checked immediately when the tab becomes visible again.

### Feedback beyond the selected announcement

- Each list item shows its own live status, independent of the selection.
- Outcomes of announcements that are **not** selected (published, rejected, unanswered
  request) appear as short notifications in a persistent `aria-live` region, with a **View**
  action. Each notification stays for 8 s; more than three wait in a queue rather than being
  dropped. The selected announcement announces changes in its own panel instead.
- On narrow screens, selecting an announcement scrolls its details into view and moves
  focus there.
- An app-level error boundary replaces a crash with a safe **Reload** option.

### Recovery after refresh

On load, `useRestoreWorkspace` calls `getAnnouncements()` and `listOperations()`, and retries
both with backoff. The persisted operation IDs are merged with the service's list:

- Operations the service lists get their snapshot and are followed until terminal.
- An ID we persisted but the service does not list was never received (or the simulator was
  reset). It is shown as **Outcome unknown**, with an explanation that resending is safe.
  Nothing is sent automatically. Once resent, it is followed like any other attempt, even if
  the reply to the resend is lost too.
- Operations the service lists that we did not know about are adopted too.

If `listOperations()` fails (e.g. `STATUS_UNAVAILABLE`), a banner says so, new publications
stay paused, and it retries automatically. A **Retry now** button is also available.
Snapshots themselves are never persisted by the app: after a refresh, the truth always comes
from the public service APIs. The selected announcement is restored as a convenience.

## Performance

Measured with Lighthouse on the production build:

| Metric        | Mobile (simulated) | Desktop |
| ------------- | ------------------ | ------- |
| Performance   | 99                 | 100     |
| Accessibility | 100                | 100     |
| LCP           | 1.7 s              | 0.4 s   |
| TBT           | 20 ms              | 0 ms    |
| CLS           | 0.008              | 0       |

The first measurement showed a mobile CLS of 0.265 (performance 86) and a contrast failure.
The fixes were card-sized skeletons while loading, a fixed-height sync indicator instead of a
banner that appeared and disappeared, and darker ID text.

What keeps it that way:

- **Budgets in CI.** Lighthouse CI (`lighthouserc.json`, 3 runs) fails below 90 performance,
  95 accessibility or best practices, or above 0.1 CLS or 2.5 s LCP. size-limit
  (`.size-limit.json`) fails above 100 kB JavaScript or 8 kB CSS (brotli; currently about
  76 kB and 4 kB, mostly React).
- **Renders only for visible changes.** Components subscribe to a projection of exactly
  what they display: list rows to their phase, buttons to their flags, the details panel to
  its display values (compared shallowly). A polling round that confirms the same phase, or
  a status read that merely starts, commits nothing. Profiler tests guard this
  (`AnnouncementList.render.test.tsx`, `PublicationDetails.render.test.tsx`,
  `hooks.test.ts`).
- **Little work in the background.** Polling skips hidden tabs, runs one read per operation
  at a time and backs off on failure. The PWA precaches the app shell for instant reloads.

What I deliberately did not do: blanket `React.memo`/`useMemo`, code splitting or list
virtualization. There is one page and three items, and the measurements show no need.

### Memory

Every timer, listener and subscription is created in an effect and released in its
cleanup; the retry task is single-flight, so at most one retry timer exists per task.
Two tests check this:

- `WorkspacePage.memory.test.tsx` mounts and unmounts the page five times while requests,
  polling and retries are in flight, lets every request settle, and asserts that no timer,
  `visibilitychange` listener or store subscription is left. It fails if any cleanup is
  removed (checked by deleting one).
- `e2e/memory.spec.ts` runs repeated publish → published → reset cycles in Chromium and
  reads DOM nodes, event listeners and JS heap over the DevTools protocol after forced GC.
  Nodes and listeners stay exactly flat. The heap grows by about 50 kB per cycle, less
  each time; a heap-snapshot diff shows that this is V8 compiled code and the browser's own
  capped performance-entry buffers, not app objects.

Data that could grow is bounded: notifications keep only the newest entry per announcement,
and records exist only for attempts the user made.

### Validation of untrusted data

TypeScript types describe what data _should_ look like; Zod (`zod/mini`, about 7 kB) checks
what actually arrives, at the two places data enters the app:

- **Service responses** (`shared/api/schemas.ts`, `validated-service.ts`). The provider wraps
  the service, so every caller gets checked data. A malformed response becomes a request
  failure with code `INVALID_RESPONSE`, never an outcome: after `publish` that means
  "outcome unknown, keep checking", the only safe reading. A history with one bad entry is
  rejected whole, because dropping the entry could make a real attempt look unrecorded. A
  compile-time check keeps each schema and its contract type assignable both ways.
- **Session storage** (persist `merge` in both stores). It may come from an older version,
  a manual edit or an extension. Anything invalid is discarded; the service history then
  restores every attempt the service knows about.

### Why there is no Web Worker

A worker helps when the main thread has long, CPU-bound work. Measured in Chromium, the
work per polling round is tiny, and moving it to a worker would cost far more than it saves:

| Announcements | Deriving phases on the main thread | Round trip to a worker (copy only) |
| ------------- | ---------------------------------- | ---------------------------------- |
| 3             | 0.004 ms                           | 0.15 ms                            |
| 1,000         | 0.21 ms                            | 5.7 ms                             |

Other reasons: the copy (structured clone) runs on the main thread too, so it would not even
free the main thread; the store and React must stay on the main thread anyway; the mock
service keeps its records in `sessionStorage`, which workers cannot access; and polling
already pauses in hidden tabs, so background timer throttling does not matter. A worker
would become worthwhile for heavy client-side work such as parsing very large histories,
search indexing or diffing large documents.

## Assumptions

- **One tab, one session.** Persistence uses `sessionStorage`, matching the mock's scope.
  Cross-tab and cross-device behavior is out of scope, as the task states.
- **Polling is acceptable.** The mock never pushes updates, and progress depends only on
  elapsed time, so a timer with backoff is enough.
- **Pausing publication while history is unknown** is better than risking a duplicate. It
  only lasts until `listOperations()` succeeds, which normally takes about 100 ms.
- **Rejected attempts stay final.** "Start a new attempt" always creates a new ID. Earlier
  attempts stay listed under _Earlier attempts_.
- **An ID the service does not know is safe to resend.** The mock records an operation
  synchronously when `publish` is called. If the ID is missing, the request never reached it.
- **Errors other than the documented codes** (e.g. a `TypeError`) are treated like a
  communication failure: shown as unknown, with a safe resend.
- **UI text is in English**, like the assignment.

## Known limitations and what I would do next

- **Fixed polling interval.** A real backend would ideally push updates (WebSocket or SSE),
  or return a `Retry-After` hint that I would respect.
- **The PWA caches only the app shell.** Offline publishing is out of scope. The service
  lives in session storage, so there is nothing to sync.
- **Simulation controls ship in the production build** so reviewers can use them in
  `pnpm preview`. In a real product they would sit behind `import.meta.env.DEV` or a flag.
- **No i18n or theming.** The task asks for a clear interface, not elaborate design.
- **Integration tests use fixed time windows** with fake timers. They are deterministic, but
  coupled to the mock's documented durations.
- **An operation ID the service holds for another announcement** (only possible through
  hand-edited storage or a UUID collision) is not resolved: its reads are rejected as
  invalid and a resend fails with `OPERATION_ID_CONFLICT`, so that announcement stays
  "Outcome unknown". A real product would show it as a conflict and allow a new attempt.
