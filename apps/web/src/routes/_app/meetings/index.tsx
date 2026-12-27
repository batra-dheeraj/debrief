import { getStatsOptions } from "@debrief/api-client";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { MeetingsList } from "@/components/meetings-list";
import { OpenTodos } from "@/components/open-todos";
import { OutOfTime } from "@/components/out-of-time";
import { Page, PageTitle } from "@/components/page";
import { SetupSteps } from "@/components/setup-steps";

export const Route = createFileRoute("/_app/meetings/")({
  component: Dashboard,
});

function Dashboard() {
  const { me } = Route.useRouteContext();
  const stats = useQuery({
    ...getStatsOptions(),
    refetchInterval: (q) => ((q.state.data?.processing ?? 0) > 0 ? 5000 : false),
  });

  // An empty dashboard helps nobody, so new users get the setup steps until their first meeting.
  if (stats.data?.totalMeetings === 0) {
    return (
      <Page narrow>
        <SetupSteps title={`Welcome, ${me.name.split(" ")[0]}`} />
      </Page>
    );
  }
  return (
    <Page>
      <PageTitle>Meetings</PageTitle>
      <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="min-w-0 space-y-6">
          {stats.data ? <OutOfTime stats={stats.data} /> : null}
          <MeetingsList />
        </div>
        <aside className="min-w-0 lg:sticky lg:top-6">
          <OpenTodos />
        </aside>
      </div>
    </Page>
  );
}
