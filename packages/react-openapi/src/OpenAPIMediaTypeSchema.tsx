import type { OpenAPIClientContext } from './context';
import { OpenAPIRootSchema } from './OpenAPISchemaServer';
import { t } from './translate';
import type { OpenAPIMediaTypeWithItems } from './types';
import { expandItemAlternatives } from './util/stream';

/**
 * Display the schema of a media type, and the schema of each item when it's a stream.
 */
export function OpenAPIMediaTypeSchema(props: {
    mediaType: OpenAPIMediaTypeWithItems;
    context: OpenAPIClientContext;
}) {
    const { mediaType, context } = props;
    const { schema, itemSchema } = mediaType;

    return (
        <>
            {schema || !itemSchema ? (
                <OpenAPIRootSchema schema={schema ?? {}} context={context} />
            ) : null}
            {itemSchema ? (
                <>
                    <p className="openapi-schema-item-label">
                        {t(context.translation, 'each_item')}
                    </p>
                    <OpenAPIRootSchema
                        schema={expandItemAlternatives(itemSchema)}
                        context={context}
                    />
                </>
            ) : null}
        </>
    );
}
