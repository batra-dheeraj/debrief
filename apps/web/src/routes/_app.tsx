import { getMeOptions } from "@debrief/api-client";
import { SidebarInset, SidebarProvider } from "@debrief/ui/components/sidebar";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { AppSidebar } from "@/components/app-sidebar";

/** Authenticated layout: sidebar-07 + dashboard-01 inset shell. */
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context, location }) => {
    try {
      const me = await context.queryClient.ensureQueryData(getMeOptions());
      return { me };
    } catch {
      // People arriving from a fresh install usually have no account yet.
      const to = location.pathname === "/extension/connect" ? "/signup" : "/login";
      throw redirect({ to, search: { redirect: location.href } });
    }
  },
  component: AppLayout,
});

function AppLayout() {
  const { me } = Route.useRouteContext();
  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 64)",
          "--header-height": "calc(var(--spacing) * 12)",
        } as CSSProperties
      }
    >
      <AppSidebar variant="inset" user={me} />
      <SidebarInset>
        <Outlet />
      </SidebarInset>
    </SidebarProvider>
  );
}
