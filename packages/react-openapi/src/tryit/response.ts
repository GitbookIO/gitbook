export const MAX_DISPLAYED_BYTES = 512 * 1024;
const TEXT_CONTENT_TYPE = /json|xml|text\/|javascript|yaml|csv|html|x-www-form-urlencoded|graphql/i;
const PREVIEWABLE_IMAGE = /^image\/(png|jpeg|gif|webp|avif|bmp)\b/i;

export interface TryItResponse extends TryItResponseMeta {
    size: number;
    /** Set for textual responses, pretty-printed when JSON. */
    text: string | null;
    truncated: boolean;
    /** Object URL of the raw body, for binary responses; the caller revokes it. */
    blobUrl: string | null;
    /** Whether `blobUrl` is a raster image safe to show in an `<img>`. */
    isImage: boolean;
}

export interface TryItResponseMeta {
    status: number;
    statusText: string;
    durationMs: number;
    headers: [string, string][];
    contentType: string;
}

export function readTryItResponseMeta(args: {
    response: Response;
    startedAt: number;
}): TryItResponseMeta {
    const { response, startedAt } = args;
    return {
        status: response.status,
        statusText: response.statusText,
        durationMs: Math.round(performance.now() - startedAt),
        headers: Array.from(response.headers.entries()),
        contentType: response.headers.get('content-type') ?? '',
    };
}

export async function readTryItResponse(
    response: Response,
    startedAt: number
): Promise<TryItResponse> {
    const buffer = await response.arrayBuffer();
    const base = { ...readTryItResponseMeta({ response, startedAt }), size: buffer.byteLength };
    const { contentType } = base;

    const isBinary = contentType
        ? !TEXT_CONTENT_TYPE.test(contentType)
        : looksBinary(new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 1024)));
    if (buffer.byteLength > 0 && isBinary) {
        const isImage = PREVIEWABLE_IMAGE.test(contentType);
        // The blob lives on the docs site's origin: never let the API pick a type a browser
        // could render as a document if the reader opens the link.
        const blobType = isImage ? contentType : 'application/octet-stream';
        return {
            ...base,
            text: null,
            truncated: false,
            blobUrl: URL.createObjectURL(new Blob([buffer], { type: blobType })),
            isImage,
        };
    }

    const truncated = buffer.byteLength > MAX_DISPLAYED_BYTES;
    const text = new TextDecoder().decode(
        truncated ? buffer.slice(0, MAX_DISPLAYED_BYTES) : buffer
    );
    return {
        ...base,
        text: truncated ? text : prettyPrint(text, contentType),
        truncated,
        blobUrl: null,
        isImage: false,
    };
}

function looksBinary(bytes: Uint8Array): boolean {
    if (bytes.includes(0)) {
        return true;
    }
    // `stream` holds back a multibyte character cut at the end of the sample instead of flagging it.
    return new TextDecoder().decode(bytes, { stream: true }).includes('\uFFFD');
}

function prettyPrint(text: string, contentType: string): string {
    if (!/json/i.test(contentType)) {
        return text;
    }
    try {
        return JSON.stringify(JSON.parse(text), null, 2);
    } catch {
        return text;
    }
}

export function formatBytes(bytes: number): string {
    if (bytes < 1024) {
        return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface TryItStreamEvent {
    event?: string;
    id?: string;
    data: string;
}

/** Server-sent events and newline-delimited JSON are shown while they arrive. */
export function getStreamKind(contentType: string): 'sse' | 'ndjson' | null {
    if (/text\/event-stream/i.test(contentType)) {
        return 'sse';
    }
    if (/application\/(x-)?(ndjson|jsonl|jsonlines|json-seq)/i.test(contentType)) {
        return 'ndjson';
    }
    return null;
}

/** Read a stream to its end, calling `onEvent` for each event; returns the bytes read. */
export async function readTryItStream(args: {
    body: ReadableStream<Uint8Array>;
    kind: 'sse' | 'ndjson';
    onEvent: (event: TryItStreamEvent) => void;
}): Promise<number> {
    const { body, kind, onEvent } = args;
    const reader = body.getReader();
    const decoder = new TextDecoder();
    const parser = createStreamParser({ kind, onEvent });
    let size = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) {
            break;
        }
        size += value.byteLength;
        parser.push(decoder.decode(value, { stream: true }));
    }
    parser.push(decoder.decode());
    parser.end();
    return size;
}

export function createStreamParser(args: {
    kind: 'sse' | 'ndjson';
    onEvent: (event: TryItStreamEvent) => void;
}) {
    const { kind, onEvent } = args;
    let buffer = '';
    const separator = kind === 'sse' ? /\r?\n\r?\n/ : /\r?\n/;
    const emit = (record: string) => {
        if (kind === 'ndjson') {
            if (record.trim()) {
                onEvent({ data: record });
            }
            return;
        }
        const event: TryItStreamEvent = { data: '' };
        const data: string[] = [];
        for (const line of record.split(/\r?\n/)) {
            // Lines starting with a colon are comments, often keep-alives.
            if (!line || line.startsWith(':')) {
                continue;
            }
            const colon = line.indexOf(':');
            const field = colon === -1 ? line : line.slice(0, colon);
            const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
            if (field === 'data') {
                data.push(value);
            } else if (field === 'event' || field === 'id') {
                event[field] = value;
            }
        }
        if (data.length > 0 || event.event) {
            onEvent({ ...event, data: data.join('\n') });
        }
    };
    return {
        push(chunk: string) {
            buffer += chunk;
            const records = buffer.split(separator);
            buffer = records.pop() ?? '';
            records.forEach(emit);
        },
        end() {
            emit(buffer);
            buffer = '';
        },
    };
}
