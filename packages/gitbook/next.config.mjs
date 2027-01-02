// @ts-check

import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';

// Next blocks its dev client and HMR when a physical device opens the server over a LAN address.
// Needed to hydrate the dev client on physical phones/tablets over the internal network
const allowedDevOrigins =
    process.env.NODE_ENV === 'development'
        ? [
              ...new Set(
                  Object.values(networkInterfaces())
                      .flat()
                      .filter(
                          (networkInterface) =>
                              networkInterface &&
                              !networkInterface.internal &&
                              networkInterface.family === 'IPv4'
                      )
                      .map((networkInterface) => networkInterface?.address)
              ),
          ]
        : undefined;

// We don't use the deployment ID yet on 2c, we need to remove it because of https://github.com/opennextjs/opennextjs-aws/issues/1136
let deploymentId =
    process.env.GITBOOK_RUNTIME === 'cloudflare'
        ? undefined
        : process.env.GITBOOK_HEAD_SHA || process.env.GITHUB_SHA || Date.now().toString(); // Needed because we use a custom deployment method i.e. https://vercel.com/docs/skew-protection#custom-deployment-id

const { VERCEL_TARGET_ENV } = process.env;

// Because preview, staging and prod shares the same SHA, the deployment will fail if we don't prefix it with the environment name.
if (VERCEL_TARGET_ENV === 'preview') {
    deploymentId = `t-${deploymentId}`;
} else if (VERCEL_TARGET_ENV === 'staging') {
    deploymentId = `s-${deploymentId}`;
} else if (VERCEL_TARGET_ENV === 'production') {
    deploymentId = `p-${deploymentId}`;
}

/**
 * @type {import('next').NextConfig}
 */
const nextConfig = {
    allowedDevOrigins,
    deploymentId: deploymentId?.slice(0, 32), // Vercel's deployment ID has a max length of 32 characters
    experimental: {
        // This is needed to throw "forbidden" when the api token expired during revalidation
        authInterrupts: true,
        useCache: true,

        // Content is fully static, we can cache it in the session memory cache for a long time
        staleTimes: {
            dynamic: 3600, // 1 hour
            // Not above the 300 s segment stale time: a route tree that outlives its segments
            // re-prefetches them with the previous day's [siteData] (content token) in a loop.
            static: 300,
        },

        // Since content is fully static, we don't want to fetch on hover again
        optimisticClientCache: false,
        // Disable splitting the RSC in like 5 chunks
        prefetchInlining: true,

        // Rewrites barrel imports into deep ones: without it, importing a single helper from
        // react-openapi drags its whole client renderer into every page's entry.
        optimizePackageImports: ['@gitbook/react-openapi'],
    },

    env: {
        BUILD_VERSION: (
            process.env.GITBOOK_HEAD_SHA ||
            process.env.GITHUB_SHA ||
            Date.now().toString()
        ).slice(0, 7),

        // GitBook envs
        GITBOOK_API_URL: process.env.GITBOOK_API_URL,
        GITBOOK_APP_URL: process.env.GITBOOK_APP_URL,
        GITBOOK_OAUTH_SERVER_URL: process.env.GITBOOK_OAUTH_SERVER_URL,
        GITBOOK_SITE_OAUTH_SIGNING_SECRET: process.env.GITBOOK_SITE_OAUTH_SIGNING_SECRET,
        GITBOOK_PREVIEW_BASE_URL: process.env.GITBOOK_PREVIEW_BASE_URL,
        GITBOOK_INTEGRATIONS_HOST: process.env.GITBOOK_INTEGRATIONS_HOST,
        GITBOOK_INTEGRATIONS_CONTENT_HOST: process.env.GITBOOK_INTEGRATIONS_CONTENT_HOST,
        GITBOOK_IMAGE_RESIZE_URL: process.env.GITBOOK_IMAGE_RESIZE_URL,
        GITBOOK_IMAGE_RESIZE_SALT: process.env.GITBOOK_IMAGE_RESIZE_SALT,
        GITBOOK_ICONS_URL: process.env.GITBOOK_ICONS_URL,
        GITBOOK_ICONS_TOKEN: process.env.GITBOOK_ICONS_TOKEN,
        GITBOOK_URL: process.env.GITBOOK_URL,
        GITBOOK_API_TOKEN: process.env.GITBOOK_API_TOKEN,
        GITBOOK_ASSETS_PREFIX: process.env.GITBOOK_ASSETS_PREFIX,
        GITBOOK_SECRET: process.env.GITBOOK_SECRET,
        GITBOOK_FILE_PROXY_SECRET: process.env.GITBOOK_FILE_PROXY_SECRET,
        GITBOOK_IMAGE_RESIZE_SIGNING_KEY: process.env.GITBOOK_IMAGE_RESIZE_SIGNING_KEY,
        GITBOOK_IMAGE_RESIZE_MODE: process.env.GITBOOK_IMAGE_RESIZE_MODE,
        GITBOOK_FONTS_URL: process.env.GITBOOK_FONTS_URL,
        GITBOOK_RUNTIME: process.env.GITBOOK_RUNTIME,
        GITBOOK_BLOCK_SEARCH_INDEXATION: process.env.GITBOOK_BLOCK_SEARCH_INDEXATION,
        GITBOOK_ALLOW_CUSTOMIZATION_OVERRIDE: process.env.GITBOOK_ALLOW_CUSTOMIZATION_OVERRIDE,
        GITBOOK_DISABLE_INSIGHTS: process.env.GITBOOK_DISABLE_INSIGHTS,
        GITBOOK_AMPLITUDE_API_KEY: process.env.GITBOOK_AMPLITUDE_API_KEY,
        VERCEL_TARGET_ENV: process.env.VERCEL_TARGET_ENV,

        // Next.js envs
        NEXT_SERVER_ACTIONS_ENCRYPTION_KEY: process.env.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY,

        // Used to detect if the app is running in V2 mode
        GITBOOK_V2: 'true',
    },

    // takumi-js loads a native addon on Node.js. Left external, it is resolved again by OpenNext
    // with the `workerd` condition, which picks its WebAssembly build for Cloudflare.
    serverExternalPackages: ['takumi-js'],

    assetPrefix: process.env.GITBOOK_ASSETS_PREFIX,
    poweredByHeader: false,

    // We maintain our own AGENTS.md/CLAUDE.md at the repo root.
    agentRules: false,

    images: {
        remotePatterns: [
            {
                protocol: 'https',
                hostname: '*.gitbook.io',
            },
        ],
    },

    // Shiki grammars and themes are read from disk at runtime, see shiki-assets.server.ts.
    outputFileTracingIncludes: {
        '/**': ['./public/~gitbook/static/shiki/**/*'],
    },

    webpack(config, { isServer }) {
        if (isServer) {
            // mcp-handler only needs redis for SSE, which we disable: keep the client out of the server bundle.
            config.resolve.alias = {
                ...config.resolve.alias,
                redis$: fileURLToPath(new URL('./src/lib/mcp/redis-stub.ts', import.meta.url)),
            };
        }
        return config;
    },

    async headers() {
        return [
            {
                source: '/~gitbook/static/:path*',
                headers: [
                    {
                        key: 'Cache-Control',
                        value: 'public, max-age=31536000, immutable',
                    },
                    {
                        key: 'Access-Control-Allow-Origin',
                        value: '*',
                    },
                ],
            },
        ];
    },
};

export default nextConfig;
