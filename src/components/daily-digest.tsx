"use client";

import { useState } from "react";
import {
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardCopyIcon,
  RotateCcwIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EXTRAS, defaultExtras, nextDay, previousDay, type Bucket, type ExtraId, type IssueRef } from "@/lib/digest";

type Site = { id: string; name: string };
type Props = { sites: Site[]; activeSiteId: string | null; projectKey: string | null };

type Digest = {
  date: string;
  buckets: Record<Bucket, IssueRef[]>;
  extras: string[];
  text: string;
};

const BUCKET_LABELS: Record<Bucket, string> = {
  devDone: "Moved to dev done",
  movedInProgress: "Moved to in progress",
  inProgress: "Still in progress",
};

const BUCKET_DOTS: Record<Bucket, string> = {
  devDone: "bg-emerald-500",
  movedInProgress: "bg-sky-500",
  inProgress: "bg-amber-500",
};

const BUCKETS: Bucket[] = ["devDone", "movedInProgress", "inProgress"];

/** Today in the browser time zone, formatted as `YYYY-MM-DD`. */
function today(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Turns `2026-11-20` into `Friday, 20 November 2026`.
 * @param value Date in `YYYY-MM-DD`.
 * @returns The readable date, or the input when it does not parse.
 */
function formatDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function totalIssues(digest: Digest): number {
  return BUCKETS.reduce((total, bucket) => total + digest.buckets[bucket].length, 0);
}

export function DailyDigest({ sites, activeSiteId, projectKey }: Props) {
  const [siteId, setSiteId] = useState(activeSiteId ?? sites[0]?.id ?? "");
  const [savedKey, setSavedKey] = useState(projectKey);
  const [keyInput, setKeyInput] = useState(projectKey ?? "");
  const [savingKey, setSavingKey] = useState(false);
  const [date, setDate] = useState(today());
  const [extras, setExtras] = useState<ExtraId[]>(defaultExtras(today()));
  const [digest, setDigest] = useState<Digest | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function chooseDate(value: string) {
    setDate(value);
    setDigest(null);
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) setExtras(defaultExtras(value));
  }

  /** Moves the date one day back or forward, keeping the extras in step with the weekday. */
  function stepDay(offset: -1 | 1) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    chooseDate(offset < 0 ? previousDay(date) : nextDay(date));
  }

  function toggleExtra(id: ExtraId) {
    setExtras((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  async function saveKey() {
    setSavingKey(true);
    setError(null);
    try {
      const response = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectKey: keyInput }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "Could not save the project key.");
      setSavedKey(data.projectKey as string);
      setKeyInput(data.projectKey as string);
      // Results were read with the previous key.
      setDigest(null);
      toast.success("Project key saved for this browser.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the project key.");
    } finally {
      setSavingKey(false);
    }
  }

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/daily", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, extras, site: siteId }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "Could not load the day.");
      setDigest(data as Digest);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the day.");
    } finally {
      setLoading(false);
    }
  }

  async function copy() {
    if (!digest) return;
    try {
      await navigator.clipboard.writeText(digest.text);
      toast.success("Copied to the clipboard.");
    } catch {
      toast.error("Copy failed. Select the text and copy it manually.");
    }
  }

  const total = digest ? totalIssues(digest) : 0;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Daily digest</CardTitle>
          <CardDescription>
            Pick a day, then copy one work log entry built from the issues that moved.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="digest-date">Date</Label>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={() => stepDay(-1)}
                  disabled={loading}
                  aria-label="Previous day"
                >
                  <ChevronLeftIcon />
                </Button>
                <Input
                  id="digest-date"
                  type="date"
                  value={date}
                  onChange={(event) => chooseDate(event.target.value)}
                  disabled={loading}
                  className="w-40"
                />
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={() => stepDay(1)}
                  disabled={loading}
                  aria-label="Next day"
                >
                  <ChevronRightIcon />
                </Button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="digest-project">Project key</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="digest-project"
                  value={keyInput}
                  onChange={(event) => setKeyInput(event.target.value.toUpperCase())}
                  placeholder="ABC"
                  maxLength={10}
                  disabled={loading}
                  className="w-24 uppercase"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={saveKey}
                  disabled={
                    savingKey || !keyInput.trim() || keyInput.trim().toUpperCase() === savedKey
                  }
                >
                  {savingKey ? "Saving…" : "Save"}
                </Button>
              </div>
            </div>
            {sites.length > 1 ? (
              <div className="space-y-1.5">
                <Label>Jira site</Label>
                <Select
                  value={siteId}
                  onValueChange={(value) => {
                    setSiteId(String(value));
                    // Results belong to the site they came from.
                    setDigest(null);
                  }}
                  items={sites.map((site) => ({ value: site.id, label: site.name }))}
                >
                  <SelectTrigger className="w-52">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {sites.map((site) => (
                      <SelectItem key={site.id} value={site.id}>
                        {site.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <Button
              type="button"
              onClick={load}
              disabled={loading || !savedKey}
              className="w-full sm:ml-auto sm:w-auto"
            >
              {loading ? "Loading…" : digest ? "Reload day" : "Load day"}
            </Button>
          </div>

          <div className="space-y-2">
            <Label className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              Include
            </Label>
            <div className="flex flex-wrap gap-2">
              {EXTRAS.map((extra) => {
                const active = extras.includes(extra.id);
                return (
                  <Button
                    key={extra.id}
                    type="button"
                    size="sm"
                    variant={active ? "default" : "outline"}
                    aria-pressed={active}
                    onClick={() => toggleExtra(extra.id)}
                    disabled={loading}
                  >
                    {extra.label}
                  </Button>
                );
              })}
            </div>
          </div>

          {error ? (
            <p
              role="alert"
              className="border-destructive/30 bg-destructive/10 text-destructive rounded-lg border px-3 py-2 text-sm"
            >
              {error}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {digest ? (
        <>
          <Card>
            <CardContent className="flex flex-col gap-6 pt-6">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="font-heading text-lg font-semibold">{formatDate(digest.date)}</h2>
                  <p className="text-muted-foreground text-sm">
                    {total} {total === 1 ? "issue" : "issues"} found
                  </p>
                </div>
                <span className="bg-muted text-muted-foreground rounded-full px-3 py-1 text-xs font-medium tabular-nums">
                  {total}
                </span>
              </div>

              {BUCKETS.map((bucket) => {
                const issues = digest.buckets[bucket];
                return (
                  <section key={bucket} className="space-y-2">
                    <header className="flex items-center gap-2">
                      <span className={`size-2 rounded-full ${BUCKET_DOTS[bucket]}`} aria-hidden />
                      <h3 className="text-sm font-medium">{BUCKET_LABELS[bucket]}</h3>
                      <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs tabular-nums">
                        {issues.length}
                      </span>
                    </header>

                    {issues.length === 0 ? (
                      <p className="text-muted-foreground pl-4 text-sm">Nothing here.</p>
                    ) : (
                      <ul className="divide-y overflow-hidden rounded-lg border">
                        {issues.map((issue) => (
                          <li key={issue.key} className="space-y-1 px-3 py-2">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">
                                {issue.key}
                              </span>
                              <span className="text-sm">{issue.summary}</span>
                            </div>
                            <p className="text-muted-foreground text-xs">
                              {issue.issueType} · {issue.status}
                              {issue.parent ? ` · under ${issue.parent.key}` : ""}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Work log text</CardTitle>
              <CardDescription>
                Built from the issues above, ready for {formatDate(digest.date)}.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <p className="bg-muted/40 rounded-lg border p-4 text-sm leading-6 whitespace-pre-wrap">
                {digest.text}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" onClick={copy} className="w-full sm:w-auto">
                  <ClipboardCopyIcon data-icon="inline-start" />
                  Copy
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={load}
                  disabled={loading}
                  className="w-full sm:w-auto"
                >
                  <RotateCcwIcon data-icon="inline-start" />
                  {loading ? "Generating…" : "Regenerate"}
                </Button>
                <span className="text-muted-foreground ml-auto text-xs">
                  {countWords(digest.text)} words
                </span>
              </div>
            </CardContent>
          </Card>
        </>
      ) : (
        <Card className="border-dashed">
          <CardContent className="text-muted-foreground flex flex-col items-center gap-1 py-12 text-center">
            <CalendarIcon className="mb-1 size-5" />
            <p className="text-foreground text-sm font-medium">No day loaded yet</p>
            <p className="text-sm">Choose a date and select Load day to see what moved.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
