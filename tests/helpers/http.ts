// Requests to the app without a browser, so that any cookie, Host or action argument can be sent.
import { readFileSync } from "node:fs";
import { request } from "node:http";

export const suiteUrl = "http://127.0.0.1:3100";

export type Sent = { status: number; headers: Record<string, string | string[] | undefined>; body: string };

/** Unlike `fetch`, this sends the Host header it is given. */
export function send(
  url: string,
  { method = "GET", headers = {}, body }: { method?: string; headers?: Record<string, string>; body?: string } = {},
) {
  return new Promise<Sent>((resolve, reject) => {
    const req = request(url, { method, headers }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => (text += chunk));
      res.on("end", () => resolve({ status: res.statusCode!, headers: res.headers, body: text }));
    });
    req.on("error", reject);
    req.end(body);
  });
}

/** One page as `viewer`: the HTML and, as a navigation inside the app fetches it, the page data. */
export async function read(url: string, viewer?: string) {
  const headers: Record<string, string> = viewer === undefined ? {} : { cookie: `view-as=${viewer}` };
  const html = await send(url, { headers });
  let data = await send(url, { headers: { ...headers, rsc: "1" } });
  // Next first redirects to the same address with a cache key.
  if (data.status === 307) {
    data = await send(new URL(data.headers.location as string, url).href, { headers: { ...headers, rsc: "1" } });
  }
  return { status: html.status, html: html.body, data: data.body, sent: html.body + data.body };
}

const actions = () =>
  JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8")).node as Record<string, unknown>;

/** Calls the "view as" action directly, as any client can. */
export function callViewAs(
  url: string,
  args: unknown[],
  {
    host,
    cookie,
    origin,
    forwardedHost,
  }: { host?: string; cookie?: string; origin?: string; forwardedHost?: string } = {},
) {
  const ids = Object.keys(actions());
  if (ids.length !== 1) throw new Error(`Expected one server action, found ${ids.length}`);
  const { host: ownHost } = new URL(url);
  return send(`${url}/en/dashboard`, {
    method: "POST",
    headers: {
      "next-action": ids[0],
      "content-type": "text/plain;charset=UTF-8",
      accept: "text/x-component",
      // The origin matches the Host, so Next's own cross-site check is not what answers.
      origin: origin ?? `http://${host ?? ownHost}`,
      host: host ?? ownHost,
      ...(cookie ? { cookie } : {}),
      // What a proxy in front of the app adds.
      ...(forwardedHost ? { "x-forwarded-host": forwardedHost, "x-forwarded-proto": "https" } : {}),
    },
    body: JSON.stringify(args),
  });
}

export const setCookies = ({ headers }: Sent) => [headers["set-cookie"] ?? []].flat() as string[];
