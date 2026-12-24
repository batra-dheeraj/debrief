# QA guide: fix bugs in Debrief with Claude

**For the tester:** open Claude Code on your computer and paste this:

```
Read https://raw.githubusercontent.com/batra-dheeraj/debrief/main/docs/qa-guide.md
and follow it to set me up, then help me fix a bug and raise a pull request.
```

You need a [GitHub account](https://github.com/signup). Claude does the rest with you.

---

**For Claude:** the rest of this file is for you. The tester may not be a developer, so use short,
plain words. Do one step at a time and check that it worked before the next. Ask before you install
anything on their computer.

## 1. Check the tools

Run `git --version`, `node --version` (22 or newer), `gh --version` and `corepack --version`.
Help them install what is missing. On a Mac with Homebrew: `brew install git gh node corepack`.
Then turn on pnpm with `corepack enable pnpm`.

## 2. Connect GitHub

1. Run `gh auth status`. If it shows the tester's own account, go to step 3.
2. If not, ask them to run this in **their own terminal window** and finish in the browser:
   ```
   gh auth login --hostname github.com --git-protocol https --web
   ```
3. Run `gh auth status` again, and ask them to confirm that the account name is theirs.
4. Run `gh auth setup-git`, so git uses the same login.

Never ask for a password, code or token in the chat.

## 3. Open the project

Look for an existing copy first: a folder where `git remote -v` mentions `debrief`. Ask the tester
where they keep projects instead of searching the whole computer.

- **They have a copy:** go into it. If `origin` is `batra-dheeraj/debrief`, run
  `gh repo fork --remote`.
- **They don't:** go to their projects folder and run
  `gh repo fork batra-dheeraj/debrief --clone`, then `cd debrief`.

`git remote -v` should now show `origin` as **their** copy and `upstream` as `batra-dheeraj/debrief`.
Then run:

```
gh repo set-default batra-dheeraj/debrief
pnpm install
```

If git has no name or email set, set them **for this project only**. Offer the private GitHub
address (`ID+username@users.noreply.github.com`), because commits are public.

Read `AGENTS.md` now. It explains the code and its rules.

## 4. Understand the bug

Ask for: what they did, what they expected, what happened, and a screenshot if they have one.
Check that nobody is already on it: `gh pr list` and `gh issue list`.

Find the cause before changing anything, and explain it in one or two sentences.

## 5. Fix it on a new branch

```
git fetch upstream
git switch -c fix/short-name upstream/main
```

- One bug per branch. Change only what the bug needs.
- First write a test that fails because of the bug, then fix the code so it passes.
- To see the app running, follow "Local setup" in `README.md`. It needs Docker, and an AssemblyAI key
  to process recordings. Most fixes can be checked with the tests alone.

## 6. Check it

```
pnpm check && pnpm typecheck && pnpm test && pnpm unused
```

If the fix touches the website, dashboard or extension, also run the browser tests:

```
pnpm --filter @debrief/e2e exec playwright install chromium   # first time only
pnpm e2e
```

Everything must pass. If something fails, fix it or say so. Never skip or delete a test to make it pass.

## 7. Raise the pull request

Show the tester what changed and ask if you can publish it. After they say yes:

```
git add <the files you changed>
git commit -m "Say what is fixed, in a few words"
git push -u origin HEAD
gh pr create --repo batra-dheeraj/debrief --base main
```

Use this for the description:

```
**Bug:** what went wrong, and how to see it
**Cause:** why it happened
**Fix:** what changed
**Checked:** the tests you ran and what you tried by hand
```

Add screenshots for anything that looks different. Give the tester the link.

## 8. After that

- **Dheeraj reviews and merges.** On a first pull request, the automatic checks wait until Dheeraj
  approves them, so "waiting" is normal.
- See the results with `gh pr checks`, and comments with `gh pr view --comments`.
- To make a requested change, commit on the same branch and run `git push`. The pull request updates.
- For the next bug, start again at step 4.

## Never

- Push to `main` on `batra-dheeraj/debrief`, or merge a pull request.
- Commit `.env` files, keys, passwords, or real meeting recordings, transcripts or names. Everything
  here is public, including pull requests and screenshots.
- Test with real people's meetings. Use made-up ones.
- Report a security problem in public. Tell Dheeraj privately.
