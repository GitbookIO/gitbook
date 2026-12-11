import { afterEach, describe, expect, it } from 'bun:test';
import { createHmac } from 'node:crypto';

import { getGitBookURLSignatureStatus, isUnsignedGitBookURLAllowed } from './gitbook-url-signature';

const SECRET = 'test-secret';
const URL_VALUE = 'https://docs.example.com/page?q=1';
const SIGNATURE = createHmac('sha256', SECRET).update(URL_VALUE).digest('hex');

describe('getGitBookURLSignatureStatus', () => {
    it.each([
        ['a valid signature', URL_VALUE, SIGNATURE, SECRET, 'valid'],
        ['an uppercase signature', URL_VALUE, SIGNATURE.toUpperCase(), SECRET, 'valid'],
        ['a missing signature', URL_VALUE, null, SECRET, 'missing'],
        ['an empty signature', URL_VALUE, '', SECRET, 'missing'],
        [
            'a signature of another URL',
            'https://other.example.com/page?q=1',
            SIGNATURE,
            SECRET,
            'invalid',
        ],
        [
            'a signature without the query',
            'https://docs.example.com/page',
            SIGNATURE,
            SECRET,
            'invalid',
        ],
        ['a signature from another secret', URL_VALUE, SIGNATURE, 'other-secret', 'invalid'],
        ['a placeholder signature', URL_VALUE, 'internal', SECRET, 'invalid'],
        ['a truncated signature', URL_VALUE, SIGNATURE.slice(0, 62), SECRET, 'invalid'],
        ['a signature with extra hex', URL_VALUE, `${SIGNATURE}00`, SECRET, 'invalid'],
        ['a non-hex signature', URL_VALUE, `${SIGNATURE.slice(0, 63)}g`, SECRET, 'invalid'],
        [
            'a base64 signature',
            URL_VALUE,
            Buffer.from(SIGNATURE, 'hex').toString('base64'),
            SECRET,
            'invalid',
        ],
        ['no secret', URL_VALUE, SIGNATURE, null, 'no-secret'],
        ['an empty secret', URL_VALUE, SIGNATURE, '', 'no-secret'],
    ] as const)('returns the status for %s', async (_name, url, signature, secret, status) => {
        expect(await getGitBookURLSignatureStatus({ url, signature, secret })).toBe(status);
    });
});

describe('isUnsignedGitBookURLAllowed', () => {
    const env = process.env as Record<string, string | undefined>;
    const nodeEnv = env.NODE_ENV;

    afterEach(() => {
        env.NODE_ENV = nodeEnv;
    });

    it.each([
        ['development', true],
        ['production', false],
        ['test', false],
    ] as const)('in %s returns %p', (nodeEnvValue, allowed) => {
        env.NODE_ENV = nodeEnvValue;
        expect(isUnsignedGitBookURLAllowed()).toBe(allowed);
    });
});
