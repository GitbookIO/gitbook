import { describe, expect, it } from 'bun:test';

import { isWoff, woffToSfnt } from './woff';

function loadFont(name: string) {
    return Bun.file(new URL(`../fonts/ABCFavorit/${name}`, import.meta.url)).arrayBuffer();
}

/**
 * OpenType table checksum, computed with `head.checkSumAdjustment` zeroed as the spec requires.
 */
function tableChecksum(view: DataView, offset: number, length: number, isHead: boolean) {
    let sum = 0;
    for (let position = 0; position < length; position += 4) {
        if (isHead && position === 8) {
            continue;
        }
        let word = 0;
        for (let byte = 0; byte < 4; byte++) {
            word =
                word * 256 +
                (position + byte < length ? view.getUint8(offset + position + byte) : 0);
        }
        sum = (sum + word) % 2 ** 32;
    }
    return sum;
}

describe('isWoff', () => {
    it('detects WOFF files from their content', async () => {
        expect(isWoff(await loadFont('ABCFavorit-Book.woff'))).toBe(true);
        expect(isWoff(await loadFont('ABCFavorit-Book.woff2'))).toBe(false);
        expect(isWoff(await loadFont('ABCFavorit-Book.otf'))).toBe(false);
        expect(isWoff(new ArrayBuffer(4))).toBe(false);
    });
});

describe('woffToSfnt', () => {
    it.each([
        ['an OpenType', 'ABCFavorit-Book.woff'],
        ['a TrueType', 'ABCFavorit-Variable.woff'],
    ])('unpacks %s font', async (_, name) => {
        const woff = new DataView(await loadFont(name));
        const sfnt = new DataView(await woffToSfnt(woff.buffer as ArrayBuffer));

        expect(sfnt.getUint32(0)).toBe(woff.getUint32(4));
        const numTables = sfnt.getUint16(4);
        expect(numTables).toBe(woff.getUint16(12));

        for (let index = 0; index < numTables; index++) {
            const record = 12 + index * 16;
            const tag = String.fromCharCode(
                ...new Uint8Array(sfnt.buffer, sfnt.byteOffset + record, 4)
            );
            const offset = sfnt.getUint32(record + 8);
            const length = sfnt.getUint32(record + 12);

            expect(offset % 4).toBe(0);
            // The checksum the WOFF file recorded for the original table
            expect(tableChecksum(sfnt, offset, length, tag === 'head')).toBe(
                sfnt.getUint32(record + 4)
            );
        }
    });

    it('refuses a file that declares more data than it holds', async () => {
        const woff = await loadFont('ABCFavorit-Book.woff');
        await expect(woffToSfnt(woff.slice(0, 200))).rejects.toThrow();
    });

    it('refuses a file that would unpack to an oversized font', async () => {
        const woff = await loadFont('ABCFavorit-Book.woff');
        new DataView(woff).setUint32(44 + 12, 0x7fffffff);
        await expect(woffToSfnt(woff)).rejects.toThrow('unpacks to');
    });

    it('refuses a table that unpacks past its declared length', async () => {
        const woff = await loadFont('ABCFavorit-Book.woff');
        const view = new DataView(woff);
        const entries = Array.from({ length: view.getUint16(12) }, (_, index) => 44 + index * 20);
        const entry = entries.find((at) => view.getUint32(at + 8) < view.getUint32(at + 12));
        if (!entry) {
            throw new Error('Expected a compressed table');
        }
        view.setUint32(entry + 12, view.getUint32(entry + 12) - 4);
        await expect(woffToSfnt(woff)).rejects.toThrow('larger than declared');
    });
});
