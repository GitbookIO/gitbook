import { describe, expect, it } from 'bun:test';

import { isQuestion } from './isQuestion';

describe('isQuestion', () => {
    it('accepts questions that start with a question word', () => {
        expect(isQuestion('how do I configure SSO')).toBe(true);
        expect(isQuestion('What is a change request')).toBe(true);
    });

    it('accepts queries with a question mark', () => {
        expect(isQuestion('SSO with Okta?')).toBe(true);
    });

    it('rejects keyword searches, even long ones', () => {
        expect(isQuestion('sso okta configuration')).toBe(false);
        expect(isQuestion('api authentication bearer token rotation')).toBe(false);
    });

    it('rejects queries too short to be a question', () => {
        expect(isQuestion('how')).toBe(false);
        expect(isQuestion('what is?')).toBe(false);
        expect(isQuestion('  ')).toBe(false);
    });
});
