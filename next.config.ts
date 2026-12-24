import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  basePath: process.env.BASE_PATH ?? "",
  // Keep `next dev` from writing AGENTS.md into the project root.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
