import {
  ArrowRightIcon,
  CalendarClockIcon,
  ClipboardCopyIcon,
  ListChecksIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Props = { error?: string };

const POINTS = [
  {
    Icon: ListChecksIcon,
    title: "Everything that moved",
    text: "Dev done, moved to in progress, and what is still open, subtasks included.",
  },
  {
    Icon: CalendarClockIcon,
    title: "Meetings in one click",
    text: "Client call, team call, developer sync, CTO technical call, code review, release, documentation.",
  },
  {
    Icon: ClipboardCopyIcon,
    title: "Ready to paste",
    text: "A short, professional entry with the issue keys, copied in one step.",
  },
];

export function ConnectCard({ error }: Props) {
  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="bg-primary/10 text-primary grid size-10 place-items-center rounded-xl">
          <ShieldCheckIcon className="size-5" />
        </div>
        <CardTitle className="font-heading text-xl">Connect your project Jira</CardTitle>
        <CardDescription>
          The digest reads what your account can already open, and never writes to Jira.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-6">
        {error ? (
          <p
            role="alert"
            className="border-destructive/30 bg-destructive/10 text-destructive rounded-lg border px-3 py-2 text-sm"
          >
            {error}
          </p>
        ) : null}

        <ul className="flex flex-col gap-4">
          {POINTS.map(({ Icon, title, text }) => (
            <li key={title} className="flex gap-3">
              <Icon className="text-muted-foreground mt-0.5 size-4 shrink-0" />
              <div className="space-y-0.5">
                <p className="text-sm font-medium">{title}</p>
                <p className="text-muted-foreground text-sm">{text}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="flex flex-col gap-3 border-t pt-6">
          <a
            href="/api/auth/login"
            className={buttonVariants({
              size: "lg",
              className: "w-full self-start sm:w-auto",
            })}
          >
            Connect Jira
            <ArrowRightIcon data-icon="inline-end" />
          </a>
          <p className="text-muted-foreground text-xs">
            You sign in with your own Atlassian account and can disconnect at any time.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
