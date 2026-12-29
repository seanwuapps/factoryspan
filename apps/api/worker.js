import { connect, masterKey, logger } from "../../scripts/runtime.js";
import { vault, intakeAdapters, inferenceAdapter } from "@cogs/connectors";
import { advance, processDeliveries } from "./store.js";
import { setTimeout as delay } from "node:timers/promises";
const db = connect();
const secrets = vault(masterKey());
const intakeFor = intakeAdapters();
const infer = inferenceAdapter();
let running = true;
for (const signal of ["SIGTERM", "SIGINT"])
  process.once(signal, () => {
    running = false;
  });
async function loop(name, step) {
  while (running) {
    try {
      await step();
    } catch (error) {
      logger.error(name + " transaction failed", error);
      await delay(2000);
    }
    await delay(500);
  }
}
try {
  await db.ready();
  logger.info("PostgreSQL intake and triage worker ready");
  await Promise.all([
    loop("Intake", () => processDeliveries(db, secrets, intakeFor)),
    loop("Triage", () => advance(db, Date.now(), secrets, infer)),
  ]);
} finally {
  await db.close();
}
