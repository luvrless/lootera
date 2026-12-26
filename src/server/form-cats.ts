import { q } from "./db";
import type { Cat } from "@/components/listing-form";
export const listingCats = () => q<Cat>(`SELECT c.id, c.name, g.name game, COALESCE(NULLIF(c.rules,''), g.rules) rules FROM categories c JOIN categories g ON g.id=c.parent_id WHERE c.active AND g.active AND c.listing_allowed ORDER BY g.sort_order, g.name, c.sort_order`);
