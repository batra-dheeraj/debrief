import "../src/styles/globals.css";
import type { Preview } from "@storybook/react-vite";

const preview: Preview = {
  globalTypes: {
    theme: {
      description: "Theme",
      toolbar: { icon: "mirror", items: ["light", "dark"], dynamicTitle: true },
    },
  },
  initialGlobals: { theme: "light" },
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story, { globals }) => (
      <div className={`${globals.theme} min-h-svh bg-background p-8 text-foreground`}>
        <Story />
      </div>
    ),
  ],
};
export default preview;
