// Loopback only in cloudflared's network namespace. The socket serves the
// authenticated entry point and preserves the provider's original signed bytes.
import { createConnection, createServer } from "node:net";

for (const host of ["127.0.0.1", "::1"]) {
  createServer((client) => {
    const upstream = createConnection("/run/cogs/console.sock");
    client.on("error", () => client.destroy());
    upstream.on("error", () => upstream.destroy());
    client.on("close", () => upstream.destroy());
    upstream.on("close", () => client.destroy());
    client.pipe(upstream).pipe(client);
  }).listen(3491, host);
}
