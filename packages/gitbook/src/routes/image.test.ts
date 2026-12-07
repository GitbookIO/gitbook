import { describe, expect, it } from 'bun:test';

import { serveResizedImage } from './image';

const imageURL = 'https://example.com/image.png';

function request(sv?: string) {
    const url = new URL('https://docs.example.com/~gitbook/image');
    url.searchParams.set('url', imageURL);
    url.searchParams.set('sign', 'abc');
    if (sv !== undefined) {
        url.searchParams.set('sv', sv);
    }
    return new Request(url);
}

describe('serveResizedImage', () => {
    it('should reject requests without a signature version', async () => {
        const response = await serveResizedImage(request(), { imagesContextId: 'example' });
        expect(response.status).toBe(400);
    });

    it.each(['0', '1', '2'])('should reject legacy signature version %s', async (sv) => {
        const response = await serveResizedImage(request(sv), { imagesContextId: 'example' });
        expect(response.status).toBe(400);
        expect(response.headers.get('location')).toBeNull();
    });
});
