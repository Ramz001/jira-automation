const ISSUE_KEY_PATTERN = /^[A-Z][A-Z0-9_]*-[0-9]+$/;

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
