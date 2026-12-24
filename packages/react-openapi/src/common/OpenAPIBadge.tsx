import clsx from 'classnames';
import type { CSSProperties } from 'react';

import type { OpenAPICustomBadge, OpenAPICustomOperationProperties } from '@gitbook/openapi-parser';

// Excludes `;` and `:`, so a color from the spec can't add declarations to the inline style.
const SAFE_COLOR_REGEX = /^[\w\s#%.,()/+-]+$/;

/**
 * Read the `x-tags` and `x-badges` extensions of an operation, dropping the entries without a name.
 */
export function getOperationBadges(
    operation: OpenAPICustomOperationProperties
): OpenAPICustomBadge[] {
    const badges = [...parseBadges(operation['x-tags']), ...parseBadges(operation['x-badges'])];
    return Array.from(new Map(badges.map((badge) => [badge.name, badge])).values());
}

function parseBadges(value: unknown): OpenAPICustomBadge[] {
    return Array.isArray(value)
        ? value
              .map((badge) => (typeof badge === 'string' ? { name: badge } : badge))
              .filter((badge) => typeof badge?.name === 'string' && badge.name.trim())
        : [];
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
