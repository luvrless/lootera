import type { NextConfig } from "next";
const config: NextConfig = {
  poweredByHeader: false,
  env: { PUBLIC_SITE_URL: process.env.SITE_URL ?? "" },
  allowedDevOrigins: ["lootera.localhost", "*.lootera.localhost"],
  ...(process.env.BUILD_STANDALONE ? { output: "standalone" as const } : {}),
  outputFileTracingIncludes: { "/**": ["./assets/fonts/*.woff", "./node_modules/@img/*/lib/*", "./node_modules/argon2/prebuilds/**/*"] },
  agentRules: false,
  serverExternalPackages: ["argon2", "sharp", "pg"],
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" }, { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }, { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }, { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    ] }];
  },
};
export default config;
