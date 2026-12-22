import type { Metadata } from 'next';

import { type RouteLayoutParams, getDynamicSiteContext } from '@/app/utils';
import { SitePageNotFound, generateSitePageNotFoundMetadata } from '@/components/SitePage';

export default async function NotFound() {
    return <SitePageNotFound />;
}

export async function generateMetadata(props: {
    params: Promise<RouteLayoutParams>;
}): Promise<Metadata> {
    const { context } = await getDynamicSiteContext(await props.params);
    return generateSitePageNotFoundMetadata(context);
}
