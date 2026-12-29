import { join } from "node:path";
import { connect, dir, masterKey, logger } from "./runtime.js";
import { vault } from "@cogs/connectors";
import { importPilot } from "../packages/database/import.js";
const db = connect();
try {
  const secrets = vault(masterKey());
  logger.info(
    "Imported records " +
      JSON.stringify(
        await importPilot(
          db,
          process.argv[2] || join(dir, "pilot.sqlite"),
          secrets.open,
        ),
      ),
  );
} finally {
  await db.close();
}
