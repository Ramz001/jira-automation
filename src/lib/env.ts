export type Env = {
  openrouterApiKey: string;
  atlassianClientId: string;
  atlassianClientSecret: string;
  atlassianRedirectUri: string;
  sessionSecret: string;
};

let cached: Env | null = null;

function need(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Copy .env.example to .env.local and set all values.`,
    );
  }
  return value;
}

/**
 * Reads and validates the environment once per process.
 * @returns The validated environment values.
 * @throws When a required variable is absent.
 */
export function getEnv(): Env {
  if (!cached) {
    cached = {
      openrouterApiKey: need("OPENROUTER_API_KEY"),
      atlassianClientId: need("ATLASSIAN_CLIENT_ID"),
      atlassianClientSecret: need("ATLASSIAN_CLIENT_SECRET"),
      atlassianRedirectUri: need("ATLASSIAN_REDIRECT_URI"),
      sessionSecret: need("SESSION_SECRET"),
    };
  }
  return cached;
}

/**
 * Origin used for browser redirects.
 * Requests that arrive on a container or proxy address would otherwise bounce the
 * browser back to that address, so the configured origin wins.
 * @returns The origin from `APP_URL`, or from the OAuth callback URL.
 */
export function appOrigin(): string {
  const configured = process.env.APP_URL?.trim();
  return new URL(configured || getEnv().atlassianRedirectUri).origin;
}
