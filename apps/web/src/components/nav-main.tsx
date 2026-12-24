import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@debrief/ui/components/sidebar";
import { Link } from "@tanstack/react-router";
import { LayoutDashboard, Puzzle, Settings } from "lucide-react";

const items = [
  { title: "Meetings", to: "/meetings", icon: LayoutDashboard },
  { title: "Chrome extension", to: "/extension/connect", icon: Puzzle },
  { title: "Settings", to: "/settings", icon: Settings },
] as const;

export function NavMain() {
  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton asChild tooltip={item.title}>
                <Link
                  to={item.to}
                  activeOptions={{ exact: false }}
                  activeProps={{ "data-active": true }}
                >
                  <item.icon />
                  <span>{item.title}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
