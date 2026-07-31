import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export function hashPassword(plain) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(String(plain), salt, 64).toString("hex");
  return { salt, hash };
}

export function verifyPassword(plain, salt, hash) {
  if (!salt || !hash) return false;
  const candidate = scryptSync(String(plain), salt, 64);
  const expected = Buffer.from(hash, "hex");
  if (candidate.length !== expected.length) return false;
  return timingSafeEqual(candidate, expected);
}
