import { describe, expect, it } from 'bun:test';

import { renderEmbedDemo } from './demoPage';

describe('renderEmbedDemo', () => {
    it('escapes the script URL', async () => {
        const response = renderEmbedDemo('/x"></script><script>alert(1)//~gitbook/embed/script.js');
        const html = await response.text();

        expect(html).not.toContain('"></script><script>alert(1)');
        expect(html).toContain(
            'src="/x&quot;&gt;&lt;/script&gt;&lt;script&gt;alert(1)//~gitbook/embed/script.js"'
        );
    });
});
