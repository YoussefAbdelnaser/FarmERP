import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// The ERP is an internal, fully dynamic application (every page shows live data for the
// signed-in user), so Cache Components / partial prefetching are not enabled.
const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  serverExternalPackages: ["@node-rs/argon2"],
};

export default createNextIntlPlugin("./src/i18n/request.ts")(nextConfig);
