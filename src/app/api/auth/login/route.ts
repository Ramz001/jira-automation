import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import { OAUTH_STATE_COOKIE } from "@/lib/session";

const AUTHORIZE_URL = "https://auth.atlassian.com/authorize";
const SCOPES = "read:jira-work offline_access";

/** Starts the Atlassian 3LO flow. */
export async function GET() {
  // Reading cookies first marks this route as dynamic, so the build never needs credentials.
  const jar = await cookies();
  const env = getEnv();
  const state = randomBytes(16).toString("base64url");

  jar.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });

  const params = new URLSearchParams({
    audience: "api.atlassian.com",
    client_id: env.atlassianClientId,
    scope: SCOPES,
    redirect_uri: env.atlassianRedirectUri,
    state,
    response_type: "code",
    prompt: "consent",
  });

  // Atlassian expects %20 for the scope separator, not "+".
  const query = params.toString().replace(/\+/g, "%20");
  return NextResponse.redirect(`${AUTHORIZE_URL}?${query}`);
}
