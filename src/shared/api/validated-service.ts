import type * as z from "zod/mini";

import type { IAnnouncementService, PublicationOperation } from "./mocks";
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
    readonly issues: readonly (z.core.$ZodIssue | string)[],
  ) {
    super(`The service returned an invalid response to ${method}.`);
    this.name = "InvalidResponseError";
    // The user sees a generic message; developers need to know which field was wrong.
    console.warn(this.message, issues);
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

/** A valid answer about a different operation is just as unusable as a malformed one. */
const forOperation =
  (method: string, operationId: string, announcementId?: string) =>
  <T extends PublicationOperation | null>(operation: T): T => {
    if (
      operation &&
      (operation.operationId !== operationId ||
        (announcementId !== undefined && operation.announcementId !== announcementId))
    ) {
      throw new InvalidResponseError(method, [
        `Expected operation ${operationId}${announcementId ? ` for ${announcementId}` : ""}, ` +
          `got ${operation.operationId} for ${operation.announcementId}.`,
      ]);
    }
    return operation;
  };

/**
 * Wraps a service so every response is validated before the app sees it. A malformed
 * response becomes a request *failure*, never an outcome: for `publish` that means
 * "outcome unknown, keep checking", which is the only safe reading.
 */
export const withResponseValidation = (service: IAnnouncementService): IAnnouncementService => ({
  getAnnouncements: () => service.getAnnouncements().then(checkAnnouncements),
  listOperations: () => service.listOperations().then(checkHistory),
  publish: (announcementId, operationId) =>
    service
      .publish(announcementId, operationId)
      .then(checkPublish)
      .then(forOperation("publish", operationId, announcementId)),
  getStatus: (operationId) =>
    service.getStatus(operationId).then(checkStatus).then(forOperation("getStatus", operationId)),
  setScenario: (scenario) => {
    service.setScenario(scenario);
  },
  getScenario: () => service.getScenario(),
  reset: () => {
    service.reset();
  },
});
