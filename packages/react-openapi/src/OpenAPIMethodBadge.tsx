import clsx from 'classnames';

// Shown on every page, so it must not load the parser.
import { isOperationMethod } from '@gitbook/openapi-parser/operations';

import { formatOpenAPIMethod } from './formatOpenAPIMethod';

/**
 * Badge displaying the HTTP method of an OpenAPI operation.
 */
export function OpenAPIMethodBadge(props: {
    method: string;
    /** Abbreviate the label (DEL, OPTS) instead of the full method. */
    short?: boolean;
    size?: 'small' | 'medium';
    className?: string;
}) {
    const { method, short = false, size = 'medium', className } = props;
    const normalized = method.toLowerCase();
    // `hook` marks webhooks. Other methods come from `additionalOperations`, whose casing matters.
    if (!isOperationMethod(method) && normalized !== 'hook') {
        return (
            <span
                className={clsx(
                    'openapi-method',
                    'openapi-method-custom',
                    `openapi-method-${size}`,
                    className
                )}
            >
                {method}
            </span>
        );
    }

    return (
        <span
            className={clsx(
                'openapi-method',
                `openapi-method-${normalized}`,
                `openapi-method-${size}`,
                className
            )}
        >
            {short ? formatOpenAPIMethod(normalized) : method}
        </span>
    );
}
