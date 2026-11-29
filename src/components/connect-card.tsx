import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Props = { error?: string };

export function ConnectCard({ error }: Props) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Connect your project Jira</CardTitle>
        <CardDescription>
          This tool reads issues from your project Jira and turns rough notes into a short worklog
          comment. It does not connect to the work-log Jira.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <a href="/api/auth/login" className={buttonVariants()}>
          Connect Jira
        </a>

        <p className="text-muted-foreground text-xs">
          Requires ATLASSIAN_CLIENT_ID, ATLASSIAN_CLIENT_SECRET, ATLASSIAN_REDIRECT_URI,
          SESSION_SECRET and OPENROUTER_API_KEY in .env.local. See README.md.
        </p>
      </CardContent>
    </Card>
  );
}
