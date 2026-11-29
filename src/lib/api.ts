import { NextResponse } from "next/server";
import { ApiError } from "./errors";
import { activeSite, getSession, type Session } from "./session";

export { ApiError };

export type SessionContext = { session: Session; cloudId: string };

/**
 * Reads the session, refreshes the access token when needed, and resolves the target site.
 * @param site Optional cloud id chosen by the client.
 * @returns The session and the cloud id to call.
 * @throws {ApiError} When there is no usable session or the site is unknown.
 */
export async function requireSession(site?: string | null): Promise<SessionContext> {
  let session: Session | null;
  try {
    session = await getSession();
  } catch {
    throw new ApiError(401, "The Jira session expired. Connect again.");
  }

  if (!session) throw new ApiError(401, "Connect Jira first.");

  if (site) {
    const match = session.sites.find((candidate) => candidate.id === site);
    if (!match) throw new ApiError(400, "Unknown Jira site.");
    return { session, cloudId: match.id };
  }

  const selected = activeSite(session);
  if (!selected) throw new ApiError(409, "No Jira site is available. Connect again.");
  return { session, cloudId: selected.id };
}

/**
 * Converts a thrown value into a JSON error response.
 * @param error Thrown value.
 * @returns A response with an `error` message and the matching status.
 */
export function toErrorResponse(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  const message = error instanceof Error ? error.message : "Unexpected error.";
  return NextResponse.json({ error: message }, { status: 500 });
}
