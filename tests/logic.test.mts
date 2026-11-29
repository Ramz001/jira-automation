import assert from "node:assert/strict";
import test from "node:test";
import { adfToText, isIssueKey } from "../src/lib/adf.ts";
import { jiraStatusError } from "../src/lib/errors.ts";
import { seal, unseal } from "../src/lib/seal.ts";

test("seal and unseal return the original text", () => {
  const sealed = seal("hello", "secret");
  assert.equal(unseal(sealed, "secret"), "hello");
});

test("unseal rejects a different secret", () => {
  const sealed = seal("hello", "secret");
  assert.equal(unseal(sealed, "other"), null);
});

test("unseal rejects a changed token", () => {
  const sealed = seal("hello", "secret");
  const flipped = sealed[10] === "A" ? "B" : "A";
  const tampered = `${sealed.slice(0, 10)}${flipped}${sealed.slice(11)}`;
  assert.equal(unseal(tampered, "secret"), null);
});

test("adfToText keeps paragraphs, hard breaks, and mentions", () => {
  const doc = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Line one" },
          { type: "hardBreak" },
          { type: "text", text: "Line two" },
        ],
      },
      { type: "paragraph", content: [{ type: "mention", attrs: { text: "Mia" } }] },
    ],
  };

  assert.equal(adfToText(doc), "Line one\nLine two\n@Mia\n");
});

test("adfToText returns an empty string when there is no content", () => {
  assert.equal(adfToText(undefined), "");
  assert.equal(adfToText(null), "");
});

test("isIssueKey accepts Jira keys only", () => {
  assert.equal(isIssueKey("ABC-123"), true);
  assert.equal(isIssueKey("abc-1"), true);
  assert.equal(isIssueKey("ABC"), false);
  assert.equal(isIssueKey("ABC-"), false);
  assert.equal(isIssueKey("ABC 123"), false);
});

test("jiraStatusError keeps the status and gives a clear message", () => {
  for (const status of [401, 403, 404]) {
    const error = jiraStatusError(status);
    assert.equal(error?.status, status);
    assert.match(error?.message ?? "", /Jira /);
  }
});

test("jiraStatusError leaves other statuses alone", () => {
  assert.equal(jiraStatusError(200), null);
  assert.equal(jiraStatusError(500), null);
});
