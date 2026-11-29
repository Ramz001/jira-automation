import { getEnv } from "./env";
import type { Bucket, IssueRef } from "./digest";

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL = "deepseek/deepseek-v4.1-flash-1017";

export type DigestRequest = {
  date: string;
  buckets: Record<Bucket, IssueRef[]>;
  extras: string[];
};

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** Removes markdown noise so the result can be pasted as a worklog comment. */
// shortcut: sentence count is prompt-enforced only; add a retry if a long entry becomes common.
function normalise(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, "")
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["“]|["”]$/g, "")
    .trim();
}

const DIGEST_PROMPT = [
  "You write one short daily work log entry in English from a list of Jira facts.",
  "Keep it professional and concise: 2 to 3 sentences, no filler words, no restating the date.",
  "Name the issue keys, say what moved to testing and what is still in progress, and include any activity given with its duration.",
  "Use only the facts given. Do not invent work, issues, or durations.",
].join(" ");

const BUCKET_LABELS: Record<Bucket, string> = {
  devDone: "Moved to dev done",
  movedInProgress: "Moved to in progress",
  inProgress: "Still in progress",
};

/**
 * Asks the model for one daily work log entry.
 * @param request Date, the three issue buckets, and the chosen activities.
 * @returns Plain text of 2 or 3 sentences.
 */
export async function generateDigest(request: DigestRequest): Promise<string> {
  const lines = [`Date: ${request.date}`];

  for (const bucket of ["devDone", "movedInProgress", "inProgress"] as const) {
    const issues = request.buckets[bucket];
    lines.push(`${BUCKET_LABELS[bucket]}: ${issues.length === 0 ? "none" : ""}`);
    for (const issue of issues.slice(0, 15)) {
      const parent = issue.parent ? ` (subtask of ${issue.parent.key})` : "";
      lines.push(`- ${issue.key} ${clip(issue.summary, 160)}${parent}`);
    }
    if (issues.length > 15) lines.push(`- and ${issues.length - 15} more`);
  }

  lines.push(`Other activities: ${request.extras.length === 0 ? "none" : request.extras.join("; ")}`);

  return callModel(DIGEST_PROMPT, lines.join("\n"), 200);
}

/**
 * Sends one prompt to the model and returns the cleaned text.
 * @param system System prompt.
 * @param user User prompt.
 * @param maxTokens Output budget.
 * @returns Plain text with markdown noise removed.
 */
async function callModel(system: string, user: string, maxTokens: number): Promise<string> {
  const { openrouterApiKey } = getEnv();
  const model = process.env.OPENROUTER_MODEL?.trim() || DEFAULT_MODEL;

  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${openrouterApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      temperature: 0.4,
      max_tokens: maxTokens,
      reasoning: { enabled: false },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(45_000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `OpenRouter request failed (${response.status}). Check OPENROUTER_API_KEY and OPENROUTER_MODEL.${detail ? ` ${detail.slice(0, 200)}` : ""}`,
    );
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string | null } }[];
    error?: { message?: string };
  };

  const text = normalise(data.choices?.[0]?.message?.content ?? "");
  if (!text) throw new Error(data.error?.message ?? "OpenRouter returned no text.");
  return text;
}
