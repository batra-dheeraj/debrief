import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@debrief/ui/components/sidebar";
import { Link } from "@tanstack/react-router";
import { AudioLines, CircleHelp, Puzzle, Settings } from "lucide-react";
import { clicks } from "@/lib/analytics";

const items = [
  { title: "Meetings", to: "/meetings", icon: AudioLines, click: "sidebar meetings" },
  { title: "Chrome extension", to: "/extension/connect", icon: Puzzle, click: "sidebar extension" },
  { title: "Settings", to: "/settings", icon: Settings, click: "sidebar settings" },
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
                  {...clicks(item.click)}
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
              <Link {...clicks("sidebar help")} to="/help" target="_blank">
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
