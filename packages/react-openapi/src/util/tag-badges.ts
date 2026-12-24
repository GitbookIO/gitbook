import {
    type OpenAPICustomBadge,
    type OpenAPIV3,
    shouldIgnoreEntity,
} from '@gitbook/openapi-parser';

/** Badges of the operation's tags that the spec declares with `kind: badge`, added by OpenAPI 3.2. */
export function resolveTagBadges(args: {
    tags: OpenAPIV3.TagObject[] | undefined;
    operation: OpenAPIV3.OperationObject;
}): OpenAPICustomBadge[] {
    const { tags, operation } = args;
    if (!Array.isArray(tags) || !Array.isArray(operation.tags)) {
        return [];
    }

    return Array.from(new Set(operation.tags)).flatMap((name) => {
        const tag = tags.find((tag) => tag?.name === name);
        if (tag?.kind !== 'badge' || shouldIgnoreEntity(tag)) {
            return [];
        }
        const summary = typeof tag.summary === 'string' ? tag.summary.trim() : '';
        return [{ name: summary || name }];
    });
}
