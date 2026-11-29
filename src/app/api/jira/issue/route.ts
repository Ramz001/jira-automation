import { NextResponse, type NextRequest } from "next/server";
import { ApiError, requireSession, toErrorResponse } from "@/lib/api";
import { isIssueKey, loadIssue } from "@/lib/jira";

/** Loads one issue from the project Jira for use as model context. */
export async function GET(request: NextRequest) {
  try {
    const params = new URL(request.url).searchParams;
    const key = (params.get("key") ?? "").trim().toUpperCase();
    if (!isIssueKey(key)) {
      throw new ApiError(400, "Enter an issue key such as ABC-123.");
    }

    const { session, cloudId } = await requireSession(params.get("site"));
    const issue = await loadIssue(cloudId, key, session.accessToken);
    return NextResponse.json(issue);
  } catch (error) {
    return toErrorResponse(error);
  }
}
