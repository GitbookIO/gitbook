import type { OpenAPIV3 } from '@gitbook/openapi-parser';

export type TryItParameterLocation = 'path' | 'query' | 'header' | 'cookie';

export interface TryItParameter {
    name: string;
    in: TryItParameterLocation;
    required: boolean;
    schema: OpenAPIV3.SchemaObject;
    style:
        | 'form'
        | 'simple'
        | 'label'
        | 'matrix'
        | 'spaceDelimited'
        | 'pipeDelimited'
        | 'deepObject';
    explode: boolean;
    /** Media type of a parameter defined with `content`: its value is sent as JSON. */
    contentType?: string;
    /** Initial value, from an explicit `default` or `example`. */
    defaultValue?: unknown;
    /** Shown as the input placeholder, generated from the schema. */
    placeholder?: string;
}

export interface TryItMediaType {
    mediaType: string;
    /** `json` and `raw` are edited as text, `form` and `multipart` field by field, `binary` as a file. */
    kind: 'json' | 'raw' | 'form' | 'multipart' | 'binary';
    examples: { label: string; value: string }[];
    schema?: OpenAPIV3.SchemaObject;
}

export interface TryItSecurityOption {
    label: string;
    /** Scheme names; all of them apply together. */
    schemes: string[];
}

export interface TryItResponseExample {
    status: string;
    description?: string;
    example?: string;
    syntax?: string;
}

/** What the Try it panel needs about an operation, built when the panel opens. */
export interface TryItOperation {
    method: string;
    path: string;
    deprecated: boolean;
    parameters: TryItParameter[];
    body: { required: boolean; mediaTypes: TryItMediaType[] } | null;
    securityOptions: TryItSecurityOption[];
    responses: TryItResponseExample[];
}
