import { NextResponse, type NextRequest } from "next/server";
import { ApiError, requireSession, toErrorResponse } from "@/lib/api";
import {
  EXTRAS,
  buildDigestJql,
  parseDate,
  toIssueRef,
  withoutKeys,
  type Bucket,
  type IssueRef,
} from "@/lib/digest";
import { searchIssues } from "@/lib/jira";
import { generateDigest } from "@/lib/openrouter";
import { projectKeyFromSettings } from "@/lib/settings";

const BUCKETS: Bucket[] = ["devDone", "movedInProgress", "inProgress"];

function statusList(variable: string, fallback: string): string[] {
  return (process.env[variable]?.trim() || fallback)
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function statusesFor(bucket: Bucket): string[] {
  return bucket === "devDone"
    ? statusList("JIRA_DEV_DONE_STATUSES", "AT Test")
    : statusList("JIRA_IN_PROGRESS_STATUSES", "In Progress");
}

function readExtras(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const chosen = new Set(value.filter((item): item is string => typeof item === "string"));
  return EXTRAS.filter((extra) => chosen.has(extra.id)).map((extra) => extra.text);
}

/**
 * Loads one day of Jira activity and the work log text for it.
 * @param request Body with `date` and the chosen `extras`.
 * @returns The three buckets and the generated text.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as {
      date?: unknown;
      extras?: unknown;
      site?: unknown;
    } | null;
    if (!body || typeof body !== "object") {
      throw new ApiError(400, "The request body must be a JSON object.");
    }

    const date = typeof body.date === "string" ? parseDate(body.date) : null;
    if (!date) throw new ApiError(400, "Choose a date such as 2026-11-20.");

    const projectKey = await projectKeyFromSettings();
    if (!projectKey) {
      throw new ApiError(400, "Save the project key first; this browser remembers it.");
    }
    const scope = process.env.JIRA_SCOPE_JQL?.trim() || "assignee = currentUser()";

    const site = typeof body.site === "string" && body.site ? body.site : undefined;
    const { session, cloudId } = await requireSession(site);
    const rows = await Promise.all(
      BUCKETS.map((bucket) =>
        searchIssues(
          cloudId,
          buildDigestJql({ projectKey, scope, statuses: statusesFor(bucket), bucket, date }),
          session.accessToken,
        ),
      ),
    );

    const buckets = Object.fromEntries(
      BUCKETS.map((bucket, index) => [
        bucket,
        rows[index].map(toIssueRef).filter((ref): ref is IssueRef => ref !== null),
      ]),
    ) as Record<Bucket, IssueRef[]>;

    // An issue that moved to in progress today also matches "still in progress", so list it once.
    buckets.inProgress = withoutKeys(
      buckets.inProgress,
      new Set(buckets.movedInProgress.map((issue) => issue.key)),
    );

    const extras = readExtras(body.extras);
    const text = await generateDigest({ date, buckets, extras });

    return NextResponse.json({ date, buckets, extras, text });
  } catch (error) {
    return toErrorResponse(error);
  }
}
