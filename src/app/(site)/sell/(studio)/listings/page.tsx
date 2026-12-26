import Link from "@/components/link";
import { changeListing } from "@/app/actions/seller";
import { Form } from "@/components/form";
import { Tile } from "@/components/glyph";
import { Empty, PageHead, Status } from "@/components/ui";
import { sellerListings } from "@/server/catalog";
import { requireSeller } from "@/server/session";
import { money, num } from "@/lib/format";
export const metadata = { title: "Listings" };
export default async function Page() {
  const u = await requireSeller(), rows = await sellerListings(u.id); const Act = ({ id, to, l, confirm }: { id: string; to: string; l: string; confirm?: string }) => <Form action={changeListing} submit={l} tone="ghost" size="sm" className="" confirm={confirm}><input type="hidden" name="id" value={id} /><input type="hidden" name="to" value={to} /></Form>;
  return <><PageHead title="Listings"><Link href="/sell/listings/new" className="btn btn-primary">New listing</Link></PageHead><div className="card overflow-hidden">{rows.length ? <ul className="divide-y divide-line">{rows.map((l) => <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">{l.image ? <img src={`/api/files/${l.image}`} alt="" className="size-14 rounded-ctl object-cover" /> : <Tile hue={l.hue} glyph={l.glyph} className="size-14 rounded-ctl" size="w-3/5" />}<div className="min-w-52 flex-1"><Link href={`/sell/listings/${l.id}`} className="font-medium hover:underline">{l.title}</Link><p className="num text-sm text-faint">{money(l.price_cents, l.currency)}, {num(l.stock)} in stock, {num(l.sold_count)} sold, {num(l.views)} views</p></div><Status s={l.status} label={l.status === "active" && l.stock === 0 ? "Sold out" : l.status === "active" ? "Live" : undefined} /><div className="flex">{l.status === "active" ? <Act id={l.id} to="paused" l="Pause" /> : <Act id={l.id} to="active" l="Publish" />}<Act id={l.id} to="copy" l="Duplicate" /><Act id={l.id} to="removed" l="Delete" confirm={`Delete "${l.title}"? Past orders keep their record.`} /></div></li>)}</ul> : <Empty title="No listings yet" action={<Link href="/sell/listings/new" className="btn btn-primary">Create a listing</Link>}>Your first listing can be live in a few minutes.</Empty>}</div></>;
}
