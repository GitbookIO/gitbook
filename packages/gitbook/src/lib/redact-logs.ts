const JWT_PATTERN = /eyJ[\w-]+\.[\w-]+\.[\w-]+/g;

const CONSOLE_METHODS = ['debug', 'error', 'info', 'log', 'trace', 'warn'] as const;

/**
 * Replace the JWTs in everything logged with the console.
 * The path that Next.js attaches to errors is redacted in our patch of Next.js, as the host logs those.
 */
export function redactConsole(): void {
    for (const method of CONSOLE_METHODS) {
        const log = console[method];
        console[method] = (...data: unknown[]) => log.apply(console, data.map(redactJWTs));
    }
}

/**
 * Replace the JWTs in a logged value. Objects are returned as is, unless they contain one:
 * they are then returned as text, to never change an object that is still in use.
 */
export function redactJWTs(value: unknown): unknown {
    if (typeof value === 'string') {
        return value.replace(JWT_PATTERN, '[redacted]');
    }
    if (typeof value !== 'object' || value === null) {
        return value;
    }
    const text = stringify(value);
    if (text === null) {
        return '[unserializable]';
    }
    const redacted = text.replace(JWT_PATTERN, '[redacted]');
    return redacted === text ? value : redacted;
}

function stringify(value: object): string | null {
    const seen = new Set<unknown>();
    try {
        return JSON.stringify(value, (_key, entry: unknown) => {
            if (typeof entry === 'bigint') {
                return entry.toString();
            }
            if (typeof entry !== 'object' || entry === null) {
                return entry;
            }
            if (seen.has(entry)) {
                return '[seen]';
            }
            seen.add(entry);
            // These print content that is not in their enumerable properties.
            if (entry instanceof AggregateError) {
                return { ...entry, stack: entry.stack, cause: entry.cause, errors: entry.errors };
            }
            if (entry instanceof Error) {
                return { ...entry, stack: entry.stack ?? String(entry), cause: entry.cause };
            }
            if (entry instanceof Request || entry instanceof Response) {
                return { url: entry.url, headers: entry.headers };
            }
            if (
                entry instanceof Map ||
                entry instanceof Set ||
                entry instanceof Headers ||
                entry instanceof URLSearchParams
            ) {
                return [...entry];
            }
            return entry;
        });
    } catch {
        return null;
    }
}
