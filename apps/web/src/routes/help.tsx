import { Logo } from "@debrief/ui/components/logo";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { OWN_KEY_HASH } from "@/components/own-key-card";
import { LINKEDIN_URL } from "@/lib/config";

export const Route = createFileRoute("/help")({ component: Help });

const link = "font-medium text-primary underline underline-offset-4";

const TOPICS: { id: string; title: string; body: ReactNode }[] = [
  {
    id: "start",
    title: "Record your first meeting",
    body: (
      <>
        <ol>
          <li>
            Add Debrief to Chrome on a computer, then{" "}
            <Link to="/extension/connect" className={link}>
              connect it to your account
            </Link>
            .
          </li>
          <li>Join a Google Meet call. A test call on your own works too.</li>
          <li>
            Click the Debrief icon and press <strong>Record with Debrief</strong>. If you can’t see
            the icon, it’s under the puzzle piece at the top right of Chrome.
          </li>
          <li>
            Press <strong>Stop &amp; generate notes</strong>. Your notes are usually ready in a few
            minutes.
          </li>
        </ol>
        <p>
          The first time, allow your microphone. Without it, Debrief hears everyone in the call
          except you.
        </p>
      </>
    ),
  },
  {
    id: "consent",
    title: "Ask before you record",
    body: (
      <p>
        No bot joins the call, so other people can’t see that you’re recording. Tell everyone and
        get their OK first: “I’d like to record this for notes. Is that OK with everyone?” In many
        places the law requires it.
      </p>
    ),
  },
  {
    id: "names",
    title: "Put names to voices",
    body: (
      <p>
        Debrief tells voices apart but can’t always tell whose they are. Open the meeting, pick a
        voice such as “Speaker A”, and choose the person’s name. The notes update to match.
      </p>
    ),
  },
  {
    id: "notes",
    title: "Use your notes",
    body: (
      <ul>
        <li>Tick off to-dos on the Meetings page or inside a meeting.</li>
        <li>Click a time in the topics or transcript to hear that moment.</li>
        <li>Open the menu at the top right of a meeting to copy, export or delete it.</li>
        <li>To delete your whole account, go to Settings.</li>
        <li>AI writes the notes, so check anything important against the transcript.</li>
      </ul>
    ),
  },
  {
    id: "problems",
    title: "When something goes wrong",
    body: (
      <ul>
        <li>
          <strong>A meeting didn’t finish.</strong> Open it to see why, then press Retry.
        </li>
        <li>
          <strong>The upload failed.</strong> Click the Debrief icon. The recording is still on your
          computer, and you can send it again from there. Dismissing it deletes it for good.
        </li>
        <li>
          <strong>No speech was found.</strong> Check that Chrome may use your microphone and that
          you could hear the others.
        </li>
        <li>
          <strong>Decisions or to-dos are missing.</strong> Debrief only lists what someone says out
          loud. You can also choose Regenerate notes in the meeting’s menu.
        </li>
      </ul>
    ),
  },
  {
    id: "key",
    title: "Use your own AssemblyAI key",
    body: (
      <p>
        Debrief is free. If you record a lot, it may ask for your own key from AssemblyAI, the
        service that turns speech into text.{" "}
        <Link to="/settings" hash={OWN_KEY_HASH} className={link}>
          Settings
        </Link>{" "}
        shows how to get one and where to paste it.
      </p>
    ),
  },
];

function Help() {
  return (
    <div className="mx-auto max-w-5xl px-5 py-8 md:py-12">
      <Link to="/" aria-label="Debrief home" className="inline-block">
        <Logo />
      </Link>
      <div className="mt-12 grid gap-10 md:grid-cols-[14rem_minmax(0,1fr)] md:gap-16">
        <div className="md:sticky md:top-12 md:self-start">
          <h1 className="text-2xl font-semibold tracking-tight">Help</h1>
          <nav aria-label="Topics" className="mt-4 hidden text-sm md:block">
            <ul className="space-y-3">
              {TOPICS.map((t) => (
                <li key={t.id}>
                  <a href={`#${t.id}`} className="text-muted-foreground hover:text-foreground">
                    {t.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <main className="space-y-12">
          {TOPICS.map((t) => (
            <section key={t.id} id={t.id} className="scroll-mt-12">
              <h2 className="text-lg font-semibold">{t.title}</h2>
              <div className="mt-3 space-y-3 leading-relaxed [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-5 [&_strong]:font-medium [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
                {t.body}
              </div>
            </section>
          ))}
          <p className="text-muted-foreground">
            Still stuck?{" "}
            <a href={LINKEDIN_URL} target="_blank" rel="noreferrer" className={link}>
              Message Dheeraj on LinkedIn
            </a>
          </p>
        </main>
      </div>
    </div>
  );
}
