import { describe, it, expect } from "vitest";
import { isValidUsername } from "../src/lib/username";
import { generateRecoveryCodes, hashRecoveryCode, verifyRecoveryCode } from "../src/lib/recovery";
describe("username", () => {
  it.each(["loot123","player","123456","player123"])("accepts %s", u => expect(isValidUsername(u)).toBe(true));
  it.each(["pl","player_name","player.name","player name",""])("rejects %s", u => expect(isValidUsername(u)).toBe(false));
});
describe("recovery codes", () => {
  it("generates exactly six unique codes", () => {
    const c = generateRecoveryCodes(); expect(c).toHaveLength(6); expect(new Set(c).size).toBe(6);
  });
  it("verifies only the matching code", () => {
    const [a, b] = generateRecoveryCodes(); const h = hashRecoveryCode(a);
    expect(verifyRecoveryCode(a, h)).toBe(true); expect(verifyRecoveryCode(b, h)).toBe(false);
  });
});
