import { PrismaPg } from "@prisma/adapter-pg";

/** How the app and the seed connect. No `server-only` or `@/` imports: both run this in plain Node. */
export function createAdapter(connectionString: string) {
  return new PrismaPg({
    connectionString,
    // Without a timeout, pg waits forever for a database that does not answer.
    connectionTimeoutMillis: 5000,
    // The adapter reads and writes moments as if the session were in UTC. Set once connected, so
    // neither the database's time zone nor `options` in the address can change it.
    onConnect: async (client) => {
      await client.query("SET TIME ZONE 'UTC'");
    },
  });
}
