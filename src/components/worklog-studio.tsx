"use client";

import { useState } from "react";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type { IssueContext } from "@/lib/jira";
import type { WorklogMode } from "@/lib/openrouter";

type Site = { id: string; name: string };
type Props = { sites: Site[]; activeSiteId: string | null };

const MAX_NOTES = 4000;

export function WorklogStudio({ sites, activeSiteId }: Props) {
  const [siteId, setSiteId] = useState(activeSiteId ?? sites[0]?.id ?? "");
  const [keyInput, setKeyInput] = useState("");
  const [issue, setIssue] = useState<IssueContext | null>(null);
  const [loadingIssue, setLoadingIssue] = useState(false);
  const [notes, setNotes] = useState("");
  const [mode, setMode] = useState<WorklogMode>("completed");
  const [text, setText] = useState("");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function chooseSite(value: unknown) {
    setSiteId(String(value));
    setIssue(null);
  }

  async function loadIssue() {
    const key = keyInput.trim().toUpperCase();
    if (!key) {
      setError("Enter an issue key such as ABC-123.");
      return;
    }

    setLoadingIssue(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/jira/issue?key=${encodeURIComponent(key)}&site=${encodeURIComponent(siteId)}`,
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "Could not load the issue.");

      const loaded = data as IssueContext;
      setIssue(loaded);
      setKeyInput(loaded.key);
      setMode(loaded.statusCategory === "done" ? "completed" : "in_progress");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the issue.");
    } finally {
      setLoadingIssue(false);
    }
  }

  async function generate() {
    const trimmed = notes.trim();
    if (!trimmed) {
      setError("Add a few notes about the work first.");
      return;
    }

    setGenerating(true);
    setError(null);
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: trimmed, mode, issueKey: issue?.key ?? null, site: siteId }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "Could not generate the text.");
      setText(data.text as string);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not generate the text.");
    } finally {
      setGenerating(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied to the clipboard.");
    } catch {
      toast.error("Copy failed. Select the text and copy it manually.");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-heading text-2xl font-semibold">Worklog writer</h1>
          <p className="text-muted-foreground text-sm">
            Turn rough notes into three or four short sentences. Copy the result into the work-log
            Jira.
          </p>
        </div>
        <form action="/api/auth/logout" method="post">
          <Button type="submit" variant="ghost" size="sm">
            Disconnect
          </Button>
        </form>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Issue context</CardTitle>
          <CardDescription>
            Optional. Load an issue so the text uses its title, description, and previous worklogs.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {sites.length > 1 ? (
            <div className="space-y-1.5">
              <Label htmlFor="site">Project Jira</Label>
              <Select
                value={siteId}
                onValueChange={chooseSite}
                items={sites.map((site) => ({ value: site.id, label: site.name }))}
              >
                <SelectTrigger id="site" className="w-full">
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

          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={keyInput}
              onChange={(event) => setKeyInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void loadIssue();
                }
              }}
              placeholder="ABC-123"
              aria-label="Issue key"
              autoComplete="off"
              spellCheck={false}
              className="sm:flex-1"
            />
            <Button type="button" onClick={loadIssue} disabled={loadingIssue}>
              {loadingIssue ? "Loading…" : "Load issue"}
            </Button>
          </div>

          {loadingIssue ? <Skeleton className="h-20 w-full rounded-lg" /> : null}

          {issue ? (
            <div className="space-y-1 rounded-lg border bg-muted/40 p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-sm font-medium">
                    {issue.key} · {issue.summary}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {issue.issueType} · {issue.status}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setIssue(null);
                    setKeyInput("");
                  }}
                >
                  Clear
                </Button>
              </div>
              {issue.description ? (
                <p className="text-muted-foreground line-clamp-2 text-xs">{issue.description}</p>
              ) : null}
              {issue.worklogs[0]?.text ? (
                <p className="text-muted-foreground line-clamp-2 text-xs">
                  Last worklog: {issue.worklogs[0].text}
                </p>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>What you did</CardTitle>
          <CardDescription>Rough notes are enough. One or two lines work.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Fixed the login redirect, added tests, reviewed the pull request."
            rows={5}
            maxLength={MAX_NOTES}
            aria-label="Notes"
          />

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground text-sm">State</span>
            <Button
              type="button"
              size="sm"
              variant={mode === "completed" ? "default" : "outline"}
              aria-pressed={mode === "completed"}
              onClick={() => setMode("completed")}
            >
              Completed
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === "in_progress" ? "default" : "outline"}
              aria-pressed={mode === "in_progress"}
              onClick={() => setMode("in_progress")}
            >
              In progress
            </Button>
          </div>

          <Button type="button" onClick={generate} disabled={generating || !notes.trim()}>
            {generating ? "Generating…" : text ? "Generate again" : "Generate"}
          </Button>

          {error ? (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {text ? (
        <Card>
          <CardHeader>
            <CardTitle>Worklog text</CardTitle>
            <CardDescription>Paste it into the work-log Jira. Edit it there if you need to.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="whitespace-pre-wrap rounded-lg border bg-muted/40 p-3 text-sm leading-relaxed">
              {text}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={copy}>
                Copy
              </Button>
              <Button type="button" variant="outline" onClick={generate} disabled={generating}>
                {generating ? "Generating…" : "Regenerate"}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
