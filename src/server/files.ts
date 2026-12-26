import sharp from "sharp";
import { one, q, UserError } from "./db";
import { limit } from "./guard";
import { hasPermission } from "../lib/permissions";
import type { User } from "./session";
export type Scope = "public" | "conversation" | "dispute" | "ticket";
/** Type is decided by decoding the bytes, never by the name or MIME type the browser sent. Re-encoding drops metadata and any payload. */
export async function saveUpload(user: User, scope: Scope, scopeId: string | null, buf: Buffer) {
  await limit(`upload:${user.id}`, 60, 3600);
  if (!buf.length) throw new UserError("That file is empty.");
  if (buf.length > 4 * 1024 * 1024) throw new UserError("Files can be up to 4 MB.");
  if (scope !== "public" && !(await canAccess(user, scope, scopeId))) throw new UserError("You cannot attach files here.");
  let bytes: Buffer, mime: string;
  const meta = await sharp(buf, { limitInputPixels: 40_000_000 }).metadata().catch(() => null);
  if (meta?.format && ["jpeg", "png", "webp"].includes(meta.format)) {
    bytes = await sharp(buf, { limitInputPixels: 40_000_000 }).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer(); mime = "image/webp";
  } else if (scope !== "public" && buf.length <= 200_000 && !buf.includes(0) && Buffer.from(buf.toString("utf8"), "utf8").equals(buf)) { bytes = buf; mime = "text/plain"; }
  else throw new UserError(scope === "public" ? "Use a JPG, PNG or WebP image." : "Use a JPG, PNG or WebP image, or a TXT file up to 200 KB.");
  return (await one<{ id: string }>(`INSERT INTO files (owner_id, scope, scope_id, mime, size, bytes) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`, [user.id, scope, scopeId, mime, bytes.length, bytes]))!.id;
}
export async function canAccess(u: User | null, scope: Scope, id: string | null): Promise<boolean> {
  if (scope === "public") return true;
  if (!u || !id) return false;
  if (scope === "conversation") return !!(await one(`SELECT 1 FROM conversations c LEFT JOIN disputes d ON d.order_id=c.order_id WHERE c.id=$1 AND (c.buyer_id=$2 OR c.seller_id=$2 OR ($3 AND d.id IS NOT NULL))`, [id, u.id, hasPermission(u, "disputes.resolve")]));
  if (scope === "dispute") return !!(await one(`SELECT 1 FROM disputes d JOIN orders o ON o.id=d.order_id WHERE d.id=$1 AND (o.buyer_id=$2 OR o.seller_id=$2 OR $3)`, [id, u.id, hasPermission(u, "disputes.resolve")]));
  return !!(await one(`SELECT 1 FROM support_tickets WHERE id=$1 AND (user_id=$2 OR $3)`, [id, u.id, hasPermission(u, "support.manage")]));
}
/** Attach only files the seller uploaded themselves. */
export async function ownPublic(userId: string, ids: string[]) {
  const ok = await q<{ id: string }>(`SELECT id FROM files WHERE id = ANY($1::uuid[]) AND owner_id=$2 AND scope='public'`, [ids, userId]);
  if (ok.length !== new Set(ids).size) throw new UserError("One of the images is not available. Upload it again.");
}
