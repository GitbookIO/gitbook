import type { OpenAPIV3 } from '@gitbook/openapi-parser';

import type { OpenAPIClientContext } from '../context';
import { Markdown } from '../Markdown';
import { OpenAPISchemaName } from '../OpenAPISchemaName';
import { OpenAPITooltip } from '../OpenAPITooltip';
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
                propertyName={
                    description ? (
                        <>
                            {name}
                            <TryItDescription description={description} />
                        </>
                    ) : (
                        name
                    )
                }
                required={required}
                type={type ?? getTypeLabel(schema)}
                context={context}
            />
        </div>
    );
}

function TryItDescription(props: { description: string }) {
    return (
        <OpenAPITooltip>
            <OpenAPITooltip.Trigger
                render={
                    <button
                        type="button"
                        className="openapi-tryit-info"
                        aria-label={props.description}
                    >
                        <svg
                            aria-hidden="true"
                            viewBox="0 0 16 16"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.3"
                        >
                            <circle cx="8" cy="8" r="6.5" />
                            <path d="M8 7.5v3.5M8 5v.01" strokeLinecap="round" />
                        </svg>
                    </button>
                }
            />
            <OpenAPITooltip.Content className="openapi-tryit-tooltip">
                <Markdown source={props.description} className="openapi-schema-description" />
            </OpenAPITooltip.Content>
        </OpenAPITooltip>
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
