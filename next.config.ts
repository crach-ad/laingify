import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/Liam", destination: "/games/liam/index.html" }];
  },
  outputFileTracingIncludes: {
    "/api/bebras/explanation": ["./content/bebras/explanations/*.png"],
  },
};

export default nextConfig;
