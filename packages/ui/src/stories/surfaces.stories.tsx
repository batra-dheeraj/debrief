import { Button } from "@dictai/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@dictai/ui/components/card";
import { Checkbox } from "@dictai/ui/components/checkbox";
import { Input } from "@dictai/ui/components/input";
import { Label } from "@dictai/ui/components/label";
import { Panel } from "@dictai/ui/components/panel";
import type { Meta, StoryObj } from "@storybook/react-vite";

export default { title: "Components/Surfaces and forms" } satisfies Meta;
type Story = StoryObj;

export const Panels: Story = {
  render: () => (
    <div className="grid gap-4 md:grid-cols-2">
      {(["mist", "plain", "voice", "night", "brand"] as const).map((tone) => (
        <Panel key={tone} tone={tone} className="p-10 text-3xl font-semibold">
          {tone}
        </Panel>
      ))}
    </div>
  ),
};

export const Form: Story = {
  render: () => (
    <Card className="max-w-sm">
      <CardHeader>
        <CardTitle>Create your account</CardTitle>
        <CardDescription>Fields, checkbox and button together.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" placeholder="maya@example.com" />
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="ok" defaultChecked />
          <Label htmlFor="ok">I’ll ask before I record</Label>
        </div>
        <Button className="w-full">Create account</Button>
      </CardContent>
    </Card>
  ),
};
