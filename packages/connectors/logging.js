import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// Only application messages and short error codes cross the logging boundary.
// Never serialize request objects, database exceptions or provider bodies.
export function createLogger(provider = "console", dir, output = console) {
  const sinks = {
    console: ({ level, message, code }) =>
      output[level === "error" ? "error" : "log"](
        message,
        ...(code ? [code] : []),
      ),
    json: (entry) =>
      output[entry.level === "error" ? "error" : "log"](JSON.stringify(entry)),
    file: (entry) =>
      appendFileSync(
        join(dir, "logs", "runtime.jsonl"),
        JSON.stringify(entry) + "\n",
        { mode: 0o600 },
      ),
  };
  if (!Object.hasOwn(sinks, provider)) throw Error("Unknown COGS_LOG_PROVIDER");
  if (provider === "file")
    mkdirSync(join(dir, "logs"), { recursive: true, mode: 0o700 });
  function log(level, message, error) {
    const code = error?.code ?? error?.name;
    const entry = {
      time: new Date().toISOString(),
      level,
      message,
      ...(typeof code === "string" && /^[A-Za-z0-9_]{1,40}$/.test(code)
        ? { code }
        : {}),
    };
    try {
      sinks[provider](entry);
    } catch {
      output.error("Log write failed");
      sinks.json(entry);
    }
  }
  return {
    info: (message) => log("info", message),
    error: (message, error) => log("error", message, error),
  };
}
