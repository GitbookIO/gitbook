import { EmbeddableNavigateEvent } from './EmbeddableIframeAPI';
import { EmbeddableSearch } from './EmbeddableSearch';
import { getSearchBaseProps } from '@/components/Search/search-props';
import type { GitBookSiteContext } from '@/lib/context';
import { getEmbeddableBaseURL } from '@/lib/embeddable';

type EmbeddableSearchPageProps = {
    context: GitBookSiteContext;
};

/**
 * Reusable page component for the embed search page.
 */
export function EmbeddableSearchPage(props: EmbeddableSearchPageProps) {
    const { context } = props;

    return (
        <>
            <EmbeddableNavigateEvent tab="search" />
            <EmbeddableSearch
                baseURL={getEmbeddableBaseURL(context.linker)}
                siteTitle={context.site.title}
                searchProps={getSearchBaseProps(context)}
            />
        </>
    );
}
