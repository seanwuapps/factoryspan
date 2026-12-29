import { connect, logger } from "./runtime.js";
const db = connect();
try {
  await db.upgrade();
  logger.info("PostgreSQL migrations applied.");
} finally {
  await db.close();
}
