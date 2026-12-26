import { describe, expect, it } from "vitest";
import { soonHides } from "../src/lib/soon";
describe("coming soon", () => {
  it("shows visitors, members and staff only sign-in, support and legal pages", () => {
    for (const role of [null, "customer", "staff"]) {
      for (const p of ["/", "/browse", "/cart", "/admin", "/admin/users", "/account", "/account/orders/1", "/listing/x", "/sell", "/sell/payouts", "/docs", "/assistant", "/donate", "/checkout/result", "/sitemap.xml", "/support/a/b", "/legal/a/b", "/login/x", "//browse", "/LOGIN/../browse", "/api/suggest", "/api/ai", "/api/files/1", "/api/pay/1/paypal", "/api/admin/finance", "/api/og/listing/1.png", "/api/upload"]) expect(soonHides(true, role, p), p).toBe(true);
      for (const p of ["/login", "/login/verify", "/signup", "/forgot", "/reset", "/verify-email", "/support", "/support/abc_D-1", "/legal/terms", "/soon", "/robots.txt", "/api/og/home.png", "/api/health", "/api/cron", "/api/stripe/webhook"]) expect(soonHides(true, role, p), p).toBe(false);
    }
  });
  it("lets the founder through, and everyone once it is off", () => { expect(soonHides(true, "founder", "/admin")).toBe(false); expect(soonHides(false, null, "/browse")).toBe(false); });
});
