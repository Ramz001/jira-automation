import { ApiError } from "./errors";

const API_ROOT = "https://api.atlassian.com/ex/jira";
const ISSUE_KEY_PATTERN = /^[A-Z][A-Z0-9_]*-[0-9]+$/;
const WORKLOG_LIMIT = 20;

const BLOCK_NODES = new Set([
  "paragraph",
  "heading",
  "listItem",
  "blockquote",
  "codeBlock",
  "rule",
]);

type AdfNode = {
  type?: string;
  text?: string;
  content?: AdfNode[];
  attrs?: Record<string, unknown>;
};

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

/**
 * Checks an issue key such as `ABC-123`.
 * @param value Candidate key.
 * @returns True when the value has the Jira key shape.
 */
export function isIssueKey(value: string): boolean {
  return ISSUE_KEY_PATTERN.test(value.trim().toUpperCase());
}

/**
 * Flattens an Atlassian Document Format tree into plain text.
 * @param node ADF root or child node.
 * @returns Text with one line per block node.
 */
export function adfToText(node: unknown): string {
  if (!node || typeof node !== "object") return "";

  const current = node as AdfNode;
  if (typeof current.text === "string") return current.text;
  if (current.type === "hardBreak") return "\n";
  if (current.type === "mention") return `@${String(current.attrs?.text ?? "")}`;

  const children = Array.isArray(current.content) ? current.content.map(adfToText).join("") : "";
  return BLOCK_NODES.has(current.type ?? "") ? `${children}\n` : children;
}

function collapse(text: string): string {
  return text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Calls the Jira Cloud REST API for one site.
 * @param cloudId Cloud id from the Atlassian accessible-resources response.
 * @param path Path below `/rest/api/3`.
 * @param accessToken Bearer token for the connected account.
 * @returns The parsed JSON body.
 */
async function jiraFetch<T>(cloudId: string, path: string, accessToken: string): Promise<T> {
  const response = await fetch(`${API_ROOT}/${cloudId}/rest/api/3${path}`, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });

  if (response.status === 401) {
    throw new ApiError(401, "Jira rejected the access token. Connect again.");
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Jira request failed (${response.status}) for ${path}.${detail ? ` ${detail.slice(0, 200)}` : ""}`,
    );
  }
  return (await response.json()) as T;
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
