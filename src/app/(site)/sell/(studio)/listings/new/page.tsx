import { ListingForm } from "@/components/listing-form";
import { PageHead } from "@/components/ui";
import { listingCats } from "@/server/form-cats";
import { requireSeller } from "@/server/session";
import { settings } from "@/server/settings";
export const metadata = { title: "New listing" };
export default async function Page() { await requireSeller(); return <div className="max-w-3xl"><PageHead title="New listing" crumbs={[["Listings", "/sell/listings"], ["New", ""]]} /><ListingForm cats={await listingCats()} bps={(await settings()).service_surcharge_bps} v={{ category: "", title: "", description: "", price: "", stock: 1, delivery: "manual", minutes: 60, instructions: "", attributes: [], images: [] }} /></div>; }
