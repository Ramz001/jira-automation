import { cookies } from "next/headers";
import { getEnv } from "./env";
import { seal, unseal } from "./seal";

const COOKIE_NAME = "jira_session";
export const OAUTH_STATE_COOKIE = "jira_oauth_state";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const REFRESH_MARGIN_MS = 60_000;
const MAX_COOKIE_LENGTH = 3800;

let pendingRefresh: Promise<Session> | null = null;

export type JiraSite = { id: string; url: string; name: string };

export type Session = {
  accessToken: string;
  refreshToken: string;
  /** Epoch milliseconds at which the access token expires. */
  expiresAt: number;
  sites: JiraSite[];
  /** Cloud id of the project Jira. Null until the user picks one. */
  siteId: string | null;
};

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
};

/**
 * Reads the session cookie without touching tokens.
 * Safe to call from server components.
 * @returns The session, or null when there is no valid cookie.
 */
export async function readSession(): Promise<Session | null> {
  const raw = (await cookies()).get(COOKIE_NAME)?.value;
  if (!raw) return null;

  const json = unseal(raw, getEnv().sessionSecret);
  if (!json) return null;

  try {
    return JSON.parse(json) as Session;
  } catch {
    return null;
  }
}

/**
 * Stores the session in an encrypted, http-only cookie.
 * Route handlers and server actions only; server components cannot write cookies.
 * @param session Session to persist.
 */
export async function writeSession(session: Session): Promise<void> {
  const value = seal(JSON.stringify(session), getEnv().sessionSecret);
  // shortcut: one cookie must stay below 4 KB; a second Atlassian account would need splitting.
  if (value.length > MAX_COOKIE_LENGTH) {
    throw new Error("Session cookie is too large. Connect fewer Jira sites.");
  }

  (await cookies()).set(COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

/** Deletes the session cookie. */
export async function clearSession(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}

async function requestToken(body: Record<string, string>): Promise<TokenResponse> {
  const { atlassianClientId, atlassianClientSecret } = getEnv();

  const response = await fetch("https://auth.atlassian.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      ...body,
      client_id: atlassianClientId,
      client_secret: atlassianClientSecret,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });

  const data = (await response.json().catch(() => ({}))) as TokenResponse;

  if (!response.ok || !data.access_token) {
    const reason = data.error_description ?? data.error ?? "no details";
    throw new Error(`Atlassian token request failed (${response.status}): ${reason}`);
  }
  return data;
}

/**
 * Exchanges an authorization code for tokens.
 * @param code Code returned by the Atlassian callback.
 * @param redirectUri Redirect URI registered for the app.
 * @returns The token response.
 */
export async function exchangeCode(code: string, redirectUri: string): Promise<TokenResponse> {
  return requestToken({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
}

/**
 * Builds a session from a token response.
 * @param tokens Token response from Atlassian.
 * @param sites Jira sites the account can reach.
 * @returns A session ready to persist.
 */
export function createSession(tokens: TokenResponse, sites: JiraSite[]): Session {
  return {
    accessToken: tokens.access_token ?? "",
    refreshToken: tokens.refresh_token ?? "",
    expiresAt: Date.now() + (tokens.expires_in ?? 3600) * 1000,
    sites,
    siteId: sites.length === 1 ? sites[0].id : null,
  };
}

/**
 * Lists the Jira sites the access token can open.
 * @param accessToken Access token from the code exchange.
 * @returns Sites with cloud id, display name, and base URL.
 */
export async function listSites(accessToken: string): Promise<JiraSite[]> {
  const response = await fetch("https://api.atlassian.com/oauth/token/accessible-resources", {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new Error(`Atlassian site lookup failed (${response.status}). Check the app scopes.`);
  }

  const body = (await response.json()) as unknown;
  if (!Array.isArray(body)) {
    throw new Error("Atlassian site lookup returned an unexpected response.");
  }

  const sites: JiraSite[] = [];
  for (const site of body as { id?: string; url?: string; name?: string }[]) {
    if (!site.id) continue;
    sites.push({ id: site.id, url: site.url ?? "", name: site.name ?? site.id });
  }
  return sites;
}

/**
 * Exchanges the refresh token for a new access token.
 * @param session Current session.
 * @returns The updated session.
 */
export async function refreshSession(session: Session): Promise<Session> {
  if (!session.refreshToken) {
    throw new Error("Session has no refresh token. Connect Jira again.");
  }

  const tokens = await requestToken({
    grant_type: "refresh_token",
    refresh_token: session.refreshToken,
  });

  return {
    ...session,
    accessToken: tokens.access_token ?? "",
    refreshToken: tokens.refresh_token ?? session.refreshToken,
    expiresAt: Date.now() + (tokens.expires_in ?? 3600) * 1000,
  };
}

/**
 * Reads the session and refreshes the access token when it is close to expiry.
 * Route handlers only, because the refresh rewrites the cookie.
 * @returns The session, or null when the user is not connected.
 */
export async function getSession(): Promise<Session | null> {
  const session = await readSession();
  if (!session) return null;
  if (session.expiresAt - Date.now() > REFRESH_MARGIN_MS) return session;

  // Atlassian rotates the refresh token, so parallel requests must share one refresh.
  pendingRefresh ??= refreshSession(session).finally(() => {
    pendingRefresh = null;
  });

  const refreshed = await pendingRefresh;
  await writeSession(refreshed);
  return refreshed;
}

/**
 * Returns the selected project site, or the first site as a fallback.
 * @param session Current session.
 * @returns The active site, or null when the session has no sites.
 */
export function activeSite(session: Session): JiraSite | null {
  return session.sites.find((site) => site.id === session.siteId) ?? session.sites[0] ?? null;
}
