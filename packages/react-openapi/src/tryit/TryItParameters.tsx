'use client';

import { useMemo } from 'react';

import type { OpenAPIV3 } from '@gitbook/openapi-parser';

import { t } from '../translate';
import type { TranslationKey } from '../translations';
import { type TryItExtraParameter, fieldKey } from './request';
import { TryItExtraParameters } from './TryItExtraParameters';
import { NO_ANCESTORS, ROOT_PATH, TryItFieldList } from './TryItFieldList';
import { TryItSection, type TryItSectionState } from './TryItSection';
import type { TryItParameter, TryItParameterLocation } from './types';

const SECTION_TITLES: Record<TryItParameterLocation, TranslationKey> = {
    path: 'path_parameters',
    query: 'query_parameters',
    header: 'header_parameters',
    cookie: 'cookie_parameters',
};

/** A location's parameters, and for query and headers the ones the reader adds. */
export function TryItParameterSection(
    props: TryItSectionState & {
        location: TryItParameterLocation;
        parameters: TryItParameter[];
        values: Record<string, unknown>;
        extras: TryItExtraParameter[];
        canSendCookies: boolean;
        onExtrasChange: (extras: TryItExtraParameter[]) => void;
    }
) {
    const { location, parameters, values, extras, canSendCookies, onExtrasChange, ...section } =
        props;
    const { translation } = section.context;
    const extraLocation = location === 'query' || location === 'header' ? location : null;
    if (parameters.length === 0 && !extraLocation) {
        return null;
    }
    const added = extras
        .filter((item) => item.in === location && item.name.trim())
        .map((item) => item.name.trim());

    return (
        <TryItSection
            {...section}
            title={t(translation, SECTION_TITLES[location])}
            status={
                parameters.length === 0 && added.length > 0
                    ? t(translation, 'tryit_sends', added.join(', '))
                    : null
            }
        >
            {location === 'cookie' && !canSendCookies ? (
                <p className="openapi-tryit-hint">{t(translation, 'tryit_cookies_need_proxy')}</p>
            ) : null}
            <TryItFieldList
                location={location}
                path={ROOT_PATH}
                items={parameters.map((parameter) => ({
                    name: parameter.name,
                    schema: parameter.schema,
                    required: parameter.required,
                    value: values[fieldKey(parameter)],
                    placeholder: parameter.placeholder,
                    asJSON: Boolean(parameter.contentType),
                }))}
                depth={0}
                ancestors={NO_ANCESTORS}
            />
            {extraLocation ? (
                <TryItExtraParameters
                    location={extraLocation}
                    extras={extras}
                    addLabel={t(
                        translation,
                        extraLocation === 'header'
                            ? 'tryit_add_header'
                            : 'tryit_add_query_parameter'
                    )}
                    context={section.context}
                    onChange={onExtrasChange}
                />
            ) : null}
        </TryItSection>
    );
}

/** The variables of the server in use, like the region in `https://{region}.example.com`. */
export function TryItServerSection(
    props: TryItSectionState & {
        server: OpenAPIV3.ServerObject | undefined;
        values: Record<string, string>;
    }
) {
    const { server, values, ...section } = props;
    // Stable schemas, so a variable's row only renders again when its own value changes.
    const variables = useMemo(
        () =>
            Object.entries(server?.variables ?? {}).map(([name, variable]) => ({
                name,
                schema: {
                    type: 'string',
                    description: variable.description,
                    default: variable.default,
                    ...(variable.enum ? { enum: variable.enum.map(String) } : {}),
                } satisfies OpenAPIV3.SchemaObject,
            })),
        [server]
    );
    if (variables.length === 0) {
        return null;
    }
    return (
        <TryItSection {...section} title={t(section.context.translation, 'server')}>
            <TryItFieldList
                location="server"
                path={ROOT_PATH}
                items={variables.map(({ name, schema }) => ({
                    name,
                    schema,
                    required: true,
                    value: values[name] ?? String(schema.default ?? ''),
                }))}
                depth={0}
                ancestors={NO_ANCESTORS}
            />
        </TryItSection>
    );
}
