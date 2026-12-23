import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({ component: Privacy });

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: "What DictAI collects",
    body: [
      "Account details: your name, email address and password (stored only as a hash). If you sign in with Google, we receive your name, email address and profile picture.",
      "Meeting recordings: when you start a recording, the audio of the Google Meet tab and, if you allow it, your microphone. The extension records only between the moment you press Record and the moment the recording stops.",
      "Meeting details: the Meet code, title, start and end time, and the participant names shown in the call.",
      "Content made from recordings: transcripts, speaker labels and notes.",
      "Sign-in security data: your IP address and browser type, kept with your login session.",
    ],
  },
  {
    title: "How it is used",
    body: [
      "Only to record, transcribe and summarise your meetings, show them to you, and keep your account secure.",
      "We do not sell your data, use it for advertising, or use it to judge creditworthiness. We do not read your recordings or notes unless you ask for help with them, or when needed for security or by law.",
      "The use of information received by the DictAI extension adheres to the Chrome Web Store User Data Policy, including the Limited Use requirements.",
    ],
  },
  {
    title: "Who processes it",
    body: [
      "Railway hosts the DictAI app, its database and the stored recordings.",
      "AssemblyAI receives the recording to create the transcript, and the transcript to write the notes.",
      "Google handles sign-in if you choose Continue with Google.",
    ],
  },
  {
    title: "How long it is kept",
    body: [
      "Recordings, transcripts and notes stay in your account until you delete the meeting. Deleting a meeting removes them from the DictAI database and storage.",
      "AssemblyAI keeps its own copies for a limited time under its data retention policy. Deleting a meeting in DictAI does not delete those copies early.",
      "While recording, audio is kept temporarily in your browser and removed after a successful upload.",
      "To delete your whole account, contact us.",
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
      "Data is encrypted while it travels between your browser, DictAI and the services above. Recordings are private and are opened through links that expire.",
    ],
  },
  {
    title: "Contact",
    body: [
      "DictAI is operated by Dheeraj Batra. For questions or deletion requests, use the developer contact email on the DictAI page in the Chrome Web Store.",
    ],
  },
];

function Privacy() {
  return (
    <main className="mx-auto max-w-2xl space-y-8 px-6 py-12">
      <header className="space-y-3">
        <img src="/favicon.svg" alt="" className="size-10" />
        <h1 className="text-3xl font-semibold tracking-tight">DictAI privacy policy</h1>
        <p className="text-sm text-muted-foreground">
          Applies to the DictAI website and Chrome extension. Last updated 23 December 2026.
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
