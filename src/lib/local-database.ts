// No `server-only` or `@/` imports: the seed runs this in plain Node too.
export const localHosts = ["localhost", "127.0.0.1", "[::1]", "::1"];

/** The database's address if it is on this computer, otherwise undefined. */
export function localDatabaseUrl(value: string | undefined) {
  const url = URL.parse(value ?? "");
  // A `host` query parameter overrides the address's own host, so each one must be local too.
  const isLocal =
    url !== null &&
    ["postgres:", "postgresql:"].includes(url.protocol) &&
    [url.hostname, ...url.searchParams.getAll("host")].every((host) => localHosts.includes(host));
  return isLocal ? url.href : undefined;
}
