// A second copy of the built app, for tests that need their own database or environment, and a
// relay in front of PostgreSQL that can be taken down.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { connect, createServer, type AddressInfo, type Socket } from "node:net";

async function freePort() {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  server.close();
  return port;
}

export async function startApp(databaseUrl: string, env: Record<string, string> = {}) {
  const port = await freePort();
  const child = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    { env: { ...process.env, ...env, DATABASE_URL: databaseUrl } },
  );
  let log = "";
  child.stdout.on("data", (chunk) => (log += chunk));
  child.stderr.on("data", (chunk) => (log += chunk));
  const url = `http://127.0.0.1:${port}`;
  const stop = async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill();
    await once(child, "exit");
  };
  for (let attempt = 0; attempt < 150; attempt++) {
    // The home page needs no database.
    if (await fetch(`${url}/en`).then((r) => r.ok, () => false)) return { url, log: () => log, stop };
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  await stop();
  throw new Error(`The app did not start:\n${log}`);
}

/** `up` passes connections on, `down` refuses them, `silent` accepts them and never answers. */
export async function startRelay(databaseUrl: string) {
  const target = new URL(databaseUrl);
  const port = await freePort();
  const sockets = new Set<Socket>();
  let mode: "up" | "down" | "silent" = "up";
  const track = (socket: Socket) => {
    sockets.add(socket);
    socket.on("error", () => {});
    socket.on("close", () => sockets.delete(socket));
  };
  const server = createServer((client) => {
    track(client);
    if (mode === "silent") return;
    if (mode === "down") return void client.destroy();
    const upstream = connect(Number(target.port || 5432), target.hostname);
    track(upstream);
    client.pipe(upstream).pipe(client);
    client.on("close", () => upstream.destroy());
    upstream.on("close", () => client.destroy());
  }).listen(port, "127.0.0.1");
  await once(server, "listening");
  const url = new URL(databaseUrl);
  url.hostname = "127.0.0.1";
  url.port = String(port);
  const set = (next: typeof mode) => {
    mode = next;
    for (const socket of sockets) socket.destroy();
  };
  return {
    url: url.toString(),
    set,
    stop: async () => {
      set("down");
      server.close();
    },
  };
}
