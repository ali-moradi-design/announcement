import { type ReactNode, useMemo } from "react";

import type { IAnnouncementService } from "./mocks";
import { AnnouncementServiceContext } from "./service-context";
import { withResponseValidation } from "./validated-service";

interface IAnnouncementServiceProviderProps {
  service: IAnnouncementService;
  children: ReactNode;
}

/** Provides the service to the tree. Every response it returns is validated first. */
export const AnnouncementServiceProvider = ({
  service,
  children,
}: IAnnouncementServiceProviderProps) => {
  const validated = useMemo(() => withResponseValidation(service), [service]);
  return <AnnouncementServiceContext value={validated}>{children}</AnnouncementServiceContext>;
};
