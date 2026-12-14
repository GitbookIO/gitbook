import { redirect } from 'next/navigation';

import type { RouteLayoutParams } from '@/app/utils';
import { EmbeddableAssistantPage } from '@/components/Embeddable';
import { isAIChatEnabled } from '@/components/utils/isAIChatEnabled';
import { getEmbeddableBaseURL, getEmbeddableDynamicContext } from '@/lib/embeddable';

type PageProps = {
    params: Promise<RouteLayoutParams>;
};

export const dynamic = 'force-dynamic';

export default async function Page(props: PageProps) {
    const params = await props.params;
    const { context } = await getEmbeddableDynamicContext(params);
    const baseURL = getEmbeddableBaseURL(context.linker);

    // If the assistant is not enabled, redirect to the docs
    if (!isAIChatEnabled(context.customization.ai.mode)) {
        redirect(`${baseURL}/page`);
    }

    return <EmbeddableAssistantPage baseURL={baseURL} siteTitle={context.site.title} />;
}
