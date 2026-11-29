import { adfToText } from "./adf";
import { ApiError, describeJiraError, jiraStatusError } from "./errors";

export { adfToText, isIssueKey } from "./adf";

const API_ROOT = "https://api.atlassian.com/ex/jira";
const WORKLOG_LIMIT = 20;
const SEARCH_LIMIT = 100;
const MAX_SEARCH_PAGES = 3;
const SEARCH_FIELDS = ["summary", "status", "issuetype", "parent"];

type RawIssue = {
  key: string;
  fields?: {
    summary?: string;
    description?: unknown;
    status?: { name?: string; statusCategory?: { key?: string } };
    issuetype?: { name?: string };
  };
};

type WorklogPage = {
  total?: number;
  worklogs?: {
    started?: string;
    timeSpent?: string;
    comment?: unknown;
  }[];
};

export type IssueContext = {
  key: string;
  summary: string;
  issueType: string;
  status: string;
  statusCategory: string;
  description: string;
  worklogs: { started: string; timeSpent: string; text: string }[];
};

function collapse(text: string): string {
  return text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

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

/** Jira returns worklogs oldest first, so a full first page means the newest entries sit on the last page. */
async function loadLatestWorklogs(
  cloudId: string,
  issuePath: string,
  accessToken: string,
  firstPage: WorklogPage,
): Promise<NonNullable<WorklogPage["worklogs"]>> {
  const total = firstPage.total ?? 0;
  const received = firstPage.worklogs?.length ?? 0;
  if (total <= received) return firstPage.worklogs ?? [];

  const startAt = Math.max(0, total - WORKLOG_LIMIT);
  const lastPage = await jiraFetch<WorklogPage>(
    cloudId,
    `${issuePath}/worklog?startAt=${startAt}&maxResults=${WORKLOG_LIMIT}`,
    accessToken,
  );
  return lastPage.worklogs ?? [];
}

/**
 * Loads the issue fields and recent worklogs that give the model context.
 * @param cloudId Cloud id of the project Jira.
 * @param issueKey Issue key such as `ABC-123`.
 * @param accessToken Bearer token for the connected account.
 * @returns The issue context.
 */
export async function loadIssue(
  cloudId: string,
  issueKey: string,
  accessToken: string,
): Promise<IssueContext> {
  const path = `/issue/${encodeURIComponent(issueKey)}`;
  const [issue, firstPage] = await Promise.all([
    jiraFetch<RawIssue>(
      cloudId,
      `${path}?fields=summary,status,issuetype,description`,
      accessToken,
    ),
    jiraFetch<WorklogPage>(cloudId, `${path}/worklog?maxResults=${WORKLOG_LIMIT}`, accessToken),
  ]);

  const logs = await loadLatestWorklogs(cloudId, path, accessToken, firstPage);

  return {
    key: issue.key,
    summary: issue.fields?.summary ?? "",
    issueType: issue.fields?.issuetype?.name ?? "",
    status: issue.fields?.status?.name ?? "",
    statusCategory: issue.fields?.status?.statusCategory?.key ?? "indeterminate",
    description: collapse(adfToText(issue.fields?.description)),
    worklogs: logs
      .slice()
      .reverse()
      .map((log) => ({
        started: log.started ?? "",
        timeSpent: log.timeSpent ?? "",
        text: collapse(adfToText(log.comment)),
      })),
  };
}
