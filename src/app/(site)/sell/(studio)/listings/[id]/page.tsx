import Link from "@/components/link";
import { notFound } from "next/navigation";
import { stockAdd, stockClear } from "@/app/actions/seller";
import { Form } from "@/components/form";
import { ListingForm } from "@/components/listing-form";
import { PageHead, Section, Status } from "@/components/ui";
import { listingDetail } from "@/server/catalog";
import { listingCats } from "@/server/form-cats";
import { requireSeller } from "@/server/session";
import { settings } from "@/server/settings";
export const metadata = { title: "Edit listing" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const u = await requireSeller(), l = await listingDetail((await params).id); if (!l || l.seller_id !== u.id || l.status === "removed") notFound(); return <div className="max-w-3xl"><PageHead title={l.title} crumbs={[["Listings", "/sell/listings"], ["Edit", ""]]}><Status s={l.status} /><Link className="btn btn-plain btn-sm" href={`/listing/${l.id}`}>View</Link></PageHead>{l.delivery === "instant" && <Section title={`Stock: ${l.stock} ready to sell`} className="mb-8"><div className="p-5"><Form action={stockAdd} submit="Add stock" reset><input type="hidden" name="id" value={l.id} /><label className="block"><span className="label">One unit per line</span><textarea name="lines" required className="field font-mono text-sm" placeholder={"AAAA-BBBB-CCCC\nDDDD-EEEE-FFFF"} /><span className="hint block">Each buyer gets one line per unit. Lines are encrypted and cannot be viewed here again.</span></label></Form>{l.stock > 0 && <Form action={stockClear} submit="Remove unsold stock" tone="ghost" size="sm" className="mt-3 -ml-3" confirm={`Remove all ${l.stock} unsold units? They cannot be recovered.`}><input type="hidden" name="id" value={l.id} /></Form>}</div></Section>}<ListingForm cats={await listingCats()} bps={(await settings()).service_surcharge_bps} v={{ id: l.id, status: l.status, category: l.category_id, title: l.title, description: l.description, price: (l.price_cents / 100).toFixed(2), stock: l.stock, delivery: l.delivery, minutes: l.delivery_minutes, instructions: l.instructions, attributes: Object.entries(l.attributes), images: l.images }} /></div>; }
