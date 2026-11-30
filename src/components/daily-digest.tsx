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
import { EXTRAS, defaultExtras, type Bucket, type ExtraId, type IssueRef } from "@/lib/digest";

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

const BUCKETS: Bucket[] = ["devDone", "movedInProgress", "inProgress"];

/** Today in the browser time zone, formatted as `YYYY-MM-DD`. */
function today(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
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
              <Input
                id="digest-date"
                type="date"
                value={date}
                onChange={(event) => chooseDate(event.target.value)}
                className="w-44"
              />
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
                  className="w-28 uppercase"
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
                  onValueChange={(value) => setSiteId(String(value))}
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
            <Button type="button" onClick={load} disabled={loading || !savedKey}>
              {loading ? "Loading…" : digest ? "Reload day" : "Load day"}
            </Button>
          </div>

          <div className="space-y-1.5">
            <Label>Also include</Label>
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
                  >
                    {extra.label}
                  </Button>
                );
              })}
            </div>
          </div>

          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {digest ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{digest.date}</CardTitle>
              <CardDescription>
                {BUCKETS.reduce((total, bucket) => total + digest.buckets[bucket].length, 0)} issues
                found.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {BUCKETS.map((bucket) => (
                <div key={bucket} className="space-y-2">
                  <h3 className="text-sm font-medium">
                    {BUCKET_LABELS[bucket]} ({digest.buckets[bucket].length})
                  </h3>
                  {digest.buckets[bucket].length === 0 ? (
                    <p className="text-muted-foreground text-sm">None.</p>
                  ) : (
                    <ul className="space-y-1">
                      {digest.buckets[bucket].map((issue) => (
                        <li key={issue.key} className="text-sm">
                          <span className="font-mono text-xs">{issue.key}</span> {issue.summary}
                          <span className="text-muted-foreground">
                            {" "}
                            · {issue.issueType}, {issue.status}
                            {issue.parent ? ` · under ${issue.parent.key}` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Work log text</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <p className="text-sm whitespace-pre-wrap">{digest.text}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={copy}>
                  Copy
                </Button>
                <Button type="button" variant="outline" onClick={load} disabled={loading}>
                  {loading ? "Generating…" : "Regenerate"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
