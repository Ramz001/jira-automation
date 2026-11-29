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
    return new ApiError(
      404,
      "Jira returned not found. Check the issue key, the project key, and your access.",
    );
  }
  return null;
}

/**
 * Pulls the usable sentence out of a Jira error body.
 * @param detail Raw response text.
 * @returns The Jira message, or the text cut short.
 */
export function describeJiraError(detail: string): string {
  try {
    const parsed = JSON.parse(detail) as { errorMessages?: unknown; errors?: unknown };
    if (Array.isArray(parsed.errorMessages) && parsed.errorMessages.length > 0) {
      return parsed.errorMessages.join(" ");
    }
    if (parsed.errors && typeof parsed.errors === "object") {
      const messages = Object.values(parsed.errors as Record<string, string>);
      if (messages.length > 0) return messages.join(" ");
    }
  } catch {
    // Not JSON, so fall through to the raw text.
  }
  return detail.slice(0, 200);
}
