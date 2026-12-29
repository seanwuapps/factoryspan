import { createHmac, timingSafeEqual } from "node:crypto";
import { InputError, check } from "./errors.js";

export function signedJson(raw, signature, secret) {
  const digest = createHmac("sha256", secret).update(raw).digest();
  check(
    /^[a-f0-9]{64}$/i.test(signature) &&
      timingSafeEqual(digest, Buffer.from(signature, "hex")),
    "Invalid signature",
    401,
  );
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new InputError("Invalid event");
  }
  check(
    payload && typeof payload === "object" && !Array.isArray(payload),
    "Invalid event",
  );
  return payload;
}
