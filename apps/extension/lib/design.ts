import tokens from "@debrief/ui/tokens.css?raw";

/** Reads a brand value for places CSS can't reach, such as the toolbar badge. */
export function designToken(name: string): string {
  const value = tokens.match(new RegExp(`--${name}: ([^;]+);`))?.[1];
  if (!value) throw new Error(`Design token --${name} not found`);
  return value;
}
