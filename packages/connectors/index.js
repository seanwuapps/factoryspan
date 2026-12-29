import { createClient } from "@supabase/supabase-js";
import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  timingSafeEqual,
  scrypt as derive,
} from "node:crypto";
import { promisify } from "node:util";
import { check, InputError } from "./errors.js";
export { check, InputError } from "./errors.js";
export { intakeAdapters } from "./intake.js";
export {
  linear,
  linearIntake,
  verify,
  prepareDelivery,
  issueDetails,
} from "./linear.js";
export { repositoryAdapter } from "./repositories.js";
export { repositoryProviders } from "./repository-providers.js";
export {
  inferenceAdapter,
  chatCompletions,
  inferenceUrl,
} from "./inference.js";
export { createLogger } from "./logging.js";
export { codexStatus } from "./codex.js";
export { discoverHarnesses, requireHarness, runHarness } from "./harnesses.js";

const scrypt = promisify(derive);
export function authProvider(env, db, request = fetch) {
  const denied = () =>
    new InputError("Check the admin email and password.", 401);
  if (env.AUTH_PROVIDER === "supabase") {
    check(
      env.SUPABASE_ADMIN_ID &&
        env.SUPABASE_URL?.startsWith("https://") &&
        env.SUPABASE_PUBLISHABLE_KEY,
      "Configure Supabase first",
    );
    return {
      name: "Supabase",
      setup: () => false,
      async login(email, password) {
        const client = createClient(
          env.SUPABASE_URL,
          env.SUPABASE_PUBLISHABLE_KEY,
          {
            global: { fetch: request },
            auth: {
              autoRefreshToken: false,
              persistSession: false,
              detectSessionInUrl: false,
            },
          },
        );
        const { data, error } = await client.auth.signInWithPassword({
          email,
          password,
        });
        if (error || data.user?.id !== env.SUPABASE_ADMIN_ID) throw denied();
        return data.user.email;
      },
    };
  }
  check(
    !env.AUTH_PROVIDER || env.AUTH_PROVIDER === "local",
    "Unknown authentication provider",
  );
  const current = () => db.admin();
  return {
    name: "Local",
    setup: async () => !(await current()),
    async login(email, password, setup) {
      const existing = await current();
      if (!existing)
        check(
          setup && password.length >= 12,
          "Create a password of at least 12 characters.",
        );
      const salt = existing?.salt ?? randomBytes(16);
      const hash = await scrypt(password, salt, 64, {
        N: 131072,
        r: 8,
        p: 1,
        maxmem: 160 * 1024 * 1024,
      });
      if (!existing) {
        check(
          await db.createAdmin({ email, salt, hash }),
          "Admin already created",
          409,
        );
      } else if (
        !timingSafeEqual(existing.hash, hash) ||
        email !== existing.email
      )
        throw denied();
      return email;
    },
  };
}

export function vault(key) {
  check(key.length === 32, "Expected a 32-byte base64 encryption key.");
  return {
    seal(id, secrets) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(Buffer.from(id));
      const body = Buffer.concat([
        cipher.update(JSON.stringify(secrets)),
        cipher.final(),
      ]);
      return Buffer.concat([iv, cipher.getAuthTag(), body]);
    },
    open(id, blob) {
      const cipher = createDecipheriv("aes-256-gcm", key, blob.slice(0, 12));
      cipher.setAAD(Buffer.from(id));
      cipher.setAuthTag(blob.slice(12, 28));
      return JSON.parse(
        Buffer.concat([
          cipher.update(blob.slice(28)),
          cipher.final(),
        ]).toString(),
      );
    },
  };
}
