// Who may change a step, and when: the server actions called directly, as any client can.
import { expect } from "@playwright/test";
import { startApp } from "./helpers/app";
import { callAction, send } from "./helpers/http";
import { stepState, test, type Site } from "./helpers/site";

// Nothing here depends on the size of the screen or the language.
test.skip(({ isMobile }) => isMobile, "no browser is used");

type Answer = { outcome: string; errors?: Record<string, string> };

async function call(url: string, viewer: string, name: string, args: unknown[], host?: string) {
  const sent = await callAction(url, name, args, { cookie: `view-as=${viewer}`, host });
  const outcome = sent.body.match(/\{"outcome":"\w+"(,"errors":\{[^}]*\})?\}/);
  return { status: sent.status, answer: outcome ? (JSON.parse(outcome[0]) as Answer) : undefined };
}

const as = (site: Site, viewer: string) => {
  const run = async (name: string, ...args: unknown[]) => {
    const { status, answer } = await call(site.url, viewer, name, args);
    expect(status, `${viewer} ${name}`).toBe(200);
    return answer!;
  };
  return {
    start: (step: unknown) => run("startStep", step),
    done: (step: unknown) => run("markStepDone", step),
    send: (step: unknown, note: unknown = "Invented work", link: unknown = "") => run("sendStep", step, note, link),
    review: (submission: unknown, decision: unknown = "approved", comment: unknown = "") =>
      run("reviewSubmission", submission, decision, comment),
  };
};

const set = (site: Site, step: string, status: string, needsApproval?: boolean) =>
  site.db.query(`UPDATE "Step" SET "status" = $2, "needsApproval" = COALESCE($3, "needsApproval") WHERE "id" = $1`, [
    step,
    status,
    needsApproval ?? null,
  ]);
const submit = (site: Site, id: string, step: string) =>
  site.db.query(`INSERT INTO "StepSubmission" ("id", "stepId", "note") VALUES ($1, $2, 'Invented work')`, [id, step]);
const step = async (site: Site, id: string) =>
  (await site.db.query(`SELECT "status", "completedAt" FROM "Step" WHERE "id" = $1`, [id])).rows[0];
const submissions = async (site: Site, id: string) =>
  (await site.db.query(`SELECT * FROM "StepSubmission" WHERE "stepId" = $1 ORDER BY "createdAt", "id"`, [id])).rows;
const reviews = async (site: Site, id: string) =>
  (await site.db.query(`SELECT * FROM "StepReview" WHERE "stepId" = $1 ORDER BY "createdAt", "id"`, [id])).rows;
const recent = (moment: Date) => expect(Math.abs(Date.now() - moment.getTime())).toBeLessThan(60_000);
const refused = { outcome: "refused" };

/** Steps of paths that are not official, by owner. */
const unofficial = [
  ["omar", "practice", "private"],
  ["omar", "search", "shared"],
  ["omar", "read", "waiting for approval"],
  ["lina", "lina-window", "private"],
] as const;

test.describe("a trainee's own actions", () => {
  test("go from To do to waiting, saving who sent what and when", async ({ site }) => {
    const omar = as(site, "omar");
    expect(await omar.start("week-13")).toEqual({ outcome: "ok" });
    expect((await step(site, "week-13")).status).toBe("in_progress");
    expect(await omar.send("week-13", "  Two lines\r\nof work  ", " https://example.com/work ")).toEqual({ outcome: "ok" });
    expect((await step(site, "week-13")).status).toBe("waiting_review");
    const [sent] = await submissions(site, "week-13");
    expect(sent).toMatchObject({ note: "Two lines\nof work", link: "https://example.com/work" });
    recent(sent.createdAt);
  });

  test("mark a step that needs no approval as done, with the date", async ({ site }) => {
    const omar = as(site, "omar");
    expect(await omar.start("week-12")).toEqual({ outcome: "ok" });
    expect(await omar.done("week-12")).toEqual({ outcome: "ok" });
    const saved = await step(site, "week-12");
    expect(saved.status).toBe("done");
    recent(saved.completedAt);
    expect(await submissions(site, "week-12")).toEqual([]);
  });

  test("are refused to everyone else, exactly like a step that does not exist", async ({ site }) => {
    await set(site, "week-12", "in_progress");
    const before = await stepState(site.db);
    for (const viewer of ["lina", "khalid", "sara", "noura", "omar"]) {
      const them = as(site, viewer);
      // Omar is here only for the step that does not exist.
      const targets = viewer === "omar" ? ["no-such-step"] : ["week-13", "week-10", "week-12", "no-such-step"];
      for (const id of targets) {
        expect(await them.start(id), `${viewer} starts ${id}`).toEqual(refused);
        expect(await them.send(id), `${viewer} sends ${id}`).toEqual(refused);
        expect(await them.done(id), `${viewer} finishes ${id}`).toEqual(refused);
      }
    }
    expect(await stepState(site.db)).toEqual(before);
  });

  for (const [owner, id, state] of unofficial) {
    test(`are refused on a ${state} path: ${id}`, async ({ site }) => {
      const them = as(site, owner);
      for (const [status, needsApproval, act] of [
        ["todo", true, () => them.start(id)],
        ["in_progress", true, () => them.send(id)],
        ["in_progress", false, () => them.done(id)],
      ] as const) {
        await set(site, id, status, needsApproval);
        const before = await stepState(site.db);
        expect(await act(), status).toEqual(refused);
        expect(await stepState(site.db)).toEqual(before);
      }
    });
  }

  test("are refused from the wrong status, and against needsApproval", async ({ site }) => {
    const omar = as(site, "omar");
    await set(site, "week-14", "in_progress", false);
    const before = await stepState(site.db);
    // Done, waiting, and already started.
    for (const id of ["week-1", "week-9", "week-10", "week-14"]) expect(await omar.start(id), id).toEqual(refused);
    // To do, done, waiting; and in progress but needing no approval.
    for (const id of ["week-13", "week-1", "week-9", "week-14"]) expect(await omar.send(id), id).toEqual(refused);
    // Needs approval (in every status), or needs none but is not in progress.
    for (const id of ["week-10", "week-9", "week-13", "week-1", "week-12"]) expect(await omar.done(id), id).toEqual(refused);
    expect(await stepState(site.db)).toEqual(before);
  });

  test("ignore anything that is not a step's id", async ({ site }) => {
    const before = await stepState(site.db);
    const omar = as(site, "omar");
    // Prisma drops a filter whose value is missing, which would match every step.
    for (const id of [undefined, null, "", "week-13' OR 1=1", ["week-13"], { not: "x" }, 13, { id: "week-13" }]) {
      expect(await omar.start(id), JSON.stringify(id)).toEqual(refused);
      expect(await omar.send(id), JSON.stringify(id)).toEqual(refused);
      expect(await omar.done(id), JSON.stringify(id)).toEqual(refused);
      expect(await as(site, "sara").review(id), JSON.stringify(id)).toEqual(refused);
    }
    expect(await stepState(site.db)).toEqual(before);
  });

  test("count once however often they are pressed", async ({ site }) => {
    const omar = as(site, "omar");
    const five = (act: () => Promise<Answer>) =>
      Promise.all(Array.from({ length: 5 }, act)).then((all) => all.map((a) => a.outcome).sort());
    const once = ["ok", "refused", "refused", "refused", "refused"];
    expect(await five(() => omar.start("week-13"))).toEqual(once);
    expect(await five(() => omar.send("week-13"))).toEqual(once);
    expect(await submissions(site, "week-13")).toHaveLength(1);
    await set(site, "week-12", "in_progress");
    expect(await five(() => omar.done("week-12"))).toEqual(once);
  });
});

test.describe("what can be sent", () => {
  test("must be a note, a web link or both, within the lengths", async ({ site }) => {
    const omar = as(site, "omar");
    const before = await stepState(site.db);
    const errors = async (note: unknown, link: unknown) => {
      const answer = await omar.send("week-10", note, link);
      expect(answer.outcome).toBe("invalid");
      return answer.errors;
    };
    for (const [note, link] of [["", ""], ["   \n\t ", "  "], [null, null], [5, ["https://example.com"]], ["\0\0", ""]]) {
      expect(await errors(note, link), JSON.stringify([note, link])).toEqual({ form: "empty" });
    }
    for (const link of ["javascript:alert(1)", "data:text/html,x", "ftp://example.com", "example.com", "//example.com", "http://", "https://exa mple.com"]) {
      expect(await errors("A note", link), link).toEqual({ link: "badLink" });
    }
    const address = "https://example.com/";
    expect(await errors("n".repeat(2001), "")).toEqual({ note: "tooLong" });
    expect(await errors("", address + "a".repeat(501 - address.length))).toEqual({ link: "tooLong" });
    expect(await stepState(site.db)).toEqual(before);

    const longest = address + "a".repeat(500 - address.length);
    expect(await omar.send("week-10", "n".repeat(2000), longest)).toEqual({ outcome: "ok" });
    const [sent] = await submissions(site, "week-10");
    expect([sent.note.length, sent.link.length]).toEqual([2000, 500]);
  });

  test("a link alone, and a note with a NUL or markup, are stored as plain text", async ({ site }) => {
    const omar = as(site, "omar");
    expect(await omar.send("week-10", "", "HTTP://Example.com/x")).toEqual({ outcome: "ok" });
    expect(await omar.send("week-11", "<img src=x onerror=alert(1)>\0 done", "")).toEqual({ outcome: "ok" });
    expect((await submissions(site, "week-10"))[0]).toMatchObject({ note: null, link: "HTTP://Example.com/x" });
    expect((await submissions(site, "week-11")).at(-1)).toMatchObject({ note: "<img src=x onerror=alert(1)> done", link: null });
  });
});

test.describe("a mentor's answer", () => {
  for (const [mentor, comment] of [["khalid", ""], ["sara", "  Clear and tidy.  "]] as const) {
    test(`${mentor} approves ${comment ? "with" : "without"} a comment, saved with name and date`, async ({ site }) => {
      expect(await as(site, mentor).review("week-9-sent", "approved", comment)).toEqual({ outcome: "ok" });
      expect((await step(site, "week-9")).status).toBe("done");
      const [review] = await reviews(site, "week-9");
      expect(review).toMatchObject({ reviewerId: mentor, decision: "approved", submissionId: "week-9-sent" });
      expect(review.comment).toBe(comment.trim() || null);
      recent(review.createdAt);
    });
  }

  test("returns only with a comment of the right length, and the step goes back", async ({ site }) => {
    const sara = as(site, "sara");
    const before = await stepState(site.db);
    for (const comment of ["", "   \n ", null, 4]) {
      expect(await sara.review("week-9-sent", "returned", comment)).toEqual({ outcome: "invalid", errors: { comment: "commentMissing" } });
    }
    for (const decision of ["approved", "returned"]) {
      expect(await sara.review("week-9-sent", decision, "c".repeat(2001))).toEqual({ outcome: "invalid", errors: { comment: "tooLong" } });
    }
    for (const decision of ["", "done", "APPROVED", null]) {
      expect(await sara.review("week-9-sent", decision, "x"), String(decision)).toEqual(refused);
    }
    expect(await stepState(site.db)).toEqual(before);
    expect(await sara.review("week-9-sent", "returned", "c".repeat(2000))).toEqual({ outcome: "ok" });
    expect((await step(site, "week-9")).status).toBe("in_progress");
    expect((await reviews(site, "week-9"))[0].reviewerId).toBe("sara");
  });

  test("is refused to trainees, the admin and a mentor who is not assigned", async ({ site }) => {
    await set(site, "lina-meet", "waiting_review");
    await submit(site, "lina-sent", "lina-meet");
    const before = await stepState(site.db);
    for (const [viewer, submission] of [
      ["omar", "week-9-sent"], ["lina", "week-9-sent"], ["noura", "week-9-sent"],
      ["omar", "lina-sent"], ["lina", "lina-sent"], ["noura", "lina-sent"], ["khalid", "lina-sent"],
      ["khalid", "no-such-submission"],
    ]) {
      for (const decision of ["approved", "returned"]) {
        expect(await as(site, viewer).review(submission, decision, "Invented"), `${viewer} ${submission}`).toEqual(refused);
      }
    }
    expect(await stepState(site.db)).toEqual(before);
    // Once answered, those who could not answer are still told nothing about it.
    expect(await as(site, "sara").review("lina-sent")).toEqual({ outcome: "ok" });
    for (const viewer of ["khalid", "noura", "omar", "lina"]) {
      expect(await as(site, viewer).review("lina-sent"), viewer).toEqual(refused);
    }
  });

  for (const [owner, id, state] of unofficial) {
    test(`is refused on a ${state} path: ${id}`, async ({ site }) => {
      await set(site, id, "waiting_review", true);
      await submit(site, "unofficial-sent", id);
      const before = await stepState(site.db);
      for (const viewer of ["khalid", "sara", "noura", owner]) {
        expect(await as(site, viewer).review("unofficial-sent"), viewer).toEqual(refused);
      }
      expect(await stepState(site.db)).toEqual(before);
    });
  }

  test("is refused when the step needs no approval or is not waiting", async ({ site }) => {
    await set(site, "week-9", "waiting_review", false);
    let before = await stepState(site.db);
    expect(await as(site, "khalid").review("week-9-sent")).toEqual(refused);
    expect(await stepState(site.db)).toEqual(before);
    for (const status of ["todo", "in_progress", "done"]) {
      await set(site, "week-9", status, true);
      before = await stepState(site.db);
      expect(await as(site, "khalid").review("week-9-sent"), status).toEqual(refused);
      expect(await stepState(site.db)).toEqual(before);
    }
  });

  test("to an old submission changes nothing, also after the work was sent again", async ({ site }) => {
    // Week 11 was returned; its old submission has its answer.
    expect(await as(site, "omar").send("week-11", "Fixed the keys")).toEqual({ outcome: "ok" });
    const before = await stepState(site.db);
    // Khalid gave that answer, to return it; approving the old one now is another answer.
    expect(await as(site, "khalid").review("week-11-sent")).toEqual({ outcome: "answeredByYou" });
    expect(await as(site, "sara").review("week-11-sent")).toEqual({ outcome: "answered" });
    // Saying the same again, decision and comment, is a retry; other words would be lost.
    const [{ comment }] = await reviews(site, "week-11");
    expect(await as(site, "khalid").review("week-11-sent", "returned", comment)).toEqual({ outcome: "ok" });
    expect(await as(site, "khalid").review("week-11-sent", "returned", "Again")).toEqual({ outcome: "answeredByYou" });
    expect(await as(site, "sara").review("week-11-sent", "returned", "Me too")).toEqual({ outcome: "answered" });
    expect(await stepState(site.db)).toEqual(before);
    const [, again] = await submissions(site, "week-11");
    expect(await as(site, "khalid").review(again.id)).toEqual({ outcome: "ok" });
    expect((await reviews(site, "week-11")).map((r) => r.decision)).toEqual(["returned", "approved"]);
  });

  for (const [first, second, status] of [["approved", "returned", "done"], ["returned", "approved", "in_progress"]] as const) {
    test(`repeated by the same mentor is accepted and saved once: ${first}`, async ({ site }) => {
      const khalid = as(site, "khalid");
      expect(await khalid.review("week-9-sent", first, "First words")).toEqual({ outcome: "ok" });
      const before = await stepState(site.db);
      const [saved] = await reviews(site, "week-9");
      // The same answer again, as after a lost reply; spaces around it do not count.
      for (const comment of ["First words", "  First words\r\n "]) {
        expect(await khalid.review("week-9-sent", first, comment), comment).toEqual({ outcome: "ok" });
      }
      // Other words must not be dropped while saying they were saved.
      for (const comment of ["Other words", "First words.", "first words"]) {
        expect(await khalid.review("week-9-sent", first, comment), comment).toEqual({ outcome: "answeredByYou" });
      }
      expect(await khalid.review("week-9-sent", second, "Changed my mind")).toEqual({ outcome: "answeredByYou" });
      expect(await reviews(site, "week-9")).toEqual([saved]);
      expect(await stepState(site.db)).toEqual(before);
      expect((await step(site, "week-9")).status).toBe(status);
      // No longer assigned: told nothing, not even about their own answer.
      await site.db.query(`DELETE FROM "MentorAssignment" WHERE "mentorId" = 'khalid'`);
      expect(await khalid.review("week-9-sent", first, "First words")).toEqual(refused);
    });
  }

  test("repeated without the comment or with one added is another answer", async ({ site }) => {
    const khalid = as(site, "khalid");
    expect(await khalid.review("week-9-sent", "approved", "")).toEqual({ outcome: "ok" });
    const before = await stepState(site.db);
    // Blank is the same as no comment.
    for (const comment of ["", "   \n ", null]) {
      expect(await khalid.review("week-9-sent", "approved", comment), JSON.stringify(comment)).toEqual({ outcome: "ok" });
    }
    expect(await khalid.review("week-9-sent", "approved", "Added later")).toEqual({ outcome: "answeredByYou" });
    expect(await stepState(site.db)).toEqual(before);

    await site.reset();
    expect(await khalid.review("week-9-sent", "approved", "Good")).toEqual({ outcome: "ok" });
    expect(await khalid.review("week-9-sent", "approved", "")).toEqual({ outcome: "answeredByYou" });
  });

  test("sent with two comments at once by one mentor saves one and says so about the other", async ({ site }) => {
    const answers = await Promise.all(["One", "Two"].map((c) => as(site, "khalid").review("week-9-sent", "approved", c)));
    expect(answers.map((a) => a.outcome).sort()).toEqual(["answeredByYou", "ok"]);
    const [saved, extra] = await reviews(site, "week-9");
    expect(saved.comment).toBe(answers[0].outcome === "ok" ? "One" : "Two");
    expect(extra).toBeUndefined();
  });

  test("sent twice at once by one mentor counts once", async ({ site }) => {
    const answers = await Promise.all(Array.from({ length: 4 }, () => as(site, "khalid").review("week-9-sent")));
    expect(answers).toEqual(Array(4).fill({ outcome: "ok" }));
    expect(await reviews(site, "week-9")).toHaveLength(1);
  });

  test("from two mentors at once: the first counts and the other is told", async ({ site }) => {
    for (let round = 0; round < 4; round++) {
      await site.reset();
      const answers = await Promise.all([
        as(site, "khalid").review("week-9-sent", "approved"),
        as(site, "sara").review("week-9-sent", "returned", "Please add a test."),
      ]);
      expect(answers.map((a) => a.outcome).sort()).toEqual(["answered", "ok"]);
      const saved = await reviews(site, "week-9");
      expect(saved).toHaveLength(1);
      const winner = answers[0].outcome === "ok" ? ["khalid", "done"] : ["sara", "in_progress"];
      expect([saved[0].reviewerId, (await step(site, "week-9")).status]).toEqual(winner);
    }
  });
});

test.describe("switched off or addressed to another site", () => {
  test("no action changes anything", async ({ site }) => {
    const calls: [string, string, unknown[]][] = [
      ["omar", "startStep", ["week-13"]],
      ["omar", "sendStep", ["week-10", "x", ""]],
      ["omar", "markStepDone", ["week-12"]],
      ["sara", "reviewSubmission", ["week-9-sent", "approved", ""]],
    ];
    await set(site, "week-12", "in_progress");
    const before = await stepState(site.db);
    for (const [viewer, name, args] of calls) {
      const { answer } = await call(site.url, viewer, name, args, "evil.example");
      expect(answer, `foreign host ${name}`).toEqual(refused);
    }
    const off = await startApp(site.databaseUrl, { VIEW_AS: undefined });
    try {
      for (const [viewer, name, args] of calls) {
        const { answer } = await call(off.url, viewer, name, args);
        expect(answer, `view as off ${name}`).toEqual(refused);
      }
      // And a page on another site cannot call them for the visitor.
      for (const [viewer, name, args] of calls) {
        const got = await callAction(site.url, name, args, { cookie: `view-as=${viewer}`, origin: "https://evil.example" });
        expect(got.status, name).toBeGreaterThanOrEqual(400);
      }
      expect((await send(`${off.url}/en/dashboard/steps/month-3`)).status).toBe(404);
    } finally {
      await off.stop();
    }
    expect(await stepState(site.db)).toEqual(before);
  });
});
