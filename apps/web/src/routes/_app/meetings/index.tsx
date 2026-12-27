import { getStatsOptions } from "@debrief/api-client";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { MeetingsList } from "@/components/meetings-list";
import { Page, PageTitle } from "@/components/page";
import { SetupSteps } from "@/components/setup-steps";
import { StatsLine } from "@/components/stats-line";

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
      <Page>
        <SetupSteps title={`Welcome, ${me.name.split(" ")[0]}`} />
      </Page>
    );
  }
  return (
    <Page>
      <div className="mb-6 space-y-1">
        <PageTitle>Meetings</PageTitle>
        <div className="min-h-5">{stats.data ? <StatsLine stats={stats.data} /> : null}</div>
      </div>
      <MeetingsList />
    </Page>
  );
}
