import { NextResponse, type NextRequest } from "next/server";
import { ApiError, requireSession, toErrorResponse } from "@/lib/api";
import { isIssueKey, loadIssue, type IssueContext } from "@/lib/jira";
import { generateWorklog, type WorklogMode } from "@/lib/openrouter";

const MAX_NOTES_LENGTH = 4000;

type GenerateBody = {
  notes?: unknown;
  mode?: unknown;
  issueKey?: unknown;
  site?: unknown;
};

function readMode(value: unknown): WorklogMode {
  if (value === "completed" || value === "in_progress") return value;
  throw new ApiError(400, 'Choose mode "completed" or "in_progress".');
}

/** Generates one short worklog comment from notes and optional issue context. */
export async function POST(request: NextRequest) {
  try {
    const body = await readBody(request);
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";
    if (!notes) throw new ApiError(400, "Add a few notes about the work first.");
    if (notes.length > MAX_NOTES_LENGTH) {
      throw new ApiError(400, `Notes are longer than ${MAX_NOTES_LENGTH} characters. Shorten them.`);
    }

    const mode = readMode(body.mode);
    const site = typeof body.site === "string" ? body.site : null;
    const issueKey = readIssueKey(body.issueKey);

    const { session, cloudId } = await requireSession(site);
    let issue: IssueContext | null = null;
    if (issueKey) {
      issue = await loadIssue(cloudId, issueKey, session.accessToken);
    }

    const text = await generateWorklog({ notes, mode, issue });
    return NextResponse.json({ text });
  } catch (error) {
    return toErrorResponse(error);
  }
}

async function readBody(request: NextRequest): Promise<GenerateBody> {
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    throw new ApiError(400, "The request body must be JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ApiError(400, "The request body must be a JSON object.");
  }
  return parsed as GenerateBody;
}

function readIssueKey(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const key = value.trim().toUpperCase();
  if (!isIssueKey(key)) throw new ApiError(400, "Enter an issue key such as ABC-123.");
  return key;
}
