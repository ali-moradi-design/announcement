import { useState } from "react";

import { AnnouncementServiceProvider, createAnnouncementMock } from "@/shared/api";

import { WorkspacePage } from "@/pages/workspace";

import { ErrorBoundary } from "./ErrorBoundary";

export const App = () => {
  // One service client for the whole app; its records live in mock-owned session storage.
  const [service] = useState(createAnnouncementMock);
  return (
    <ErrorBoundary>
      <AnnouncementServiceProvider service={service}>
        <WorkspacePage />
      </AnnouncementServiceProvider>
    </ErrorBoundary>
  );
};
