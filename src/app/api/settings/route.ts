import { NextResponse, type NextRequest } from "next/server";
import { ApiError, toErrorResponse } from "@/lib/api";
import { parseProjectKey } from "@/lib/digest";
import { writeSettings } from "@/lib/settings";

/** Saves the project key in this browser. */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as { projectKey?: unknown } | null;
    if (!body || typeof body !== "object") {
      throw new ApiError(400, "The request body must be a JSON object.");
    }

    const key = typeof body.projectKey === "string" ? parseProjectKey(body.projectKey) : null;
    if (!key) throw new ApiError(400, "Enter a project key such as ABC.");

    await writeSettings({ projectKey: key });
    return NextResponse.json({ projectKey: key });
  } catch (error) {
    return toErrorResponse(error);
  }
}
