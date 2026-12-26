import argon2 from "argon2";
import { z } from "zod";
import { one, q, tx, UserError, type Tx } from "./db";
import { mac, open, safeEqual, seal, sixDigits } from "./crypto";
import { sendMail, type Mail } from "./email";
import { audit, limit } from "./guard";
import { notify } from "./notify";
import { settings } from "./settings";
import { newTotpSecret, verifyTotp } from "./totp";
import { generateRecoveryCodes, hashRecoveryCode } from "../lib/recovery";
import { isValidUsername } from "../lib/username";
import { dateTime } from "../lib/format";
import { TERMS_VERSION } from "../lib/legal";

const ARGON = { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 } as const;
export const hashPassword = (p: string) => argon2.hash(p, ARGON);
let decoy: Promise<string> | null = null;
export const emailSchema = z.email("Enter a valid email address.").max(200).transform((s) => s.trim().toLowerCase());
export function checkPassword(p: string) {
  if (p.length < 10) throw new UserError("Use a password with at least 10 characters.");
  if (p.length > 200) throw new UserError("That password is too long.");
  if (/^(.)\1+$/.test(p) || /^(password|1234567890|qwertyuiop)/i.test(p)) throw new UserError("That password is too easy to guess.");
}
export async function confirmPassword(userId: string, password: string) {
  await limit(`confirm:${userId}`, 8, 900);
  const u = await one<{ password_hash: string }>(`SELECT password_hash FROM users WHERE id=$1`, [userId]);
  if (!u || !(await argon2.verify(u.password_hash, password))) throw new UserError("That password is not correct.");
}

async function issueRecovery(userId: string, c: Tx) {
  const codes = generateRecoveryCodes();
  await q(`UPDATE recovery_codes SET invalidated_at = now() WHERE user_id=$1 AND used_at IS NULL AND invalidated_at IS NULL`, [userId], c);
  await q(`INSERT INTO recovery_codes (user_id, code_hash, batch_id) SELECT $1, h, b FROM unnest($2::text[]) h, (SELECT gen_random_uuid() b) x`, [userId, codes.map(hashRecoveryCode)], c);
  return codes;
}

/* One-time email codes ------------------------------------------------------ */
type Purpose = "verify_email" | "reset_password" | "change_email" | "change_email_new" | "change_password" | "delete_account";
const CODE_COPY: Record<Purpose, [subject: string, heading: string, intro: string]> = {
  verify_email: ["Your Lootera verification code", "Verify your email", "Enter this code on Lootera to finish setting up your account."],
  reset_password: ["Reset your Lootera password", "Reset your password", "Enter this code on the reset page to choose a new password."],
  change_email: ["Confirm your email change", "Confirm it is you", "Someone signed in to your account asked to change its email address. Enter this code to continue."],
  change_email_new: ["Verify your new email address", "Verify this address", "Enter this code on Lootera to make this your account email."],
  change_password: ["Confirm your password change", "Confirm your password change", "Enter this code to change your password."],
  delete_account: ["Confirm account deletion", "Confirm account deletion", "Enter this code to permanently close your Lootera account."],
};
export async function sendCode(user: { id: string; email: string }, purpose: Purpose, target?: string) {
  await limit(`code:${purpose}:${user.id}`, 5, 3600);
  const code = sixDigits();
  await tx(async (c) => {
    await q(`UPDATE email_codes SET consumed_at = now() WHERE user_id=$1 AND purpose=$2 AND consumed_at IS NULL`, [user.id, purpose], c);
    await q(`INSERT INTO email_codes (user_id, purpose, code_hash, target_email, expires_at) VALUES ($1,$2,$3,$4, now() + interval '15 minutes')`, [user.id, purpose, mac(`${purpose}:${user.id}:${code}`), target ?? null], c);
  });
  const [subject, heading, intro] = CODE_COPY[purpose];
  await sendMail(target && purpose === "change_email_new" ? target : user.email, purpose, { subject, heading, intro, code, note: "The code works once and expires in 15 minutes. If you did not ask for it, ignore this email and consider changing your password. Lootera staff will never ask for this code." }, { userId: user.id });
}
export async function useCode(userId: string, purpose: Purpose, code: string): Promise<{ target_email: string | null }> {
  // Count the attempt in its own statement so a wrong guess is recorded even though the caller aborts.
  const row = await one<{ id: string; code_hash: string; target_email: string | null; attempts: number }>(
    `UPDATE email_codes SET attempts = attempts + 1 WHERE id = (SELECT id FROM email_codes WHERE user_id=$1 AND purpose=$2 AND consumed_at IS NULL AND expires_at > now() ORDER BY created_at DESC LIMIT 1) RETURNING id, code_hash, target_email, attempts`, [userId, purpose]);
  if (!row || row.attempts > 6) throw new UserError("That code has expired. Request a new one.");
  if (!safeEqual(row.code_hash, mac(`${purpose}:${userId}:${code.replace(/\s/g, "")}`))) throw new UserError("That code is not correct.");
  const used = await one(`UPDATE email_codes SET consumed_at = now() WHERE id=$1 AND consumed_at IS NULL RETURNING id`, [row.id]);
  if (!used) throw new UserError("That code was already used.");
  return row;
}

/* Sign up and sign in ------------------------------------------------------- */
export async function register(input: { username: string; email: string; password: string; terms: boolean }, ip: string | null) {
  if (!(await settings()).signups_open) throw new UserError("New registrations are paused right now.");
  await limit(`signup:${ip ?? "unknown"}`, 10, 3600);
  if (!isValidUsername(input.username)) throw new UserError("Usernames use 3 to 32 letters and numbers, nothing else.");
  const email = emailSchema.safeParse(input.email);
  if (!email.success) throw new UserError("Enter a valid email address.");
  checkPassword(input.password);
  if (!input.terms) throw new UserError("Accept the Terms of Service to create an account.");
  const hash = await hashPassword(input.password);
  try {
    const out = await tx(async (c) => {
      const u = (await one<{ id: string; email: string }>(`INSERT INTO users (username, email, password_hash) VALUES ($1,$2,$3) RETURNING id, email`, [input.username, email.data, hash], c))!;
      const codes = await issueRecovery(u.id, c);
      await q(`INSERT INTO agreement_acceptances (user_id, agreement, version, ip) VALUES ($1,'terms',$2,$3),($1,'privacy',$2,$3)`, [u.id, TERMS_VERSION, ip], c);
      return { user: u, codes };
    });
    await sendCode(out.user, "verify_email");
    return out;
  } catch (e) {
    const err = e as { code?: string; constraint?: string };
    if (err.code === "23505") throw new UserError(err.constraint?.includes("username") ? "That username is taken." : "An account already uses that email. Sign in or reset the password.");
    throw e;
  }
}
export async function verifyEmail(user: { id: string; username: string }, code: string) {
  await useCode(user.id, "verify_email", code);
  await q(`UPDATE users SET email_verified_at = now(), updated_at = now() WHERE id=$1`, [user.id]);
  await notify(user.id, "account", "Welcome to Lootera", "Your email is verified and your account is ready.", "/browse", { template: "welcome", content: { subject: "Welcome to Lootera", heading: `Welcome, ${user.username}`, intro: "Your email is verified. You can now buy, message sellers and apply to sell.", button: { label: "Browse the marketplace", href: "/browse" }, note: "Tip: turn on two-factor authentication under Account, Security." } });
}
export type Client = { ip: string | null; ua: string; device: string; label: string };
const clientRows = (c: Client): [string, string][] => [["Device", c.label], ["IP address", c.ip ?? "Unknown"], ["Time", dateTime(new Date())]];

export async function authenticate(identifier: string, password: string, client: Client): Promise<{ userId: string; needs2fa: boolean }> {
  await limit(`login-ip:${client.ip ?? "unknown"}`, 30, 900);
  const u = await one<{ id: string; email: string; password_hash: string; status: string; status_reason: string | null; locked_until: Date | null; totp_enabled_at: Date | null }>(
    `SELECT id, email, password_hash, status, status_reason, locked_until, totp_enabled_at FROM users WHERE email = $1 OR username = $1`, [identifier.trim()]);
  // Unknown accounts still cost one hash, so timing does not reveal who is registered.
  decoy ??= hashPassword("decoy-password-value");
  const ok = await argon2.verify(u?.password_hash ?? (await decoy), password).catch(() => false);
  const bad = () => new UserError("That email or password is not correct.");
  if (!u || u.status === "deleted") throw bad();
  if (u.locked_until && new Date(u.locked_until) > new Date()) throw new UserError("Too many failed attempts. Sign-in is locked for 15 minutes. You can reset your password instead.");
  if (!ok) {
    const f = (await one<{ failed_logins: number }>(`UPDATE users SET failed_logins = failed_logins + 1, locked_until = CASE WHEN failed_logins + 1 >= 8 THEN now() + interval '15 minutes' ELSE NULL END WHERE id=$1 RETURNING failed_logins`, [u.id]))!;
    await logLogin(u.id, false, "wrong password", client);
    if (f.failed_logins === 5) await notify(u.id, "security", "Failed sign-in attempts", "Someone entered the wrong password for your account five times.", "/account/security", { template: "login_attempts", content: { subject: "Failed sign-in attempts on your Lootera account", heading: "Someone is trying to sign in", intro: "Your password was entered incorrectly five times. Nobody got in. If this was not you, change your password and turn on two-factor authentication.", rows: clientRows(client), button: { label: "Review security", href: "/account/security" } } });
    throw bad();
  }
  if (u.status === "suspended") throw new UserError(`This account is suspended.${u.status_reason ? ` Reason: ${u.status_reason}` : ""} Contact support if you think this is a mistake.`);
  if (u.totp_enabled_at) return { userId: u.id, needs2fa: true };
  await completeLogin(u.id, client);
  return { userId: u.id, needs2fa: false };
}
async function logLogin(userId: string, success: boolean, reason: string | null, c: Client) {
  await q(`INSERT INTO login_events (user_id, success, reason, ip, user_agent, device_hash) VALUES ($1,$2,$3,$4,$5,$6)`, [userId, success, reason, c.ip, c.ua, c.device]);
}
export async function completeLogin(userId: string, client: Client) {
  const seen = await one<{ any: boolean; device: boolean }>(`SELECT count(*) > 0 AS any, COALESCE(bool_or(device_hash = $2), false) AS device FROM login_events WHERE user_id=$1 AND success`, [userId, client.device]);
  await q(`UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = now() WHERE id=$1`, [userId]);
  await logLogin(userId, true, null, client);
  if (seen!.any && !seen!.device) await notify(userId, "security", "New device signed in", client.label, "/account/security", { template: "new_device", content: { subject: "New sign-in to your Lootera account", heading: "New device signed in", intro: "Your account was opened on a device we have not seen before. If this was you, there is nothing to do.", rows: clientRows(client), button: { label: "Review active sessions", href: "/account/security" }, note: "Not you? Sign out every session and change your password straight away." } });
}
export async function secondFactor(userId: string, code: string, client: Client) {
  await limit(`2fa:${userId}`, 8, 900);
  const u = await one<{ totp_secret_enc: string }>(`SELECT totp_secret_enc FROM users WHERE id=$1 AND status='active'`, [userId]);
  if (!u?.totp_secret_enc) throw new UserError("Start signing in again.");
  if (/^\s*\d{3}\s?\d{3}\s*$/.test(code)) {
    if (!verifyTotp(open(u.totp_secret_enc, `totp:${userId}`), code)) { await logLogin(userId, false, "wrong 2FA code", client); throw new UserError("That code is not correct."); }
  } else {
    const used = await one(`UPDATE recovery_codes SET used_at = now() WHERE user_id=$1 AND code_hash=$2 AND used_at IS NULL AND invalidated_at IS NULL RETURNING id`, [userId, hashRecoveryCode(code.trim())]);
    if (!used) { await logLogin(userId, false, "wrong recovery code", client); throw new UserError("That code is not correct."); }
    const left = await one<{ n: number }>(`SELECT count(*) n FROM recovery_codes WHERE user_id=$1 AND used_at IS NULL AND invalidated_at IS NULL`, [userId]);
    await securityMail(userId, "recovery_used", "Recovery code used", `A recovery code was used to sign in. ${left!.n} of your codes are left.`);
  }
  await completeLogin(userId, client);
}
export async function securityMail(userId: string, template: string, heading: string, intro: string, rows?: [string, string][], note = "If you did not do this, reset your password and contact support.") {
  const content: Mail = { subject: `${heading} on your Lootera account`, heading, intro, rows, button: { label: "Review security", href: "/account/security" }, note };
  await notify(userId, "security", heading, intro, "/account/security", { template, content });
}

/* Credentials ----------------------------------------------------------------- */
export async function requestReset(email: string, ip: string | null) {
  await limit(`reset-ip:${ip ?? "unknown"}`, 10, 3600);
  const u = await one<{ id: string; email: string }>(`SELECT id, email FROM users WHERE email=$1 AND status='active'`, [email.trim()]);
  if (u) await sendCode(u, "reset_password").catch((e) => { if (!(e instanceof UserError)) throw e; });
}
export async function resetPassword(email: string, code: string, password: string) {
  checkPassword(password);
  await limit(`reset:${email.toLowerCase()}`, 10, 3600);
  const u = await one<{ id: string }>(`SELECT id FROM users WHERE email=$1 AND status='active'`, [email.trim()]);
  if (!u) throw new UserError("That code has expired. Request a new one.");
  await useCode(u.id, "reset_password", code);
  await setPassword(u.id, password);
}
async function setPassword(userId: string, password: string, keepSession?: string) {
  const hash = await hashPassword(password);
  await tx(async (c) => {
    await q(`UPDATE users SET password_hash=$2, failed_logins=0, locked_until=NULL, email_verified_at=COALESCE(email_verified_at, now()), updated_at=now() WHERE id=$1`, [userId, hash], c);
    await q(`UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL AND ($2::uuid IS NULL OR id <> $2)`, [userId, keepSession ?? null], c);
  });
  await securityMail(userId, "password_changed", "Password changed", "Your password was changed and your other sessions were signed out.");
}
export async function changePassword(user: { id: string; session_id: string }, code: string, password: string) {
  checkPassword(password);
  await useCode(user.id, "change_password", code);
  await setPassword(user.id, password, user.session_id);
}
export async function startEmailChange(user: { id: string; email: string }, password: string, next: string) {
  const parsed = emailSchema.safeParse(next);
  if (!parsed.success) throw new UserError("Enter a valid email address.");
  if (parsed.data === user.email.toLowerCase()) throw new UserError("That is already your email address.");
  await confirmPassword(user.id, password);
  await sendCode(user, "change_email", parsed.data);
}
export async function confirmOldEmail(user: { id: string; email: string }, code: string) {
  const { target_email } = await useCode(user.id, "change_email", code);
  if (await one(`SELECT 1 FROM users WHERE email=$1`, [target_email])) throw new UserError("That address cannot be used. Start again with a different one.");
  await sendCode(user, "change_email_new", target_email!);
}
export async function finishEmailChange(user: { id: string; email: string }, code: string) {
  const { target_email } = await useCode(user.id, "change_email_new", code);
  try { await q(`UPDATE users SET email=$2, email_verified_at=now(), updated_at=now() WHERE id=$1`, [user.id, target_email]); }
  catch (e) { if ((e as { code?: string }).code === "23505") throw new UserError("That address cannot be used."); throw e; }
  const content: Mail = { subject: "Your Lootera email address changed", heading: "Email address changed", intro: "The email address on your Lootera account was changed. This message was sent to both the old and the new address.", note: "If you did not do this, contact support immediately." };
  await sendMail(user.email, "email_changed", content, { userId: user.id });
  await notify(user.id, "security", "Email address changed", "Your account email was changed.", "/account/security", { template: "email_changed", content });
}
export async function beginTotp(user: { id: string }) {
  const secret = newTotpSecret();
  const r = await one(`UPDATE users SET totp_secret_enc=$2 WHERE id=$1 AND totp_enabled_at IS NULL RETURNING id`, [user.id, seal(secret, `totp:${user.id}`)]);
  if (!r) throw new UserError("Two-factor authentication is already on.");
  return secret;
}
export async function enableTotp(user: { id: string }, code: string) {
  await limit(`totp-on:${user.id}`, 10, 900);
  const u = await one<{ totp_secret_enc: string | null }>(`SELECT totp_secret_enc FROM users WHERE id=$1`, [user.id]);
  if (!u?.totp_secret_enc || !verifyTotp(open(u.totp_secret_enc, `totp:${user.id}`), code)) throw new UserError("That code is not correct. Check the time on your phone and try again.");
  await q(`UPDATE users SET totp_enabled_at=now() WHERE id=$1`, [user.id]);
  await securityMail(user.id, "2fa_on", "Two-factor authentication turned on", "Signing in now also needs a code from your authenticator app.");
}
export async function disableTotp(user: { id: string }, password: string) {
  await confirmPassword(user.id, password);
  await q(`UPDATE users SET totp_enabled_at=NULL, totp_secret_enc=NULL WHERE id=$1`, [user.id]);
  await securityMail(user.id, "2fa_off", "Two-factor authentication turned off", "Signing in no longer needs a code from your authenticator app.");
}
export async function regenerateRecovery(user: { id: string }, password: string) {
  await confirmPassword(user.id, password);
  const codes = await tx((c) => issueRecovery(user.id, c));
  await securityMail(user.id, "recovery_regenerated", "Recovery codes replaced", "New recovery codes were created. All earlier codes have stopped working.");
  return codes;
}
export async function deleteAccount(user: { id: string; role: string; email: string }, code: string) {
  if (user.role === "founder") throw new UserError("The founder account cannot be deleted here.");
  const open = await one<{ n: number }>(`SELECT count(*) n FROM orders WHERE (buyer_id=$1 OR seller_id=$1) AND (status IN ('pending_payment','paid','delivered','disputed') OR release_state IN ('eligible','transferring','failed'))`, [user.id]);
  if (open!.n) throw new UserError("Finish or cancel your open orders and payouts before deleting your account.");
  await useCode(user.id, "delete_account", code);
  await sendMail(user.email, "account_deleted", { subject: "Your Lootera account was deleted", heading: "Account deleted", intro: "Your profile and personal details were removed. Order and payment records are kept only as long as the law requires." });
  await tx(async (c) => {
    await q(`UPDATE users SET status='deleted', username='deleted' || substr(replace(id::text,'-',''),1,12), email='deleted-' || id || '@invalid.lootera', password_hash='!', totp_secret_enc=NULL, totp_enabled_at=NULL, bio='', avatar_file=NULL, banner_file=NULL, staff_role_id=NULL WHERE id=$1`, [user.id], c);
    await q(`UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL`, [user.id], c);
    await q(`UPDATE listings SET status='removed' WHERE seller_id=$1`, [user.id], c);
    await q(`UPDATE seller_profiles SET pay_methods_enc=NULL WHERE user_id=$1`, [user.id], c);
    await q(`DELETE FROM cart_items WHERE user_id=$1`, [user.id], c);
    await q(`DELETE FROM ai_conversations WHERE user_id=$1`, [user.id], c);
    await q(`DELETE FROM login_events WHERE user_id=$1`, [user.id], c);
    await q(`DELETE FROM recovery_codes WHERE user_id=$1`, [user.id], c);
    await q(`DELETE FROM passkeys WHERE user_id=$1`, [user.id], c);
    await audit(user, "account.deleted", ["user", user.id], {}, c);
  });
}
/** Everything we hold about a member that belongs to them. Never includes other people's private data. */
export async function exportData(userId: string) {
  const [profile, logins, orders, sales, reviews, notifications, agreements, donations, passkeys] = await Promise.all([
    one(`SELECT username, email, email_verified_at, bio, role, created_at, last_login_at, notify FROM users WHERE id=$1`, [userId]),
    q(`SELECT success, reason, host(ip) ip, user_agent, created_at FROM login_events WHERE user_id=$1 ORDER BY id DESC LIMIT 1000`, [userId]),
    q(`SELECT number, snapshot->>'title' item, quantity, listing_cents, surcharge_cents, total_cents, refunded_cents, currency, status, created_at FROM orders WHERE buyer_id=$1 ORDER BY number`, [userId]),
    q(`SELECT number, snapshot->>'title' item, quantity, seller_earnings_cents, currency, status, release_state, created_at FROM orders WHERE seller_id=$1 ORDER BY number`, [userId]),
    q(`SELECT rating, body, created_at FROM reviews WHERE buyer_id=$1`, [userId]),
    q(`SELECT kind, title, body, created_at FROM notifications WHERE user_id=$1 ORDER BY id DESC LIMIT 1000`, [userId]),
    q(`SELECT agreement, version, accepted_at FROM agreement_acceptances WHERE user_id=$1`, [userId]),
    q(`SELECT amount_cents, currency, status, created_at FROM donations WHERE user_id=$1`, [userId]),
    q(`SELECT name, created_at, last_used_at FROM passkeys WHERE user_id=$1 ORDER BY created_at`, [userId]),
  ]);
  return { exported_at: new Date().toISOString(), profile, logins, purchases: orders, sales, reviews, notifications, agreements, donations, passkeys };
}
