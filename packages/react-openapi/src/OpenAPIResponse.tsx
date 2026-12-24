import type { OpenAPIV3 } from '@gitbook/openapi-parser';

import type { OpenAPIClientContext } from './context';
import { OpenAPIDisclosure } from './OpenAPIDisclosure';
import { OpenAPIMediaTypeSchema } from './OpenAPIMediaTypeSchema';
import { OpenAPISchemaPresentation } from './OpenAPISchema';
import { OpenAPISchemaProperties } from './OpenAPISchemaServer';
import { tString } from './translate';
import type { OpenAPIMediaTypeWithItems } from './types';
import { expandItemAlternatives } from './util/stream';
import { parameterToProperty, resolveDescription } from './utils';

/**
 * Display an interactive response body.
 */
export function OpenAPIResponse(props: {
    response: OpenAPIV3.ResponseObject;
    mediaType: OpenAPIMediaTypeWithItems | null;
    context: OpenAPIClientContext;
}) {
    const { response, context, mediaType } = props;
    const headers = Object.entries(response.headers ?? {}).map(
        ([name, header]) => [name, header ?? {}] as const
    );
    const { schema, itemSchema } = mediaType ?? {};
    const hasSchema = Object.keys(schema ?? {}).length > 0 || Boolean(itemSchema);
    const schemas = [
        { propertyName: tString(context.translation, 'response'), schema },
        {
            propertyName: tString(context.translation, 'each_item'),
            schema: itemSchema && expandItemAlternatives(itemSchema),
        },
    ].flatMap(({ propertyName, schema }) =>
        schema ? [{ propertyName, schema, required: null }] : []
    );

    const description = resolveDescription(response);

    if (!hasSchema && !description && headers.length === 0) {
        return null;
    }

    return (
        <div className="openapi-response-body">
            {headers.length > 0 ? (
                <OpenAPIDisclosure
                    header={
                        <OpenAPISchemaPresentation
                            context={context}
                            property={{
                                propertyName: tString(context.translation, 'headers'),
                                schema: {
                                    type: 'object',
                                },
                                required: null,
                            }}
                        />
                    }
                    icon={context.icons.plus}
                    defaultExpanded={context.expandAllModelSections}
                    label={(isExpanded) =>
                        tString(
                            context.translation,
                            isExpanded ? 'hide' : 'show',
                            tString(
                                context.translation,
                                headers.length === 1 ? 'header' : 'headers'
                            )
                        )
                    }
                >
                    <OpenAPISchemaProperties
                        properties={headers.map(([name, header]) =>
                            parameterToProperty({ name, ...header })
                        )}
                        context={context}
                    />
                </OpenAPIDisclosure>
            ) : null}
            {mediaType && schemas.length > 0 && (
                <div className="openapi-responsebody">
                    {headers.length > 0 ? (
                        <OpenAPISchemaProperties
                            id={`response-${context.blockKey}`}
                            properties={schemas}
                            context={context}
                        />
                    ) : (
                        <OpenAPIMediaTypeSchema mediaType={mediaType} context={context} />
                    )}
                </div>
            )}
        </div>
    );
}
