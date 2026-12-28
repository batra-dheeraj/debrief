import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@debrief/ui/components/sidebar";
import { Link } from "@tanstack/react-router";
import { AudioLines, ChartColumn, CircleHelp, Puzzle, Settings } from "lucide-react";

const items = [
  { title: "Meetings", to: "/meetings", icon: AudioLines },
  { title: "Chrome extension", to: "/extension/connect", icon: Puzzle },
  { title: "Settings", to: "/settings", icon: Settings },
] as const;
const adminItem = { title: "Admin", to: "/admin", icon: ChartColumn } as const;

export function NavMain({ admin }: { admin: boolean }) {
  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu>
          {[...items, ...(admin ? [adminItem] : [])].map((item) => (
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
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Help">
              <Link to="/help" target="_blank">
                <CircleHelp />
                <span>Help</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
