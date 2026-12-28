import type { User } from "@debrief/api-client";
import { Logo } from "@debrief/ui/components/logo";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@debrief/ui/components/sidebar";
import { Link } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import { NavMain } from "./nav-main";
import { NavUser } from "./nav-user";
import { ThemeSwitch } from "./theme-switch";

export function AppSidebar({ user, ...props }: ComponentProps<typeof Sidebar> & { user: User }) {
  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild className="data-[slot=sidebar-menu-button]:p-1.5!">
              <Link to="/meetings">
                <Logo />
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain admin={user.admin} />
      </SidebarContent>
      <SidebarFooter>
        <ThemeSwitch />
        <NavUser user={user} />
      </SidebarFooter>
    </Sidebar>
  );
}
