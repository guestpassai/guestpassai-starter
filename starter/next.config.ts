import type { NextConfig } from "next";

const config: NextConfig = {
  // Rentals are read from disk at request time, so they have to travel with the server build.
  outputFileTracingIncludes: { "/**": ["./rentals/*.json"] },
  outputFileTracingRoot: import.meta.dirname,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          // A guest link is the key to the page, so it never goes out as a referrer.
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default config;
