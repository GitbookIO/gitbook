import type { NextRequest } from 'next/server';

import { renderEmbedDemo } from './demoPage';
import { type RouteLayoutParams, getStaticSiteContext } from '@/app/utils';

export const dynamic = 'force-static';

/**
 * This route serves a quick demo to test the script.js script.
 * It is not used in production.
 */
export async function GET(
    _request: NextRequest,
    { params }: { params: Promise<RouteLayoutParams> }
) {
    const { context } = await getStaticSiteContext(await params);
    return renderEmbedDemo(context.linker.toPathInSite('~gitbook/embed/script.js'));
}
