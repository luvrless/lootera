import { redirect as next } from "next/navigation";
import { href } from "./sites";
/** Next's redirect, sending official pages to their own subdomain. */
export function redirect(to: string): never { return next(href(to)); }
