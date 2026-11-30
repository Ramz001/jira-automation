import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { ConnectCard } from "@/components/connect-card";
import { DailyDigest } from "@/components/daily-digest";
import { Skeleton } from "@/components/ui/skeleton";
import { projectKeyFromSettings } from "@/lib/settings";
import { readSession } from "@/lib/session";

type Props = { searchParams: PageProps<"/">["searchParams"] };

export default function Home({ searchParams }: Props) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-10">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <HomeContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function HomeContent({ searchParams }: Props) {
  const [session, params, projectKey] = await Promise.all([
    readSession(),
    searchParams,
    projectKeyFromSettings(),
  ]);
  const error = typeof params.error === "string" ? params.error : undefined;

  return (
    <div className="flex flex-col gap-6">
      <AppHeader connected={Boolean(session)} />
      {session ? (
        <DailyDigest
          sites={session.sites}
          activeSiteId={session.siteId}
          projectKey={projectKey}
        />
      ) : (
        <ConnectCard error={error} />
      )}
    </div>
  );
}
