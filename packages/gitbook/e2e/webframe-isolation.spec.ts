import { expect, test } from '@playwright/test';
import { build } from 'esbuild';
import path from 'node:path';

import {
    getAllowedScopedWebframeHosts,
    getIntegrationContentHost,
    getIntegrationFirstPartyDomains,
} from '../src/components/DocumentView/Integration/webframe-origin';

const CONTENT_HOST = 'gitbookintegrations.com';
const INTEGRATIONS_HOST = 'integrations.gitbook.com';

let harnessBundle = '';

/**
 * Bundle the real `ContentKitWithClientContext`, `ContentKit`, and `ElementWebframe`
 * components so browser tests exercise production origin gating and postMessage handling
 * across distinct HTTPS origins.
 */
async function buildWebframeHarnessBundle(): Promise<string> {
    const repoPackageRoot = path.resolve(__dirname, '..');
    const reactContentKitSrc = path.resolve(repoPackageRoot, '../react-contentkit/src');
    const integrationSrc = path.resolve(repoPackageRoot, 'src/components/DocumentView/Integration');

    const entrySource = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { useContentKitClientContext } from ${JSON.stringify(path.join(reactContentKitSrc, 'context.ts'))};
import { ElementWebframe } from ${JSON.stringify(path.join(reactContentKitSrc, 'ElementWebframe.tsx'))};
import { ContentKitWithClientContext } from ${JSON.stringify(path.join(integrationSrc, 'ContentKitWithClientContext.tsx'))};

function SwitchBridge(props) {
    const renderer = useContentKitClientContext();
    React.useEffect(() => {
        window.__switchBlockSource = (nextUrl) => {
            return renderer.update({ action: { action: 'switch', url: nextUrl } });
        };
    }, [renderer]);
    return null;
}

function makeWebframeElement(sourceUrl, includeData) {
    let data;
    if (includeData) {
        data = { version: { $state: 'version' } };
    }
    return {
        type: 'webframe',
        source: { url: sourceUrl },
        data,
    };
}

function BlockContainer(props) {
    const { block, bumpCount } = props;

    const element = React.useMemo(
        () => makeWebframeElement(block.sourceUrl, block.includeData),
        [block.includeData, block.sourceUrl]
    );

    const initialOutput = React.useMemo(
        () => ({
            type: 'element',
            element,
            state: { version: 1 },
            props: {},
        }),
        [element]
    );

    const page = React.useMemo(() => {
        if (!block.page) {
            return null;
        }
        let title = block.page.title;
        if (bumpCount > 0) {
            title = title + ' #' + bumpCount;
        }
        return { ...block.page, title };
    }, [block.page, bumpCount]);

    const render = React.useCallback(
        async ({ request }) => {
            const nextUrl = request.action && request.action.url;
            if (!nextUrl) {
                return { error: 'missing url' };
            }
            const nextElement = makeWebframeElement(nextUrl, block.includeData);
            return {
                children: React.createElement(
                    React.Fragment,
                    null,
                    React.createElement(ElementWebframe, { element: nextElement }),
                    React.createElement(SwitchBridge)
                ),
                output: {
                    type: 'element',
                    element: nextElement,
                    state: { version: 2 },
                    props: {},
                },
            };
        },
        [block.includeData]
    );

    return React.createElement(
        'div',
        { 'data-integration': block.integrationName },
        React.createElement(
            ContentKitWithClientContext,
            {
                renderContext: { integrationName: block.integrationName },
                security: { firstPartyDomains: block.firstPartyDomains },
                initialInput: { componentId: 'block', context: { type: 'document', editable: false, spaceId: 'sp_1' } },
                initialOutput,
                render,
                integrationName: block.integrationName,
                allowedScopedContentHosts: block.allowedScopedContentHosts,
                canAccessVisitorClaims: block.canAccessVisitorClaims,
                canAccessUrlQuery: block.canAccessUrlQuery,
                page,
                linkerData: { siteBasePath: '/', spaceBasePath: '/' },
            },
            React.createElement(
                React.Fragment,
                null,
                React.createElement(ElementWebframe, { element }),
                React.createElement(SwitchBridge)
            )
        )
    );
}

function App(props) {
    const [bumpCount, setBumpCount] = React.useState(0);

    React.useEffect(() => {
        window.__bumpWebframeState = () => setBumpCount((count) => count + 1);
    }, []);

    return React.createElement(
        'main',
        null,
        props.blocks.map((block) =>
            React.createElement(BlockContainer, {
                key: block.integrationName,
                block,
                bumpCount,
            })
        )
    );
}

window.__mountWebframeHarness = (config) => {
    window.__harnessVisitor = config.visitor || null;
    const root = createRoot(document.getElementById('root'));
    root.render(React.createElement(App, { blocks: config.blocks }));
};
`;

    const result = await build({
        stdin: {
            contents: entrySource,
            resolveDir: repoPackageRoot,
            loader: 'jsx',
        },
        bundle: true,
        write: false,
        format: 'iife',
        platform: 'browser',
        define: {
            'process.env.NODE_ENV': '"production"',
        },
        plugins: [
            {
                name: 'harness-stubs',
                setup(pluginBuild) {
                    pluginBuild.onResolve({ filter: /^@gitbook\/icons$/ }, () => ({
                        path: '@gitbook/icons',
                        namespace: 'harness-stub',
                    }));
                    pluginBuild.onResolve({ filter: /^next\/navigation$/ }, () => ({
                        path: 'next/navigation',
                        namespace: 'harness-stub',
                    }));
                    pluginBuild.onResolve({ filter: /^@\/components\/Adaptive$/ }, () => ({
                        path: '@/components/Adaptive',
                        namespace: 'harness-stub',
                    }));
                    pluginBuild.onResolve({ filter: /^@\/components\/hooks$/ }, () => ({
                        path: '@/components/hooks',
                        namespace: 'harness-stub',
                    }));
                    pluginBuild.onResolve({ filter: /^@\/lib\/links$/ }, () => ({
                        path: '@/lib/links',
                        namespace: 'harness-stub',
                    }));
                    pluginBuild.onResolve(
                        { filter: /^@gitbook\/react-contentkit\/client$/ },
                        () => ({
                            path: path.join(reactContentKitSrc, 'client.ts'),
                        })
                    );
                    pluginBuild.onLoad({ filter: /.*/, namespace: 'harness-stub' }, (args) => {
                        if (args.path === '@gitbook/icons') {
                            return {
                                contents: 'export function Icon() { return null; }',
                                loader: 'js',
                            };
                        }
                        if (args.path === 'next/navigation') {
                            return {
                                contents: 'export function useRouter() { return { push() {} }; }',
                                loader: 'js',
                            };
                        }
                        if (args.path === '@/components/Adaptive') {
                            return {
                                contents: `export function useAdaptiveVisitorAsync() {
                                    return async () => {
                                        if (!window.__harnessVisitor) {
                                            return null;
                                        }
                                        return { visitor: window.__harnessVisitor };
                                    };
                                }`,
                                loader: 'js',
                            };
                        }
                        if (args.path === '@/components/hooks') {
                            return {
                                contents: `import React from 'react';
                                    export const NavigationStatusContext = React.createContext({ onNavigationClick() {} });`,
                                loader: 'js',
                                resolveDir: repoPackageRoot,
                            };
                        }
                        if (args.path === '@/lib/links') {
                            return {
                                contents: `export function createLinker() {
                                    return {
                                        toPathInSite(p) {
                                            if (p.startsWith('/')) {
                                                return p;
                                            }
                                            return '/' + p;
                                        },
                                    };
                                }`,
                                loader: 'js',
                            };
                        }
                        return null;
                    });
                },
            },
        ],
    });

    const output = result.outputFiles[0];
    if (!output) {
        throw new Error('Failed to bundle ContentKitWithClientContext harness');
    }
    return output.text;
}

interface HarnessBlockConfig {
    integrationName: string;
    sourceUrl: string;
    canAccessVisitorClaims: boolean;
    canAccessUrlQuery: boolean;
    page: { id: string; path: string; title: string } | null;
    includeData?: boolean;
}

function buildBlockProps(block: HarnessBlockConfig) {
    return {
        ...block,
        firstPartyDomains: getIntegrationFirstPartyDomains({
            integrationName: block.integrationName,
            contentHost: CONTENT_HOST,
            integrationsHost: INTEGRATIONS_HOST,
        }),
        allowedScopedContentHosts: getAllowedScopedWebframeHosts({
            integrationName: block.integrationName,
            contentHost: CONTENT_HOST,
            integrationsHost: INTEGRATIONS_HOST,
        }),
    };
}

function renderHostPageHtml(config: {
    blocks: HarnessBlockConfig[];
    visitor: Record<string, unknown> | null;
}): string {
    const serialized = JSON.stringify({
        visitor: config.visitor,
        blocks: config.blocks.map(buildBlockProps),
    });
    return `<!doctype html>
<html>
    <body>
        <div id="root"></div>
        <script src="/harness.js"></script>
        <script>window.__mountWebframeHarness(${serialized});</script>
    </body>
</html>`;
}

function renderFrameHtml(scriptBody: string): string {
    return `<!doctype html>
<html>
    <body>
        <div id="status">loading</div>
        <script>
            window.__receivedStates = [];
            window.addEventListener('message', (event) => {
                if (event.data && event.data.state) {
                    window.__receivedStates.push(event.data.state);
                    document.getElementById('status').textContent = JSON.stringify(event.data.state);
                }
            });
            ${scriptBody}
        </script>
    </body>
</html>`;
}

test.describe('integration webframe per-integration origin isolation', () => {
    test.beforeAll(async () => {
        harnessBundle = await buildWebframeHarnessBundle();
    });

    test('isolates a scoped integration from an unscoped sibling on the same page', async ({
        page,
    }) => {
        const scopedHost = getIntegrationContentHost('scoped-app', CONTENT_HOST, INTEGRATIONS_HOST);
        const unscopedHost = getIntegrationContentHost(
            'unscoped-app',
            CONTENT_HOST,
            INTEGRATIONS_HOST
        );
        const scopedUrl = `https://${scopedHost}/v1/integrations/scoped-app/integration/webframe`;
        const unscopedUrl = `https://${unscopedHost}/v1/integrations/unscoped-app/integration/webframe`;

        await page.route('https://docs.example.test/**', async (route) => {
            const url = new URL(route.request().url());
            if (url.pathname === '/harness.js') {
                await route.fulfill({
                    status: 200,
                    contentType: 'application/javascript',
                    body: harnessBundle,
                });
                return;
            }
            await route.fulfill({
                status: 200,
                contentType: 'text/html',
                body: renderHostPageHtml({
                    visitor: { id: 'vis_123', plan: 'enterprise' },
                    blocks: [
                        {
                            integrationName: 'scoped-app',
                            sourceUrl: scopedUrl,
                            canAccessVisitorClaims: true,
                            canAccessUrlQuery: true,
                            page: { id: 'page_1', path: '/guide', title: 'Guide' },
                            includeData: true,
                        },
                        {
                            integrationName: 'unscoped-app',
                            sourceUrl: unscopedUrl,
                            canAccessVisitorClaims: false,
                            canAccessUrlQuery: false,
                            page: { id: 'page_1', path: '/guide', title: 'Guide' },
                            includeData: true,
                        },
                    ],
                }),
            });
        });

        await page.route(scopedUrl, async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'text/html',
                headers: { 'Origin-Agent-Cluster': '?1' },
                body: renderFrameHtml(`
                    window.__scopedSecret = 'scoped-only-token';
                    window.localStorage.setItem('secret', 'scoped-only-token');
                    window.parent.postMessage({ action: { action: '@webframe.ready' } }, '*');
                `),
            });
        });

        await page.route(unscopedUrl, async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'text/html',
                headers: { 'Origin-Agent-Cluster': '?1' },
                body: renderFrameHtml(`
                    window.parent.postMessage({ action: { action: '@webframe.ready' } }, '*');
                `),
            });
        });

        await page.goto('https://docs.example.test/guide?filter=alpha');

        await expect.poll(() => page.frame({ url: scopedUrl }) !== null).toBe(true);
        await expect.poll(() => page.frame({ url: unscopedUrl }) !== null).toBe(true);
        const scopedFrame = page.frame({ url: scopedUrl })!;
        const unscopedFrame = page.frame({ url: unscopedUrl })!;

        await expect(scopedFrame.locator('#status')).toContainText('enterprise');
        await expect(unscopedFrame.locator('#status')).toContainText('"title":"Guide"');

        const scopedState = await scopedFrame.evaluate(() => {
            const states = (window as unknown as { __receivedStates: Record<string, unknown>[] })
                .__receivedStates;
            return states[states.length - 1];
        });
        expect(scopedState).toMatchObject({
            visitor: { id: 'vis_123', plan: 'enterprise' },
            page: { id: 'page_1', path: '/guide', title: 'Guide', query: { filter: 'alpha' } },
        });

        const unscopedState = await unscopedFrame.evaluate(() => {
            const states = (window as unknown as { __receivedStates: Record<string, unknown>[] })
                .__receivedStates;
            return states[states.length - 1];
        });
        expect(unscopedState?.visitor).toBeUndefined();
        expect((unscopedState?.page as Record<string, unknown> | undefined)?.query).toBeUndefined();

        // Scoped integration can update parent page query.
        await scopedFrame.evaluate(() => {
            window.parent.postMessage(
                { action: { action: '@webframe.updateQuery', query: { filter: 'beta' } } },
                '*'
            );
        });
        await expect.poll(() => new URL(page.url()).search).toBe('?filter=beta');

        // Unscoped sibling cannot read or mutate the scoped frame's DOM, window, or localStorage.
        const attackResult = await unscopedFrame.evaluate(() => {
            const sibling = window.parent.frames[0];
            if (!sibling) {
                throw new Error('Expected sibling frame');
            }
            let domError: string | null = null;
            try {
                void sibling.document.body.textContent;
            } catch (err) {
                domError = err instanceof Error ? err.name : String(err);
            }

            let readSecretError: string | null = null;
            try {
                void (sibling as unknown as { __scopedSecret?: string }).__scopedSecret;
            } catch (err) {
                readSecretError = err instanceof Error ? err.name : String(err);
            }

            let mutateSecretError: string | null = null;
            try {
                (sibling as unknown as { __scopedSecret?: string }).__scopedSecret = 'tampered';
            } catch (err) {
                mutateSecretError = err instanceof Error ? err.name : String(err);
            }

            const localStorageSecret = window.localStorage.getItem('secret');
            window.localStorage.setItem('secret', 'unscoped-value');

            // Attempt to spoof `@webframe.updateQuery`.
            window.parent.postMessage(
                { action: { action: '@webframe.updateQuery', query: { filter: 'hacked' } } },
                '*'
            );

            return {
                origin: window.location.origin,
                domError,
                readSecretError,
                mutateSecretError,
                localStorageSecret,
            };
        });

        expect(attackResult.origin).toBe(`https://${unscopedHost}`);
        expect(attackResult.domError).toBe('SecurityError');
        expect(attackResult.readSecretError).toBe('SecurityError');
        expect(attackResult.mutateSecretError).toBe('SecurityError');
        expect(attackResult.localStorageSecret).toBeNull();

        // Confirm scoped frame data and parent page URL were not mutated.
        const scopedIntegrity = await scopedFrame.evaluate(() => ({
            secret: (window as unknown as { __scopedSecret?: string }).__scopedSecret,
            storage: window.localStorage.getItem('secret'),
        }));
        expect(scopedIntegrity).toEqual({
            secret: 'scoped-only-token',
            storage: 'scoped-only-token',
        });
        expect(new URL(page.url()).search).toBe('?filter=beta');
    });

    test('blocks inbound and outbound messaging after a ready scoped iframe navigates to another integration origin', async ({
        page,
    }) => {
        const scopedHost = getIntegrationContentHost('scoped-app', CONTENT_HOST, INTEGRATIONS_HOST);
        const otherHost = getIntegrationContentHost('other-app', CONTENT_HOST, INTEGRATIONS_HOST);
        const scopedUrl = `https://${scopedHost}/v1/integrations/scoped-app/integration/webframe`;
        const otherUrl = `https://${otherHost}/v1/integrations/other-app/integration/webframe`;

        await page.route('https://docs.example.test/**', async (route) => {
            const url = new URL(route.request().url());
            if (url.pathname === '/harness.js') {
                await route.fulfill({
                    status: 200,
                    contentType: 'application/javascript',
                    body: harnessBundle,
                });
                return;
            }
            await route.fulfill({
                status: 200,
                contentType: 'text/html',
                body: renderHostPageHtml({
                    visitor: { id: 'vis_123', plan: 'enterprise' },
                    blocks: [
                        {
                            integrationName: 'scoped-app',
                            sourceUrl: scopedUrl,
                            canAccessVisitorClaims: true,
                            canAccessUrlQuery: true,
                            page: { id: 'page_1', path: '/guide', title: 'Guide' },
                            includeData: true,
                        },
                    ],
                }),
            });
        });

        await page.route(scopedUrl, async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'text/html',
                headers: { 'Origin-Agent-Cluster': '?1' },
                body: renderFrameHtml(`
                    window.parent.postMessage({ action: { action: '@webframe.ready' } }, '*');
                `),
            });
        });

        await page.route(otherUrl, async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'text/html',
                headers: { 'Origin-Agent-Cluster': '?1' },
                body: renderFrameHtml(`
                    window.parent.postMessage({ action: { action: '@webframe.ready' } }, '*');
                    window.parent.postMessage(
                        { action: { action: '@webframe.updateQuery', query: { filter: 'redirected' } } },
                        '*'
                    );
                `),
            });
        });

        await page.goto('https://docs.example.test/guide?filter=alpha');

        // Confirm the original scoped frame becomes ready and receives initial state first.
        await expect.poll(() => page.frame({ url: scopedUrl }) !== null).toBe(true);
        const scopedFrame = page.frame({ url: scopedUrl })!;
        await expect(scopedFrame.locator('#status')).toContainText('enterprise');

        // Navigate the ready iframe to another integration's origin.
        await scopedFrame.evaluate((nextUrl) => {
            window.location.replace(nextUrl);
        }, otherUrl);

        await expect.poll(() => page.frame({ url: otherUrl }) !== null).toBe(true);
        const redirectedFrame = page.frame({ url: otherUrl })!;

        // Trigger a fresh parent state push while `readyRef` is true; browser targetOrigin enforcement must withhold it.
        await page.evaluate(() => {
            (window as unknown as { __bumpWebframeState: () => void }).__bumpWebframeState();
        });
        await page.waitForTimeout(150);

        const receivedCount = await redirectedFrame.evaluate(
            () => (window as unknown as { __receivedStates: unknown[] }).__receivedStates.length
        );
        expect(receivedCount).toBe(0);
        expect(new URL(page.url()).search).toBe('?filter=alpha');
    });

    test('denies scoped capabilities on the integrations host while keeping resize working', async ({
        page,
    }) => {
        const integrationsHostUrl = `https://${INTEGRATIONS_HOST}/v1/integrations/scoped-app/integration/webframe`;

        await page.route('https://docs.example.test/**', async (route) => {
            const url = new URL(route.request().url());
            if (url.pathname === '/harness.js') {
                await route.fulfill({
                    status: 200,
                    contentType: 'application/javascript',
                    body: harnessBundle,
                });
                return;
            }
            await route.fulfill({
                status: 200,
                contentType: 'text/html',
                body: renderHostPageHtml({
                    visitor: { id: 'vis_123', plan: 'enterprise' },
                    blocks: [
                        {
                            integrationName: 'scoped-app',
                            sourceUrl: integrationsHostUrl,
                            canAccessVisitorClaims: true,
                            canAccessUrlQuery: true,
                            page: { id: 'page_1', path: '/guide', title: 'Guide' },
                            includeData: true,
                        },
                    ],
                }),
            });
        });

        await page.route(integrationsHostUrl, async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'text/html',
                body: renderFrameHtml(`
                    window.parent.postMessage({ action: { action: '@webframe.ready' } }, '*');
                    window.parent.postMessage({ action: { action: '@webframe.resize', size: { height: 240 } } }, '*');
                    window.parent.postMessage(
                        { action: { action: '@webframe.updateQuery', query: { filter: 'host-hack' } } },
                        '*'
                    );
                `),
            });
        });

        await page.goto('https://docs.example.test/guide?filter=alpha');

        await expect.poll(() => page.frame({ url: integrationsHostUrl }) !== null).toBe(true);
        const integrationsFrame = page.frame({ url: integrationsHostUrl })!;
        await expect(integrationsFrame.locator('#status')).toContainText('"title":"Guide"');

        // Unscoped resize still works on the integrations host.
        await expect(page.locator('iframe.contentkit-webframe')).toHaveCSS('height', '240px');

        // Scoped visitor claims and query read/write are denied on the integrations host.
        const state = await integrationsFrame.evaluate(() => {
            const states = (window as unknown as { __receivedStates: Record<string, unknown>[] })
                .__receivedStates;
            return states[states.length - 1];
        });
        expect(state?.visitor).toBeUndefined();
        expect((state?.page as Record<string, unknown> | undefined)?.query).toBeUndefined();
        expect(new URL(page.url()).search).toBe('?filter=alpha');
    });

    test('denies scoped capabilities on the legacy content host while keeping resize working', async ({
        page,
    }) => {
        const legacyUrl = `https://content.${CONTENT_HOST}/v1/integrations/scoped-app/integration/webframe`;

        await page.route('https://docs.example.test/**', async (route) => {
            const url = new URL(route.request().url());
            if (url.pathname === '/harness.js') {
                await route.fulfill({
                    status: 200,
                    contentType: 'application/javascript',
                    body: harnessBundle,
                });
                return;
            }
            await route.fulfill({
                status: 200,
                contentType: 'text/html',
                body: renderHostPageHtml({
                    visitor: { id: 'vis_123', plan: 'enterprise' },
                    blocks: [
                        {
                            integrationName: 'scoped-app',
                            sourceUrl: legacyUrl,
                            canAccessVisitorClaims: true,
                            canAccessUrlQuery: true,
                            page: { id: 'page_1', path: '/guide', title: 'Guide' },
                            includeData: true,
                        },
                    ],
                }),
            });
        });

        await page.route(legacyUrl, async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'text/html',
                body: renderFrameHtml(`
                    window.parent.postMessage({ action: { action: '@webframe.ready' } }, '*');
                    window.parent.postMessage({ action: { action: '@webframe.resize', size: { height: 240 } } }, '*');
                    window.parent.postMessage(
                        { action: { action: '@webframe.updateQuery', query: { filter: 'legacy-hack' } } },
                        '*'
                    );
                `),
            });
        });

        await page.goto('https://docs.example.test/guide?filter=alpha');

        await expect.poll(() => page.frame({ url: legacyUrl }) !== null).toBe(true);
        const legacyFrame = page.frame({ url: legacyUrl })!;
        await expect(legacyFrame.locator('#status')).toContainText('"title":"Guide"');

        await expect(page.locator('iframe.contentkit-webframe')).toHaveCSS('height', '240px');

        const state = await legacyFrame.evaluate(() => {
            const states = (window as unknown as { __receivedStates: Record<string, unknown>[] })
                .__receivedStates;
            return states[states.length - 1];
        });
        expect(state?.visitor).toBeUndefined();
        expect((state?.page as Record<string, unknown> | undefined)?.query).toBeUndefined();
        expect(new URL(page.url()).search).toBe('?filter=alpha');
    });

    test('discards queued visitor claims when a reused webframe switches source before ready', async ({
        page,
    }) => {
        const scopedHost = getIntegrationContentHost('scoped-app', CONTENT_HOST, INTEGRATIONS_HOST);
        const scopedUrl = `https://${scopedHost}/v1/integrations/scoped-app/integration/webframe`;
        const ineligibleUrl = `https://${INTEGRATIONS_HOST}/v1/integrations/scoped-app/integration/webframe`;

        await page.route('https://docs.example.test/**', async (route) => {
            const url = new URL(route.request().url());
            if (url.pathname === '/harness.js') {
                await route.fulfill({
                    status: 200,
                    contentType: 'application/javascript',
                    body: harnessBundle,
                });
                return;
            }
            await route.fulfill({
                status: 200,
                contentType: 'text/html',
                body: renderHostPageHtml({
                    visitor: { id: 'vis_123', plan: 'enterprise' },
                    blocks: [
                        {
                            integrationName: 'scoped-app',
                            sourceUrl: scopedUrl,
                            canAccessVisitorClaims: true,
                            canAccessUrlQuery: false,
                            // No page metadata or data bindings so the ineligible source produces no replacement state.
                            page: null,
                            includeData: false,
                        },
                    ],
                }),
            });
        });

        await page.route(scopedUrl, async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'text/html',
                headers: { 'Origin-Agent-Cluster': '?1' },
                // Deliberately never posts `@webframe.ready` so visitor claims stay queued.
                body: renderFrameHtml(''),
            });
        });

        await page.route(ineligibleUrl, async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'text/html',
                body: renderFrameHtml(`
                    window.parent.postMessage({ action: { action: '@webframe.ready' } }, '*');
                `),
            });
        });

        await page.goto('https://docs.example.test/guide');

        await expect.poll(() => page.frame({ url: scopedUrl }) !== null).toBe(true);
        // Allow async visitor claims resolution to queue for `scopedUrl`.
        await page.waitForTimeout(100);

        // Reuse the same `ElementWebframe` instance via a ContentKit rerender with an ineligible first-party URL.
        await page.evaluate(async (nextUrl) => {
            await (
                window as unknown as {
                    __switchBlockSource: (url: string) => Promise<void>;
                }
            ).__switchBlockSource(nextUrl);
        }, ineligibleUrl);

        await expect.poll(() => page.frame({ url: ineligibleUrl }) !== null).toBe(true);
        const switchedFrame = page.frame({ url: ineligibleUrl })!;
        await page.waitForTimeout(150);

        const receivedStates = await switchedFrame.evaluate(
            () =>
                (window as unknown as { __receivedStates: Record<string, unknown>[] })
                    .__receivedStates
        );
        expect(receivedStates).toEqual([]);
    });
});
