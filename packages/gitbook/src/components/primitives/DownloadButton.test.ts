import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';

import { forceDownload } from './DownloadButton';

const FILE_URL = 'https://docs.example.com/~gitbook/file/abc/report.pdf';
const STORAGE_URL = 'https://files.example.com/o/report.pdf?alt=media';

let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>;
let browser: {
    location: { href: string; assign: ReturnType<typeof mock> };
    open: ReturnType<typeof mock>;
    self: unknown;
    top: unknown;
};

beforeEach(() => {
    browser = {
        location: { href: 'https://docs.example.com/page', assign: mock() },
        open: mock(),
        self: null,
        top: null,
    };
    browser.self = browser;
    browser.top = browser;
    Object.assign(globalThis, { window: browser });
    fetchSpy = spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response('Not found', { status: 404 })
    );
});

afterEach(() => {
    fetchSpy.mockRestore();
    Reflect.deleteProperty(globalThis, 'window');
});

describe('forceDownload', () => {
    it('opens a file it cannot download, so the visitor sees why', async () => {
        await forceDownload(FILE_URL, 'report.pdf');

        expect(browser.location.assign).toHaveBeenCalledWith(FILE_URL);
    });

    it("opens a site's file in a new tab from an iframe, without waiting for a fetch", () => {
        browser.top = {};
        void forceDownload(FILE_URL, 'report.pdf');

        expect(browser.open).toHaveBeenCalledWith(FILE_URL, '_blank', 'noopener');
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(browser.location.assign).not.toHaveBeenCalled();
    });

    it('opens another file it cannot download in a new tab from an iframe', async () => {
        browser.top = {};
        fetchSpy.mockRejectedValue(new TypeError('Failed to fetch'));
        await forceDownload(STORAGE_URL, 'report.pdf');

        expect(fetchSpy).toHaveBeenCalledWith(STORAGE_URL);
        expect(browser.open).toHaveBeenCalledWith(STORAGE_URL, '_blank', 'noopener');
        expect(browser.location.assign).not.toHaveBeenCalled();
    });

    it('never opens a URL that would run a script', async () => {
        fetchSpy.mockRejectedValue(new TypeError('Failed to fetch'));
        await forceDownload('javascript:alert(1)', 'report.pdf');

        expect(browser.location.assign).not.toHaveBeenCalled();
        expect(browser.open).not.toHaveBeenCalled();
    });
});
