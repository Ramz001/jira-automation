/** An error with an HTTP status that route handlers can return as JSON. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Turns a Jira rejection into a message a user can act on.
 * @param status Response status from the Jira API.
 * @returns The matching error, or null when the status needs no special message.
 */
export function jiraStatusError(status: number): ApiError | null {
  if (status === 401) return new ApiError(401, "Jira rejected the access token. Connect again.");
  if (status === 403) {
    return new ApiError(403, "Jira denied access to this issue. Check the app permissions.");
  }
  if (status === 404) {
    return new ApiError(404, "Jira could not find this issue. Check the key, or ask for access.");
  }
  return null;
}
