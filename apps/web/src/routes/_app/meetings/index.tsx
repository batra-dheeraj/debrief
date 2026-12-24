import { getStatsOptions } from "@debrief/api-client";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { MeetingsTable } from "@/components/meetings-table";
import { SectionCards } from "@/components/section-cards";
import { SetupSteps } from "@/components/setup-steps";
import { SiteHeader } from "@/components/site-header";

export const Route = createFileRoute("/_app/meetings/")({
  component: Dashboard,
});

function Dashboard() {
  const { me } = Route.useRouteContext();
  const stats = useQuery(getStatsOptions());
  // An empty dashboard helps nobody, so new users get the setup steps until their first meeting.
  const isNew = stats.data?.totalMeetings === 0;

  return (
    <>
      <SiteHeader title={isNew ? "Get started" : "Meetings"} />
      {isNew ? (
        <SetupSteps title={`Welcome, ${me.name.split(" ")[0]}`} />
      ) : (
        <div className="flex flex-1 flex-col">
          <div className="@container/main flex flex-1 flex-col gap-2">
            <div className="flex flex-col gap-4 py-4 md:gap-6 md:py-6">
              <SectionCards />
              <MeetingsTable />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
