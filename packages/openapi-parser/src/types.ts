import type { OpenAPIV3, OpenAPIV3_1 } from '@scalar/openapi-types';

export type AnyObject = Record<string, any>;

/**
 * Custom properties that can be defined at the entire spec level.
 */
export interface OpenAPICustomSpecProperties {
    /**
     * If `true`, code samples will not be displayed.
     * This option can be used to hide code samples for the entire spec.
     */
    'x-codeSamples'?: boolean;

    /**
     * If `true`, the "Try it" button will not be displayed.
     * This option can be used to hide code samples for the entire spec.
     */
    'x-hideTryItPanel'?: boolean;

    /**
     * If `true`, the Scalar API client will proxy requests through the server
     * to avoid CORS issues.
     */
    'x-enable-proxy'?: boolean;

    /**
     * If `true`, all response sections will be expanded by default.
     */
    'x-expandAllResponses'?: boolean;

    /**
     * If `true`, all model/schema sections will be expanded by default.
     */
    'x-expandAllModelSections'?: boolean;

    /**
     * Description in HTML format.
     */
    'x-gitbook-description-html'?: string;

    /**
     * Default URL of the MCP server exposing the operations in this spec.
     * Can be overridden at the path or operation level via the same extension.
     */
    'x-gitbook-mcp-url'?: string;
}

/**
 * Custom properties that can be defined at the operation level.
 * These properties are not part of the OpenAPI spec.
 */
export interface OpenAPICustomOperationProperties {
    'x-code-samples'?: OpenAPICustomCodeSample[];
    'x-codeSamples'?: OpenAPICustomCodeSample[] | false;
    'x-custom-examples'?: OpenAPICustomCodeSample[];

    /**
     * If `true`, the "Try it" button will not be displayed.
     * https://redocly.com/docs/api-reference-docs/specification-extensions/x-hidetryitpanel/
     */
    'x-hideTryItPanel'?: boolean;

    /**
     * Description in HTML format.
     */
    'x-gitbook-description-html'?: string;

    /**
     * Description in Document format.
     */
    'x-gitbook-description-document'?: object;

    /**
     * Plain-text description of the operation's page, used as its meta description
     * in place of the operation's description.
     */
    'x-page-description'?: string;

    /**
     * Enums with name and description
     */
    'x-enumDescriptions'?: object;

    /**
     * Enums with name and description
     */
    'x-gitbook-enum'?: {
        [key: string]: {
            description?: string;
            name?: string;
        };
    };

    /**
     * If `true`, the Scalar API client will proxy requests through the server
     * to avoid CORS issues.
     */
    'x-enable-proxy'?: boolean;

    /**
     * If `true`, all response sections will be expanded by default.
     */
    'x-expandAllResponses'?: boolean;

    /**
     * If `true`, all model/schema sections will be expanded by default.
     */
    'x-expandAllModelSections'?: boolean;

    /**
     * Stability of the operation.
     * @enum 'experimental' | 'alpha' | 'beta'
     */
    'x-stability'?: OpenAPIStability;

    /**
     * Custom badges displayed next to the deprecated and stability ones.
     * https://redocly.com/docs/realm/content/api-docs/openapi-extensions/x-badges
     */
    'x-badges'?: (string | OpenAPICustomBadge)[];

    /**
     * Same as `x-badges`, which wins when both have a badge with the same name.
     */
    'x-tags'?: (string | OpenAPICustomBadge)[];

    /**
     * If `true`, indicates this operation is available as a tool in an MCP server.
     */
    'x-gitbook-mcp'?: boolean;

    /**
     * URL of the MCP server exposing this operation. When set — here, or inherited from
     * the path or root level (operation > path > root) — the "Available in MCP" badge
     * becomes a button that copies this URL to the clipboard.
     */
    'x-gitbook-mcp-url'?: string;
}

/**
 * Custom properties that can be defined to enable prefilling for OpenAPI blocks (e.g TryIt functionality).
 */
export interface OpenAPICustomPrefillProperties {
    'x-gitbook-prefill'?: string;
    /**
     * Token placeholder used inside sample credentials (e.g., "Bearer ${token}").
     */
    'x-gitbook-token-placeholder'?: string;
    /**
     * Prefix to override the default one for the security scheme (e.g., "Bearer", "Basic", "Token").
     */
    'x-gitbook-prefix'?: string;
}

export type OpenAPIStability = 'experimental' | 'alpha' | 'beta';

/**
 * Custom badge that can be defined at the operation level.
 */
export interface OpenAPICustomBadge {
    name: string;

    /**
     * Any CSS color. The badge is gray when it's missing or invalid.
     */
    color?: string;
}

/**
 * Custom code samples that can be defined at the operation level.
 * It follows the spec defined by Redocly.
 * https://redocly.com/docs/api-reference-docs/specification-extensions/x-code-samples/
 */
export interface OpenAPICustomCodeSample {
    lang: string;
    label?: string;
    source: string;
}

export type OpenAPIV3xDocument =
    | OpenAPIV3_1.Document<OpenAPICustomSpecProperties>
    | OpenAPIV3.Document<OpenAPICustomSpecProperties>;

/**
 * Not literally a filesystem, but a list of files with their content.
 * This is an abstraction layer to handle multiple files in the browser (without access to the hard disk).
 */
export type Filesystem<T extends AnyObject = AnyObject> = FilesystemEntry<T>[];
/**
 * Holds all information about a single file (doesn’t have to be a literal file, see Filesystem).
 */
export type FilesystemEntry<T extends AnyObject> = {
    dir: string;
    isEntrypoint: boolean;
    references: string[];
    filename: string;
    specification: T;
};

export type OpenAPISchema = {
    name: string;
    schema: OpenAPIV3.SchemaObject;
};
