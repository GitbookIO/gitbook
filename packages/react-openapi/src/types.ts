import type {
    OpenAPICustomBadge,
    OpenAPICustomOperationProperties,
    OpenAPICustomPrefillProperties,
    OpenAPICustomSpecProperties,
    OpenAPIV3,
} from '@gitbook/openapi-parser';

export type OpenAPIServerVariableWithCustomProperties = OpenAPIV3.ServerVariableObject &
    OpenAPICustomPrefillProperties;

/**
 * OpenAPI ServerObject type extended to provide x-gitbook prefill custom properties at the variable level.
 */
export type OpenAPIServerWithCustomProperties = Omit<OpenAPIV3.ServerObject, 'variables'> & {
    name?: string;
    variables?: {
        [variable: string]: OpenAPIServerVariableWithCustomProperties;
    };
} & OpenAPICustomPrefillProperties;

export type OpenAPISecurityScope = [string, string | undefined];

export type OpenAPICustomSecurityScheme = OpenAPIV3.SecuritySchemeObject &
    OpenAPICustomPrefillProperties & {
        required?: boolean;
        scopes?: OpenAPISecurityScope[] | null;
        /** Added by OpenAPI 3.2 */
        deprecated?: boolean;
        /** Added by OpenAPI 3.2 */
        oauth2MetadataUrl?: string;
    };

/** Media type with the schema of the items of a stream, added by OpenAPI 3.2. */
export type OpenAPIMediaTypeWithItems = OpenAPIV3.MediaTypeObject & {
    itemSchema?: OpenAPIV3.SchemaObject;
};

export interface OpenAPIOperationData extends OpenAPICustomSpecProperties {
    path: string;
    method: string;

    /** Servers to be used for this operation */
    servers: OpenAPIServerWithCustomProperties[];

    /** Spec of the operation */
    operation: OpenAPIV3.OperationObject<OpenAPICustomOperationProperties>;

    /** Badges of its tags declared with `kind: badge` */
    tagBadges?: OpenAPICustomBadge[];

    /** Securities that should be used for this operation */
    securities: [string, OpenAPICustomSecurityScheme][];
}

export interface OpenAPIWebhookData extends OpenAPICustomSpecProperties {
    name: string;
    method: string;

    /** Servers to be used for this operation */
    servers: OpenAPIV3.ServerObject[];

    /** Spec of the webhook */
    operation: OpenAPIV3.OperationObject<OpenAPICustomOperationProperties>;

    /** Badges of its tags declared with `kind: badge` */
    tagBadges?: OpenAPICustomBadge[];
}
