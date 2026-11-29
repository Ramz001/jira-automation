import { ApiError, describeJiraError, jiraStatusError } from "./errors";

const API_ROOT = "https://api.atlassian.com/ex/jira";
const SEARCH_LIMIT = 100;
const MAX_SEARCH_PAGES = 3;
const SEARCH_FIELDS = ["summary", "status", "issuetype", "parent"];

/**
 * Calls the Jira Cloud REST API for one site.
 * @param cloudId Cloud id from the Atlassian accessible-resources response.
 * @param path Path below `/rest/api/3`.
 * @param accessToken Bearer token for the connected account.
 * @param init Optional method and JSON body.
 * @returns The parsed JSON body.
 */
async function jiraFetch<T>(
  cloudId: string,
  path: string,
  accessToken: string,
  init: { method?: "GET" | "POST"; body?: unknown } = {},
): Promise<T> {
  const response = await fetch(`${API_ROOT}/${cloudId}/rest/api/3${path}`, {
    method: init.method ?? "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });

  const mapped = jiraStatusError(response.status);
  if (mapped) throw mapped;

  if (!response.ok) {
    const detail = describeJiraError(await response.text().catch(() => ""));
    if (response.status === 400) {
      throw new ApiError(400, `Jira rejected the request. ${detail}`);
    }
    throw new Error(`Jira request failed (${response.status}) for ${path}.${detail ? ` ${detail}` : ""}`);
  }
  return (await response.json()) as T;
}

/**
 * Runs a JQL search and returns the raw rows.
 * @param cloudId Cloud id of the project Jira.
 * @param jql JQL string.
 * @param accessToken Bearer token for the connected account.
 * @returns Up to three pages of issue rows.
 */
export async function searchIssues(
  cloudId: string,
  jql: string,
  accessToken: string,
): Promise<unknown[]> {
  const rows: unknown[] = [];
  let nextPageToken: string | undefined;

  for (let page = 0; page < MAX_SEARCH_PAGES; page += 1) {
    const body: Record<string, unknown> = { jql, maxResults: SEARCH_LIMIT, fields: SEARCH_FIELDS };
    if (nextPageToken) body.nextPageToken = nextPageToken;

    const data = await jiraFetch<{ issues?: unknown[]; nextPageToken?: string; isLast?: boolean }>(
      cloudId,
      "/search/jql",
      accessToken,
      { method: "POST", body },
    );

    if (Array.isArray(data.issues)) rows.push(...data.issues);
    if (data.isLast || !data.nextPageToken) break;
    nextPageToken = data.nextPageToken;
  }

  return rows;
}
