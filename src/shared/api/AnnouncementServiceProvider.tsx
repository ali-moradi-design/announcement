import type { ReactNode } from "react";

import type { IAnnouncementService } from "./mocks";
import { AnnouncementServiceContext } from "./service-context";

interface IAnnouncementServiceProviderProps {
  service: IAnnouncementService;
  children: ReactNode;
}

export const AnnouncementServiceProvider = ({
  service,
  children,
}: IAnnouncementServiceProviderProps) => (
  <AnnouncementServiceContext value={service}>{children}</AnnouncementServiceContext>
);
