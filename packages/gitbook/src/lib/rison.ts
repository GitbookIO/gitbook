import rison from 'rison';

const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Reject decoded objects whose prototype was altered (via `__proto__`) or that define reserved keys.
 */
function assertSafeRisonValue(value: unknown): void {
    if (typeof value !== 'object' || value === null) {
        return;
    }

    if (Array.isArray(value)) {
        for (const item of value) {
            assertSafeRisonValue(item);
        }
        return;
    }

    if (Object.getPrototypeOf(value) !== Object.prototype) {
        throw new Error('Unsafe prototype in decoded rison value');
    }

    for (const [key, entry] of Object.entries(value)) {
        if (RESERVED_KEYS.has(key)) {
            throw new Error(`Reserved key "${key}" in decoded rison value`);
        }
        assertSafeRisonValue(entry);
    }
}

/**
 * Decode a Rison string and reject payloads that tamper with prototypes or reserved keys.
 */
export function decodeRison<T = unknown>(input: string): T {
    const decoded = rison.decode<T>(input);
    assertSafeRisonValue(decoded);
    return decoded;
}

/**
 * Decode an O-Rison object string and reject payloads that tamper with prototypes or reserved keys.
 */
export function decodeRisonObject<T = Record<string, unknown>>(input: string): T {
    const decoded = rison.decode_object<T>(input);
    assertSafeRisonValue(decoded);
    return decoded;
}
