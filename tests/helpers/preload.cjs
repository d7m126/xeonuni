// Loaded into the seed's process before it starts, with `node --require`.
/* eslint-disable @typescript-eslint/no-require-imports */
const net = require("node:net");

// Report every connection, and never let one leave this computer.
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const [first, second] = Array.isArray(args[0]) ? args[0] : args;
  const host = typeof first === "object" ? (first.path ?? first.host) : typeof first === "number" ? second : first;
  // tsx talks to itself over a pipe in the temporary folder.
  if (/[\\/]tsx-[^\\/]*[\\/][^\\/]*\.pipe$/.test(String(host))) return connect.apply(this, args);
  process.stderr.write(`CONNECT ${host}\n`);
  if (!["localhost", "127.0.0.1", "::1"].includes(host)) throw new Error(`blocked connection to ${host}`);
  return connect.apply(this, args);
};

// FAKE_NOW fixes the clock.
if (process.env.FAKE_NOW) {
  const now = Date.parse(process.env.FAKE_NOW);
  globalThis.Date = class extends Date {
    constructor(...args) {
      super(...(args.length ? args : [now]));
    }
    static now() {
      return now;
    }
  };
}
