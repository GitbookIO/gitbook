'use client';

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
    return (
        <TryItSection {...section} title={t(translation, SECTION_TITLES[location])}>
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
