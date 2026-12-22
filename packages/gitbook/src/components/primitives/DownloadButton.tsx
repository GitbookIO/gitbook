'use client';
import { useTrackEvent } from '../Insights';
import { isSiteFileLink } from '../utils/link';
import { Button, type ButtonProps } from './Button';

/**
 * Button that triggers a file download when clicked.
 */
export function DownloadButton(
    props: Omit<ButtonProps, 'onClick' | 'href'> & { downloadUrl: string; filename: string }
) {
    const { downloadUrl, filename, insights, ...buttonProps } = props;
    const trackEvent = useTrackEvent();

    return (
        <Button
            {...buttonProps}
            onClick={(e) => {
                e.preventDefault();
                if (insights) {
                    trackEvent(insights);
                }
                void forceDownload(downloadUrl, filename);
            }}
        />
    );
}

/**
 * Force download a file from a given URL with a specified filename.
 */
export async function forceDownload(url: string, filename: string) {
    // An iframe may not send the site's session, and a tab opened after the fetch would be
    // blocked as a popup: open the site's file now, while the click still allows it.
    if (isSiteFileLink(url) && window.self !== window.top) {
        openURL(url);
        return;
    }

    const blob = await fetch(url)
        .then((response) => (response.ok ? response.blob() : null))
        .catch(() => null);
    if (!blob) {
        // Let the browser open it instead, so the visitor sees why: the sign-in page when their
        // session expired, or the error.
        openURL(url);
        return;
    }
    const objectUrl = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    URL.revokeObjectURL(objectUrl);
}

function openURL(url: string) {
    const base = window.location.href;
    // React would have refused a `javascript:` URL as an `href`, so never navigate to one.
    if (!URL.canParse(url, base) || !/^https?:$/.test(new URL(url, base).protocol)) {
        return;
    }
    // In an iframe (the docs embed, the Assistant), the sign-in page would refuse to be framed.
    if (window.self !== window.top) {
        window.open(url, '_blank', 'noopener');
        return;
    }
    window.location.assign(url);
}
