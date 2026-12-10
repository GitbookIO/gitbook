import type { RevisionPageDocument } from '@gitbook/api';

import { getVisibleSubPages, SubPagesList } from '../DocumentView/Pages';
import { CONTENT_STYLE } from '../layout';
import type { GitBookAnyContext } from '@/lib/context';

/**
 * Blankslate when the page has no document or the document is empty.
 */
export async function PageBodyBlankslate(props: {
    page: RevisionPageDocument;
    context: GitBookAnyContext;
    className?: string;
}) {
    const { page, context, className } = props;

    const pages = getVisibleSubPages(page);
    if (!pages.length) {
        return null;
    }

    return (
        <SubPagesList
            pages={pages}
            context={context}
            display="list"
            nested={false}
            style={[CONTENT_STYLE, className]}
        />
    );
}
