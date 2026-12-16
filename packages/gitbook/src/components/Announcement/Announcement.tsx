import { AnnouncementBanner } from './AnnouncementBanner';
import type { GitBookSiteContext } from '@/lib/context';
import { resolveContentRef } from '@/lib/references';

/**
 * Server-side component to resolve content refs and pass down to client-side component
 */
export async function Announcement(props: { context: GitBookSiteContext }) {
    const { context } = props;
    const { customization } = context;

    if (
        !customization.announcement ||
        !customization.announcement.enabled ||
        !customization.announcement.message
    ) {
        return null;
    }

    const resolvedContentRef = customization.announcement?.link
        ? await resolveContentRef(customization.announcement?.link?.to, context)
        : null;

    return (
        <AnnouncementBanner
            announcement={customization.announcement}
            locale={context.locale}
            // Only what the banner needs: the rest, like a file's storage URL, stays on the server.
            contentRef={
                resolvedContentRef
                    ? {
                          href: resolvedContentRef.href,
                          icon: resolvedContentRef.icon,
                          external: resolvedContentRef.external,
                      }
                    : null
            }
        />
    );
}
