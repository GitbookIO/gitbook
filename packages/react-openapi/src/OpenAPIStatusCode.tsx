import clsx from 'classnames';

import { getStatusCodeClassName } from './utils';

export function OpenAPIStatusCode(props: { statusCode: number | string; className?: string }) {
    const { statusCode, className } = props;
    return (
        <span
            className={clsx(
                'openapi-statuscode',
                `openapi-statuscode-${getStatusCodeClassName(statusCode)}`,
                className
            )}
        >
            {statusCode}
        </span>
    );
}
