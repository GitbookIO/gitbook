import type { RevisionPageDocument } from '@gitbook/api';

import { SubPagesList } from '../DocumentView/Pages';
import { CONTENT_STYLE } from '../layout';
import type { GitBookAnyContext } from '@/lib/context';
import { getVisibleSubPages } from '@/lib/pages';

/**
 * Blankslate when the page has no document or the document is empty.
 */
export async function PageBodyBlankslate(props: {
    page: RevisionPageDocument;
    context: GitBookAnyContext;
    className?: string;
}) {
    const { page, context, className } = props;

    return (
        <SubPagesList
            pages={getVisibleSubPages(page)}
            context={context}
            display="list"
            nested={false}
            style={[CONTENT_STYLE, className]}
        />
    );
}
