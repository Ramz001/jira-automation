export type Bucket = "devDone" | "movedInProgress" | "inProgress";

export type ExtraId =
  | "clientCall"
  | "teamCall"
  | "devSync"
  | "techCall"
  | "codeReview"
  | "release"
  | "docs";

export type Extra = { id: ExtraId; label: string; text: string };

/** Activities that are not Jira issues but still belong in a work log text. */
export const EXTRAS: Extra[] = [
  {
    id: "clientCall",
    label: "Client call",
    text: "Client call with the CEO and CTO, business and feature showcase (30-90 min)",
  },
  { id: "teamCall", label: "Team call", text: "Team call, task alignment (30-75 min)" },
  {
    id: "devSync",
    label: "Developer sync",
    text: "Developer sync on the feature dependency (30-60 min)",
  },
  { id: "techCall", label: "CTO technical call", text: "Technical call with the CTO (1 h)" },
  { id: "codeReview", label: "Code review", text: "Code review for the team" },
  { id: "release", label: "Release", text: "Release and deployment checks" },
  { id: "docs", label: "Documentation", text: "Documentation updates" },
];

export type IssueRef = {
  key: string;
  summary: string;
  issueType: string;
  status: string;
  parent?: { key: string; summary: string };
};

export type DigestQuery = {
  projectKey: string;
  scope: string;
  statuses: string[];
  bucket: Bucket;
  date: string;
};

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9_]{1,9}$/;

/**
 * Validates and normalises a Jira project key.
 * @param value Candidate key such as `ABC`.
 * @returns The upper case key, or null when the shape is wrong.
 */
export function parseProjectKey(value: string): string | null {
  const key = value.trim().toUpperCase();
  return PROJECT_KEY_PATTERN.test(key) ? key : null;
}

/**
 * Validates a `YYYY-MM-DD` date.
 * @param value Candidate date.
 * @returns The date, or null when it is not a real calendar day.
 */
export function parseDate(value: string): string | null {
  const text = value.trim();
  const match = DATE_PATTERN.exec(text);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const at = new Date(Date.UTC(year, month - 1, day));

  const real =
    at.getUTCFullYear() === year && at.getUTCMonth() === month - 1 && at.getUTCDate() === day;
  return real ? text : null;
}

/**
 * Adds one calendar day.
 * @param value Date in `YYYY-MM-DD`.
 * @returns The next day, rolling over months and years.
 */
export function nextDay(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

/**
 * Subtracts one calendar day.
 * @param value Date in `YYYY-MM-DD`.
 * @returns The previous day, rolling over months and years.
 */
export function previousDay(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
}

/**
 * Weekday of a date, where Monday is 1 and Sunday is 7.
 * @param value Date in `YYYY-MM-DD`.
 * @returns The ISO weekday number.
 */
export function weekday(value: string): number {
  const [year, month, day] = value.split("-").map(Number);
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return dayOfWeek === 0 ? 7 : dayOfWeek;
}

/**
 * Extras that start switched on for a date. The client call runs Monday to Thursday; the team
 * call and the developer sync run every work day.
 * @param date Date in `YYYY-MM-DD`.
 * @returns The ids that default to on.
 */
export function defaultExtras(date: string): ExtraId[] {
  const day = weekday(date);
  if (day > 5) return [];
  return day === 5 ? ["teamCall", "devSync"] : ["clientCall", "teamCall", "devSync"];
}

/**
 * Keeps a value safe inside JQL double quotes.
 * @param value Raw text such as a status name.
 * @returns The quoted value.
 */
function quote(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/**
 * Builds the JQL for one bucket of the digest.
 * @param query Project, scope, bucket statuses, and the day to report.
 * @returns A JQL string ordered newest first.
 * @throws When the bucket has no statuses configured.
 */
export function buildDigestJql(query: DigestQuery): string {
  const statuses = query.statuses.map((status) => status.trim()).filter(Boolean);
  if (statuses.length === 0) {
    throw new Error("No status names are configured for this bucket.");
  }

  const quoted = statuses.map(quote);
  const window = `DURING (${quote(query.date)}, ${quote(nextDay(query.date))})`;
  const moved = quoted.map((status) => `status CHANGED TO ${status} ${window}`);

  const condition =
    query.bucket === "inProgress"
      ? `status WAS IN (${quoted.join(", ")}) ${window}`
      : `(${moved.join(" OR ")})`;

  const filters = [`project = ${quote(query.projectKey)}`];
  if (query.scope.trim()) filters.push(query.scope.trim());
  filters.push(condition);

  return `${filters.join(" AND ")} ORDER BY updated DESC`;
}

/**
 * Drops issues that already belong to another bucket.
 * @param issues Issues to filter.
 * @param exclude Keys to leave out.
 * @returns The issues that carry none of those keys.
 */
export function withoutKeys(issues: IssueRef[], exclude: Set<string>): IssueRef[] {
  return issues.filter((issue) => !exclude.has(issue.key));
}

/**
 * Keeps each issue in one bucket only, in order of importance: dev done, then moved to in
 * progress, then in progress. An issue that passed through in progress on its way to done is
 * reported as done.
 * @param buckets Issues found for the day.
 * @returns The same buckets with the duplicates removed.
 */
export function dedupeBuckets(buckets: Record<Bucket, IssueRef[]>): Record<Bucket, IssueRef[]> {
  const done = new Set(buckets.devDone.map((issue) => issue.key));
  const moved = withoutKeys(buckets.movedInProgress, done);
  const seen = new Set([...done, ...moved.map((issue) => issue.key)]);
  return {
    devDone: buckets.devDone,
    movedInProgress: moved,
    inProgress: withoutKeys(buckets.inProgress, seen),
  };
}

/**
 * Maps one search row to the small shape the digest needs.
 * @param row Row from `/rest/api/3/search/jql`.
 * @returns The issue reference, or null when the row has no key.
 */
export function toIssueRef(row: unknown): IssueRef | null {
  if (!row || typeof row !== "object") return null;

  const issue = row as {
    key?: string;
    fields?: {
      summary?: string;
      status?: { name?: string };
      issuetype?: { name?: string };
      parent?: { key?: string; fields?: { summary?: string } };
    };
  };
  if (!issue.key) return null;

  const parentKey = issue.fields?.parent?.key;
  const ref: IssueRef = {
    key: issue.key,
    summary: issue.fields?.summary ?? "",
    issueType: issue.fields?.issuetype?.name ?? "",
    status: issue.fields?.status?.name ?? "",
  };
  if (parentKey) {
    ref.parent = { key: parentKey, summary: issue.fields?.parent?.fields?.summary ?? "" };
  }
  return ref;
}
