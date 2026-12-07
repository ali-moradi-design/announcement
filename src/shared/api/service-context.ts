import { createContext, useContext } from "react";

import type { IAnnouncementService } from "./mocks";

export const AnnouncementServiceContext = createContext<IAnnouncementService | null>(null);

/**
 * The service client is injected through context so the app uses one shared
 * instance and tests can render the same tree against a fresh mock.
 */
export const useAnnouncementService = (): IAnnouncementService => {
  const service = useContext(AnnouncementServiceContext);
  if (!service) {
    throw new Error("useAnnouncementService must be used inside <AnnouncementServiceProvider>.");
  }
  return service;
};
