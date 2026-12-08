import type { OpenAPIV3 } from '@gitbook/openapi-parser';

import type { OpenAPIClientContext } from '../context';
import { Markdown } from '../Markdown';
import { OpenAPISchemaName } from '../OpenAPISchemaName';
import { t } from '../translate';
import { resolveDescription } from '../utils';
import { getTypeLabel } from './schema';
import type { TryItWarning } from './validation';

/** A field's name, type and description, as the docs show a property. */
export function TryItFieldLabel(props: {
    name: string;
    schema: OpenAPIV3.SchemaObject;
    /** `null` hides required and optional. */
    required: boolean | null;
    type?: string;
    description?: string;
    context: OpenAPIClientContext;
}) {
    const { name, schema, required, type, context } = props;
    const description = props.description ?? resolveDescription(schema);
    return (
        <div className="openapi-tryit-field-label">
            <OpenAPISchemaName
                schema={schema}
                propertyName={name}
                required={required}
                type={type ?? getTypeLabel(schema)}
                context={context}
            />
            {description ? (
                <Markdown source={description} className="openapi-schema-description" />
            ) : null}
        </div>
    );
}

/** A field with its input, and the warning when the value doesn't match its schema. */
export function TryItFieldRow(
    props: React.ComponentProps<typeof TryItFieldLabel> & {
        warning?: TryItWarning | null;
        children: React.ReactNode;
    }
) {
    const { warning, children, ...label } = props;
    return (
        <div className="openapi-schema openapi-tryit-field">
            <TryItFieldLabel {...label} />
            <div className="openapi-tryit-field-control">
                {children}
                {warning ? (
                    <span className="openapi-tryit-field-warning" role="status">
                        {t(label.context.translation, warning.key, warning.value ?? '')}
                    </span>
                ) : null}
            </div>
        </div>
    );
}
