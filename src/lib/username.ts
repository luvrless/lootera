// Server-side username rules: 3-32 chars, letters/digits only, case-insensitive unique.
const USERNAME_RE = /^[A-Za-z0-9]{3,32}$/;
export function isValidUsername(u: unknown): u is string {
  return typeof u === "string" && USERNAME_RE.test(u);
}
export const normalizeUsername = (u: string) => u.toLowerCase();
