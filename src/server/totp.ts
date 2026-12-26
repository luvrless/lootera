import { createHmac, randomBytes } from "node:crypto";
import { safeEqual } from "./crypto";
// RFC 6238, SHA-1, 6 digits, 30 seconds: what every authenticator app expects.
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function newTotpSecret() {
  let bits = "";
  for (const b of randomBytes(20)) bits += b.toString(2).padStart(8, "0");
  return bits.match(/.{5}/g)!.map((x) => B32[parseInt(x, 2)]).join("");
}
function decode(s: string) {
  let bits = "";
  for (const c of s) bits += B32.indexOf(c).toString(2).padStart(5, "0");
  return Buffer.from(bits.match(/.{8}/g)!.map((x) => parseInt(x, 2)));
}
export function totpAt(secret: string, step: number) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", decode(secret)).update(msg).digest();
  const o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
export function verifyTotp(secret: string, code: string, now = Date.now()) {
  const c = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return false;
  const step = Math.floor(now / 30_000);
  return [-1, 0, 1].some((d) => safeEqual(totpAt(secret, step + d), c));
}
export const otpauthUrl = (secret: string, account: string) =>
  `otpauth://totp/Lootera:${encodeURIComponent(account)}?secret=${secret}&issuer=Lootera`;
