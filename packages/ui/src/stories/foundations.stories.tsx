import { Logo, LogoMark } from "@debrief/ui/components/logo";
import { Panel } from "@debrief/ui/components/panel";
import { Wave } from "@debrief/ui/components/wave";
import type { Meta, StoryObj } from "@storybook/react-vite";

export default { title: "Foundations" } satisfies Meta;
type Story = StoryObj;

const ROLES = [
  ["brand", "bg-brand"],
  ["voice", "bg-voice"],
  ["night", "bg-night"],
  ["muted", "bg-muted"],
  ["secondary", "bg-secondary"],
  ["border", "bg-border"],
  ["destructive", "bg-destructive"],
  ["success", "bg-success"],
  ["speaker-1", "bg-speaker-1"],
  ["speaker-2", "bg-speaker-2"],
  ["speaker-3", "bg-speaker-3"],
];

export const Colours: Story = {
  render: () => (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {ROLES.map(([name, tone]) => (
        <div key={name}>
          <div className={`h-24 rounded-2xl border ${tone}`} />
          <p className="mt-2 text-sm font-medium">{name}</p>
        </div>
      ))}
    </div>
  ),
};

export const Type: Story = {
  render: () => (
    <div className="space-y-8">
      <p className="text-display">Display.</p>
      <p className="text-title">Title for a section.</p>
      <p className="text-3xl font-semibold">Panel heading</p>
      <p className="max-w-xl text-lg text-muted-foreground">Introductions, in plain words.</p>
      <p>Body text in the app.</p>
    </div>
  ),
};

export const LogoAndMark: Story = {
  render: () => (
    <div className="space-y-8">
      <Logo />
      <Panel tone="brand" className="flex items-center gap-8 p-10">
        <Logo />
        <LogoMark className="size-40" />
      </Panel>
    </div>
  ),
};

export const SoundWave: Story = {
  render: () => (
    <Panel tone="brand">
      <Wave className="h-72" />
    </Panel>
  ),
};
