import { afterEach, describe, expect, it, spyOn } from 'bun:test';

import { serveCookieBannerEvent } from './cookie-banner-event';

const event = { outcome: 'shown', variant: 'current', device: 'mobile', sessionId: 'session-id' };

function post(body: unknown) {
    return serveCookieBannerEvent(
        new Request('https://example.com/~gitbook/cookie-banner', {
            method: 'POST',
            body: JSON.stringify(body),
        })
    );
}

describe('serveCookieBannerEvent', () => {
    const fetchSpy = spyOn(globalThis, 'fetch');

    afterEach(() => {
        delete process.env.GITBOOK_AMPLITUDE_API_KEY;
        fetchSpy.mockReset();
    });

    it('forwards a valid event with the server key', async () => {
        process.env.GITBOOK_AMPLITUDE_API_KEY = 'test-key';
        fetchSpy.mockResolvedValue(new Response());

        const response = await post({ ...event, extra: 'ignored' });

        expect(response.status).toBe(204);
        const body = JSON.parse(fetchSpy.mock.calls[0]?.[1]?.body as string);
        expect(body.api_key).toBe('test-key');
        expect(body.events[0].event_properties).toEqual({
            outcome: 'shown',
            variant: 'current',
            device: 'mobile',
        });
    });

    it('rejects unknown values', async () => {
        process.env.GITBOOK_AMPLITUDE_API_KEY = 'test-key';

        const response = await post({ ...event, outcome: 'other' });

        expect(response.status).toBe(400);
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('sends nothing without a key', async () => {
        const response = await post(event);

        expect(response.status).toBe(204);
        expect(fetchSpy).not.toHaveBeenCalled();
    });
});
