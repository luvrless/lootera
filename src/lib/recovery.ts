import { randomInt, createHash, timingSafeEqual } from "node:crypto";
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous chars
export const RECOVERY_CODE_COUNT = 6;
export function generateRecoveryCodes(): string[] {
  return Array.from({ length: RECOVERY_CODE_COUNT }, () => {
    const c = Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
    return `${c.slice(0, 5)}-${c.slice(5)}`;
  });
}
export const hashRecoveryCode = (code: string) =>
  createHash("sha256").update(code.replace(/-/g, "").toUpperCase()).digest("hex");
export function verifyRecoveryCode(code: string, hash: string): boolean {
  const a = Buffer.from(hashRecoveryCode(code), "hex");
  const b = Buffer.from(hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
