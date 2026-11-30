import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { appOrigin, getEnv } from "@/lib/env";
import {
  OAUTH_STATE_COOKIE,
  createSession,
  exchangeCode,
  listSites,
  writeSession,
} from "@/lib/session";

function fail(message: string) {
  return NextResponse.redirect(`${appOrigin()}/?error=${encodeURIComponent(message)}`);
}

/** Handles the Atlassian redirect, stores the session, and returns to the app. */
export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  const jar = await cookies();
  const expectedState = jar.get(OAUTH_STATE_COOKIE)?.value;
  jar.delete(OAUTH_STATE_COOKIE);

  const error = params.get("error_description") ?? params.get("error");
  if (error) return fail(error);

  const code = params.get("code");
  const state = params.get("state");
  if (!code || !state || !expectedState || state !== expectedState) {
    return fail("The authorisation response was invalid. Connect again.");
  }

  try {
    const env = getEnv();
    const tokens = await exchangeCode(code, env.atlassianRedirectUri);
    const sites = await listSites(tokens.access_token ?? "");
    if (sites.length === 0) {
      return fail("This Atlassian account cannot open any Jira site.");
    }

    await writeSession(createSession(tokens, sites));
    return NextResponse.redirect(`${appOrigin()}/`);
  } catch (cause) {
    return fail(cause instanceof Error ? cause.message : "Unknown authorisation error.");
  }
}
