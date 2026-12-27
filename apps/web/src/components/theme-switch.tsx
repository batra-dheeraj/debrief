import { ToggleGroup, ToggleGroupItem } from "@debrief/ui/components/toggle-group";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "Same as this device", icon: Monitor },
];

export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  return (
    <ToggleGroup
      type="single"
      size="sm"
      spacing={1}
      value={theme}
      // Pressing the current theme again would otherwise clear it.
      onValueChange={(v) => v && setTheme(v)}
      aria-label="Theme"
      className="mx-2 w-auto"
    >
      {THEMES.map(({ value, label, icon: Icon }) => (
        <ToggleGroupItem
          key={value}
          value={value}
          aria-label={label}
          title={label}
          className="flex-1 rounded-full text-muted-foreground"
        >
          <Icon />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
