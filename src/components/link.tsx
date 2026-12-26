import NextLink from "next/link";
import type { ComponentProps } from "react";
import { href } from "@/lib/sites";
/** Every internal link goes through here, so official pages always point at their own subdomain. */
export default function Link({ href: to, ...p }: Omit<ComponentProps<typeof NextLink>, "href"> & { href: string }) { return <NextLink href={href(to)} {...p} />; }
