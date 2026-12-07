import { AnnouncementMockError } from "./mocks";
import { InvalidResponseError } from "./validated-service";

export interface IRequestFailure {
  /** Machine-readable cause, when the service supplied one. */
  code: string;
  /** Short, user-facing explanation. */
  message: string;
}

const MESSAGES: Record<string, string> = {
  RESPONSE_LOST: "The response from the publishing service was lost.",
  STATUS_UNAVAILABLE: "Publication status is temporarily unavailable.",
  UNKNOWN_ANNOUNCEMENT: "The service does not know this announcement.",
  OPERATION_ID_CONFLICT: "This operation ID already belongs to another announcement.",
};

/** Turns any thrown value into a plain, serialisable description. */
export const describeRequestFailure = (error: unknown): IRequestFailure => {
  if (error instanceof AnnouncementMockError) {
    return { code: error.code, message: MESSAGES[error.code] ?? error.message };
  }
  if (error instanceof InvalidResponseError) {
    return {
      code: error.code,
      message: "The publishing service sent a response the workspace could not read.",
    };
  }
  if (error instanceof Error) {
    return { code: error.name, message: error.message };
  }
  return { code: "UNKNOWN", message: "The request failed for an unknown reason." };
};
