import type { OpenAPIV3, OpenAPIV3_2 } from '@scalar/openapi-types';

import type { OpenAPICustomOperationProperties } from './types';

/** Methods a path item can hold an operation for. `query` comes from OpenAPI 3.2. */
export const OPERATION_METHODS = [
    'get',
    'post',
    'put',
    'delete',
    'options',
    'head',
    'patch',
    'trace',
    'query',
] as const satisfies OpenAPIV3_2.HttpMethods[];

/** Get the operation of a path item for a method in any casing, or null when it's missing or malformed. */
export function getPathItemOperation(args: {
    pathItem: object;
    method: string;
}): OpenAPIV3.OperationObject<OpenAPICustomOperationProperties> | null {
    const { pathItem, method } = args;
    const key = OPERATION_METHODS.find((candidate) => candidate === method.toLowerCase());
    const operation = key && (pathItem as Record<string, unknown>)[key];
    if (!operation || typeof operation !== 'object' || Array.isArray(operation)) {
        return null;
    }
    return operation;
}
