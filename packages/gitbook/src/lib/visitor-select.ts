/** Cookie storing the choices a visitor made through keyed `select` actions, per site. */
export const VISITOR_SELECT_COOKIE = 'gitbook-visitor-select';
export const VISITOR_SELECT_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

/**
 * Prefix of the URL params making a keyed choice, outside `visitor.*` which carries session-only
 * claims: `gitbook.select.edition=saas` saves `saas` as the visitor's `edition`. An empty value
 * clears it.
 */
export const VISITOR_SELECT_PARAM_PREFIX = 'gitbook.select.';

/** Most choices kept for a visitor. */
export const MAX_VISITOR_SELECT_CHOICES = 20;
/**
 * Longest URL-encoded cookie value kept, leaving room for the name within the 4,096 bytes browsers
 * accept for a cookie's name and value.
 */
export const MAX_VISITOR_SELECT_COOKIE_BYTES = 4000;
/** Longest slug kept for a choice. */
export const MAX_VISITOR_SELECT_SLUG_LENGTH = 128;

const SELECT_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const RESERVED_SELECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Whether a value can name a visitor choice: an identifier, so adaptive content reads it as
 * `visitor.claims.unsigned.<key>`. Mirrors the key rule of the `select` action in the API.
 */
export function isVisitorSelectKey(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        SELECT_KEY_PATTERN.test(value) &&
        !RESERVED_SELECT_KEYS.has(value)
    );
}

/**
 * The URL making a keyed choice on the current page. The middleware saves it and redirects to the
 * page without the param, now rendered for the new choice.
 */
export function getVisitorSelectURL(currentURL: string, key: string, slug: string): URL {
    const url = new URL(currentURL);
    url.searchParams.set(`${VISITOR_SELECT_PARAM_PREFIX}${key}`, slug);
    return url;
}
