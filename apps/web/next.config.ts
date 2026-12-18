import { varlockNextConfigPlugin } from "@varlock/nextjs-integration/plugin";
import type { NextConfig } from "next";

// Amplify Hosting has no varlock CLI when the server starts, so the settings are built in there,
// encrypted with this key (an Amplify secret). Everywhere else they are read when the server starts.
const withVarlock = varlockNextConfigPlugin({
  freezeIntoBundle: process.env.VARLOCK_ENV_KEY ? true : "auto",
});

const nextConfig: NextConfig = {
  typedRoutes: true,
  poweredByHeader: false,
  reactCompiler: true,
};

export default withVarlock(nextConfig);
