import type { NextConfig } from "next";

const config: NextConfig = {
  async headers() {
    return [{
      source: "/engine-sim-sw.js",
      headers: [
        { key: "Cache-Control", value: "no-store" },
        { key: "Content-Security-Policy", value: "default-src 'self'" },
      ],
    }];
  },
};

export default config;
