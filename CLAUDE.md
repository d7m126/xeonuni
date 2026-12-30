# Trainee Learning Journey Tracker

## The PRD

The product requirements are in `prd.md` in the Claude project's files (`/mnt/project-files/prd.md`), not in this repository. Read it before any work and follow it. If you cannot open it, ask me for it; do not work from memory.

It is read-only. Never edit, rename, move, copy or delete it unless I clearly allow it in the chat. If a request conflicts with it, point out the conflict and ask before going on.

## Workflow

Follow this for every change to the app. The main session coordinates; the subagents are in `.claude/agents/`. They may not be able to open the PRD, so quote the requirements that apply in every task you give them.

1. **Plan first.** Take the next step in the PRD's build order, break it into small tasks, show me the plan, and wait for my approval. If an open question in the PRD affects the step, ask me now. Change no files before I approve.
2. **Build.** Give `builder` one approved task at a time.
3. **Test.** Have `tester` write and run tests for the change, in English and Arabic.
4. **Review.** Have `reviewer` check the change. It cannot run git, so give it the task, its PRD requirements, the changed files and the full diff, including new files.
5. **Fix, at most 2 rounds.** Send real problems from `tester` or `reviewer` back to `builder`, then test and review again. That is one round, whichever of them found the problem. After 2 rounds, stop.
6. **Commit and push** each task once it works: tests pass and no real problems remain. If problems remain after 2 rounds, do not commit; tell me and ask how to proceed.
7. **Summarize for me** when the build step is finished: what changed, the test results in both languages, what the review found, and anything still open. Wait for my approval before starting the next build step.

If the work turns out to need something outside the approved plan, stop and ask me.
