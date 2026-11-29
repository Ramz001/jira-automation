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
