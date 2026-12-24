import { Button } from "@debrief/ui/components/button";
import { Logo, LogoMark } from "@debrief/ui/components/logo";
import { Panel } from "@debrief/ui/components/panel";
import { Wave } from "@debrief/ui/components/wave";
import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/design")({ component: Design });

const COLOURS = [
  { name: "Brand", token: "--brand", use: "The field. Main buttons and links.", tone: "brand" },
  { name: "Voice", token: "--voice", use: "Sound, and the words that matter.", tone: "voice" },
  { name: "Night", token: "--night", use: "Text, and dark scenes.", tone: "night" },
  { name: "Mist", token: "--muted", use: "Quiet surfaces, mixed from Brand.", tone: "mist" },
] as const;

/** The design system, shown with the real components. Rules live in docs/design-system.md. */
function Design() {
  return (
    <div className="light bg-background text-foreground">
      <header className="mx-auto flex h-14 max-w-page items-center px-5">
        <Link to="/">
          <Logo />
        </Link>
      </header>
      <main>
        <section className="mx-auto max-w-page px-5 py-20 md:py-28">
          <h1 className="text-title max-w-4xl text-balance">
            Everything starts with a voice inside a D.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-pretty text-muted-foreground">
            Debrief has one idea: sound becomes notes. The logo holds it, and every screen borrows
            its colours, its round ends and its wave.
          </p>
        </section>
        <section className="relative overflow-hidden bg-brand py-16">
          <LogoMark className="mx-auto size-56 md:size-80" />
          <Wave className="absolute inset-0 h-full opacity-20" />
        </section>
        <section className="mx-auto max-w-page px-5 py-20 md:py-28">
          <h2 className="text-3xl font-semibold">Colour</h2>
          <div className="mt-8 grid overflow-hidden rounded-panel border sm:grid-cols-2 lg:grid-cols-4">
            {COLOURS.map((c) => (
              <Panel
                key={c.name}
                tone={c.tone}
                className="flex min-h-56 flex-col justify-end rounded-none p-6"
              >
                <p className="text-xl font-semibold">{c.name}</p>
                <code className="text-sm">{c.token}</code>
                <p className="mt-2 text-sm">{c.use}</p>
              </Panel>
            ))}
          </div>
          <h2 className="mt-24 text-3xl font-semibold">Type</h2>
          <p className="text-display mt-8">Onest</p>
          <p className="mt-6 max-w-xl text-lg text-pretty text-muted-foreground">
            One typeface, with round bowls like the D. Headlines are large, tight and end with a
            full stop. Everything else is plain and small.
          </p>
          <h2 className="mt-24 text-3xl font-semibold">Buttons</h2>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button size="xl">Add to Chrome</Button>
            <Button>Connect extension</Button>
            <Button variant="outline">Copy link</Button>
            <Button variant="secondary">Reconnect</Button>
            <Button variant="destructive">Stop &amp; generate notes</Button>
          </div>
          <p className="mt-6 max-w-xl text-pretty text-muted-foreground">
            Fully round, like the bars of the wave. One main button per screen, named for what it
            does.
          </p>
        </section>
      </main>
    </div>
  );
}
