import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  // Keep `next dev` from writing AGENTS.md into the project root.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
