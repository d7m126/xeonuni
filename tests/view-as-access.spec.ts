// Who may read what, asked of the server and of the data functions directly. No browser.
import { expect, test } from "@playwright/test";
import { connect } from "node:net";
import { Client } from "pg";
import { paths, people } from "../prisma/sample-data";
import ar from "../messages/ar.json";
import en from "../messages/en.json";
import {
  getBigStep,
  getTraineeDashboard,
  getTraineeList,
  getTraineeName,
  getTrack,
} from "../src/lib/dashboard/get-trainee-dashboard";
import { startApp, startRelay } from "./helpers/app";
import { createSampleDatabase } from "./helpers/database";
import { callViewAs, read, send, setCookies, suiteUrl } from "./helpers/http";
import { everyone, withoutMenu } from "./helpers/people";

const locales = ["en", "ar"] as const;
const messages = { en, ar };
const trainees = ["omar", "lina"] as const;

/** Which trainees each person may read. */
const reads: Record<string, readonly string[]> = {
  omar: ["omar"],
  lina: ["lina"],
  khalid: ["omar"],
  sara: ["omar", "lina"],
  noura: ["omar", "lina"],
};

const tracksOf = (id: string) => paths.filter((p) => p.traineeId === id && p.kind === "self_learning");
const mainOf = (id: string) => paths.find((p) => p.traineeId === id && p.kind !== "self_learning")!;

/** The addresses under one trainee, after /dashboard: who owns the content and whether it is private. */
const addresses = [
  ...trainees.flatMap((owner) => [
    { owner, private: false, at: `/steps/${mainOf(owner).bigSteps[0].id}` },
    ...tracksOf(owner).flatMap((track) => [
      { owner, private: track.state === "private", at: `/tracks/${track.id}` },
      { owner, private: track.state === "private", at: `/tracks/${track.id}/${track.bigSteps[0].id}` },
    ]),
  ]),
];

/** Addresses of the same shapes as the real ones, for things that do not exist. */
const unknownFor = (at: string) => {
  const [, kind, , big] = at.split("/");
  return `/${kind}/no-such-thing${big ? "/no-such-step" : ""}`;
};

/**
 * A response with React's random keys and every segment of both addresses blanked out, so that the
 * answers to two addresses can be compared. Its rows are sorted: they stream in any order.
 */
function blank(body: string, ...compared: string[]) {
  const fixed = ["", "trainees", "steps", "tracks"];
  const segments = [...new Set(compared.flatMap((address) => address.split("/")))]
    .filter((segment) => !fixed.includes(segment))
    .sort((a, b) => b.length - a.length);
  const rows = body
    .replaceAll('"])</script><script>self.__next_f.push([1,"', "")
    .replace(/[\w-]{21}[vm](?=\\?")/g, "key")
    .split(/\\n|\n/)
    .sort()
    .join("\n");
  return segments.reduce((out, s) => out.replaceAll(s, "~"), rows);
}

/** What a visitor sees of a response: the text of <main>, without tags and scripts. */
const visible = (html: string) =>
  (html.match(/<main[^>]*>([\s\S]*?)<\/main>/)?.[1] ?? "")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&#x27;", "'")
    .replace(/\s+/g, " ");

/** What someone wrote in sample data: not ids, states or dates. */
const written = (value: unknown, key = ""): string[] =>
  typeof value === "string"
    ? ["en", "ar", "text", "notes", "comment"].includes(key) ? [value] : []
    : value && typeof value === "object"
      ? Object.entries(value).flatMap(([k, v]) => written(v, k))
      : [];

/** Every text of the private tracks that nothing else also uses. */
function privateWords(owner?: string) {
  const isPrivate = (p: (typeof paths)[number]) => p.state === "private" && (!owner || p.traineeId === owner);
  const secret = paths.filter(isPrivate);
  const open = JSON.stringify([paths.filter((p) => p.state !== "private"), en, ar, people]);
  const ids = secret.flatMap((p) => [p.id, ...p.bigSteps.map((b) => b.id), ...p.bigSteps.flatMap((b) => b.steps.map((s) => s.id))]);
  const texts = secret.flatMap((p) => written([p.title, p.goal, p.bigSteps]));
  // Short ids ("outline", "practice") are ordinary words.
  return [...new Set([...texts, ...ids.filter((id) => id.includes("-") || id === "speaking")])].filter(
    (word) => word.length >= 7 && !open.includes(word),
  );
}

// Nothing here depends on the size of the screen.
test.beforeEach(({}, info) => test.skip(info.project.name !== "computer", "no browser is used"));

test.describe("what each person gets at every kind of address", () => {
  for (const viewer of everyone) {
    for (const locale of locales) {
      test(`${viewer.id} ${locale}`, async () => {
        const base = `${suiteUrl}/${locale}/dashboard`;
        const gone = new Map<string, Awaited<ReturnType<typeof read>>>();
        const expectUnknown = async (at: string, unknownAt: string) => {
          if (!gone.has(unknownAt)) {
            const unknown = await read(base + unknownAt, viewer.id);
            expect(unknown.status, unknownAt).toBe(404);
            gone.set(unknownAt, unknown);
          }
          const unknown = gone.get(unknownAt)!;
          const got = await read(base + at, viewer.id);
          expect(got.status, at).toBe(404);
          expect(got.html, at).toContain("NEXT_HTTP_ERROR_FALLBACK;404");
          expect(blank(got.html, at, unknownAt), at).toBe(blank(unknown.html, at, unknownAt));
          expect(blank(got.data, at, unknownAt), at).toBe(blank(unknown.data, at, unknownAt));
        };
        const expectAllowed = async (at: string) => {
          const got = await read(base + at, viewer.id);
          expect(got.status, at).toBe(200);
          expect(got.html, at).not.toContain("NEXT_HTTP_ERROR_FALLBACK");
          expect(visible(got.html), at).not.toBe("");
        };

        await expectAllowed("");

        // The trainee's own addresses.
        for (const address of addresses) {
          if (viewer.role === "trainee" && address.owner === viewer.id) await expectAllowed(address.at);
          else await expectUnknown(address.at, unknownFor(address.at));
        }

        // A named trainee's addresses, for mentors and the admin only.
        for (const owner of trainees) {
          const may = viewer.role !== "trainee" && reads[viewer.id].includes(owner);
          const root = `/trainees/${owner}`;
          if (may) await expectAllowed(root);
          else await expectUnknown(root, "/trainees/nobody");
          for (const address of addresses) {
            const at = root + address.at;
            if (may && address.owner === owner && !address.private) await expectAllowed(at);
            else await expectUnknown(at, root + unknownFor(address.at));
          }
        }
        // Not a trainee.
        for (const id of ["khalid", "noura"]) await expectUnknown(`/trainees/${id}`, "/trainees/nobody");
      });
    }
  }
});

test.describe("what is sent about other people and private tracks", () => {
  // Second-person texts: everything that says "you" or "your" in English, in the page's language.
  const secondPerson = (locale: "en" | "ar") => {
    const leaves = (value: object, at: string[] = []): [string[], string][] =>
      Object.entries(value).flatMap(([key, v]) =>
        typeof v === "string" ? [[[...at, key], v] as [string[], string]] : leaves(v, [...at, key]),
      );
    return leaves(en)
      // "My trainees" and its like are the mentor's own words.
      .filter(([key, text]) => /\b(you|your|my)\b/i.test(text) && !["home", "viewAs", "trainees"].includes(key[0]))
      .map(([key]) => {
        const text = key.reduce((o, k) => (o as never)[k], messages[locale] as object) as unknown as string;
        // The longest fixed part of a message with placeholders.
        const fixed = text.split(/\{(?:[^{}]|\{[^{}]*\})*\}|<[^>]+>/).sort((a, b) => b.length - a.length)[0];
        return { key: key.join("."), text: (key.join(".").startsWith("whoCanSee.mentors") ? messages[locale].whoCanSee.title : fixed).trim() };
      });
  };

  const allowedPages = (viewer: string) => [
    "",
    ...reads[viewer].flatMap((owner) => [
      `/trainees/${owner}`,
      ...addresses.filter((a) => a.owner === owner && !a.private).map((a) => `/trainees/${owner}${a.at}`),
    ]),
  ];

  for (const viewer of ["khalid", "sara", "noura"]) {
    for (const locale of locales) {
      test(`${viewer} gets no private track and no text addressed to a trainee ${locale}`, async () => {
        const secret = privateWords();
        expect(secret.length).toBeGreaterThan(8);
        const personal = secondPerson(locale);
        expect(personal.length).toBeGreaterThan(8);
        for (const at of allowedPages(viewer)) {
          const got = await read(`${suiteUrl}/${locale}/dashboard${at}`, viewer);
          expect(got.status, at).toBe(200);
          for (const word of secret) expect(got.sent, `${at}: ${word}`).not.toContain(word);
          for (const { key, text } of personal) expect(visible(got.html), `${at}: ${key}`).not.toContain(text);
        }
      });
    }
  }

  for (const [viewer, other] of [["omar", "lina"], ["lina", "omar"]] as const) {
    for (const locale of locales) {
      test(`${viewer} gets nothing of ${other}'s beyond the name in the menu ${locale}`, async () => {
        const own = JSON.stringify([paths.filter((p) => p.traineeId === viewer), en, ar]);
        const theirs = [
          ...Object.values(people.find((p) => p.id === other)!.name),
          ...paths.filter((p) => p.traineeId === other).flatMap((p) => written([p.title, p.goal, p.bigSteps])),
        ].filter((word) => word!.length >= 8 && !own.includes(word!)) as string[];
        expect(theirs.length).toBeGreaterThan(1);
        const mine = ["", ...addresses.filter((a) => a.owner === viewer).map((a) => a.at)];
        for (const at of [...mine, `/trainees/${other}`, `/tracks/${tracksOf(other)[0].id}`]) {
          const got = await read(`${suiteUrl}/${locale}/dashboard${at}`, viewer);
          const sent = withoutMenu(got.sent);
          for (const word of theirs) expect(sent, `${at}: ${word}`).not.toContain(word);
          // The names in the menu come with an id and a role, and nothing else.
          for (const list of got.data.match(/"people":\[[^\]]*\]/g) ?? []) {
            for (const person of JSON.parse(`{${list}}`).people) {
              expect(Object.keys(person).sort()).toEqual(["id", "name", "role"]);
            }
          }
        }
      });
    }
  }

  test("comments and ratings on a private step reach nobody else", async () => {
    const database = await createSampleDatabase();
    const db = new Client({ connectionString: database.url });
    await db.connect();
    const app = await startApp(database.url);
    try {
      await db.query(`INSERT INTO "Feedback" ("id", "traineeId", "authorId", "comment", "stepId", "createdAt")
        VALUES ('secret-feedback', 'lina', 'sara', 'Secret window comment', 'lina-window', now() + interval '1 day')`);
      await db.query(`INSERT INTO "StepReview" ("id", "stepId", "reviewerId", "decision", "comment", "createdAt")
        VALUES ('secret-review', 'lina-window', 'sara', 'returned', 'Secret review words', now() + interval '1 day')`);
      for (const viewer of ["sara", "noura"]) {
        for (const locale of locales) {
          for (const at of ["", "/trainees/lina", "/trainees/lina/steps/lina-welcome", "/trainees/lina/tracks/lina-photography/lina-light"]) {
            const got = await read(`${app.url}/${locale}/dashboard${at}`, viewer);
            expect(got.sent, `${viewer} ${at}`).not.toContain("Secret");
          }
        }
      }
    } finally {
      await app.stop();
      await db.end();
      await database.drop();
    }
  });
});

test.describe("the data functions", () => {
  for (const viewer of everyone) {
    for (const locale of locales) {
      test(`refuse ${viewer.id} whatever is not theirs to read ${locale}`, async () => {
        const list = await getTraineeList(locale, viewer);
        expect(list.map((t) => t.id)).toEqual(reads[viewer.id]);
        for (const owner of [...trainees, "khalid", "noura", "nobody"]) {
          const may = reads[viewer.id].includes(owner);
          const own = may && viewer.role === "trainee";
          const data = await getTraineeDashboard(locale, viewer, owner);
          expect(data !== undefined, owner).toBe(may);
          expect((await getTraineeName(locale, viewer, owner)) !== undefined, owner).toBe(may);
          // Who sees a page is told to its own trainee only.
          expect(data?.viewers !== undefined, owner).toBe(own);
          if (data) {
            const visibleTracks = tracksOf(owner).filter((t) => own || t.state !== "private").map((t) => t.id);
            expect(data.tracks.map((t) => t.id).sort()).toEqual(visibleTracks.sort());
          }
          for (const path of paths) {
            const big = path.bigSteps[0].id;
            const isTrack = path.kind === "self_learning";
            const allowed = may && path.traineeId === owner && (own || path.state !== "private");
            const got = await getBigStep(locale, viewer, big, isTrack ? path.id : undefined, owner);
            expect(got !== undefined, `${owner} ${path.id} ${big}`).toBe(allowed);
            if (isTrack) {
              expect((await getTrack(locale, viewer, path.id, owner)) !== undefined, `${owner} ${path.id}`).toBe(allowed);
            }
          }
          expect(await getTrack(locale, viewer, "no-such-track", owner)).toBeUndefined();
          expect(await getBigStep(locale, viewer, "no-such-step", undefined, owner)).toBeUndefined();
        }
      });
    }
  }
});

test.describe("the view as action", () => {
  const dashboard = async (cookie?: string, locale = "en") => {
    const got = await read(`${suiteUrl}/${locale}/dashboard`, cookie);
    expect(got.status).toBe(200);
    return visible(got.html);
  };

  for (const locale of locales) {
    test(`sets the cookie for each person and goes to the dashboard ${locale}`, async () => {
      for (const { id } of everyone) {
        const got = await callViewAs(suiteUrl, [id, locale]);
        const cookie = setCookies(got).find((c) => c.startsWith("view-as="))!;
        expect(cookie).toMatch(new RegExp(`^view-as=${id};`));
        expect(cookie).toContain("HttpOnly");
        expect(cookie).toMatch(/SameSite=lax/i);
        // Over plain http a Secure cookie would be thrown away.
        expect(cookie).not.toMatch(/;\s*Secure/i);
        expect(got.headers["x-action-redirect"]).toBe(`/${locale}/dashboard;push`);
      }
    });
  }

  test("ignores anything that is not a person's id", async () => {
    for (const id of ["nobody", "", "../omar", "sara; Path=/", "' OR 1=1 --", "a".repeat(5000), null, ["sara"], { id: "sara" }, 7]) {
      const got = await callViewAs(suiteUrl, [id, "en"]);
      const sent = setCookies(got).filter((c) => c.startsWith("view-as="));
      // An array of one id is that id as text, which anyone may choose anyway.
      if (Array.isArray(id)) continue;
      expect(sent, JSON.stringify(id)).toEqual([]);
      expect(got.headers["x-action-redirect"]).toBe("/en/dashboard;push");
    }
    const none = await callViewAs(suiteUrl, []);
    expect(setCookies(none).filter((c) => c.startsWith("view-as="))).toEqual([]);
  });

  test("goes to the default language when the language is bad or missing", async () => {
    for (const locale of ["zz", "", "//evil.example", "https://evil.example", undefined, null]) {
      const got = await callViewAs(suiteUrl, ["sara", locale]);
      expect(got.headers["x-action-redirect"], String(locale)).toBe("/en/dashboard;push");
    }
  });

  for (const locale of locales) {
    test(`a tampered cookie shows the default person ${locale}`, async () => {
      const omars = await dashboard(undefined, locale);
      expect(omars).toContain(people.find((p) => p.id === "omar")!.name[locale]);
      for (const cookie of ["nobody", "", "SARA", "../sara", "%27%20OR%201=1", "a".repeat(3000), "sara%00"]) {
        expect(await dashboard(cookie, locale), cookie).toBe(omars);
      }
      expect(await dashboard("sara", locale)).not.toBe(omars);
    });
  }
});

const dashboards = ["", "/steps/web-pages", "/tracks/design", "/tracks/design/basics", "/trainees/omar", "/trainees/omar/tracks/design"];

async function expectOff(url: string, locale: string, host?: string) {
  const headers: Record<string, string> = host ? { host } : {};
  for (const viewer of [undefined, "omar", "sara", "noura"]) {
    for (const at of dashboards) {
      const got = await send(`${url}/${locale}/dashboard${at}`, {
        headers: { ...headers, ...(viewer ? { cookie: `view-as=${viewer}` } : {}) },
      });
      expect(got.status, `${viewer} ${at}`).toBe(404);
      expect(got.body).toContain("NEXT_HTTP_ERROR_FALLBACK;404");
      expect(got.body).not.toContain('aria-haspopup="menu"');
      for (const person of people) expect(got.body).not.toContain(person.name[locale as "en" | "ar"]!);
    }
  }
  const home = await send(`${url}/${locale}`, { headers });
  expect(home.status).toBe(200);
  for (const person of ["sara", "omar", "nobody"]) {
    const got = await callViewAs(url, [person, locale], { host });
    expect(setCookies(got).filter((c) => c.startsWith("view-as=")), person).toEqual([]);
    expect(got.headers["x-action-redirect"]).toBeUndefined();
    expect(got.status).toBe(404);
  }
}

test.describe("when view as is off", () => {
  for (const [name, env] of [
    ["VIEW_AS is not set", { VIEW_AS: undefined }],
    ["VIEW_AS is not exactly on", { VIEW_AS: "true" }],
  ] as const) {
    for (const locale of locales) {
      test(`${name}: nothing is shown or read ${locale}`, async () => {
        const database = await createSampleDatabase();
        const relay = await startRelay(database.url);
        const app = await startApp(relay.url, env);
        try {
          await expectOff(app.url, locale);
          expect(relay.connections()).toBe(0);
        } finally {
          await app.stop();
          await relay.stop();
          await database.drop();
        }
      });
    }
  }

  for (const locale of locales) {
    test(`a database address that is not this computer's: nothing is shown or read ${locale}`, async () => {
      const database = await createSampleDatabase();
      // Also a loopback address, but not one of the names that count as this computer.
      const relay = await startRelay(database.url, "127.0.0.2");
      const app = await startApp(relay.url);
      try {
        await expectOff(app.url, locale);
        expect(relay.connections()).toBe(0);
      } finally {
        await app.stop();
        await relay.stop();
        await database.drop();
      }
    });

    test(`a request addressed to another host: nothing is shown or read ${locale}`, async () => {
      const database = await createSampleDatabase();
      const relay = await startRelay(database.url);
      const app = await startApp(relay.url);
      try {
        const { port } = new URL(app.url);
        for (const host of ["evil.example", `localhost.evil.example:${port}`, `127.0.0.1.evil.example`, "192.168.1.20:3000"]) {
          await expectOff(app.url, locale, host);
        }
        expect(relay.connections()).toBe(0);
        // The same app answers to this computer's names.
        for (const host of [`localhost:${port}`, `LOCALHOST:${port}`, `[::1]:${port}`, "127.0.0.1"]) {
          const got = await send(`${app.url}/${locale}/dashboard`, { headers: { host } });
          expect(got.status, host).toBe(200);
        }
        expect(relay.connections()).toBeGreaterThan(0);
      } finally {
        await app.stop();
        await relay.stop();
        await database.drop();
      }
    });
  }

  for (const locale of locales) {
    test(`the home page works without a database and has no menu ${locale}`, async () => {
      const app = await startApp("postgresql://nobody@127.0.0.1:1/none");
      try {
        const got = await send(`${app.url}/${locale}`);
        expect(got.status).toBe(200);
        expect(got.body).not.toContain('aria-haspopup="menu"');
        expect(app.log()).not.toContain("Error");
      } finally {
        await app.stop();
      }
    });
  }
});

test.describe("the one test site named in VIEW_AS_HOST", () => {
  const site = "test-site.example.com";
  const lookalikes = [
    `www.${site}`,
    `${site}.evil.example`,
    `evil-${site}`,
    `${site}evil`,
    "test-site.example",
    "example.com",
    "evil.example",
  ];

  /** An app of its own, with the connections to its database counted. */
  async function withSite(
    env: Record<string, string | undefined>,
    run: (url: string, connections: () => number) => Promise<void>,
    relayHost?: string,
  ) {
    const database = await createSampleDatabase();
    const relay = await startRelay(database.url, relayHost);
    const app = await startApp(relay.url, env);
    try {
      await run(app.url, relay.connections);
    } finally {
      await app.stop();
      await relay.stop();
      await database.drop();
    }
  }

  /** The status for a request with an empty Host, which Node's own client would fill in. */
  const withEmptyHost = (url: string, path: string) =>
    new Promise<number>((resolve, reject) => {
      let answer = "";
      const { port, hostname } = new URL(url);
      const socket = connect(Number(port), hostname, () =>
        socket.write(`GET ${path} HTTP/1.1\r\nHost: \r\nConnection: close\r\n\r\n`),
      );
      socket.on("data", (chunk) => (answer += chunk));
      socket.on("end", () => resolve(Number(answer.split(" ")[1])));
      socket.on("error", reject);
    });

  async function expectOn(url: string, locale: "en" | "ar", host: string) {
    const got = await send(`${url}/${locale}/dashboard`, { headers: { host, cookie: "view-as=sara" } });
    expect(got.status, host).toBe(200);
    expect(got.body, host).toContain('aria-haspopup="menu"');
    expect(visible(got.body), host).toContain(messages[locale].trainees.mine);
  }

  for (const locale of locales) {
    test(`works on that host, in any case and with a port, and on no other ${locale}`, async () => {
      // Typed carelessly: the case and the spaces around it do not matter.
      await withSite({ VIEW_AS_HOST: "  Test-Site.Example.COM " }, async (url, connections) => {
        for (const host of lookalikes) await expectOff(url, locale, host);
        expect(connections()).toBe(0);
        for (const host of [site, site.toUpperCase(), `${site}:443`, `Test-Site.example.com:8080`]) {
          await expectOn(url, locale, host);
        }
        // This computer still counts too.
        await expectOn(url, locale, new URL(url).host);
      });
    });

    for (const [name, value] of [["empty", ""], ["blank", "   "], ["unset", undefined]] as const) {
      test(`${name}: only this computer counts ${locale}`, async () => {
        await withSite({ VIEW_AS_HOST: value }, async (url, connections) => {
          await expectOff(url, locale, site);
          // An empty name must not match an empty setting.
          expect(await withEmptyHost(url, `/${locale}/dashboard`)).toBe(404);
          expect(connections()).toBe(0);
          await expectOn(url, locale, new URL(url).host);
        });
      });
    }

    test(`does not switch view as on by itself ${locale}`, async () => {
      await withSite({ VIEW_AS_HOST: site, VIEW_AS: undefined }, async (url, connections) => {
        await expectOff(url, locale, site);
        await expectOff(url, locale);
        expect(connections()).toBe(0);
      });
    });

    test(`does not allow a database on another computer ${locale}`, async () => {
      await withSite(
        { VIEW_AS_HOST: site },
        async (url, connections) => {
          await expectOff(url, locale, site);
          expect(connections()).toBe(0);
        },
        "127.0.0.2",
      );
    });

    test(`switching works behind an https proxy, with a Secure cookie ${locale}`, async () => {
      await withSite({ VIEW_AS_HOST: site }, async (url) => {
        for (const forwardedHost of [undefined, site]) {
          const got = await callViewAs(url, ["sara", locale], { host: site, origin: `https://${site}`, forwardedHost });
          expect(got.headers["x-action-redirect"], String(forwardedHost)).toBe(`/${locale}/dashboard;push`);
          const cookie = setCookies(got).find((c) => c.startsWith("view-as="))!;
          expect(cookie).toMatch(/^view-as=sara;/);
          expect(cookie).toMatch(/;\s*Secure/i);
          expect(cookie).toContain("HttpOnly");
          expect(cookie).toMatch(/SameSite=lax/i);
          await expectOn(url, locale, site);
        }
      });
    });

    test(`every host a proxy forwards for must be allowed too ${locale}`, async () => {
      await withSite({ VIEW_AS_HOST: site }, async (url, connections) => {
        const own = new URL(url).host;
        const local = "127.0.0.1";
        const forwarded = (host: string, names: string) =>
          send(`${url}/${locale}/dashboard`, {
            headers: { host, "x-forwarded-host": names, cookie: "view-as=sara" },
          });
        const off = [
          [local, "evil.example"],
          [local, `www.${site}`],
          [local, `${site}, evil.example`],
          [local, `evil.example, ${site}`],
          [local, `${site},localhost, evil.example`],
          [site, "evil.example"],
          [site, `${site}.evil.example`],
          // An allowed forwarded name does not make up for a Host that is not allowed.
          ["evil.example", site],
          ["evil.example", local],
        ];
        for (const [host, names] of off) {
          const got = await forwarded(host, names);
          expect(got.status, `${host} <- ${names}`).toBe(404);
          expect(got.body, `${host} <- ${names}`).not.toContain('aria-haspopup="menu"');
          // The switch is refused too, even when the page's origin is that forwarded name.
          const call = await callViewAs(url, ["sara", locale], {
            host,
            origin: `https://${names.split(",")[0]}`,
            forwardedHost: names,
          });
          expect(call.status, `${host} <- ${names}`).toBeGreaterThanOrEqual(400);
          expect(setCookies(call).filter((c) => c.startsWith("view-as=")), names).toEqual([]);
        }
        expect(connections()).toBe(0);

        const on = [
          [local, site],
          [own, `${site}:443`],
          [local, site.toUpperCase()],
          [local, `${site}, ${site}`],
          [local, `${site},localhost:3000, 127.0.0.1`],
          [site, site],
          [site, `localhost, ${site}`],
        ];
        for (const [host, names] of on) {
          const got = await forwarded(host, names);
          expect(got.status, `${host} <- ${names}`).toBe(200);
          expect(visible(got.body), names).toContain(messages[locale].trainees.mine);
        }
        const call = await callViewAs(url, ["sara", locale], { host: local, origin: `https://${site}`, forwardedHost: site });
        expect(call.headers["x-action-redirect"]).toBe(`/${locale}/dashboard;push`);
        expect(setCookies(call).find((c) => c.startsWith("view-as="))).toMatch(/^view-as=sara;.*Secure/i);
      });
    });

    test(`refuses to switch for a page on another site ${locale}`, async () => {
      await withSite({ VIEW_AS_HOST: site }, async (url, connections) => {
        for (const origin of ["https://evil.example", `https://${site}.evil.example`, `https://www.${site}`, "null"]) {
          for (const forwardedHost of [undefined, site]) {
            const got = await callViewAs(url, ["sara", locale], { host: site, origin, forwardedHost });
            expect(got.status, origin).toBeGreaterThanOrEqual(400);
            expect(setCookies(got).filter((c) => c.startsWith("view-as=")), origin).toEqual([]);
            expect(got.headers["x-action-redirect"], origin).toBeUndefined();
          }
        }
        expect(connections()).toBe(0);
      });
    });
  }
});
