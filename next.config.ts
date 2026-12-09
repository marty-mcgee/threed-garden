import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

const nextConfig = (phase: string): NextConfig => ({
  /* config options here */
  agentRules: false,
  reactCompiler: true,
  reactStrictMode: false,
  // Resolve saved App meta tags into the initial document head for every client.
  htmlLimitedBots: /.*/,
  experimental: {
    // Use in-process worker communication during builds when supported by Node.
    ...(phase === PHASE_PRODUCTION_BUILD && { turbopackPluginRuntimeStrategy: "workerThreads" }),
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'threedpublic.s3.us-west-2.amazonaws.com'
      },
      {
        protocol: 'https',
        hostname: 'marty-mcgee.com'
      },
      {
        protocol: 'https',
        hostname: 'threedgarden.com'
      },
    ],
  },
  async rewrites() {
    return [
      {
        source: '/models/:path*',
        destination: 'https://apsqens5mwlzhadv.public.blob.vercel-storage.com/models/:path*',
      },
    ];
  },
  // async headers() {
  //   return [
  //     {
  //       source: '/api/:path*',
  //       headers: [
  //         { key: 'Access-Control-Allow-Credentials', value: 'true' },
  //         { key: 'Access-Control-Allow-Origin', value: '*' },
  //         { key: 'Access-Control-Allow-Methods', value: 'GET,OPTIONS,PATCH,DELETE,POST,PUT' },
  //         { key: 'Access-Control-Allow-Headers', value: 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version' },
  //       ],
  //     },
  //   ];
  // }
});

export default nextConfig;
