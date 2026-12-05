import type * as api from '@gitbook/api';

import { isVisitorSelectKey } from '@/lib/visitor-select';

/**
 * Detect a "Select" action on a button's data returns the action (with its `value`, and the visitor
 * choice `key` it saves, if any) or `null` if the button is not a select action.
 */
export function getSelectAction(data: api.DocumentInlineButton['data']) {
    if (!('action' in data)) {
        return null;
    }
    const action = data.action;
    if (action.action === 'select' && typeof action.slug === 'string') {
        // TODO Read `action.key` directly once `@gitbook/api` types it.
        const key: unknown = (action as { key?: unknown }).key;
        return {
            action: action.action,
            value: action.slug,
            key: isVisitorSelectKey(key) ? key : undefined,
        };
    }
    return null;
}
