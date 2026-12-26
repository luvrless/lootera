import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from "node:crypto";
import { describe, expect, it } from "vitest";
import { hashPassword, exportData } from "../src/server/accounts";
import { one, q } from "../src/server/db";
import { addPasskey, listPasskeys, passkeyLogin, passkeyLoginOptions, removePasskey, startPasskey } from "../src/server/passkeys";
import { user } from "./helpers";

/* A small software authenticator: one ES256 key that answers the way a phone does. */
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest(), u = (b: Buffer) => b.toString("base64url");
const head = (major: number, n: number) => (n < 24 ? Buffer.from([(major << 5) | n]) : n < 256 ? Buffer.from([(major << 5) | 24, n]) : Buffer.from([(major << 5) | 25, n >> 8, n & 255]));
const bytes = (b: Buffer) => Buffer.concat([head(2, b.length), b]), text = (s: string) => Buffer.concat([head(3, s.length), Buffer.from(s)]);
type O = { origin?: string; rp?: string; flags?: number; type?: string; count?: number };
class Device {
  id = randomBytes(32); key: KeyObject; pub: KeyObject; count = 0;
  constructor() { const k = generateKeyPairSync("ec", { namedCurve: "P-256" }); this.key = k.privateKey; this.pub = k.publicKey; }
  data(type: string, challenge: string, o: O) { return Buffer.from(JSON.stringify({ type: o.type ?? type, challenge, origin: o.origin ?? "http://localhost:3000", crossOrigin: false })); }
  auth(flags: number, o: O) { const c = Buffer.alloc(4); c.writeUInt32BE(o.count ?? ++this.count); return Buffer.concat([sha(o.rp ?? "localhost"), Buffer.from([o.flags ?? flags]), c]); }
  create(challenge: string, o: O = {}) {
    const j = this.pub.export({ format: "jwk" }), len = Buffer.alloc(2); len.writeUInt16BE(this.id.length);
    const cose = Buffer.concat([Buffer.from([0xa5, 1, 2, 3, 0x26, 0x20, 1, 0x21]), bytes(Buffer.from(j.x!, "base64url")), Buffer.from([0x22]), bytes(Buffer.from(j.y!, "base64url"))]);
    const authData = Buffer.concat([this.auth(0x45, o), Buffer.alloc(16), len, this.id, cose]);
    const att = Buffer.concat([Buffer.from([0xa3]), text("fmt"), text("none"), text("attStmt"), Buffer.from([0xa0]), text("authData"), bytes(authData)]);
    return { id: u(this.id), rawId: u(this.id), type: "public-key", clientExtensionResults: {}, response: { clientDataJSON: u(this.data("webauthn.create", challenge, o)), attestationObject: u(att), transports: ["internal", "made-up"] } };
  }
  get(challenge: string, o: O = {}) {
    const c = this.data("webauthn.get", challenge, o), a = this.auth(0x05, o);
    return { id: u(this.id), rawId: u(this.id), type: "public-key", clientExtensionResults: {}, response: { clientDataJSON: u(c), authenticatorData: u(a), signature: u(sign("sha256", Buffer.concat([a, sha(c)]), this.key)) } };
  }
}
const PASS = "correct horse battery", client = () => ({ ip: `10.${randomBytes(3).join(".")}`, ua: "test", device: randomBytes(8).toString("hex"), label: "Chrome on Windows" });
async function member(extra: Record<string, unknown> = {}) { const m = await user({ password_hash: await hashPassword(PASS), ...extra }), d = new Device(); const o = await startPasskey(m, PASS); await addPasskey(m, o.challenge, d.create(o.challenge), "", "Chrome on Windows"); return { m, d }; }
const ask = async () => (await passkeyLoginOptions(client().ip)).challenge;

describe("passkeys", () => {
  it("adds one after the password and signs in with it", async () => {
    const { m, d } = await member();
    expect((await listPasskeys(m.id)).map((k) => k.name)).toEqual(["Chrome on Windows"]);
    expect((await one<{ transports: string[] }>(`SELECT transports FROM passkeys WHERE user_id=$1`, [m.id]))!.transports).toEqual(["internal"]);
    const c = await ask(); expect(await passkeyLogin(c, d.get(c), client())).toBe(m.id);
    expect((await listPasskeys(m.id))[0].last_used_at).not.toBeNull();
    expect(await one(`SELECT 1 FROM login_events WHERE user_id=$1 AND success`, [m.id])).toBeTruthy();
    expect(await one(`SELECT 1 FROM notifications WHERE user_id=$1 AND title='Passkey added'`, [m.id])).toBeTruthy();
    expect(JSON.stringify((await exportData(m.id)).passkeys)).not.toContain("public_key");
  });
  it("needs the right password to add or remove one, and only the owner can remove it", async () => {
    const { m, d } = await member(), other = await user({ password_hash: await hashPassword(PASS) }), id = (await listPasskeys(m.id))[0].id;
    await expect(startPasskey(m, "wrong password")).rejects.toThrow("not correct");
    await expect(removePasskey(m, id, "wrong password")).rejects.toThrow("not correct");
    await expect(removePasskey(other, id, PASS)).rejects.toThrow("could not be found");
    await removePasskey(m, id, PASS); const c = await ask();
    await expect(passkeyLogin(c, d.get(c), client())).rejects.toThrow("does not know this passkey");
  });
  it("uses each request once, and never one made for someone else", async () => {
    const { m, d } = await member(), c = await ask(), answer = d.get(c);
    await passkeyLogin(c, answer, client());
    await expect(passkeyLogin(c, answer, client())).rejects.toThrow("took too long");
    const mine = await startPasskey(m, PASS), other = await user(), fresh = new Device();
    await expect(addPasskey(other, mine.challenge, fresh.create(mine.challenge), "x", "x")).rejects.toThrow("took too long");
    await expect(passkeyLogin(mine.challenge, d.get(mine.challenge), client())).rejects.toThrow("took too long");
    const old = await ask(); await q(`UPDATE passkey_challenges SET expires_at = now() - interval '1 second'`);
    await expect(passkeyLogin(old, d.get(old), client())).rejects.toThrow("took too long");
  });
  it.each<[string, O]>([["another website", { origin: "https://lootera.example" }], ["another domain", { rp: "example.com" }], ["no fingerprint, face or PIN", { flags: 0x01 }], ["the wrong kind of answer", { type: "webauthn.create" }], ["a copied key with an old counter", { count: 1 }]])("refuses %s", async (_, o) => {
    const { d } = await member(); let c = await ask(); await passkeyLogin(c, d.get(c), client());
    c = await ask(); await expect(passkeyLogin(c, d.get(c, o), client())).rejects.toThrow("could not be verified");
  });
  it("refuses a different key, a different request and nonsense", async () => {
    const { d } = await member(), thief = new Device(); thief.id = d.id; thief.count = 50;
    let c = await ask(); await expect(passkeyLogin(c, thief.get(c), client())).rejects.toThrow("could not be verified");
    c = await ask(); await expect(passkeyLogin(c, d.get(await ask()), client())).rejects.toThrow("could not be verified");
    for (const bad of [null, "x", {}, { id: 1 }, { id: "'; DROP", rawId: "a", type: "public-key", response: {} }]) await expect(passkeyLogin(await ask(), bad, client())).rejects.toThrow("could not be read");
  });
  it("refuses to add one without a personal check, or one another member uses", async () => {
    const { d } = await member(), m = await user({ password_hash: await hashPassword(PASS) });
    let o = await startPasskey(m, PASS); await expect(addPasskey(m, o.challenge, new Device().create(o.challenge, { flags: 0x41 }), "", "x")).rejects.toThrow("could not be verified");
    o = await startPasskey(m, PASS); await expect(addPasskey(m, o.challenge, d.create(o.challenge), "", "x")).rejects.toThrow("already in use");
    expect(await listPasskeys(m.id)).toHaveLength(0);
  });
  it("keeps suspended accounts out", async () => {
    const { m, d } = await member(); await q(`UPDATE users SET status='suspended', status_reason='Test' WHERE id=$1`, [m.id]);
    const c = await ask(); await expect(passkeyLogin(c, d.get(c), client())).rejects.toThrow("suspended");
  });
});
