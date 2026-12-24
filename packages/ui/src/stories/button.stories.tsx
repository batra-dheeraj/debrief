import { Button } from "@debrief/ui/components/button";
import { Panel } from "@debrief/ui/components/panel";
import type { Meta, StoryObj } from "@storybook/react-vite";

const meta = {
  title: "Components/Button",
  component: Button,
  args: { children: "Add to Chrome" },
  argTypes: {
    variant: {
      control: "select",
      options: ["default", "secondary", "outline", "ghost", "destructive", "link"],
    },
    size: { control: "select", options: ["xs", "sm", "default", "lg", "xl"] },
    disabled: { control: "boolean" },
  },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const Variants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button>Main</Button>
      <Button variant="secondary">Secondary</Button>
      <Button variant="outline">Outline</Button>
      <Button variant="ghost">Ghost</Button>
      <Button variant="destructive">Stop</Button>
      <Button disabled>Disabled</Button>
    </div>
  ),
};

export const OnBrand: Story = {
  render: () => (
    <Panel tone="brand" className="flex gap-3 p-10">
      <Button size="xl" variant="brand">
        Add to Chrome
      </Button>
      <Button size="xl" variant="brand-outline">
        Watch the film
      </Button>
    </Panel>
  ),
};
