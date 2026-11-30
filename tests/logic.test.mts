import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import {
  buildDigestJql,
  dedupeBuckets,
  defaultExtras,
  nextDay,
  parseDate,
  parseProjectKey,
  previousDay,
  toIssueRef,
  weekday,
  withoutKeys,
} from "../src/lib/digest.ts";
import { describeJiraError, jiraStatusError } from "../src/lib/errors.ts";
import { seal, unseal } from "../src/lib/seal.ts";
import { packSession, unpackSession } from "../src/lib/session-codec.ts";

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

test("packSession round-trips a session", () => {
  const session = { accessToken: "t", refreshToken: "r", expiresAt: 1, sites: [], siteId: null };

  assert.deepEqual(unpackSession(packSession(session, "secret"), "secret"), session);
  assert.equal(unpackSession(packSession(session, "secret"), "other"), null);
});

test("unpackSession still reads an uncompressed cookie", () => {
  const session = { accessToken: "t" };

  assert.deepEqual(unpackSession(seal(JSON.stringify(session), "secret"), "secret"), session);
});

test("a session with forty sites still fits one cookie", () => {
  const token = randomBytes(975).toString("base64url"); // about 1300 chars, like a real token
  const sites = Array.from({ length: 40 }, (_, index) => ({
    id: `site-${index}`,
    name: `Site ${index}`,
  }));
  const session = { accessToken: token, refreshToken: token, expiresAt: 1, sites, siteId: null };

  assert.ok(JSON.stringify(session).length > 3800);
  assert.ok(packSession(session, "secret").length < 3800);
});

test("parseDate accepts real days only", () => {
  assert.equal(parseDate("2026-11-20"), "2026-11-20");
  assert.equal(parseDate(" 2026-11-20 "), "2026-11-20");
  assert.equal(parseDate("2026-02-30"), null);
  assert.equal(parseDate("2026-13-01"), null);
  assert.equal(parseDate("20-11-2026"), null);
  assert.equal(parseDate("2026-11-1"), null);
});

test("nextDay rolls over months and years", () => {
  assert.equal(nextDay("2026-11-20"), "2026-11-21");
  assert.equal(nextDay("2026-11-30"), "2026-12-01");
  assert.equal(nextDay("2026-12-31"), "2027-01-01");
  assert.equal(nextDay("2028-02-28"), "2028-02-29");
});

test("previousDay rolls back over months and years", () => {
  assert.equal(previousDay("2026-11-20"), "2026-11-19");
  assert.equal(previousDay("2026-12-01"), "2026-11-30");
  assert.equal(previousDay("2027-01-01"), "2026-12-31");
  assert.equal(previousDay("2028-03-01"), "2028-02-29");
});

test("calls start on for the days they usually happen", () => {
  assert.equal(weekday("2026-11-23"), 1); // Monday
  assert.deepEqual(defaultExtras("2026-11-23"), ["clientCall", "teamCall", "devSync"]);
  assert.deepEqual(defaultExtras("2026-11-26"), ["clientCall", "teamCall", "devSync"]); // Thursday
  assert.deepEqual(defaultExtras("2026-11-27"), ["teamCall", "devSync"]); // Friday
  assert.deepEqual(defaultExtras("2026-11-28"), []); // Saturday
});

test("buildDigestJql quotes statuses and the date window", () => {
  const jql = buildDigestJql({
    projectKey: "ABC",
    scope: "assignee = currentUser()",
    statuses: ["AT Test", 'Odd "Name"'],
    bucket: "devDone",
    date: "2026-11-20",
  });

  assert.equal(
    jql,
    'project = "ABC" AND assignee = currentUser() AND (status CHANGED TO "AT Test" DURING ("2026-11-20", "2026-11-21") OR status CHANGED TO "Odd \\"Name\\"" DURING ("2026-11-20", "2026-11-21")) ORDER BY updated DESC',
  );
});

test("buildDigestJql limits the in-progress bucket to the day", () => {
  const jql = buildDigestJql({
    projectKey: "ABC",
    scope: "",
    statuses: ["In Progress", "In Review"],
    bucket: "inProgress",
    date: "2026-11-20",
  });

  assert.equal(
    jql,
    'project = "ABC" AND status WAS IN ("In Progress", "In Review") DURING ("2026-11-20", "2026-11-21") ORDER BY updated DESC',
  );
});

test("buildDigestJql refuses an empty status list", () => {
  assert.throws(() =>
    buildDigestJql({
      projectKey: "ABC",
      scope: "",
      statuses: ["  "],
      bucket: "devDone",
      date: "2026-11-20",
    }),
  );
});

test("withoutKeys keeps a bucket free of issues listed elsewhere", () => {
  const moved = [
    { key: "ABC-1", summary: "One", issueType: "Task", status: "In Progress" },
    { key: "ABC-2", summary: "Two", issueType: "Task", status: "In Progress" },
  ];
  const still = [
    { key: "ABC-2", summary: "Two", issueType: "Task", status: "In Progress" },
    { key: "ABC-3", summary: "Three", issueType: "Task", status: "In Progress" },
  ];

  const remaining = withoutKeys(still, new Set(moved.map((issue) => issue.key)));

  assert.deepEqual(
    remaining.map((issue) => issue.key),
    ["ABC-3"],
  );
});

test("dedupeBuckets keeps an issue in the most important bucket only", () => {
  const issue = (key: string, status: string) => ({ key, summary: key, issueType: "Task", status });
  const buckets = {
    devDone: [issue("ABC-1", "At Test"), issue("ABC-2", "At Test")],
    movedInProgress: [issue("ABC-1", "At Test"), issue("ABC-3", "In Progress")],
    inProgress: [
      issue("ABC-1", "At Test"),
      issue("ABC-3", "In Progress"),
      issue("ABC-4", "In Progress"),
    ],
  };

  const deduped = dedupeBuckets(buckets);

  assert.deepEqual(
    deduped.devDone.map((item) => item.key),
    ["ABC-1", "ABC-2"],
  );
  assert.deepEqual(
    deduped.movedInProgress.map((item) => item.key),
    ["ABC-3"],
  );
  assert.deepEqual(
    deduped.inProgress.map((item) => item.key),
    ["ABC-4"],
  );
});

test("parseProjectKey normalises and rejects bad shapes", () => {
  assert.equal(parseProjectKey(" abc "), "ABC");
  assert.equal(parseProjectKey("SDPVUE"), "SDPVUE");
  assert.equal(parseProjectKey("A"), null);
  assert.equal(parseProjectKey("1ABC"), null);
  assert.equal(parseProjectKey("AB C"), null);
  assert.equal(parseProjectKey("ABCDEFGHIJK"), null);
});

test("toIssueRef keeps the subtask parent", () => {
  const ref = toIssueRef({
    key: "ABC-12",
    fields: {
      summary: "Add the intake form",
      status: { name: "AT Test" },
      issuetype: { name: "Subtask" },
      parent: { key: "ABC-10", fields: { summary: "Client intake" } },
    },
  });

  assert.deepEqual(ref, {
    key: "ABC-12",
    summary: "Add the intake form",
    issueType: "Subtask",
    status: "AT Test",
    parent: { key: "ABC-10", summary: "Client intake" },
  });
  assert.equal(toIssueRef({}), null);
  assert.equal(toIssueRef(null), null);
});

test("describeJiraError prefers the Jira message", () => {
  assert.equal(
    describeJiraError(
      '{"errorMessages":["The value \'AT Test\' does not exist for the field \'status\'."]}',
    ),
    "The value 'AT Test' does not exist for the field 'status'.",
  );
  assert.equal(describeJiraError("plain text"), "plain text");
});
