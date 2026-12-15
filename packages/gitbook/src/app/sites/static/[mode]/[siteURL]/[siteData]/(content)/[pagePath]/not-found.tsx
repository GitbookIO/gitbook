import type { Metadata } from 'next';

import { type RouteLayoutParams, getStaticSiteContext } from '@/app/utils';
import { SitePageNotFound, generateSitePageNotFoundMetadata } from '@/components/SitePage';

export default async function NotFound() {
    return <SitePageNotFound />;
}

export async function generateMetadata(props: {
    params: Promise<RouteLayoutParams>;
}): Promise<Metadata> {
    const { context } = await getStaticSiteContext(await props.params);
    return generateSitePageNotFoundMetadata(context);
}
