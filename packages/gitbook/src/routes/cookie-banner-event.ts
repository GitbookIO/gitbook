import {
    COOKIE_BANNER_DEVICES,
    COOKIE_BANNER_OUTCOMES,
    COOKIE_BANNER_VARIANTS,
    type CookieBannerEvent,
} from '@/components/Cookies/cookieBannerEvent';

const AMPLITUDE_URL = 'https://api2.amplitude.com/2/httpapi';

/**
 * Forward a cookie banner event to Amplitude, keeping the API key on the server.
 */
export async function serveCookieBannerEvent(request: Request): Promise<Response> {
    if (request.method !== 'POST') {
        return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    }

    const event = parseEvent(await request.json().catch(() => null));
    if (!event) {
        return new Response(null, { status: 400 });
    }

    // Read here, not in `@/lib/env`, which client code imports too.
    const apiKey = process.env.GITBOOK_AMPLITUDE_API_KEY;
    if (apiKey) {
        const { outcome, variant, device, sessionId } = event;
        try {
            const response = await fetch(AMPLITUDE_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    api_key: apiKey,
                    events: [
                        {
                            event_type: 'public_content_cookie_banner',
                            device_id: sessionId,
                            time: Date.now(),
                            event_properties: { outcome, variant, device },
                        },
                    ],
                }),
            });
            if (!response.ok) {
                console.error(`Failed to send cookie banner event: ${response.status}`);
            }
        } catch (error) {
            console.error('Failed to send cookie banner event', error);
        }
    }

    return new Response(null, { status: 204 });
}

/**
 * Only known values are forwarded, as anyone can call this route.
 */
function parseEvent(body: unknown): CookieBannerEvent | null {
    if (!body || typeof body !== 'object') {
        return null;
    }
    const input = body as Record<string, unknown>;
    const outcome = COOKIE_BANNER_OUTCOMES.find((value) => value === input.outcome);
    const variant = COOKIE_BANNER_VARIANTS.find((value) => value === input.variant);
    const device = COOKIE_BANNER_DEVICES.find((value) => value === input.device);
    const { sessionId } = input;
    if (!outcome || !variant || !device) {
        return null;
    }
    if (typeof sessionId !== 'string' || sessionId.length < 5 || sessionId.length > 64) {
        return null;
    }
    return { outcome, variant, device, sessionId };
}
