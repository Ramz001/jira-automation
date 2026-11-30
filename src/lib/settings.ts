import { cookies } from "next/headers";
import { getEnv } from "./env";
import { packSession, unpackSession } from "./session-codec";

const COOKIE_NAME = "jira_settings";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export type Settings = { projectKey?: string };

/**
 * Reads the saved settings for this browser.
 * @returns The settings, or an empty object when nothing is saved.
 */
export async function readSettings(): Promise<Settings> {
  const raw = (await cookies()).get(COOKIE_NAME)?.value;
  if (!raw) return {};
  return unpackSession<Settings>(raw, getEnv().sessionSecret) ?? {};
}

/**
 * Saves the settings for a year. Kept out of the session cookie so signing out keeps them.
 * Replaces the stored values, so merge with {@link readSettings} before adding a second field.
 * @param settings Values to store.
 */
export async function writeSettings(settings: Settings): Promise<void> {
  const value = packSession(settings, getEnv().sessionSecret);
  (await cookies()).set(COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

/**
 * Project key saved in the browser, falling back to the environment.
 * @returns The key, or null when neither is set.
 */
export async function projectKeyFromSettings(): Promise<string | null> {
  const { projectKey } = await readSettings();
  if (projectKey) return projectKey;

  const fromEnv = process.env.JIRA_PROJECT_KEY?.trim().toUpperCase();
  return fromEnv ? fromEnv : null;
}
