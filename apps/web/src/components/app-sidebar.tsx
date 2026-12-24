import type { User } from "@dictai/api-client";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@dictai/ui/components/sidebar";
import { Link } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import { NavMain } from "./nav-main";
import { NavUser } from "./nav-user";

export function AppSidebar({ user, ...props }: ComponentProps<typeof Sidebar> & { user: User }) {
  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild className="data-[slot=sidebar-menu-button]:p-1.5!">
              <Link to="/meetings">
                <img src="/favicon.svg" alt="" className="size-5" />
                <span className="text-base font-semibold">Debrief</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
    </Sidebar>
  );
}
