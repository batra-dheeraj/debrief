# Chrome Web Store submission

Build the upload file with `pnpm --filter @debrief/extension zip:store`. Raise `version` in
`apps/extension/package.json` for every new upload.

## Before submitting

- [ ] Record one real Google Meet call with the live extension and check the notes.
- [ ] In AssemblyAI (Data Controls), opt out of model training. The store's Limited Use rules and our
      privacy policy depend on it. It needs a paid AssemblyAI account.
- [ ] Create a demo account on the live site for the reviewer, with one finished meeting in it.
- [ ] Read https://debrief-notes.up.railway.app/privacy and confirm it is accurate.

## Store listing

**Name:** Debrief: Meeting Recorder

**Category:** Workflow & Planning (or the closest option shown)  **Language:** English

**Small promo tile (440x280):** `docs/media/store-promo-tile.png`. Without it, search results and
suggestions show the icon on plain white.

**Description:**

Debrief records your Google Meet calls and turns them into clear, organised notes.

Press Record during a call. When you stop, Debrief creates a transcript that separates the speakers,
then writes a summary, topics, decisions, action items and open questions.

What you get:
• Meeting audio and your microphone in one recording
• A transcript labelled by speaker, with names you can edit
• Notes with decisions and action items
• A dashboard to search, replay and export your meetings

How it works:
1. Create a Debrief account and connect the extension.
2. Join a Google Meet call and click the Debrief icon.
3. Press Record, then Stop when you are done.

Debrief only records after you press Record or use its shortcut. Always tell everyone in the call and
get their consent before recording.

Debrief is not affiliated with or endorsed by Google.

## Privacy tab

**Single purpose:** Record the user's Google Meet calls, at their request, to create transcripts and
meeting notes in their Debrief account.

**Permission justifications**

- `tabCapture`: Captures the audio of the Google Meet tab after the user presses Record.
- `offscreen`: Runs the audio recorder in the background, because a service worker cannot record audio.
- `storage`: Stores the account connection, the user's consent, and the state of the current recording
  and unfinished uploads. Also keeps setup steps until the account is connected.
- Host `meet.google.com`: Detects the call, reads its title and participant names for the notes, and
  shows the recording indicator and Stop button.
- Host `debrief-notes.up.railway.app`: Connects the extension to the user's Debrief account and
  creates meetings.
- Host `recordings-3xqnlvryjxfte4.t3.storageapi.dev`: Uploads the finished recording to Debrief's
  private storage.

**Remote code:** No, the extension does not use remote code.

**Data collected (tick these):** Personally identifiable information, Authentication information,
Personal communications, Website content, User activity (steps taken in the extension).

**Certifications:** Tick all three only after the AssemblyAI opt-out above is done.

**Privacy policy URL:** https://debrief-notes.up.railway.app/privacy

## Distribution

Visibility: **Unlisted**. Price: free. Regions: all.

## Test instructions

1. Sign in at https://debrief-notes.up.railway.app/login with the demo account supplied here.
2. Install the extension, press "I agree", and allow the microphone.
3. In the dashboard open Chrome extension > Connect extension.
4. Start a call at https://meet.new, click the Debrief icon and press "Record with Debrief".
5. Speak for about 30 seconds, then press "Stop & generate notes".
6. The meeting appears in the dashboard with a transcript and notes, usually within a minute or two.
