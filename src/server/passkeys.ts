import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse, type AuthenticationResponseJSON, type AuthenticatorTransport, type RegistrationResponseJSON } from "@simplewebauthn/server";
import { z } from "zod";
import { completeLogin, confirmPassword, securityMail, type Client } from "./accounts";
import { mac } from "./crypto";
import { one, q, UserError } from "./db";
import { limit } from "./guard";
import { SITE_URL } from "../lib/sites";

const MAX = 10, site = () => new URL(SITE_URL), rp = () => ({ expectedOrigin: site().origin, expectedRPID: site().hostname });
const b64 = z.string().regex(/^[\w-]+=*$/).max(20_000);
const shape = z.object({ id: b64, rawId: b64, type: z.literal("public-key"), response: z.object({ clientDataJSON: b64 }).loose() }).loose();
const parse = <T,>(v: unknown) => { const r = shape.safeParse(v); if (!r.success) throw new UserError("That passkey could not be read. Try again."); return r.data as unknown as T; };
const TRANSPORTS = ["ble", "cable", "hybrid", "internal", "nfc", "smart-card", "usb"];

async function remember(challenge: string, userId: string | null) {
  await q(`DELETE FROM passkey_challenges WHERE expires_at < now()`);
  await q(`INSERT INTO passkey_challenges (hash, user_id, expires_at) VALUES ($1,$2, now() + interval '5 minutes')`, [mac(`passkey:${challenge}`), userId]);
}
/** Works once: the row is gone before the answer is even checked. */
async function spend(challenge: string, userId: string | null) {
  const r = await one(`DELETE FROM passkey_challenges WHERE hash=$1 AND user_id IS NOT DISTINCT FROM $2::uuid AND expires_at > now() RETURNING hash`, [mac(`passkey:${challenge}`), userId]);
  if (!r) throw new UserError("That took too long. Try again.");
}

export const listPasskeys = (userId: string) => q<{ id: string; name: string; created_at: Date; last_used_at: Date | null }>(`SELECT id, name, created_at, last_used_at FROM passkeys WHERE user_id=$1 ORDER BY created_at`, [userId]);

export async function startPasskey(user: { id: string; username: string }, password: string) {
  await confirmPassword(user.id, password);
  const have = await q<{ credential_id: string; transports: string[] }>(`SELECT credential_id, transports FROM passkeys WHERE user_id=$1`, [user.id]);
  if (have.length >= MAX) throw new UserError(`You can have up to ${MAX} passkeys. Remove one first.`);
  const options = await generateRegistrationOptions({
    rpName: "Lootera", rpID: site().hostname, userName: user.username, userDisplayName: user.username, userID: new TextEncoder().encode(user.id), attestationType: "none", timeout: 300_000,
    excludeCredentials: have.map((k) => ({ id: k.credential_id, transports: k.transports as AuthenticatorTransport[] })), authenticatorSelection: { residentKey: "required", userVerification: "required" },
  });
  await remember(options.challenge, user.id);
  return options;
}
export async function addPasskey(user: { id: string }, challenge: string, answer: unknown, name: string, fallback: string) {
  const response = parse<RegistrationResponseJSON>(answer);
  await spend(challenge, user.id);
  const v = await verifyRegistrationResponse({ response, expectedChallenge: challenge, ...rp(), requireUserVerification: true }).catch(() => null);
  if (!v?.verified || !v.registrationInfo) throw new UserError("That passkey could not be verified. Nothing was added.");
  const { credential: c } = v.registrationInfo;
  const row = await one(`INSERT INTO passkeys (user_id, credential_id, public_key, counter, transports, name) SELECT $1,$2,$3,$4,$5,$6 WHERE (SELECT count(*) FROM passkeys WHERE user_id=$1) < ${MAX} ON CONFLICT (credential_id) DO NOTHING RETURNING id`,
    [user.id, c.id, Buffer.from(c.publicKey), c.counter, (c.transports ?? []).filter((t) => TRANSPORTS.includes(t)), name.trim().slice(0, 60) || fallback]);
  if (!row) throw new UserError("That passkey is already in use.");
  await securityMail(user.id, "passkey_added", "Passkey added", "A passkey can now be used to sign in to your account, without your password.", undefined, "If you did not do this, remove the passkey under Account, Security, then change your password and contact support.");
}
export async function removePasskey(user: { id: string }, id: string, password: string) {
  await confirmPassword(user.id, password);
  const r = await one<{ name: string }>(`DELETE FROM passkeys WHERE id=$1 AND user_id=$2 RETURNING name`, [id, user.id]);
  if (!r) throw new UserError("That passkey could not be found.");
  await securityMail(user.id, "passkey_removed", "Passkey removed", `The passkey "${r.name}" can no longer be used to sign in.`);
}

export async function passkeyLoginOptions(ip: string | null) {
  await limit(`passkey-ip:${ip ?? "unknown"}`, 60, 900);
  // No account is named here, so nobody can learn who has a passkey.
  const options = await generateAuthenticationOptions({ rpID: site().hostname, userVerification: "required", timeout: 300_000 });
  await remember(options.challenge, null);
  return options;
}
/** A passkey checks the device and the person at once, so it stands in for the password and the authenticator code. */
export async function passkeyLogin(challenge: string, answer: unknown, client: Client): Promise<string> {
  const response = parse<AuthenticationResponseJSON>(answer);
  await limit(`passkey-try:${client.ip ?? "unknown"}`, 30, 900);
  await spend(challenge, null);
  const k = await one<{ id: string; user_id: string; public_key: Buffer; counter: string; transports: string[]; status: string; status_reason: string | null }>(
    `SELECT k.id, k.user_id, k.public_key, k.counter, k.transports, u.status, u.status_reason FROM passkeys k JOIN users u ON u.id = k.user_id WHERE k.credential_id=$1`, [response.id]);
  if (!k || k.status === "deleted") throw new UserError("Lootera does not know this passkey. It may have been removed. Sign in with your password instead.");
  const v = await verifyAuthenticationResponse({ response, expectedChallenge: challenge, ...rp(), requireUserVerification: true, credential: { id: response.id, publicKey: new Uint8Array(k.public_key), counter: Number(k.counter), transports: k.transports as AuthenticatorTransport[] } }).catch(() => null);
  if (!v?.verified) throw new UserError("That passkey could not be verified. Try again, or sign in with your password.");
  if (k.status !== "active") throw new UserError(`This account is suspended.${k.status_reason ? ` Reason: ${k.status_reason}` : ""} Contact support if you think this is a mistake.`);
  await q(`UPDATE passkeys SET counter=$2, last_used_at=now() WHERE id=$1`, [k.id, v.authenticationInfo.newCounter]);
  await completeLogin(k.user_id, client);
  return k.user_id;
}
