import { Suspense } from "react";
import { ConnectCard } from "@/components/connect-card";
import { DailyDigest } from "@/components/daily-digest";
import { WorklogStudio } from "@/components/worklog-studio";
import { Skeleton } from "@/components/ui/skeleton";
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
  const [session, params] = await Promise.all([readSession(), searchParams]);
  const error = typeof params.error === "string" ? params.error : undefined;

  if (!session) return <ConnectCard error={error} />;

  return (
    <>
      <DailyDigest sites={session.sites} activeSiteId={session.siteId} />
      <WorklogStudio sites={session.sites} activeSiteId={session.siteId} />
    </>
  );
}
