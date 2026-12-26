import { describe, expect, it } from "vitest";
import { one, q } from "../src/server/db";
import { authenticate, beginTotp, changePassword, confirmOldEmail, enableTotp, exportData, finishEmailChange, register, requestReset, resetPassword, secondFactor, sendCode, startEmailChange, verifyEmail } from "../src/server/accounts";
import { mac } from "../src/server/crypto";
import { totpAt } from "../src/server/totp";
import { loadMessages, pickRules, sendMessage } from "../src/server/chat";
import { hasPermission } from "../src/lib/permissions";
import { user } from "./helpers";
const PW = "correct horse battery"; let n = 0;
const client = (d = "dev1") => ({ ip: `10.0.0.${++n % 250}`, ua: "test", device: d, label: "Chrome on Windows" });
const make = async () => { const name = `acc${Date.now().toString(36)}${n++}`; return { name, email: `${name}@example.test`, ...(await register({ username: name, email: `${name}@example.test`, password: PW, terms: true }, `10.1.0.${n % 250}`)) }; };
/** Codes are stored only as HMACs, so tests plant a known one instead of reading it. */
const plant = (id: string, purpose: string) => q(`UPDATE email_codes SET code_hash=$3 WHERE user_id=$1 AND purpose=$2 AND consumed_at IS NULL`, [id, purpose, mac(`${purpose}:${id}:111222`)]);
describe("accounts", () => {
  it("registers with six recovery codes, hashed password and case-insensitive names", async () => {
    const a = await make(); expect(a.codes).toHaveLength(6);
    const row = await one(`SELECT password_hash, email_verified_at FROM users WHERE id=$1`, [a.user.id]);
    expect(row.password_hash).toMatch(/^\$argon2id\$/); expect(row.email_verified_at).toBeNull();
    await expect(register({ username: a.name.toUpperCase(), email: "other@example.test", password: PW, terms: true }, "10.2.0.1")).rejects.toThrow(/taken/);
    await plant(a.user.id, "verify_email"); await expect(verifyEmail({ id: a.user.id, username: a.name }, "000000")).rejects.toThrow(/not correct/);
    await verifyEmail({ id: a.user.id, username: a.name }, "111222"); await expect(verifyEmail({ id: a.user.id, username: a.name }, "111222")).rejects.toThrow(/expired/);
  });
  it("alerts on the fifth failure, locks on the eighth, and gives one message for every bad login", async () => {
    const a = await make();
    await expect(authenticate("nobody@example.test", PW, client())).rejects.toThrow("That email or password is not correct.");
    for (let i = 0; i < 8; i++) await expect(authenticate(a.email, "wrong password", client())).rejects.toThrow("That email or password is not correct.");
    await expect(authenticate(a.email, PW, client())).rejects.toThrow(/locked/);
    expect(await q(`SELECT 1 FROM email_log WHERE user_id=$1 AND template='login_attempts'`, [a.user.id])).toHaveLength(1);
  });
  it("mails about new devices only", async () => {
    const a = await make(); await authenticate(a.name, PW, client("d1")); await authenticate(a.name, PW, client("d1")); await authenticate(a.name, PW, client("d2"));
    expect(await q(`SELECT 1 FROM email_log WHERE user_id=$1 AND template='new_device'`, [a.user.id])).toHaveLength(1);
  });
  it("enforces 2FA and accepts each recovery code once", async () => {
    const a = await make(); const secret = await beginTotp({ id: a.user.id }); await enableTotp({ id: a.user.id }, totpAt(secret, Math.floor(Date.now() / 30000)));
    expect((await authenticate(a.email, PW, client())).needs2fa).toBe(true);
    await expect(secondFactor(a.user.id, "123 456", client())).rejects.toThrow(); await secondFactor(a.user.id, a.codes[0], client());
    await expect(secondFactor(a.user.id, a.codes[0], client())).rejects.toThrow(/not correct/);
  });
  it("resets the password, revokes sessions and stays silent about unknown emails", async () => {
    const a = await make(); await requestReset("unknown@example.test", "10.3.0.1"); await requestReset(a.email, "10.3.0.2"); await plant(a.user.id, "reset_password");
    await q(`INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1,$2,now()+interval '1 day')`, [a.user.id, `h${a.name}`]);
    await resetPassword(a.email, "111222", "a brand new passphrase"); await expect(authenticate(a.email, PW, client())).rejects.toThrow();
    await authenticate(a.email, "a brand new passphrase", client()); expect(await q(`SELECT 1 FROM sessions WHERE user_id=$1 AND revoked_at IS NULL`, [a.user.id])).toHaveLength(0);
  });
  it("burns a code after too many guesses", async () => {
    const a = await make(); await sendCode(a.user, "change_password"); await plant(a.user.id, "change_password");
    for (let i = 0; i < 6; i++) await expect(changePassword({ id: a.user.id, session_id: a.user.id }, "999999", "another passphrase")).rejects.toThrow();
    await expect(changePassword({ id: a.user.id, session_id: a.user.id }, "111222", "another passphrase")).rejects.toThrow(/expired/);
  });
  it("changes email only after both addresses confirm, then tells both", async () => {
    const a = await make(); const u = { id: a.user.id, email: a.email }, next = `new${a.email}`;
    await startEmailChange(u, PW, next); await plant(u.id, "change_email"); await confirmOldEmail(u, "111222");
    expect((await one(`SELECT email FROM users WHERE id=$1`, [u.id])).email).toBe(a.email);
    await plant(u.id, "change_email_new"); await finishEmailChange(u, "111222"); expect((await one(`SELECT email FROM users WHERE id=$1`, [u.id])).email).toBe(next);
    expect(await q(`SELECT DISTINCT to_hash FROM email_log WHERE user_id=$1 AND template='email_changed'`, [u.id])).toHaveLength(2);
  });
  it("exports a member's own data without secrets", async () => {
    const a = await make(); const s = JSON.stringify(await exportData(a.user.id)); expect(s).toContain(a.email); expect(s).not.toMatch(/argon2|password_hash|totp/);
  });
});
describe("chat", () => {
  it("is private to its two members and encrypted at rest", async () => {
    const a = await user(), b = await user(), x = await user(); const c = (await one(`INSERT INTO conversations (buyer_id,seller_id) VALUES ($1,$2) RETURNING id`, [a.id, b.id])).id;
    await sendMessage(a, c, "secret hello"); expect((await one(`SELECT body FROM messages WHERE conversation_id=$1`, [c])).body).not.toContain("secret");
    expect((await loadMessages(b.id, c)).messages[0].body).toBe("secret hello");
    await expect(loadMessages(x.id, c)).rejects.toThrow(/not found/); await expect(sendMessage(x, c, "hi")).rejects.toThrow(/not found/);
    await q(`INSERT INTO user_blocks VALUES ($1,$2)`, [b.id, a.id]); await expect(sendMessage(a, c, "again")).rejects.toThrow(/cannot message/);
  });
  it("matches bot keywords as whole words and honours once", () => {
    const r = { id: "r", trigger: "message" as const, keywords: ["delivery time"], reply: "Soon", once: true };
    expect(pickRules([r], "message", "What is the delivery time?", {})).toHaveLength(1); expect(pickRules([r], "message", "delivery times", {})).toHaveLength(0); expect(pickRules([r], "message", "delivery time", { r: 1 })).toHaveLength(0);
  });
});
describe("permissions", () => {
  it("come from the role, and stop when suspended", () => {
    const m = { role: "customer", status: "active", permissions: ["reports.manage"] };
    expect(hasPermission(m, "reports.manage")).toBe(true); expect(hasPermission(m, "finance.refund")).toBe(false); expect(hasPermission({ ...m, status: "suspended" }, "reports.manage")).toBe(false);
    expect(hasPermission({ role: "founder", status: "active", permissions: [] }, "finance.refund")).toBe(true); expect(hasPermission({ role: "admin", status: "active", permissions: [] }, "finance.refund")).toBe(false);
  });
});
