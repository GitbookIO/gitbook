import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import React from 'react';
import * as ReactDOM from 'react-dom';

import { CustomizationDefaultThemeMode, CustomizationPageActionType } from '@gitbook/api';

import { AIContextProvider } from '../AI';
import { LLMsTxtDirective } from './LLMsTxtDirective';
import { RocketLoaderDetector } from './RocketLoaderDetector';
import { SiteLayoutClientContexts } from './SiteLayoutClientContexts';
import { AdminToolbar } from '@/components/AdminToolbar';
import { CookiesToast } from '@/components/Cookies';
import { LoadIntegrations } from '@/components/Integrations';
import { getDirectSearchProps } from '@/components/Search/search-props';
import { SpaceLayout } from '@/components/SpaceLayout';
import { WebMCP } from '@/components/WebMCP/WebMCP';
import type { VisitorAuthClaims } from '@/lib/adaptive';
import { buildVersion } from '@/lib/build';
import type { GitBookSiteContext } from '@/lib/context';
import { GITBOOK_API_PUBLIC_URL, GITBOOK_ASSETS_URL, GITBOOK_ICONS_URL } from '@/lib/env';
import { getResizedImageURL } from '@/lib/images';
import { removeTrailingSlash } from '@/lib/paths';
import { isSiteIndexable } from '@/lib/seo';
import { getOpenSearchURL } from '@/routes/opensearch';

// Pure trackers with no visitor-facing UI, safe to load after `load` + idle. Anything not
// listed (consent managers, chats, assistants…) keeps loading eagerly.
const DEFERRABLE_TRACKING_INTEGRATIONS = new Set([
    'ahrefs',
    'amplitude',
    'fathom',
    'fullstory',
    'googleanalytics',
    'heap',
    'koala',
    'marketo',
    'mixpanel',
    'piwik',
    'plausible',
    'reo',
    'salesviewer',
    'unify',
    'zoominfo',
]);

// The cookie banner experiment only runs on GitBook's own docs.
function isCookieBannerExperimentSite(publishedURL: string | undefined): boolean {
    if (!publishedURL) {
        return false;
    }
    const url = new URL(publishedURL);
    return url.host === 'gitbook.com' && removeTrailingSlash(url.pathname) === '/docs';
}

function isDeferrableScript(script: string): boolean {
    const name = script.match(/\/v1\/integrations\/([^/]+)\//)?.[1];
    return name !== undefined && DEFERRABLE_TRACKING_INTEGRATIONS.has(name);
}

/**
 * Layout when rendering a site.
 */
export async function SiteLayout(props: {
    context: GitBookSiteContext;
    forcedTheme?: CustomizationDefaultThemeMode | null;
    withTracking: boolean;
    visitorAuthClaims: VisitorAuthClaims;
    children: React.ReactNode;
}) {
    const { context, forcedTheme, withTracking, visitorAuthClaims, children } = props;

    const { customization } = context;
    const { ai } = customization;
    const aiGreeting = (context.locale && ai?.localizedGreeting?.[context.locale]) ?? ai?.greeting;
    // @ts-expect-error -- `buttonStyle` isn't in the pinned @gitbook/api yet; remove when bumping it.
    const aiButtonStyle = ai?.buttonStyle;
    // Scripts are disabled when tracking is disabled
    const scripts = withTracking ? context.scripts : [];

    // React dedupes preconnects by href, so reduce to the origin; relative URLs are same-origin.
    [GITBOOK_API_PUBLIC_URL, GITBOOK_ICONS_URL, GITBOOK_ASSETS_URL].forEach((url) => {
        if (url && URL.canParse(url)) {
            ReactDOM.preconnect(new URL(url).origin);
        }
    });

    scripts.forEach(({ script }) => {
        if (!isDeferrableScript(script)) {
            ReactDOM.preload(script, {
                as: 'script',
            });
        }
    });

    return (
        <>
            {/* First in <body> so agents reading the HTML find it before the navigation. */}
            <LLMsTxtDirective context={context} />
            <link
                rel="search"
                type="application/opensearchdescription+xml"
                href={getOpenSearchURL(context)}
                title={context.site.title}
            />
            <SiteLayoutClientContexts
                contextId={context.contextId}
                forcedTheme={
                    forcedTheme ??
                    // Only force concrete light/dark; System stays unforced so next-themes resolves prefers-color-scheme pre-paint (avoids the flash). A theme saved while the toggle was previously on still wins — see the PR's "Known limitation". RND-11643
                    (customization.themes.toggeable ||
                    customization.themes.default === CustomizationDefaultThemeMode.System
                        ? undefined
                        : customization.themes.default)
                }
                defaultTheme={customization.themes.default}
                externalLinksTarget={customization.externalLinks.target}
                proxyOrigin={context.site.proxy?.origin}
                siteURL={removeTrailingSlash(
                    context.linker.toAbsoluteURL(context.linker.toPathInSite(''))
                )}
                searchPrewarmURL={context.linker.toPathInSite('~gitbook/search-prewarm')}
                directSearch={getDirectSearchProps(context)}
            >
                <AIContextProvider
                    aiMode={customization.ai?.mode}
                    suggestions={context.customization.ai?.suggestions}
                    trademark={customization.trademark.enabled}
                    greeting={aiGreeting ? { subtitle: aiGreeting } : undefined}
                    prominentButton={aiButtonStyle === 'prominent'}
                >
                    <SpaceLayout
                        context={context}
                        withTracking={withTracking}
                        visitorAuthClaims={visitorAuthClaims}
                    >
                        {children}
                    </SpaceLayout>
                </AIContextProvider>

                <LoadIntegrations />
                {customization.pageActions.items.includes(CustomizationPageActionType.Mcp) ? (
                    <WebMCP mcpURL={context.linker.toPathInSite('~gitbook/mcp')} />
                ) : null}
                {scripts.map(({ script }) =>
                    isDeferrableScript(script) ? (
                        <Script key={script} src={script} strategy="lazyOnload" />
                    ) : (
                        <script key={script} async src={script} />
                    )
                )}

                {scripts.some((script) => script.cookies) || customization.privacyPolicy.url ? (
                    <React.Suspense fallback={null}>
                        <CookiesToast
                            privacyPolicy={customization.privacyPolicy.url}
                            experimentEventURL={
                                isCookieBannerExperimentSite(context.site.urls.published)
                                    ? context.linker.toPathInSite('/~gitbook/cookie-banner')
                                    : undefined
                            }
                        />
                    </React.Suspense>
                ) : null}

                <RocketLoaderDetector />

                <AdminToolbar context={context} />
            </SiteLayoutClientContexts>
        </>
    );
}

export async function generateSiteLayoutViewport(context: GitBookSiteContext): Promise<Viewport> {
    const { customization } = context;
    return {
        colorScheme: customization.themes.toggeable
            ? customization.themes.default === CustomizationDefaultThemeMode.Dark
                ? 'dark light'
                : 'light dark'
            : customization.themes.default === CustomizationDefaultThemeMode.Dark
              ? 'dark'
              : customization.themes.default === CustomizationDefaultThemeMode.Light
                ? 'light'
                : 'light dark', // 'system' → let browser decide based on OS preference
        width: 'device-width',
        initialScale: 1,
        viewportFit: 'cover',
    };
}

export async function generateSiteLayoutMetadata(context: GitBookSiteContext): Promise<Metadata> {
    const { site, customization, linker, imageResizer } = context;
    const customIcon = 'icon' in customization.favicon ? customization.favicon.icon : null;

    const faviconSize = 48;
    const appIconSize = 180;

    const icons = await Promise.all(
        [
            {
                url: customIcon?.light
                    ? getResizedImageURL(imageResizer, customIcon.light, {
                          width: faviconSize,
                          height: faviconSize,
                      })
                    : linker.toAbsoluteURL(
                          linker.toPathInSpace('~gitbook/icon?size=small&theme=light')
                      ),
                type: 'image/png',
                media: '(prefers-color-scheme: light)',
            },
            {
                url: customIcon?.dark
                    ? getResizedImageURL(imageResizer, customIcon.dark, {
                          width: faviconSize,
                          height: faviconSize,
                      })
                    : linker.toAbsoluteURL(
                          linker.toPathInSpace('~gitbook/icon?size=small&theme=dark')
                      ),
                type: 'image/png',
                media: '(prefers-color-scheme: dark)',
            },
        ].map(async (icon) => ({
            ...icon,
            url: await icon.url,
        }))
    );

    const appIcons = await Promise.all(
        [
            {
                url: customIcon?.light
                    ? getResizedImageURL(imageResizer, customIcon.light, {
                          width: appIconSize,
                          height: appIconSize,
                      })
                    : linker.toAbsoluteURL(
                          linker.toPathInSpace('~gitbook/icon?size=medium&theme=light&border=false')
                      ),
                type: 'image/png',
                media: '(prefers-color-scheme: light)',
            },
            {
                url: customIcon?.dark
                    ? getResizedImageURL(imageResizer, customIcon.dark, {
                          width: appIconSize,
                          height: appIconSize,
                      })
                    : linker.toAbsoluteURL(
                          linker.toPathInSpace('~gitbook/icon?size=medium&theme=dark&border=false')
                      ),
                type: 'image/png',
                media: '(prefers-color-scheme: dark)',
            },
        ].map(async (icon) => ({
            ...icon,
            url: await icon.url,
        }))
    );

    return {
        title: site.title,
        generator: `GitBook (${buildVersion()})`,
        icons: {
            icon: icons,
            apple: appIcons,
        },
        appleWebApp: {
            capable: true,
            title: site.title,
            statusBarStyle:
                customization.themes.default === CustomizationDefaultThemeMode.Dark
                    ? 'black'
                    : 'default',
        },
        robots: isSiteIndexable(context) ? 'index, follow' : 'noindex, nofollow',
    };
}
