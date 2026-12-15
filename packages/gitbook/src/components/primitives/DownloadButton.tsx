'use client';
import { useTrackEvent } from '../Insights';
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
async function forceDownload(url: string, filename: string) {
    const blob = await fetch(url)
        .then((response) => (response.ok ? response.blob() : null))
        .catch(() => null);
    if (!blob) {
        // Let the browser open it instead, so the visitor sees why: the sign-in page when their
        // session expired, or the error.
        window.location.assign(url);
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
