import { request } from '@playwright/test';
import path from 'node:path';

import { getVercelProtectionBypassHeaders } from '../tests/utils';

/**
 * Storage state holding the Vercel protection bypass cookie, loaded into every browser context.
 */
export const VERCEL_BYPASS_STORAGE_STATE = path.join(
    __dirname,
    '../playwright/.auth/vercel-bypass.json'
);

/**
 * Whether the run goes through Vercel Deployment Protection with an automation bypass secret.
 */
export function isVercelProtectionBypassEnabled() {
    return Boolean(process.env.VERCEL_AUTOMATION_BYPASS_SECRET && process.env.BASE_URL);
}

/**
 * Exchange the bypass secret for a cookie scoped to the deployment's host. Browsers then send it
 * only to that host, while a global header would also go to every third-party resource a page loads.
 */
export default async function globalSetup() {
    const baseUrl = process.env.BASE_URL;
    if (!baseUrl || !isVercelProtectionBypassEnabled()) {
        return;
    }

    const context = await request.newContext();
    try {
        // No redirects: the deployment may redirect to another origin, which must not get the secret.
        const response = await context.get(baseUrl, {
            headers: {
                ...getVercelProtectionBypassHeaders(baseUrl),
                'x-vercel-set-bypass-cookie': 'true',
            },
            maxRedirects: 0,
        });
        const state = await context.storageState({ path: VERCEL_BYPASS_STORAGE_STATE });
        const host = new URL(baseUrl).hostname;
        if (state.cookies.length === 0) {
            console.warn(
                `Vercel protection bypass: no cookie set for ${host} (status ${response.status()})`
            );
        } else {
            console.log(`Vercel protection bypass: cookie set for ${host}`);
        }
    } finally {
        await context.dispose();
    }
}
