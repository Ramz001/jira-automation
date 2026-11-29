import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getEnv } from "@/lib/env";
import {
  OAUTH_STATE_COOKIE,
  createSession,
  exchangeCode,
  listSites,
  writeSession,
} from "@/lib/session";

function fail(request: NextRequest, message: string) {
  const url = new URL("/", request.url);
  url.searchParams.set("error", message);
  return NextResponse.redirect(url);
}

/** Handles the Atlassian redirect, stores the session, and returns to the app. */
export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  const jar = await cookies();
  const expectedState = jar.get(OAUTH_STATE_COOKIE)?.value;
  jar.delete(OAUTH_STATE_COOKIE);

  const error = params.get("error_description") ?? params.get("error");
  if (error) return fail(request, error);

  const code = params.get("code");
  const state = params.get("state");
  if (!code || !state || !expectedState || state !== expectedState) {
    return fail(request, "The authorisation response was invalid. Connect again.");
  }

  try {
    const env = getEnv();
    const tokens = await exchangeCode(code, env.atlassianRedirectUri);
    const sites = await listSites(tokens.access_token ?? "");
    if (sites.length === 0) {
      return fail(request, "This Atlassian account cannot open any Jira site.");
    }

    await writeSession(createSession(tokens, sites));
    return NextResponse.redirect(new URL("/", request.url));
  } catch (cause) {
    return fail(request, cause instanceof Error ? cause.message : "Unknown authorisation error.");
  }
}
