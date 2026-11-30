'use client';

import * as React from 'react';
import { useDebounceCallback, useEventCallback } from 'usehooks-ts';

import type * as api from '@gitbook/api';
import { SiteInsightsDisplayContext } from '@gitbook/api';
import { OpenAPIOperationContextProvider } from '@gitbook/react-openapi';

import { type CurrentContentContext, useCurrentContent } from '../hooks';
import { getSession } from './sessions';
import { type VisitorResponse, useVisitor } from './visitorId';
import { getAllBrowserCookiesMap } from '@/lib/browser';

export type InsightsEventName = api.SiteInsightsEvent['type'];

/**
 * Context for an event on a page.
 */
export interface InsightsEventPageContext {
    displayContext: api.SiteInsightsDisplayContext;
    pageId: string | null;
}

/**
 * Options when tracking an event.
 */
interface InsightsEventOptions {
    /**
     * If true, the event will be sent immediately.
     * Passes true for events that could cause a page unload.
     */
    immediate?: boolean;
}

/**
 * Input data for an event.
 */
export type TrackEventInput<EventName extends InsightsEventName = InsightsEventName> = {
    type: EventName;
} & Omit<Extract<api.SiteInsightsEvent, { type: EventName }>, 'location' | 'session'>;

/**
 * Callback to track an event.
 */
type TrackEventCallback = <EventName extends InsightsEventName>(
    event: TrackEventInput<EventName>,
    ctx?: InsightsEventPageContext,
    options?: InsightsEventOptions
) => void;

const InsightsContext = React.createContext<TrackEventCallback>(() => {
    console.error('useTrackEvent must be used within an InsightsProvider');
});

interface InsightsProviderProps {
    /** If true, the events will be sent to the server. */
    enabled: boolean;

    /** The url of the endpoint to send events to */
    eventUrl: string;

    /** The children of the provider. */
    children: React.ReactNode;
}

/**
 * Wrap the content of the app with the InsightsProvider to track events.
 */
export function InsightsProvider(props: InsightsProviderProps) {
    const { enabled, children, eventUrl } = props;

    const visitor = useVisitor();
    const currentContent = useCurrentContent();
    const eventsRef = React.useRef<{
        [pathname: string]:
            | {
                  url: string;
                  previousUrl: string | null;
                  events: TrackEventInput<InsightsEventName>[];
                  context: CurrentContentContext;
                  pageContext?: InsightsEventPageContext;
              }
            | undefined;
    }>({});
    // Href of the last page an event was tracked on; `undefined` until the first event.
    const lastUrlRef = React.useRef<string | null | undefined>(undefined);

    /**
     * Synchronously flush all the pending events.
     */
    const flushEventsSync = useEventCallback(() => {
        const session = getSession();
        if (!visitor) {
            return;
        }

        const allEvents: api.SiteInsightsEvent[] = [];

        for (const pathname in eventsRef.current) {
            const eventsForPathname = eventsRef.current[pathname];
            if (!eventsForPathname || !eventsForPathname.events.length) {
                continue;
            }
            if (!eventsForPathname.pageContext) {
                continue;
            }

            allEvents.push(
                ...transformEvents({
                    url: eventsForPathname.url,
                    previousUrl: eventsForPathname.previousUrl,
                    events: eventsForPathname.events,
                    context: currentContent,
                    pageContext: eventsForPathname.pageContext,
                    visitor: visitor,
                    sessionId: session.id,
                })
            );

            // Reset the events for the next flush
            eventsRef.current[pathname] = {
                ...eventsForPathname,
                events: [],
            };
        }

        if (allEvents.length > 0 && enabled) {
            sendEvents({
                eventUrl,
                events: allEvents,
            });
        }
    });

    const flushBatchedEvents = useDebounceCallback(
        () => {
            flushEventsSync();
        },
        1500,
        {
            // We don't want to debounce indefinitely, after 1 minute we want to flush anyway
            maxWait: 60000,
        }
    );

    // Flush pending events once the visitor session has been fetched
    React.useEffect(() => {
        if (visitor) {
            flushEventsSync();
        }
    }, [visitor, flushEventsSync]);

    const trackEvent: TrackEventCallback = useEventCallback(
        (
            event: TrackEventInput<InsightsEventName>,
            ctx?: InsightsEventPageContext,
            options?: InsightsEventOptions
        ) => {
            const pathname = window.location.pathname;
            const previous = eventsRef.current[pathname];
            const lastUrl =
                lastUrlRef.current === undefined ? getSameOriginReferrer() : lastUrlRef.current;
            lastUrlRef.current = window.location.href;
            eventsRef.current[pathname] = {
                // An explicitly-provided context wins so page-scoped events (e.g. feedback) can
                // attribute to their page even when the pathname's ambient context has none — such
                // as the embed's assistant tab, whose view records a null page. Events that pass no
                // context keep the stored one.
                pageContext: ctx ?? previous?.pageContext,
                url: previous?.url ?? window.location.href,
                previousUrl: previous ? previous.previousUrl : lastUrl,
                events: appendInsightsEvent(previous?.events ?? [], {
                    ...event,
                    timestamp: new Date().toISOString(),
                }),
                context: currentContent,
            };

            if (eventsRef.current[pathname].pageContext !== undefined) {
                // If the pageId is set, we know that the page_view event has been tracked
                // and we can flush the events
                if (options?.immediate) {
                    flushBatchedEvents.cancel();
                    flushEventsSync();
                } else {
                    flushBatchedEvents();
                }
            }
        }
    );

    // `beforeunload` doesn't fire reliably on mobile, hiding the page is the last dependable signal.
    React.useEffect(() => {
        const flushWhenHidden = () => {
            if (document.visibilityState === 'hidden') {
                flushEventsSync();
            }
        };
        document.addEventListener('visibilitychange', flushWhenHidden);
        window.addEventListener('pagehide', flushEventsSync);
        return () => {
            document.removeEventListener('visibilitychange', flushWhenHidden);
            window.removeEventListener('pagehide', flushEventsSync);
        };
    }, [flushEventsSync]);

    return (
        <InsightsContext.Provider value={trackEvent}>
            <OpenAPIOperationContextProvider
                onOpenClient={(operation) => {
                    trackEvent({ type: 'api_client_open', operation });
                }}
            >
                {children}
            </OpenAPIOperationContextProvider>
        </InsightsContext.Provider>
    );
}

/**
 * Get a callback to track an event.
 */
export function useTrackEvent(): TrackEventCallback {
    return React.useContext(InsightsContext);
}

/**
 * The referrer when it's another page of this origin, so a full page load (e.g. an absolute link
 * to a missing page) still records the page it came from.
 */
function getSameOriginReferrer(): string | null {
    if (document.referrer === window.location.href || !URL.canParse(document.referrer)) {
        return null;
    }
    const referrer = new URL(document.referrer);
    return referrer.origin === window.location.origin ? referrer.href : null;
}

/**
 * Post the events to the server.
 */
function sendEvents(args: { eventUrl: string; events: api.SiteInsightsEvent[] }) {
    const { eventUrl, events } = args;

    fetch(eventUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        keepalive: true,
        body: JSON.stringify({
            events,
        }),
    }).catch((error) => {
        // We don't want to throw when this fails.
        console.error('Error sending events', error);
    });
}

/**
 * Transform the events to the format expected by the API.
 */
function transformEvents(input: {
    url: string;
    previousUrl: string | null;
    events: TrackEventInput<InsightsEventName>[];
    context: CurrentContentContext;
    pageContext: InsightsEventPageContext;
    visitor: VisitorResponse;
    sessionId: string;
}): api.SiteInsightsEvent[] {
    const session: api.SiteInsightsEventSession = {
        sessionId: input.sessionId,
        visitorId: input.visitor.deviceId,
        userAgent: window.navigator.userAgent,
        language: window.navigator.language,
        cookies: getAllBrowserCookiesMap(),
        referrer: document.referrer || null,
        visitorAuthClaims: input.context.visitorAuthClaims,
    };

    const location: api.SiteInsightsEventLocation = {
        url: input.url,
        // The embed's navigation is between its own tabs, not pages of the site.
        previousUrl:
            input.pageContext.displayContext === SiteInsightsDisplayContext.Embed
                ? null
                : input.previousUrl,
        siteSection: input.context.siteSectionId ?? null,
        siteSpace: input.context.siteSpaceId ?? null,
        space: input.context.spaceId,
        siteShareKey: input.context.siteShareKey ?? null,
        revision: input.context.revisionId,
        page: input.pageContext.pageId,
        displayContext: input.pageContext.displayContext,
    };

    return input.events.flatMap((partialEvent) => {
        if (isSearchTypeQueryEvent(partialEvent) && !isTrackableSearchQuery(partialEvent.query)) {
            return [];
        }

        // @ts-expect-error: Partial event
        const event: api.SiteInsightsEvent = {
            ...partialEvent,
            session,
            location,
        };

        return [event];
    });
}

function isSearchTypeQueryEvent(
    event: TrackEventInput<InsightsEventName>
): event is TrackEventInput<'search_type_query'> {
    return (
        event.type === 'search_type_query' && 'query' in event && typeof event.query === 'string'
    );
}

function normalizeSearchQuery(query: string): string {
    return query.trim().replace(/\s+/g, ' ').toLowerCase();
}

function isTrackableSearchQuery(query: string): boolean {
    const trimmed = query.trim();
    if (!trimmed) {
        return false;
    }
    if (trimmed.length === 1 && trimmed.charCodeAt(0) < 128) {
        return false;
    }
    return true;
}

/** Replace the previous pending search query when the next one extends or backspaces it. */
function appendInsightsEvent(
    events: TrackEventInput<InsightsEventName>[],
    nextEvent: TrackEventInput<InsightsEventName>
): TrackEventInput<InsightsEventName>[] {
    if (isSearchTypeQueryEvent(nextEvent)) {
        const last = events[events.length - 1];
        if (last && isSearchTypeQueryEvent(last)) {
            const prevQuery = normalizeSearchQuery(last.query);
            const nextQuery = normalizeSearchQuery(nextEvent.query);
            if (nextQuery.startsWith(prevQuery) || prevQuery.startsWith(nextQuery)) {
                return [...events.slice(0, -1), nextEvent];
            }
        }
    }
    return [...events, nextEvent];
}
