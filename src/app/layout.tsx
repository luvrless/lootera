import type { Metadata, Viewport } from "next";
import "./globals.css";
import { meta } from "@/lib/meta";
const TITLE = "Lootera: digital goods marketplace", ABOUT = "Buy and sell game items, keys, currency and digital services. Your payment is held until you confirm delivery.";
const home = meta("home", "/", TITLE, ABOUT);
export const metadata: Metadata = { ...home, alternates: undefined, metadataBase: new URL(process.env.SITE_URL || "http://localhost:3000"), title: { default: TITLE, template: "%s | Lootera" }, openGraph: { ...home.openGraph, title: TITLE, url: undefined }, twitter: { ...home.twitter, title: TITLE } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, interactiveWidget: "resizes-visual", themeColor: "#1b1a19", colorScheme: "dark" };
export const dynamic = "force-dynamic";
export default function Root({ children }: { children: React.ReactNode }) { return <html lang="en"><body>{children}</body></html>; }
