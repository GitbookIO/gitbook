import { describe, expect, it } from 'bun:test';

import { renderEmbedDemo } from './demoPage';

describe('renderEmbedDemo', () => {
    it('escapes the script URL', async () => {
        const response = await renderEmbedDemo(
            '/x"></script><script>alert(1)//~gitbook/embed/script.js'
        );
        const html = await response.text();

        expect(html).not.toContain('"></script><script>alert(1)');
        expect(html).toContain(
            'src="/x&quot;&gt;&lt;/script&gt;&lt;script&gt;alert(1)//~gitbook/embed/script.js"'
        );
    });

    it('only allows its own inline script', async () => {
        const response = await renderEmbedDemo('/docs/~gitbook/embed/script.js');
        const html = await response.text();
        const csp = response.headers.get('content-security-policy') ?? '';

        expect(html).not.toMatch(/\son\w+=/);
        const inline = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
        expect(inline).toBeDefined();
        const digest = new Uint8Array(
            await crypto.subtle.digest('SHA-256', new TextEncoder().encode(inline!))
        );
        const hash = Buffer.from(digest).toString('base64');
        expect(csp).toContain(`script-src 'self' 'sha256-${hash}'`);
        expect(csp).toContain("object-src 'none'");
        expect(csp).toContain("base-uri 'none'");
    });
});
