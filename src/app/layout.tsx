import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = { metadataBase: new URL(process.env.SITE_URL || "http://localhost:3000"), title: { default: "Lootera: digital goods marketplace", template: "%s | Lootera" }, description: "Buy and sell game items, keys, currency and digital services. Your payment is held until you confirm delivery.", openGraph: { siteName: "Lootera", type: "website" } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, interactiveWidget: "resizes-visual", themeColor: "#0e1012", colorScheme: "dark" };
export const dynamic = "force-dynamic";
export default function Root({ children }: { children: React.ReactNode }) { return <html lang="en"><body>{children}</body></html>; }
