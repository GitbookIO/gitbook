const WOFF_SIGNATURE = 0x774f4646; // 'wOFF'
const WOFF_HEADER_SIZE = 44;
const WOFF_TABLE_ENTRY_SIZE = 20;
const SFNT_HEADER_SIZE = 12;
const SFNT_TABLE_RECORD_SIZE = 16;

// Bounds what a malformed file can make us allocate, well above any real font
const MAX_FONT_SIZE = 32 * 1024 * 1024;

/**
 * Whether a font file is a WOFF 1.0 file.
 */
export function isWoff(data: ArrayBuffer) {
    return (
        data.byteLength >= WOFF_HEADER_SIZE && new DataView(data).getUint32(0) === WOFF_SIGNATURE
    );
}

/**
 * Convert a WOFF 1.0 file to the TrueType or OpenType font it wraps.
 * https://www.w3.org/TR/WOFF/
 */
export async function woffToSfnt(data: ArrayBuffer): Promise<ArrayBuffer> {
    const woff = new DataView(data);
    const flavor = woff.getUint32(4);
    const numTables = woff.getUint16(12);
    if (numTables === 0) {
        throw new Error('WOFF file has no tables');
    }

    const tables = Array.from({ length: numTables }, (_, index) => {
        const entry = WOFF_HEADER_SIZE + index * WOFF_TABLE_ENTRY_SIZE;
        return {
            tag: woff.getUint32(entry),
            offset: woff.getUint32(entry + 4),
            compLength: woff.getUint32(entry + 8),
            origLength: woff.getUint32(entry + 12),
            checksum: woff.getUint32(entry + 16),
        };
    });

    const headerSize = SFNT_HEADER_SIZE + numTables * SFNT_TABLE_RECORD_SIZE;
    const size = tables.reduce((total, table) => total + pad4(table.origLength), headerSize);
    if (size > MAX_FONT_SIZE) {
        throw new Error(`WOFF file unpacks to ${size} bytes`);
    }

    const output = new Uint8Array(size);
    const sfnt = new DataView(output.buffer);
    const entrySelector = Math.floor(Math.log2(numTables));
    const searchRange = 2 ** entrySelector * SFNT_TABLE_RECORD_SIZE;
    sfnt.setUint32(0, flavor);
    sfnt.setUint16(4, numTables);
    sfnt.setUint16(6, searchRange);
    sfnt.setUint16(8, entrySelector);
    sfnt.setUint16(10, numTables * SFNT_TABLE_RECORD_SIZE - searchRange);

    let offset = headerSize;
    const unpacking = tables.map(async (table, index) => {
        const record = SFNT_HEADER_SIZE + index * SFNT_TABLE_RECORD_SIZE;
        sfnt.setUint32(record, table.tag);
        sfnt.setUint32(record + 4, table.checksum);
        sfnt.setUint32(record + 8, offset);
        sfnt.setUint32(record + 12, table.origLength);

        const source = new Uint8Array(data, table.offset, table.compLength);
        const target = output.subarray(offset, offset + table.origLength);
        offset += pad4(table.origLength);

        if (table.compLength < table.origLength) {
            await inflate(source, target);
        } else if (table.compLength === table.origLength) {
            target.set(source);
        } else {
            throw new Error('WOFF table is larger compressed than uncompressed');
        }
    });
    await Promise.all(unpacking);

    return output.buffer;
}

/**
 * Decompress a zlib stream into a buffer of the size the WOFF file declares, refusing to go past it.
 */
async function inflate(source: Uint8Array<ArrayBuffer>, target: Uint8Array) {
    const reader = new Blob([source])
        .stream()
        .pipeThrough(new DecompressionStream('deflate'))
        .getReader();

    let length = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) {
            break;
        }
        if (length + value.byteLength > target.byteLength) {
            await reader.cancel();
            throw new Error('WOFF table is larger than declared');
        }
        target.set(value, length);
        length += value.byteLength;
    }

    if (length !== target.byteLength) {
        throw new Error('WOFF table is smaller than declared');
    }
}

function pad4(length: number) {
    // Not bitwise: lengths read from the file can exceed 32-bit signed integers
    return Math.ceil(length / 4) * 4;
}
