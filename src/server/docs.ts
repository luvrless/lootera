import { one, q } from "./db";
/** Public guides. Staff edit them in the admin panel, and the assistant reads the same text. */
export type Doc = { slug: string; title: string; body: string; audience: "public" | "seller"; updated_at: Date; lead: string };
const lead = <T extends { body: string }>(d: T) => ({ ...d, lead: (d.body.match(/^[\s\S]*?[.!?](?=\s|$)/)?.[0] ?? d.body).slice(0, 160) });
const SQL = `SELECT slug, title, body, audience, updated_at FROM ai_knowledge WHERE published AND audience IN ('public','seller')`;
export const listDocs = async () => (await q<Omit<Doc, "lead">>(`${SQL} ORDER BY title`)).map(lead) as Doc[];
export const docBySlug = async (slug: string) => { const d = await one<Omit<Doc, "lead">>(`${SQL} AND slug=$1`, [slug]); return d ? (lead(d) as Doc) : null; };
