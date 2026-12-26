import { DurableObject } from "cloudflare:workers";
/** Runs the Next.js server in one container and passes every request to it. Settings and secrets come from the Worker. */
const PORT = 8080;
const NAMES = ["SITE_URL", "DATABASE_URL", "SESSION_SECRET", "DATA_ENCRYPTION_KEY", "CRON_SECRET", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "RESEND_API_KEY", "EMAIL_FROM", "EMAIL_REPLY_TO", "DEEPSEEK_API_KEY"] as const;
type Env = Partial<Record<(typeof NAMES)[number], string>> & { WEB: DurableObjectNamespace<Web> };
export class Web extends DurableObject<Env> {
  private ready: Promise<void> | null = null;
  private async boot() {
    const c = this.ctx.container!;
    const env = Object.fromEntries(NAMES.flatMap((n) => (this.env[n] ? [[n, this.env[n]!]] : [])));
    const mark = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(env))))].map((b) => b.toString(16).padStart(2, "0")).join("");
    // A running server keeps the settings it started with, so restart it when any of them changed.
    if (c.running && (await this.ctx.storage.get("settings")) !== mark) await c.destroy();
    for (let i = 0; i < 100; i++) {
      try {
        if (!c.running) c.start({ enableInternet: true, env });
        const r = await c.getTcpPort(PORT).fetch("http://container/api/og/terms.png"); await r.body?.cancel();
        await c.setInactivityTimeout(30 * 60_000); await this.ctx.storage.put("settings", mark); return;
      } catch (e) { if (i % 20 === 19) console.warn("Still starting:", String(e)); await new Promise((r) => setTimeout(r, 300)); }
    }
    throw new Error("The server did not start in time.");
  }
  async fetch(req: Request) {
    if (!this.ctx.container!.running) this.ready = null;
    try { await (this.ready ??= this.boot()); } catch (e) { this.ready = null; console.error(e); return new Response("Lootera is starting. Try again in a moment.", { status: 503, headers: { "Retry-After": "5" } }); }
    return this.ctx.container!.getTcpPort(PORT).fetch(req);
  }
}
export default {
  async fetch(req: Request, env: Env) {
    const url = new URL(req.url), headers = new Headers(req.headers);
    if (url.protocol === "http:") { url.protocol = "https:"; return Response.redirect(url.toString(), 301); }
    // The visitor's address comes from Cloudflare only, never from headers the visitor can write.
    headers.set("x-forwarded-for", req.headers.get("cf-connecting-ip") ?? ""); headers.set("x-forwarded-host", url.host); headers.set("x-forwarded-proto", "https");
    url.protocol = "http:";
    return env.WEB.getByName("web").fetch(new Request(url, { method: req.method, headers, body: req.body, redirect: "manual" }));
  },
  async scheduled(_: ScheduledController, env: Env) {
    const host = new URL(env.SITE_URL!).host, r = await env.WEB.getByName("web").fetch(new Request(`http://${host}/api/cron`, { headers: { authorization: `Bearer ${env.CRON_SECRET}`, "x-forwarded-host": host, "x-forwarded-proto": "https" } }));
    if (!r.ok) throw new Error(`Scheduled jobs failed with ${r.status}`); await r.body?.cancel();
  },
};
