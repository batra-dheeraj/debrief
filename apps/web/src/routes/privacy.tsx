import { Logo } from "@debrief/ui/components/logo";
import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({ component: Privacy });

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: "What Debrief collects",
    body: [
      "Account details: your name, email address and password (stored only as a hash). If you sign in with Google, we receive your name, email address and profile picture.",
      "Meeting recordings: when you start a recording, the audio of the Google Meet tab and, if you allow it, your microphone. The extension records only between the moment you press Record and the moment the recording stops.",
      "Meeting details: the Meet code, title, start and end time, and the participant names shown in the call.",
      "Content made from recordings: transcripts, speaker labels and notes.",
      "Your own AssemblyAI key, if you add one. It is stored encrypted and used only to process your meetings. You can remove it in Settings at any time.",
      "How Debrief is used: the pages you open, the site or campaign that led you here, whether you are on a phone or a computer, whether you use Chrome, which buttons and links you use, and which steps you reach, from creating an account and setting up the extension to recording, using your notes, or adding your own AssemblyAI key. For recordings we count the length and whether processing worked. We never count what was said, titles, names, what you type or search for, which meeting you opened, or the key itself.",
      "In the extension, steps are counted only after you agree to its notice, and sent only once your account is connected.",
      "Sign-in security data: your IP address and browser type, kept with your login session.",
    ],
  },
  {
    title: "How it is used",
    body: [
      "To record, transcribe and summarise your meetings, show them to you, keep your account secure, and see what works in Debrief so we can improve it.",
      "Usage is linked to a random account number, not your name or email address. Before you sign in, visits get a random number that is forgotten when you close or reload the page. If you sign in with your email address during that visit, it is joined to your account. We set no analytics cookies, and pages, clicks and extension steps aren’t counted if your browser sends the Global Privacy Control signal.",
      "We do not sell your data, use it for advertising, or use it to judge creditworthiness. We do not read your recordings or notes unless you ask for help with them, or when needed for security or by law.",
      "The use of information received by the Debrief extension adheres to the Chrome Web Store User Data Policy, including the Limited Use requirements.",
    ],
  },
  {
    title: "Who processes it",
    body: [
      "Railway hosts the Debrief app, its database and the stored recordings.",
      "AssemblyAI receives the recording to create the transcript, and the transcript to write the notes.",
      "If you add your own AssemblyAI key, recordings made with it go to your AssemblyAI account. Your agreement and data settings with AssemblyAI apply to them, including whether it may use them to train its models.",
      "Sentry receives technical error reports when something breaks, such as the type of error and where in our code it happened. Debrief leaves out recordings, transcripts, notes, names and email addresses.",
      "PostHog receives the usage steps described above, so we can see how Debrief is doing. It is sent by our server, without your IP address, name, email address or anything from your meetings.",
      "Google handles sign-in if you choose Continue with Google.",
    ],
  },
  {
    title: "How long it is kept",
    body: [
      "Recordings, transcripts and notes stay in your account until you delete the meeting. Deleting a meeting removes them from the Debrief database and storage.",
      "AssemblyAI keeps its own copies for a limited time under its data retention policy. Deleting a meeting in Debrief does not delete those copies early.",
      "While recording, audio is kept temporarily in your browser and removed after a successful upload.",
      "You can delete your whole account in Settings. That removes your profile, meetings, recordings and saved AssemblyAI key from Debrief for good. A recording that is still uploading at that moment is removed within a few hours. We also ask PostHog to delete your usage history, which can take it a week or two.",
    ],
  },
  {
    title: "Recording other people",
    body: [
      "Recording laws differ by place. You are responsible for telling everyone in the call and getting their consent before you record.",
    ],
  },
  {
    title: "Security",
    body: [
      "Data is encrypted while it travels between your browser, Debrief and the services above. Recordings are private and are opened through links that expire.",
    ],
  },
  {
    title: "Contact",
    body: [
      "Debrief is operated by Dheeraj Batra. For questions, use the developer contact email on the Debrief page in the Chrome Web Store.",
    ],
  },
];

function Privacy() {
  return (
    <main className="mx-auto max-w-2xl space-y-8 px-6 py-12">
      <header className="space-y-3">
        <Link to="/" className="inline-block">
          <Logo />
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">Debrief privacy policy</h1>
        <p className="text-sm text-muted-foreground">
          Applies to the Debrief website and Chrome extension. Last updated 31 December 2026.
        </p>
      </header>
      {SECTIONS.map((s) => (
        <section key={s.title} className="space-y-2">
          <h2 className="text-lg font-semibold">{s.title}</h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed">
            {s.body.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
