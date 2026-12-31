import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@debrief/ui/components/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@debrief/ui/components/sidebar";
import { ChevronsUpDown, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { clicks } from "@/lib/analytics";

const SYSTEM = { value: "system", label: "System", icon: Monitor };
const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  SYSTEM,
];

/** One row with the current theme. The choices open from it. */
export function ThemeSwitch() {
  const { isMobile } = useSidebar();
  const { theme, setTheme } = useTheme();
  const { label, icon: Icon } = THEMES.find((t) => t.value === theme) ?? SYSTEM;
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              aria-label={`Theme: ${label}`}
              className="data-[state=open]:bg-sidebar-accent"
            >
              <Icon />
              <span>Theme</span>
              <span className="ml-auto text-muted-foreground">{label}</span>
              <ChevronsUpDown className="text-muted-foreground" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side={isMobile ? "top" : "right"}
            align="end"
            sideOffset={4}
            className="min-w-40"
          >
            <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
              {THEMES.map((t) => (
                <DropdownMenuRadioItem {...clicks("theme")} key={t.value} value={t.value}>
                  <t.icon /> {t.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
