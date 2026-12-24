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

/** Whether a path item has a field for the method. Other methods go in its `additionalOperations`, from OpenAPI 3.2. */
export function isOperationMethod(method: string): boolean {
    return OPERATION_METHODS.some((candidate) => candidate === method.toLowerCase());
}

/** Get the operation of a path item for a method, or null when it's missing or malformed. */
export function getPathItemOperation(args: {
    pathItem: object;
    method: string;
}): OpenAPIV3.OperationObject<OpenAPICustomOperationProperties> | null {
    const { method } = args;
    const pathItem = args.pathItem as Record<string, unknown>;
    const operation = isOperationMethod(method)
        ? pathItem[method.toLowerCase()]
        : getAdditionalOperation({ additionalOperations: pathItem.additionalOperations, method });
    if (!operation || typeof operation !== 'object' || Array.isArray(operation)) {
        return null;
    }
    return operation;
}

/** List the operations of a path item, including its `additionalOperations`, with the method to send for each. */
export function listPathItemOperations(args: { pathItem: object }): {
    method: string;
    operation: OpenAPIV3.OperationObject<OpenAPICustomOperationProperties>;
}[] {
    const { pathItem } = args;
    const { additionalOperations } = pathItem as Record<string, unknown>;
    const additionalMethods =
        additionalOperations && typeof additionalOperations === 'object'
            ? Object.keys(additionalOperations).filter((method) => !isOperationMethod(method))
            : [];

    return [...OPERATION_METHODS, ...additionalMethods].flatMap((method) => {
        const operation = getPathItemOperation({ pathItem, method });
        return operation ? [{ method, operation }] : [];
    });
}

/** The keys are the methods to send, so their casing matters. */
function getAdditionalOperation(args: { additionalOperations: unknown; method: string }): unknown {
    const { additionalOperations, method } = args;
    return additionalOperations &&
        typeof additionalOperations === 'object' &&
        Object.hasOwn(additionalOperations, method)
        ? (additionalOperations as Record<string, unknown>)[method]
        : null;
}
