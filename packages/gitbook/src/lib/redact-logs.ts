const JWT_PATTERN = /eyJ[\w-]+\.[\w-]+\.[\w-]+/g;

const CONSOLE_METHODS = ['debug', 'error', 'info', 'log', 'trace', 'warn'] as const;

type Format = (...data: unknown[]) => string;

/**
 * Replace the JWTs in everything logged with the console. Pass `format` of `node:util` where it is
 * available, to also check what Node.js prints.
 */
export function redactConsole(format?: Format): void {
    for (const method of CONSOLE_METHODS) {
        const log = console[method];
        console[method] = (...data: unknown[]) => log.apply(console, redactJWTs(data, format));
    }
}

/**
 * Replace the JWTs in the path that Next.js sets as `page` on render errors. The host logs those
 * errors without our console.
 */
export function redactErrorPage(): void {
    // oxlint-disable-next-line no-extend-native -- Next.js sets it on any error, right before rethrowing it.
    Object.defineProperty(Error.prototype, 'page', {
        configurable: true,
        get: () => undefined,
        set(value: unknown) {
            Object.defineProperty(this, 'page', {
                value: typeof value === 'string' ? value.replace(JWT_PATTERN, '[redacted]') : value,
                writable: true,
                enumerable: true,
                configurable: true,
            });
        },
    });
}

/**
 * Replace the JWTs in the arguments of a log. They are returned as is, unless they contain one:
 * they are then returned as text, to never change an object that is still in use.
 */
export function redactJWTs(data: unknown[], format?: Format): unknown[] {
    try {
        // Node.js leaves out deeply nested values, and JSON what an object hides from it.
        for (const text of [format?.(...data) ?? '', data.map(stringify).join(' ')]) {
            const redacted = text.replace(JWT_PATTERN, '[redacted]');
            if (redacted !== text) {
                return [redacted];
            }
        }
        return data;
    } catch {
        return data.map((value) =>
            typeof value === 'string'
                ? value.replace(JWT_PATTERN, '[redacted]')
                : '[unserializable]'
        );
    }
}

function stringify(value: unknown): string {
    if (typeof value === 'string') {
        return value;
    }
    const seen = new Set<unknown>();
    const text: string | undefined = JSON.stringify(value, (_key, entry: unknown) => {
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
    // Undefined for a function, for example.
    return text ?? '';
}
