import { Icon } from '@gitbook/icons';

import type { DocumentContextProps } from '../DocumentView';
import { HoverCard, HoverCardRoot, HoverCardTrigger } from '../primitives';
import { getSpaceLanguage, tString } from '@/intl/server';
import { defaultLanguage } from '@/intl/translations';

/**
 * Hover card for an unresolved link; the target may only need a login, so the copy must not say it's missing.
 */
export async function NotFoundRefHoverCard(
    props: DocumentContextProps & {
        children: React.ReactNode;
    }
) {
    const {
        context: { contentContext },
        children,
    } = props;
    const language = contentContext ? await getSpaceLanguage(contentContext) : defaultLanguage;
    return (
        <HoverCardRoot>
            <HoverCardTrigger>{children}</HoverCardTrigger>
            <HoverCard className="flex flex-col gap-1 p-4">
                <div className="flex items-center gap-2">
                    <Icon icon="ban" className="size-4 text-tint-subtle" />
                    <h5 className="font-semibold">{tString(language, 'notfound_link_title')}</h5>
                </div>
                <p className="text-sm text-tint">{tString(language, 'notfound_link')}</p>
            </HoverCard>
        </HoverCardRoot>
    );
}
