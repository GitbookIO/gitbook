/**
 * Whether readers can turn on the search that takes over the screen instead of opening in a popover.
 * Only on development and preview deployments until its rollout to live sites is agreed.
 *
 * Only meaningful on the server: it reads the deployment stage like `GITBOOK_STAGE`, which can't be
 * imported here as this module is also bundled for the browser.
 */
export function isFullScreenSearchEnabled(): boolean {
    const stage =
        process.env.STAGE ??
        process.env.VERCEL_TARGET_ENV ??
        (process.env.NODE_ENV === 'development' ? 'dev' : undefined);
    return stage === 'dev' || stage === 'preview';
}
