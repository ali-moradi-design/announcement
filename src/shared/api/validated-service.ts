import type * as z from "zod/mini";

import type { IAnnouncementService } from "./mocks";
import {
  announcementListSchema,
  operationListSchema,
  operationSchema,
  statusSchema,
} from "./schemas";

/** The service answered, but not in the agreed shape. */
export class InvalidResponseError extends Error {
  readonly code = "INVALID_RESPONSE";

  constructor(
    readonly method: string,
    readonly issues: readonly z.core.$ZodIssue[],
  ) {
    super(`The service returned an invalid response to ${method}.`);
    this.name = "InvalidResponseError";
  }
}

const check =
  <T>(method: string, schema: z.ZodMiniType<T>) =>
  (value: unknown): T => {
    const result = schema.safeParse(value);
    if (!result.success) throw new InvalidResponseError(method, result.error.issues);
    return result.data;
  };

const checkAnnouncements = check("getAnnouncements", announcementListSchema);
const checkHistory = check("listOperations", operationListSchema);
const checkPublish = check("publish", operationSchema);
const checkStatus = check("getStatus", statusSchema);

/**
 * Wraps a service so every response is validated before the app sees it. A malformed
 * response becomes a request *failure*, never an outcome: for `publish` that means
 * "outcome unknown, keep checking", which is the only safe reading.
 */
export const withResponseValidation = (service: IAnnouncementService): IAnnouncementService => ({
  getAnnouncements: () => service.getAnnouncements().then(checkAnnouncements),
  listOperations: () => service.listOperations().then(checkHistory),
  publish: (announcementId, operationId) =>
    service.publish(announcementId, operationId).then(checkPublish),
  getStatus: (operationId) => service.getStatus(operationId).then(checkStatus),
  setScenario: (scenario) => {
    service.setScenario(scenario);
  },
  getScenario: () => service.getScenario(),
  reset: () => {
    service.reset();
  },
});
