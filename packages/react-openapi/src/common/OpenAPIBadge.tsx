import clsx from 'classnames';
import type { CSSProperties } from 'react';

import type { OpenAPICustomBadge } from '@gitbook/openapi-parser';

import type { OpenAPIOperationData } from '../types';

// Excludes `;` and `:`, so a color from the spec can't add declarations to the inline style.
const SAFE_COLOR_REGEX = /^[\w\s#%.,()/+-]+$/;

/**
 * Get the badges of an operation, from its tags and its `x-badges` extension.
 * Entries of `x-badges` without a name are dropped, and the others replace a tag with the same name.
 */
export function getOperationBadges(
    data: Pick<OpenAPIOperationData, 'operation' | 'tagBadges'>
): OpenAPICustomBadge[] {
    const entries: unknown = data.operation['x-badges'];
    const badges: OpenAPICustomBadge[] = Array.isArray(entries)
        ? entries.filter((badge) => typeof badge?.name === 'string' && badge.name.trim())
        : [];
    const tagBadges = (data.tagBadges ?? []).filter(
        ({ name }) => !badges.some((badge) => badge.name === name)
    );

    return [...tagBadges, ...badges];
}

export function OpenAPIBadge(props: { badge: OpenAPICustomBadge }) {
    const { name, color } = props.badge;
    const hasColor = typeof color === 'string' && SAFE_COLOR_REGEX.test(color);

    return (
        <div
            className={clsx('openapi-badge', hasColor && 'openapi-badge-colored')}
            style={hasColor ? ({ '--openapi-badge-color': color } as CSSProperties) : undefined}
        >
            {name}
        </div>
    );
}
